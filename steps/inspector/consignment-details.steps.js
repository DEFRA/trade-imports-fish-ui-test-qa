import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ConsignmentPage } from '#pages/inspector/consignment-page.js'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { EvidencePage } from '#pages/inspector/evidence-page.js'
import { NotificationHistoryPage } from '#pages/inspector/notification-history-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { When, Then } = createBdd(test)

const DAY_MS = 86_400_000

const listFrom = (dataTable) => dataTable.raw().map(([value]) => value)

function consignmentPagePath(pageName, reference) {
  if (pageName === 'consignment details') {
    return ConsignmentPage.path(reference)
  }
  if (pageName === 'notification history') {
    return NotificationHistoryPage.path(reference)
  }
  const document = pageName.match(
    /^original document of catch certificate (.+)$/
  )?.[1]
  if (document) {
    return EvidencePage.originalDocumentPath(reference, document)
  }
  const certificate = pageName.match(/^catch certificate (.+)$/)?.[1]
  expect(certificate, `Unknown consignment page "${pageName}"`).toBeDefined()
  return EvidencePage.catchCertificatePath(reference, certificate)
}

// Seeded arrival dates are relative to the server's day, so compare against the response Date header
async function recordResponseDay(response, entered) {
  expect(response.ok()).toBe(true)
  const responseDate = new Date((await response.headerValue('date')) ?? '')
  expect(
    Number.isNaN(responseDate.getTime()),
    'Expected a server Date header'
  ).toBe(false)
  entered.consignmentResponseDay = responseDate.setUTCHours(0, 0, 0, 0)
}

async function expectArrival(page, entered, days, time, port) {
  const consignment = new ConsignmentPage(page)
  const arrival = consignment.summaryValue('Estimated arrival')
  const date = new Date(entered.consignmentResponseDay + days * DAY_MS)
  await expect(arrival).toHaveText(
    time
      ? /^\d{1,2} [A-Za-z]{3,4} \d{4}, \S+$/
      : /^\d{1,2} [A-Za-z]{3,4} \d{4}$/
  )
  const [shownDate, shownTime] = (await arrival.innerText()).split(', ')
  expect(new Date(Date.parse(`${shownDate} UTC`)).toISOString()).toBe(
    date.toISOString()
  )
  expect(shownTime).toBe(time)
  await expect(consignment.summaryDetail('Estimated arrival')).toHaveText(port)
}

When(
  'I open notification {string} from the {string} results and record the response date',
  async ({ page, entered }, reference, tabName) => {
    const dashboard = new DashboardPage(page)
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().isNavigationRequest() &&
          new URL(response.url()).pathname === ConsignmentPage.path(reference)
      ),
      dashboard.referenceIn(dashboard.notification(tabName, reference)).click()
    ])
    await recordResponseDay(response, entered)
  }
)

When(
  'I open consignment {string} and record the response date',
  async ({ page, entered }, reference) => {
    const response = await page.goto(ConsignmentPage.path(reference))
    await recordResponseDay(response, entered)
    await expect(new ConsignmentPage(page).pageHeading()).toHaveText(
      `Consignment ${reference}`
    )
  }
)

When(
  'I select {string} in the Recent changes section',
  async ({ page }, linkText) => {
    await new ConsignmentPage(page)
      .recentChanges()
      .getByRole('link', { name: linkText, exact: true })
      .click()
  }
)

When(
  'I select catch certificate {string} in the Evidence section',
  async ({ page }, id) => {
    await new ConsignmentPage(page).catchCertificateLink(id).click()
  }
)

When(
  'I request the {} page of consignment {string} directly',
  async ({ page, entered }, pageName, reference) => {
    entered.directResponse = await page.request.get(
      consignmentPagePath(pageName, reference),
      { maxRedirects: 0 }
    )
  }
)

When(
  'I open the {} page of consignment {string}',
  async ({ page, entered }, pageName, reference) => {
    entered.directResponse = await page.goto(
      consignmentPagePath(pageName, reference)
    )
  }
)

Then('the consignment status is {string}', async ({ page }, status) => {
  await expect(new ConsignmentPage(page).statusTag()).toHaveText(status)
})

Then('the consignment arrival timing is {string}', async ({ page }, timing) => {
  await expect(new ConsignmentPage(page).arrivalTimingTag()).toHaveText(timing)
})

Then('the consignment risk tags are:', async ({ page }, dataTable) => {
  await expect(new ConsignmentPage(page).riskTags()).toHaveText(
    listFrom(dataTable)
  )
})

Then(
  'the consignment arrives {int} days from the response date at {string} at port {string}',
  async ({ page, entered }, days, time, port) => {
    await expectArrival(page, entered, days, time, port)
  }
)

Then(
  'the consignment arrives {int} days from the response date with no arrival time at port {string}',
  async ({ page, entered }, days, port) => {
    await expectArrival(page, entered, days, undefined, port)
  }
)

Then('the consignment summary cards are:', async ({ page }, dataTable) => {
  await expect(new ConsignmentPage(page).summaryLabels()).toHaveText(
    listFrom(dataTable)
  )
})

Then('the consignment summary shows:', async ({ page }, dataTable) => {
  const consignment = new ConsignmentPage(page)
  for (const { summary, value, detail } of dataTable.hashes()) {
    await expect(consignment.summaryValue(summary)).toHaveText(value)
    await expect(consignment.summaryDetail(summary)).toHaveText(
      detail ? [detail] : []
    )
  }
})

Then(
  'the consignment details page has these sections:',
  async ({ page }, dataTable) => {
    const consignment = new ConsignmentPage(page)
    for (const section of listFrom(dataTable)) {
      await expect(consignment.sectionHeading(section)).toBeVisible()
    }
  }
)

Then(
  'the Recent changes section has the {string} link',
  async ({ page }, linkText) => {
    await expect(
      new ConsignmentPage(page)
        .recentChanges()
        .getByRole('link', { name: linkText, exact: true })
    ).toBeVisible()
  }
)

Then('the documents insights are:', async ({ page }, dataTable) => {
  const consignment = new ConsignmentPage(page)
  const expected = dataTable.rows()
  const rows = consignment.documentInsightRows()
  await expect(rows).toHaveCount(expected.length)
  for (const [index, cells] of expected.entries()) {
    await expect(consignment.documentInsightCells(rows.nth(index))).toHaveText(
      cells
    )
  }
})

Then(
  'the documents insights warning says {string}',
  async ({ page }, warning) => {
    await expect(
      new ConsignmentPage(page).documentInsightsWarning()
    ).toHaveText(`Warning: ${warning}`)
  }
)

Then('the potential risk flags are:', async ({ page }, dataTable) => {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.riskFlagsPanel()).toBeVisible()
  await expect(consignment.riskFlags()).toHaveText(listFrom(dataTable))
})

Then(
  'no documents insights warning or potential risk flags are shown',
  async ({ page }) => {
    const consignment = new ConsignmentPage(page)
    await expect(consignment.documentInsights()).toBeVisible()
    await expect(consignment.documentInsightsWarning()).toHaveCount(0)
    await expect(consignment.riskFlagsPanel()).toHaveCount(0)
    await expect(consignment.riskFlags()).toHaveCount(0)
  }
)

Then(
  'the commodity weight comparison summary is {string} with total declared weight {string}',
  async ({ page }, summary, totalWeight) => {
    await expect(
      new ConsignmentPage(page).weightComparisonSummary()
    ).toHaveText([summary, `Total declared weight: ${totalWeight}`])
  }
)

Then(
  'the commodity weight comparison rows are:',
  async ({ page }, dataTable) => {
    const consignment = new ConsignmentPage(page)
    const [columns, ...rows] = dataTable.raw()
    await expect(consignment.weightComparisonColumns()).toHaveText(columns)
    expect(await consignment.weightComparisonRows()).toEqual(rows)
  }
)

Then(
  'the Evidence section lists {string} of consignment {string} as the links {string}',
  async ({ page }, evidenceType, reference, linkList) => {
    const certificates = linkList.split(', ')
    const links = new ConsignmentPage(page).evidenceLinks(evidenceType)
    await expect(links).toHaveText(certificates)
    for (const [index, id] of certificates.entries()) {
      await expect(links.nth(index)).toHaveAttribute(
        'href',
        EvidencePage.catchCertificatePath(reference, id)
      )
    }
  }
)

Then(
  'the notification history of consignment {string} is displayed',
  async ({ page }, reference) => {
    const history = new NotificationHistoryPage(page)
    await expect(page).toHaveURL(
      (url) => url.pathname === NotificationHistoryPage.path(reference)
    )
    await expect(history.pageHeading()).toHaveText('Notification history')
    await expect(history.caption()).toHaveText(reference)
  }
)

Then(
  'the evidence summary of catch certificate {string} for consignment {string} is displayed',
  async ({ page }, id, reference) => {
    const evidence = new EvidencePage(page)
    await expect(page).toHaveURL(
      (url) => url.pathname === EvidencePage.catchCertificatePath(reference, id)
    )
    await expect(evidence.caption()).toHaveText('Catch certificate')
    await expect(evidence.pageHeading()).toHaveText(id)
    await expect(evidence.summaryValue('Document reference')).toHaveText(id)
    await expect(evidence.summaryValue('Consignment reference')).toHaveText(
      reference
    )
  }
)

Then('the response redirects to sign-in', async ({ entered }) => {
  const response = entered.directResponse
  expect(response.status()).toBe(302)
  expect(new URL(response.headers().location, response.url()).pathname).toBe(
    SignInPage.path
  )
})

Then(
  'the response is forbidden and shows no consignment details',
  async ({ entered }) => {
    const response = entered.directResponse
    expect(response.status()).toBe(403)
    expect(await response.text()).not.toMatch(
      /inspection-overview__|Consignment GB-IUU-\d{4}-\d+/
    )
  }
)

Then(
  'the page is not found and shows no consignment details',
  async ({ page, entered }) => {
    const consignment = new ConsignmentPage(page)
    const evidence = new EvidencePage(page)
    expect(entered.directResponse.status()).toBe(404)
    await expect(page.getByRole('main')).toContainText('Page not found')
    await expect(consignment.pageHeading()).not.toHaveText(/^Consignment /)
    await expect(consignment.summaryLabels()).toHaveCount(0)
    await expect(consignment.evidenceSection()).toHaveCount(0)
    await expect(evidence.summaryValue('Consignment reference')).toHaveCount(0)
  }
)
