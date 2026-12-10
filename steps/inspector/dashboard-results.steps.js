import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'

const { Given, When, Then } = createBdd(test)

const DAY_MS = 86_400_000

function dateKey(value) {
  const dateText = value.match(/\b\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\b/)?.[0]
  expect(dateText, `Expected an arrival date in "${value}"`).toBeDefined()

  const timestamp = Date.parse(`${dateText} UTC`)
  expect(Number.isNaN(timestamp), `Could not parse "${dateText}"`).toBe(false)
  return new Date(timestamp).toISOString().slice(0, 10)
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

  const dates = groups.map(({ date }) => date)
  expect(dates.length).toBeGreaterThanOrEqual(2)
  expect(new Set(dates).size).toBe(dates.length)
  expectOrder(dates, direction)
  expect(
    groups.some(({ times }) => new Set(times).size >= 2),
    'At least one arrival date must have distinct times to verify their order'
  ).toBe(true)
  for (const { times } of groups) {
    expectOrder(times, direction, (first, second) => first - second)
  }
}

Given(
  'I record the first result batch in the {string} tab',
  async ({ page, entered }, tabName) => {
    const dashboard = new DashboardPage(page)
    const references = await dashboard
      .notificationReferences(tabName)
      .allTextContents()
    const status = (await dashboard.resultStatus(tabName).innerText()).trim()
    const match = status.match(/Showing\s+(\d+)\s+of\s+(\d+)\s+results?/)

    expect(
      match,
      `Expected a paginated result status, received "${status}"`
    ).not.toBeNull()
    expect(Number(match[1])).toBe(references.length)
    expect(Number(match[2])).toBeGreaterThan(references.length)
    await expect(dashboard.showMoreNotifications(tabName)).toBeVisible()
    entered.totalResults = Number(match[2])
    entered.firstBatchReferences = references.map((reference) =>
      reference.trim()
    )
  }
)

When('I load the next batch in the {string} tab', async ({ page }, tabName) => {
  await new DashboardPage(page).showMoreNotifications(tabName).click()
})

Then(
  'the next result batch in the {string} tab is appended without duplicates',
  async ({ page, entered }, tabName) => {
    const dashboard = new DashboardPage(page)
    const references = (
      await dashboard.notificationReferences(tabName).allTextContents()
    ).map((reference) => reference.trim())

    expect(references.length).toBeGreaterThan(
      entered.firstBatchReferences.length
    )
    expect(references.slice(0, entered.firstBatchReferences.length)).toEqual(
      entered.firstBatchReferences
    )
    expect(new Set(references).size).toBe(references.length)
    expect(references.length).toBeLessThan(entered.totalResults)
    expectOrder(references, 'Descending')
    await expect(dashboard.resultStatus(tabName)).toHaveText(
      `Showing ${references.length} of ${entered.totalResults} results`
    )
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
  async ({ page }, text, tabName) => {
    await new DashboardPage(page).searchbox(tabName).fill(text)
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
    const dashboard = new DashboardPage(page)
    await expect(dashboard.resultStatus('Active')).toHaveText(
      entered.resultMessage
    )
    await expect(dashboard.notificationReferences('Active')).toHaveText(
      entered.notificationReferences
    )
  }
)

Then(
  'the {string} references in order are:',
  async ({ page }, tabName, dataTable) => {
    await expect(
      new DashboardPage(page).notificationReferences(tabName)
    ).toHaveText(dataTable.rows().map(([reference]) => reference))
  }
)

Then(
  'notification {string} shows an arrival date and the time {string}',
  async ({ page }, reference, time) => {
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    const arrival = dashboard.detailIn(notification, 'Arrival')
    await expect(arrival).toBeVisible()
    const [date, shownTime] = (await arrival.innerText()).split(' - ')
    dateKey(date)
    expect(shownTime).toBe(time)
  }
)

Then(
  'notification {string} shows these summary details:',
  async ({ page }, reference, dataTable) => {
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
  async ({ page }, reference, tabName) => {
    const dashboard = new DashboardPage(page)
    await dashboard
      .referenceIn(dashboard.notification(tabName, reference))
      .click()
  }
)

Then('notification {string} is open', async ({ page }, reference) => {
  await expect(
    page.getByRole('heading', {
      name: `Consignment ${reference}`,
      exact: true
    })
  ).toBeVisible()
})

Then(
  'notification {string} shows these goods summary values:',
  async ({ page }, reference, dataTable) => {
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
  async ({ page }, reference, dataTable) => {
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
  async ({ page }, reference) => {
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await dashboard.goodsToggle(notification).click()
  }
)

Then(
  'the goods lines for notification {string} are:',
  async ({ page }, reference, dataTable) => {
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
  async ({ page }, reference) => {
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    await dashboard.goodsToggle(notification).click()
    await expect(dashboard.goodsToggle(notification)).toHaveText('Show more')
    await expect(dashboard.visibleGoodsLines(notification)).toHaveCount(2)
  }
)

Then(
  'notification {string} lists these document counts:',
  async ({ page }, reference, dataTable) => {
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
  async ({ page }, reference, dataTable) => {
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
  async ({ page, entered }, reference) => {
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

Then(
  'notification {string} arrives {int} days from the response date and shows {string}',
  async ({ page, entered }, reference, days, timing) => {
    const dashboard = new DashboardPage(page)
    const notification = dashboard.notification('Active', reference)
    const arrival = dashboard.detailIn(notification, 'Arrival')
    await expect(arrival).toBeVisible()
    expect(dateKey(await arrival.innerText())).toBe(
      new Date(entered.dashboardResponseDay + days * DAY_MS)
        .toISOString()
        .slice(0, 10)
    )
    const timingTag = notification
      .locator('.inspection-dashboard__tag-list')
      .getByText(timing, { exact: true })

    await expect(timingTag).toBeVisible()
  }
)
