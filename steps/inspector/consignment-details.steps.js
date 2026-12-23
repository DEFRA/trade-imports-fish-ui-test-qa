import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ConsignmentPage } from '#pages/inspector/consignment-page.js'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { EvidencePage } from '#pages/inspector/evidence-page.js'
import { NotificationHistoryPage } from '#pages/inspector/notification-history-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'
import { arrivalTimingLabel } from '../../utils/dates.js'

const { When, Then } = createBdd(test)

const DAY_MS = 86_400_000

// Markup or a heading that only a consignment's own pages show
const CONSIGNMENT_DETAILS =
  /inspection-overview__|Consignment (GB-IUU-\d{4}-\d+|GBN-FIS-\d{2}-[A-Z0-9]{5})/

async function expectNoConsignmentDetails(page) {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.pageHeading()).not.toHaveText(/^Consignment /)
  await expect(consignment.summaryLabels()).toHaveCount(0)
  await expect(consignment.documentInsights()).toHaveCount(0)
  await expect(
    new EvidencePage(page).summaryValue('Consignment reference')
  ).toHaveCount(0)
}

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

// Arrival dates are relative to the day the notification was submitted, so compare against the response Date header
async function recordResponseDay(response, entered) {
  expect(response.ok()).toBe(true)
  const responseDate = new Date((await response.headerValue('date')) ?? '')
  expect(
    Number.isNaN(responseDate.getTime()),
    'Expected a server Date header'
  ).toBe(false)
  entered.consignmentResponseDay = responseDate.setUTCHours(0, 0, 0, 0)
}

async function expectArrival(page, expectedDate, time, port) {
  const consignment = new ConsignmentPage(page)
  const arrival = consignment.summaryValue('Estimated arrival')
  await expect(arrival).toHaveText(
    time
      ? /^\d{1,2} [A-Za-z]{3,4} \d{4}, \d{1,2}:\d{2} ?[ap]m$/
      : /^\d{1,2} [A-Za-z]{3,4} \d{4}$/
  )
  const [shownDate, shownTime] = (await arrival.innerText()).split(', ')
  expect(
    new Date(Date.parse(`${shownDate} UTC`)).toISOString().slice(0, 10)
  ).toBe(expectedDate)
  expect(shownTime).toBe(time)
  await expect(consignment.summaryDetail('Estimated arrival')).toHaveText(port)
}

const daysFromResponse = (entered, days) =>
  new Date(entered.consignmentResponseDay + days * DAY_MS)
    .toISOString()
    .slice(0, 10)

When(
  'I open notification {string} from the {string} results and record the response date',
  async ({ page, entered, consignments }, consignmentReference, tabName) => {
    const reference = await consignments.resolve(consignmentReference)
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
  async ({ page, entered, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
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
  'I select catch certificate {string} in the Documents insights',
  async ({ page, consignments }, certificate) => {
    await new ConsignmentPage(page)
      .catchCertificateLink(await consignments.resolve(certificate))
      .click()
  }
)

When(
  'I request the {} page of consignment {string} directly',
  async ({ page, entered, consignments }, pageName, reference) => {
    entered.directResponse = await page.request.get(
      consignmentPagePath(
        await consignments.resolve(pageName),
        await consignments.resolve(reference)
      ),
      { maxRedirects: 0 }
    )
  }
)

When(
  'I open the {} page of consignment {string}',
  async ({ page, entered, consignments }, pageName, reference) => {
    entered.directResponse = await page.goto(
      consignmentPagePath(
        await consignments.resolve(pageName),
        await consignments.resolve(reference)
      )
    )
  }
)

Then('the consignment status is {string}', async ({ page }, status) => {
  await expect(new ConsignmentPage(page).statusTag()).toHaveText(status)
})

Then('the consignment arrival timing is {string}', async ({ page }, timing) => {
  await expect(new ConsignmentPage(page).arrivalTimingTag()).toHaveText(timing)
})

// The days left fall as the run crosses midnight, so they are counted from the recorded response
Then(
  'the consignment arrival timing counts the days from the response date to {string}',
  async ({ page, entered, consignments }, date) => {
    await expect(new ConsignmentPage(page).arrivalTimingTag()).toHaveText(
      arrivalTimingLabel(
        await consignments.resolve(date),
        entered.consignmentResponseDay
      )
    )
  }
)

Then('the consignment risk tags are:', async ({ page }, dataTable) => {
  await expect(new ConsignmentPage(page).riskTags()).toHaveText(
    listFrom(dataTable)
  )
})

Then(
  'the consignment arrives on {string} at {string} at port {string}',
  async ({ page, consignments }, date, time, port) => {
    await expectArrival(page, await consignments.resolve(date), time, port)
  }
)

Then(
  'the consignment arrives {int} days from the response date at {string} at port {string}',
  async ({ page, entered }, days, time, port) => {
    await expectArrival(page, daysFromResponse(entered, days), time, port)
  }
)

Then(
  'the consignment arrives {int} days from the response date with no arrival time at port {string}',
  async ({ page, entered }, days, port) => {
    await expectArrival(page, daysFromResponse(entered, days), undefined, port)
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

Then(
  'the documents insights are:',
  async ({ page, consignments }, dataTable) => {
    const consignment = new ConsignmentPage(page)
    const expected = await Promise.all(
      dataTable
        .rows()
        .map((cells) => Promise.all(cells.map(consignments.resolve)))
    )
    const rows = consignment.documentInsightRows()
    await expect(rows).toHaveCount(expected.length)
    for (const [index, cells] of expected.entries()) {
      await expect(
        consignment.documentInsightCells(rows.nth(index))
      ).toHaveText(cells)
    }
  }
)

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
  'the Documents insights lists the catch certificates of consignment {string} as the links {string}',
  async ({ page, consignments }, consignmentReference, linkList) => {
    const reference = await consignments.resolve(consignmentReference)
    const certificates = (await consignments.resolve(linkList)).split(', ')
    const links = new ConsignmentPage(page).catchCertificateLinks()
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
  async ({ page, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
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
  async ({ page, consignments }, certificate, consignmentReference) => {
    const id = await consignments.resolve(certificate)
    const reference = await consignments.resolve(consignmentReference)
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
    expect(await response.text()).not.toMatch(CONSIGNMENT_DETAILS)
  }
)

Then(
  'the page is not found and shows no consignment details',
  async ({ page, entered }) => {
    expect(entered.directResponse.status()).toBe(404)
    await expect(page.getByRole('main')).toContainText('Page not found')
    await expectNoConsignmentDetails(page)
  }
)

// The backend refuses a consignment at another port with 403 rather than hiding it
Then(
  'the page is forbidden and shows no consignment details',
  async ({ page, entered }) => {
    expect(entered.directResponse.status()).toBe(403)
    await expect(page.getByRole('main')).toContainText('Forbidden')
    await expectNoConsignmentDetails(page)
  }
)
