import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ConsignmentPage } from '#pages/inspector/consignment-page.js'
import { EvidencePage } from '#pages/inspector/evidence-page.js'

const { When, Then } = createBdd(test)

const DAY_MS = 86_400_000

const listFrom = (dataTable) => dataTable.raw().map(([value]) => value)

When(
  'I select View original document',
  async ({ page, context, tabs, entered }) => {
    const [popup, response] = await Promise.all([
      page.waitForEvent('popup'),
      context.waitForEvent('response', (response) =>
        new URL(response.url()).pathname.endsWith('/file')
      ),
      new EvidencePage(page).viewOriginalDocumentLink().click()
    ])
    tabs.originalDocument = popup
    entered.originalDocumentResponse = response
  }
)

When('I select {string} on the evidence summary', async ({ page }, name) => {
  await new EvidencePage(page).link(name).click()
})

When(
  'I select {string} in the evidence document links',
  async ({ page }, direction) => {
    await new EvidencePage(page).paginationLink(direction).click()
  }
)

Then(
  'the certificate summary shows:',
  async ({ page, consignments }, dataTable) => {
    const evidence = new EvidencePage(page)
    for (const [key, value] of dataTable.raw()) {
      await expect(evidence.summaryValue(key)).toHaveText(
        await consignments.resolve(value)
      )
    }
  }
)

Then(
  'the validation status is shown as a {string} tag reading {string}',
  async ({ page }, colour, status) => {
    const tag = new EvidencePage(page).validationStatusTag()
    await expect(tag).toHaveText(status)
    await expect(tag).toHaveClass(new RegExp(`\\bgovuk-tag--${colour}\\b`))
  }
)

Then('the certificate species are:', async ({ page }, dataTable) => {
  const evidence = new EvidencePage(page)
  const [columns, ...rows] = dataTable.raw()
  await expect(evidence.speciesColumns()).toHaveText(columns)
  expect(await evidence.speciesRows()).toEqual(rows)
})

Then('the certificate sections are:', async ({ page }, dataTable) => {
  await expect(new EvidencePage(page).sectionTitles()).toHaveText(
    listFrom(dataTable)
  )
})

// A field can repeat within a section, once per species, so its values are compared as a list
Then('the certificate details are:', async ({ page }, dataTable) => {
  const evidence = new EvidencePage(page)
  const fields = Map.groupBy(
    dataTable.hashes(),
    ({ section, field }) => `${section}|${field}`
  )
  for (const rows of fields.values()) {
    const [{ section, field }] = rows
    await expect(evidence.sectionValue(section, field)).toHaveText(
      rows.map(({ value }) => value)
    )
  }
})

// Submitted notifications are compared against the date they were submitted with
Then(
  'the certificate dates are:',
  async ({ page, consignments }, dataTable) => {
    const evidence = new EvidencePage(page)
    for (const { section, field, date } of dataTable.hashes()) {
      const value = evidence.sectionValue(section, field)
      await expect(value).toHaveText(/^\d{1,2} [A-Za-z]{3,4} \d{4}$/)
      const shown = new Date(Date.parse(`${await value.innerText()} UTC`))
      expect(shown.toISOString().slice(0, 10), `${section}: ${field}`).toBe(
        await consignments.resolve(date)
      )
    }
  }
)

// Seeded arrival dates are relative to the server's day, recorded from the consignment response
Then(
  'the certificate dates, in days from the response date, are:',
  async ({ page, entered }, dataTable) => {
    const evidence = new EvidencePage(page)
    for (const { section, field, days } of dataTable.hashes()) {
      const value = evidence.sectionValue(section, field)
      await expect(value).toHaveText(/^\d{1,2} [A-Za-z]{3,4} \d{4}$/)
      const shown = new Date(Date.parse(`${await value.innerText()} UTC`))
      expect(shown.toISOString(), `${section}: ${field}`).toBe(
        new Date(
          entered.consignmentResponseDay + Number(days) * DAY_MS
        ).toISOString()
      )
    }
  }
)

// The check is that the new tab requests this certificate's document and receives it inline as a PDF
Then(
  'the original document of catch certificate {string} for consignment {string} opens in a new tab',
  async (
    { page, tabs, entered, consignments },
    certificate,
    consignmentReference
  ) => {
    const id = await consignments.resolve(certificate)
    const reference = await consignments.resolve(consignmentReference)
    const response = entered.originalDocumentResponse
    expect(response.frame()).toBe(tabs.originalDocument.mainFrame())
    expect(new URL(response.url()).pathname).toBe(
      EvidencePage.originalDocumentPath(reference, id)
    )
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('application/pdf')
    // The backend names the file after the upload when it has a name
    expect(response.headers()['content-disposition']).toMatch(/^inline(;|$)/)
    // Chromium's PDF viewer replaces the tab's document, so the bytes are read with the same session
    const served = await page.request.get(response.url())
    expect((await served.body()).subarray(0, 5).toString()).toBe('%PDF-')
    await expect(page).toHaveURL(
      (url) => url.pathname === EvidencePage.catchCertificatePath(reference, id)
    )
  }
)

Then(
  'I am returned to the consignment details page of {string}',
  async ({ page, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    await expect(page).toHaveURL(
      (url) => url.pathname === ConsignmentPage.path(reference)
    )
    await expect(new ConsignmentPage(page).pageHeading()).toHaveText(
      `Consignment ${reference}`
    )
  }
)

// links are "<direction>: <certificate>" pairs, or "none"
Then(
  'the evidence document links of consignment {string} are {string}',
  async ({ page, consignments }, consignmentReference, linkList) => {
    const reference = await consignments.resolve(consignmentReference)
    const links = await consignments.resolve(linkList)
    const evidence = new EvidencePage(page)
    const expected =
      links === 'none' ? [] : links.split(', ').map((link) => link.split(': '))
    await expect(evidence.paginationTitles()).toHaveText(
      expected.map(([direction]) => direction)
    )
    await expect(evidence.paginationLabels()).toHaveText(
      expected.map(([, id]) => `Catch certificate: ${id}`)
    )
    for (const [index, [, id]] of expected.entries()) {
      await expect(evidence.paginationLinks().nth(index)).toHaveAttribute(
        'href',
        EvidencePage.catchCertificatePath(reference, id)
      )
    }
  }
)

Then('the evidence summary has no form controls', async ({ page }) => {
  const evidence = new EvidencePage(page)
  await expect(evidence.summaryValue('Document reference')).toBeVisible()
  await expect(evidence.formControls()).toHaveCount(0)
})
