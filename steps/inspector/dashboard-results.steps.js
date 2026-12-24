import { setTimeout } from 'node:timers/promises'
import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { arrivalTimingLabel } from '../../utils/dates.js'

const { Given, When, Then } = createBdd(test)

const DAY_MS = 86_400_000

async function expectActiveResultsUnchanged(dashboard, entered) {
  await expect(dashboard.resultStatus('Active')).toHaveText(
    entered.resultMessage
  )
  await expect(dashboard.notificationReferences('Active')).toHaveText(
    entered.notificationReferences
  )
}

function dateKey(value) {
  const dateText = value.match(/\b\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\b/)?.[0]
  expect(dateText, `Expected an arrival date in "${value}"`).toBeDefined()

  const timestamp = Date.parse(`${dateText} UTC`)
  expect(Number.isNaN(timestamp), `Could not parse "${dateText}"`).toBe(false)
  return new Date(timestamp).toISOString().slice(0, 10)
}

async function notificationArrivalDate(dashboard, tab, reference) {
  const arrival = dashboard.detailIn(
    dashboard.notification(tab, reference),
    'Arrival'
  )
  await expect(arrival).toBeVisible()
  return dateKey(await arrival.innerText())
}

function arrivalMinutes(value) {
  const match = value.match(/\b(\d{1,2}):([0-5]\d)\s*(am|pm)\b/i)
  expect(match, `Expected an arrival time in "${value}"`).not.toBeNull()
  const [, hours, minutes, period] = match
  return (
    (Number(hours) % 12) * 60 +
    Number(minutes) +
    (period.toLowerCase() === 'pm' ? 12 * 60 : 0)
  )
}

function expectOrder(values, direction, compare) {
  const expected = [...values].sort(compare)
  if (direction === 'Descending') {
    expected.reverse()
  }
  expect(values).toEqual(expected)
}

async function expectArrivalGroups(dashboard, tabName, direction) {
  const rows = await dashboard.groupedRows(tabName).all()
  const groups = []

  for (const row of rows) {
    const className = await row.getAttribute('class')
    if (className.includes('inspection-dashboard__group-heading')) {
      groups.push({ date: dateKey(await row.innerText()), times: [] })
      continue
    }

    const group = groups.at(-1)
    expect(group, 'Each result must have an arrival-date heading').toBeDefined()
    const arrival = dashboard.detailIn(row, 'Arrival')
    await expect(arrival).toBeVisible()
    const arrivalText = await arrival.innerText()
    expect(dateKey(arrivalText)).toBe(group.date)
    if (arrivalText.includes(' - ')) {
      group.times.push(arrivalMinutes(arrivalText))
    }
  }

  // Results are live notifications, so how many dates and times show varies;
  // whatever is shown must be in order
  const dates = groups.map(({ date }) => date)
  expect(dates.length).toBeGreaterThanOrEqual(1)
  expect(new Set(dates).size).toBe(dates.length)
  expectOrder(dates, direction)
  for (const { times } of groups) {
    expectOrder(times, direction, (first, second) => first - second)
  }
}

When('I load the next batch in the {string} tab', async ({ page }, tabName) => {
  await new DashboardPage(page).showMoreNotifications(tabName).click()
})

Then(
  'the {string} results appear in these batches by reference suffix:',
  async ({ page }, tabName, dataTable) => {
    const dashboard = new DashboardPage(page)
    const references = dashboard.notificationReferences(tabName)
    const status = dashboard.resultStatus(tabName)
    const showMore = dashboard.showMoreNotifications(tabName)
    const batches = dataTable
      .rows()
      .map(([suffixes]) =>
        suffixes.split(/\s+/).map((suffix) => `GB-IUU-2026-${suffix}`)
      )
    const total = batches.flat().length
    const expectedReferences = []

    for (const batch of batches) {
      expectedReferences.push(...batch)
      const displayed = expectedReferences.length
      const hasMore = displayed < total

      await expect(references, `First ${displayed} references`).toHaveText(
        expectedReferences
      )
      await expect(status).toHaveText(
        `Showing ${hasMore ? `${displayed} of ${total}` : total} results`
      )

      if (hasMore) {
        await expect(showMore).toBeVisible()
        await showMore.click()
      } else {
        await expect(showMore).toBeHidden()
      }
    }
  }
)

Then(
  'the {string} results are grouped by arrival date in {string} order',
  async ({ page }, tabName, direction) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.tabPanel(tabName).getByLabel('Sort by')).toHaveValue(
      'estimated-arrival'
    )
    await expect(
      dashboard.tabPanel(tabName).getByLabel('Sort direction')
    ).toHaveValue(direction === 'Ascending' ? 'asc' : 'desc')
    await expectArrivalGroups(dashboard, tabName, direction)
  }
)

Then(
  'the {string} results have no group headings',
  async ({ page }, tabName) => {
    await expect(new DashboardPage(page).groupHeadings(tabName)).toHaveCount(0)
  }
)

Then(
  'notification references are in descending order in the {string} results',
  async ({ page }, tabName) => {
    const references = (
      await new DashboardPage(page)
        .notificationReferences(tabName)
        .allTextContents()
    ).map((reference) => reference.trim())

    expect(new Set(references).size).toBeGreaterThanOrEqual(2)
    expectOrder(references, 'Descending')
  }
)

When(
  'I enter {string} in the {string} search box without applying it',
  async ({ page, consignments }, text, tabName) => {
    await new DashboardPage(page)
      .searchbox(tabName)
      .fill(await consignments.resolve(text))
  }
)

When(
  'I select {string} in {string} order in the {string} tab without applying it',
  async ({ page }, sortBy, direction, tabName) => {
    await new DashboardPage(page).selectSort(tabName, sortBy, direction)
  }
)

Then(
  'the Active result message and visible notification references are unchanged',
  async ({ page, entered }) => {
    await expectActiveResultsUnchanged(new DashboardPage(page), entered)
  }
)

Given(
  'I monitor the Active results before Apply',
  async ({ page, entered }) => {
    entered.resultsMonitor = await new DashboardPage(page).monitorResults(
      'Active'
    )
  }
)

Then(
  'the Active results stay unchanged for {int} second(s) before Apply',
  async ({ entered }, seconds) => {
    // Browser timers do not run in the no-JavaScript scenario.
    await setTimeout(seconds * 1000)
    const change = await entered.resultsMonitor.evaluate(({ stop }) => stop())
    await entered.resultsMonitor.dispose()
    expect(change, 'The displayed results changed before Apply').toBeNull()
  }
)

Then(
  'the {string} references in order are:',
  async ({ page, consignments }, tabName, dataTable) => {
    await expect(
      new DashboardPage(page).notificationReferences(tabName)
    ).toHaveText(
      await Promise.all(
        dataTable.rows().map(([reference]) => consignments.resolve(reference))
      )
    )
  }
)

Then(
  'notification {string} shows an arrival date and the time {string}',
  async ({ page, consignments }, consignmentReference, time) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    const arrival = dashboard.detailIn(notification, 'Arrival')
    await expect(arrival).toBeVisible()
    const [date, shownTime] = (await arrival.innerText()).split(' - ')
    dateKey(date)
    expect(shownTime).toBe(time)
  }
)

When(
  'I restrict the {string} arrival range to the date of {string}',
  async ({ page, entered, consignments }, tab, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const date = await notificationArrivalDate(dashboard, tab, reference)
    await dashboard.enterArrivalDateRange(tab, date, date)
    entered.arrivalFilterDate = date
  }
)

Then(
  'these {string} notifications arrive on these days relative to {string}:',
  async ({ page }, tab, reference, table) => {
    const dashboard = new DashboardPage(page)
    const anchor = Date.parse(
      await notificationArrivalDate(dashboard, tab, reference)
    )
    for (const { reference: candidate, days } of table.hashes()) {
      const actual = await notificationArrivalDate(dashboard, tab, candidate)
      const expected = new Date(anchor + Number(days) * DAY_MS)
        .toISOString()
        .slice(0, 10)
      expect(actual, `Expected arrival date for ${candidate}`).toBe(expected)
    }
  }
)

When(
  'I set the {string} arrival range from notification {string} to notification {string}',
  async ({ page }, tab, fromReference, toReference) => {
    const dashboard = new DashboardPage(page)
    const [from, to] = await Promise.all([
      notificationArrivalDate(dashboard, tab, fromReference),
      notificationArrivalDate(dashboard, tab, toReference)
    ])
    await dashboard.enterArrivalDateRange(tab, from, to)
  }
)

Then(
  'notification {string} shows these summary details:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await expect(dashboard.referenceIn(notification)).toHaveText(reference)

    for (const { field, value } of dataTable.hashes()) {
      await expect(dashboard.detailIn(notification, field)).toHaveText(value)
    }
  }
)

When(
  'I open notification {string} from the {string} results',
  async ({ page, consignments }, consignmentReference, tabName) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    await dashboard
      .referenceIn(dashboard.notification(tabName, reference))
      .click()
  }
)

Then(
  'notification {string} is open',
  async ({ page, consignments }, reference) => {
    await expect(
      page.getByRole('heading', {
        name: `Consignment ${await consignments.resolve(reference)}`,
        exact: true
      })
    ).toBeVisible()
  }
)

Then(
  'notification {string} shows these goods summary values:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const values = dataTable.rows().map(([value]) => value)
    await expect(
      dashboard
        .goodsSummary(dashboard.notification('Active', reference))
        .locator('p')
    ).toHaveText(values)
  }
)

Then(
  'notification {string} shows these default goods lines:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    const expectedLines = dataTable.hashes()
    const lines = dashboard.visibleGoodsLines(notification)
    await expect(lines).toHaveCount(expectedLines.length)
    await expect(lines).toHaveText(
      expectedLines.map(({ code, species, weight }) =>
        [code, species, weight].filter(Boolean).join(' ')
      )
    )
    await expect(dashboard.goodsToggle(notification)).toHaveText('Show more')
  }
)

When(
  'I expand the goods lines for notification {string}',
  async ({ page, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await dashboard.goodsToggle(notification).click()
  }
)

Then(
  'the goods lines for notification {string} are:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await expect(
      notification.locator('.inspection-dashboard__goods-table thead th')
    ).toHaveText(['Code', 'Species', 'Weight'])

    const actualLines = await dashboard
      .visibleGoodsLines(notification)
      .evaluateAll((rows) =>
        rows.map((row) => ({
          code:
            row.querySelector('th[scope="rowgroup"]')?.innerText.trim() ?? '',
          species: row
            .querySelector(
              '.govuk-table__cell:not(.govuk-table__cell--numeric)'
            )
            ?.innerText.trim(),
          weight: row
            .querySelector('.govuk-table__cell--numeric')
            ?.innerText.trim()
        }))
      )

    expect(actualLines).toEqual(dataTable.hashes())
    await expect(dashboard.goodsToggle(notification)).toHaveText('Show less')
  }
)

Then(
  'the goods lines for notification {string} can be collapsed',
  async ({ page, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await dashboard.goodsToggle(notification).click()
    await expect(dashboard.goodsToggle(notification)).toHaveText('Show more')
    await expect(dashboard.visibleGoodsLines(notification)).toHaveCount(2)
  }
)

Then(
  'notification {string} lists these document counts:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const documents = dashboard.detailIn(
      dashboard.notification('Active', reference),
      'Documents provided'
    )

    for (const [documentCount] of dataTable.rows()) {
      await expect(documents).toContainText(documentCount)
    }
  }
)

Then(
  'notification {string} has these review tags:',
  async ({ page, consignments }, consignmentReference, dataTable) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const tags = dashboard.reviewTags(
      dashboard.notification('Active', reference)
    )

    const expectedTags = dataTable.rows().map(([tag]) => tag)
    const actualTags = (await tags.allTextContents()).map((tag) => tag.trim())
    expect(actualTags).toHaveLength(expectedTags.length)
    for (const tag of expectedTags) expect(actualTags).toContain(tag)
  }
)

When(
  'I search for {string} and record the dashboard response date',
  async ({ page, entered, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    const [response] = await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url())
        return (
          response.request().isNavigationRequest() &&
          url.pathname === DashboardPage.path &&
          url.searchParams.get('search') === reference
        )
      }),
      dashboard.search('Active', reference)
    ])
    expect(response.ok()).toBe(true)
    const responseDate = await response.headerValue('date')
    const today = new Date(responseDate ?? '')
    expect(Number.isNaN(today.getTime()), 'Expected a server Date header').toBe(
      false
    )
    entered.dashboardResponseDay = today.setUTCHours(0, 0, 0, 0)
  }
)

// The days left fall as the run crosses midnight, so they are counted from the recorded response
Then(
  'notification {string} arrives on {string} and its timing counts the days to it from the response date',
  async ({ page, entered, consignments }, consignmentReference, date) => {
    const reference = await consignments.resolve(consignmentReference)
    const arrival = await consignments.resolve(date)
    await expectDashboardArrival(
      new DashboardPage(page),
      reference,
      arrival,
      arrivalTimingLabel(arrival, entered.dashboardResponseDay)
    )
  }
)

Then(
  'notification {string} arrives {int} days from the response date and shows {string}',
  async (
    { page, entered, consignments },
    consignmentReference,
    days,
    timing
  ) => {
    const reference = await consignments.resolve(consignmentReference)
    await expectDashboardArrival(
      new DashboardPage(page),
      reference,
      new Date(entered.dashboardResponseDay + days * DAY_MS)
        .toISOString()
        .slice(0, 10),
      timing
    )
  }
)

async function expectDashboardArrival(dashboard, reference, date, timing) {
  const notification = dashboard.notification('Active', reference)
  const arrival = dashboard.detailIn(notification, 'Arrival')
  await expect(arrival).toBeVisible()
  expect(dateKey(await arrival.innerText())).toBe(date)
  const timingTag = notification
    .locator('.inspection-dashboard__tag-list')
    .getByText(timing, { exact: true })

  await expect(timingTag).toBeVisible()
}
