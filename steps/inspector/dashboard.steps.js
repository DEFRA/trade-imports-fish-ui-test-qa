import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

// Markup or a reference that only the dashboard's results show
const NOTIFICATION_DATA =
  /inspection-dashboard__|GB-IUU-\d{4}-\d+|GBN-FIS-\d{2}-[A-Z0-9]{5}/

function criterionLabel(label, entered) {
  const bound = /^Arrival (from|to)$/.exec(label)?.[1]
  if (!bound) return label

  const date = entered.arrivalFilterDate
  expect(date, 'A notification arrival date must have been recorded').toMatch(
    /^\d{4}-\d{2}-\d{2}$/
  )
  return `Arrival ${bound}: ${date.split('-').reverse().join('/')}`
}

async function loadAllNotifications(dashboard, tabName, expectedCount) {
  const notifications = dashboard.notifications(tabName)
  await expect(notifications.first()).toBeVisible()
  const status = (await dashboard.resultStatus(tabName).innerText()).trim()
  const match = status.match(/Showing\s+(\d+)(?:\s+of\s+(\d+))?\s+results?/i)
  expect(match, `Expected a result count, received "${status}"`).not.toBeNull()
  expect(Number(match[2] ?? match[1])).toBe(expectedCount)
  const showMore = dashboard.showMoreNotifications(tabName)
  let displayedCount = await notifications.count()
  while (displayedCount < expectedCount) {
    await showMore.click()
    await expect
      .poll(() => notifications.count())
      .toBeGreaterThan(displayedCount)
    displayedCount = await notifications.count()
  }

  await expect(notifications).toHaveCount(expectedCount)
  await expect(showMore).toBeHidden()
  return notifications
}

async function expectAllNotificationsWithStatus(
  dashboard,
  tabName,
  expectedCount,
  status
) {
  const notifications = await loadAllNotifications(
    dashboard,
    tabName,
    expectedCount
  )
  for (const notification of await notifications.all()) {
    const tag = dashboard.notificationStatusTag(notification)
    await expect(tag).toBeVisible()
    await expect(tag).toHaveText(status)
  }
}

Given('I am on the inspector dashboard', async ({ page }) => {
  await new DashboardPage(page).open()
})

When('I select the {string} tab', async ({ page }, tabName) => {
  await new DashboardPage(page).selectTab(tabName)
})

When('I apply the {string} summary card', async ({ page }, label) => {
  await new DashboardPage(page).applySummaryCard(label)
})

Given(
  'I record the {string} summary card count',
  async ({ page, entered }, label) => {
    const count = new DashboardPage(page).summaryCardCount(label)
    await expect(count).toHaveText(/^[1-9]\d*$/)
    entered.summaryCardCount = Number(await count.innerText())
  }
)

Then('the {string} summary card is applied', async ({ page }, label) => {
  const removeFilter = new DashboardPage(page).removeSummaryCardFilter(label)
  await expect(removeFilter).toBeVisible()
  await expect(removeFilter).toHaveAttribute('aria-current', 'true')
})

Then(
  'the {string} summary card is no longer applied',
  async ({ page }, label) => {
    const card = new DashboardPage(page).summaryCard(label)
    await expect(
      card.getByRole('link', { name: /^Apply filter\b/ })
    ).toBeVisible()
  }
)

Then(
  'the result count matches the recorded summary card count',
  async ({ page, entered }) => {
    await expect(new DashboardPage(page).notificationTotal()).toHaveText(
      String(entered.summaryCardCount)
    )
  }
)

Then(
  'all matching notifications have the {string} status tag',
  async ({ page, entered }, status) => {
    await expectAllNotificationsWithStatus(
      new DashboardPage(page),
      'Active',
      entered.summaryCardCount,
      status
    )
  }
)

When(
  'I search the {string} tab for {string}',
  async ({ page, consignments }, tabName, text) => {
    await new DashboardPage(page).search(
      tabName,
      await consignments.resolve(text)
    )
  }
)

When(
  'I submit {string} search for {string}',
  async ({ page, consignments }, tab, text) => {
    await new DashboardPage(page).submitSearch(
      tab,
      await consignments.resolve(text)
    )
  }
)

Then(
  'the {string} tab shows no matching notifications',
  async ({ page }, tab) => {
    const dashboard = new DashboardPage(page)
    await expect(
      dashboard
        .tabPanel(tab)
        .getByText('No notifications match your search and filters.', {
          exact: true
        })
    ).toBeVisible()
    await expect(dashboard.notifications(tab)).toHaveCount(0)
  }
)

Then(
  'the {string} tab shows only notification {string}',
  async ({ page, consignments }, tab, reference) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.notificationReferences(tab)).toHaveText([
      await consignments.resolve(reference)
    ])
    await expect(dashboard.showMoreNotifications(tab)).toBeHidden()
  }
)

Then(
  'the {string} tab shows only these notifications:',
  async ({ page, consignments }, tab, table) => {
    const dashboard = new DashboardPage(page)
    const expected = (
      await Promise.all(table.raw().flat().map(consignments.resolve))
    ).sort()
    await expect
      .poll(async () =>
        (await dashboard.notificationReferences(tab).allTextContents())
          .map((reference) => reference.trim())
          .sort()
      )
      .toEqual(expected)
    await expect(dashboard.showMoreNotifications(tab)).toBeHidden()
  }
)

Then(
  'the {string} result status shows {string}',
  async ({ page }, tab, message) => {
    const status = new DashboardPage(page).resultStatus(tab)
    await expect(status).toBeVisible()
    await expect(status).toHaveAttribute('aria-live', 'polite')
    await expect(status).toHaveAttribute('aria-atomic', 'true')
    await expect(status).toHaveText(message)
  }
)

Given(
  'I record the Active result message and visible notification references',
  async ({ page, entered }) => {
    const dashboard = new DashboardPage(page)
    const status = dashboard.resultStatus('Active')
    const references = dashboard.notificationReferences('Active')
    await expect(references.first()).toBeVisible()
    await expect(status).toBeVisible()
    entered.resultMessage = (await status.innerText()).trim()
    entered.notificationReferences = await references.allTextContents()
  }
)

Then(
  'the original Active result message and notification references return',
  async ({ page, entered }) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.searchbox('Active')).toHaveValue('')
    await expect(dashboard.resultStatus('Active')).toHaveText(
      entered.resultMessage
    )
    await expect(dashboard.notificationReferences('Active')).toHaveText(
      entered.notificationReferences
    )
  }
)

Then(
  'the dashboard identifies me as {string} from {string}',
  async ({ page }, name, organisation) => {
    await expect(
      page.getByText(`Signed in as ${name}, ${organisation}`, { exact: true })
    ).toBeVisible()
  }
)

Then(
  'the {string} tab shows all {int} seeded results with reference prefixes {string}',
  async ({ page }, tabName, count, prefixes) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.dashboardTab(tabName)).toHaveText(
      `${tabName} (${count})`
    )
    await loadAllNotifications(dashboard, tabName, count)
    const references = (
      await dashboard.notificationReferences(tabName).allTextContents()
    ).map((reference) => reference.trim())
    expect(new Set(references).size).toBe(count)
    const seedPrefixes = prefixes.split(',')
    expect(
      references.filter(
        (reference) =>
          !seedPrefixes.some((prefix) => reference.startsWith(prefix))
      ),
      `Unexpected references in the ${tabName} tab`
    ).toEqual([])
  }
)

Then(
  'the dashboard shows {int} on the {string} summary card',
  async ({ page }, count, label) => {
    await expect(new DashboardPage(page).summaryCardCount(label)).toHaveText(
      String(count)
    )
  }
)

async function requestDashboard({ page, entered }) {
  entered.dashboardResponse = await page.request.get(DashboardPage.path, {
    maxRedirects: 0
  })
}

When(
  'I request the inspector dashboard directly without a session',
  requestDashboard
)

When('I request the inspector dashboard directly', requestDashboard)

Then(
  'the response redirects to sign-in without showing the dashboard or notification data',
  async ({ entered }) => {
    const response = entered.dashboardResponse
    expect(response.status()).toBe(302)
    expect(new URL(response.headers().location, response.url()).pathname).toBe(
      SignInPage.path
    )
    expect(await response.text()).not.toMatch(NOTIFICATION_DATA)
  }
)

Then(
  'the response is forbidden without showing the dashboard or notification data',
  async ({ entered }) => {
    const response = entered.dashboardResponse
    expect(response.status()).toBe(403)
    expect(await response.text()).not.toMatch(NOTIFICATION_DATA)
  }
)

When(
  'I search the {string} tab using a partial reference shared by two results',
  async ({ page, entered }, tab) => {
    const dashboard = new DashboardPage(page)
    const references = dashboard.notificationReferences(tab)
    await expect(references.nth(1)).toBeVisible()
    const [first, second] = (await references.allInnerTexts()).map(
      (reference) => reference.trim()
    )
    const maxLength = Math.min(first.length, second.length) - 1
    let length = 0
    while (length < maxLength && first[length] === second[length]) {
      length++
    }

    const query = first.slice(0, length)
    expect(
      query,
      'The first two results must share a partial reference'
    ).not.toBe('')
    await dashboard.search(tab, query)
    await expect(dashboard.searchbox(tab)).toHaveValue(query)
    entered.dashboardSearchTerm = query
  }
)

When(
  'I open the first of at least two {string} results',
  async ({ page, entered }, tab) => {
    const references = new DashboardPage(page).notificationReferences(tab)
    await expect(references.nth(1)).toBeVisible()
    entered.notificationReferences = await references.allTextContents()
    await references.first().click()
  }
)

When(
  'I return to the dashboard using the notification back link',
  async ({ page }) => {
    await page.getByRole('link', { name: 'Back', exact: true }).click()
  }
)

Then('the {string} tab is selected', async ({ page }, tab) => {
  await expect(new DashboardPage(page).dashboardTab(tab)).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

Then('the {string} search term is restored', async ({ page, entered }, tab) => {
  await expect(new DashboardPage(page).searchbox(tab)).toHaveValue(
    entered.dashboardSearchTerm
  )
})

Then(
  'the {string} notification references return in the same order',
  async ({ page, entered }, tab) => {
    await expect(
      new DashboardPage(page).notificationReferences(tab)
    ).toHaveText(entered.notificationReferences)
  }
)

When(
  'I filter the {string} tab by status {string}',
  async ({ page }, tabName, status) => {
    await new DashboardPage(page).filterByStatus(tabName, status)
  }
)

When(
  'I sort the {string} tab by {string} in {string} order',
  async ({ page }, tabName, sortBy, direction) => {
    await new DashboardPage(page).sortBy(tabName, sortBy, direction)
  }
)

Then(
  'the top {string} result has importer containing {string}',
  async ({ page }, tabName, text) => {
    const dashboard = new DashboardPage(page)
    const top = dashboard.topResult(tabName)
    await expect(top).toBeVisible()
    await expect(dashboard.detailIn(top, 'Importer')).toContainText(text, {
      ignoreCase: true
    })
  }
)

Then(
  'the top {string} result has status {string}',
  async ({ page }, tabName, status) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.statusIn(dashboard.topResult(tabName))).toHaveText(
      status
    )
  }
)

Then('the {string} sort is reference descending', async ({ page }, tabName) => {
  const panel = new DashboardPage(page).tabPanel(tabName)
  await expect(panel.getByLabel('Sort by')).toHaveValue('reference')
  await expect(panel.getByLabel('Sort direction')).toHaveValue('desc')
})

When('I filter by status {string}', async ({ page }, status) => {
  await new DashboardPage(page).filterByStatusDropdown(status)
})

When('I filter by exporting country {string}', async ({ page }, country) => {
  await new DashboardPage(page).filterByExportingCountry(country)
})

When('I filter by risk indicator {string}', async ({ page }, indicator) => {
  await new DashboardPage(page)
    .riskIndicatorFilter('Active')
    .selectOption({ label: indicator })
})

When('I apply the filters', async ({ page }) => {
  await new DashboardPage(page).applyFilters()
})

When(
  'I set the {string} arrival date range from {string} to {string}',
  async ({ page }, tab, from, to) => {
    await new DashboardPage(page).enterArrivalDateRange(tab, from, to)
  }
)

When(
  'I submit the raw {string} arrival date from as {string}',
  async ({ page }, tab, date) => {
    await new DashboardPage(page).submitRawArrivalDate(tab, date)
  }
)

When(
  'I type {string} into the native {string} arrival date from field',
  async ({ page }, digits, tab) => {
    const arrival = new DashboardPage(page).arrivalDateFilter(tab, 'from')
    await expect(arrival).toHaveAttribute('type', 'date')
    await arrival.pressSequentially(digits)
  }
)

Then('no dashboard error summary is shown', async ({ page }) => {
  await expect(new DashboardPage(page).errorSummary()).toBeHidden()
})

Then(
  'the {string} search suggests only these references:',
  async ({ page, consignments }, tab, table) => {
    const suggestions = new DashboardPage(page).searchSuggestions(tab)
    const references = await Promise.all(
      table.raw().flat().map(consignments.resolve)
    )
    await expect(suggestions.getByRole('option')).toHaveCount(references.length)
    for (const reference of references) {
      await expect(
        suggestions.getByRole('option', { name: reference, exact: true })
      ).toBeVisible()
    }
  }
)

Then(
  'the {string} search suggests {string}',
  async ({ page, consignments }, tab, reference) => {
    const suggestions = new DashboardPage(page).searchSuggestions(tab)
    await expect(
      suggestions.getByRole('option', {
        name: await consignments.resolve(reference),
        exact: true
      })
    ).toBeVisible()
  }
)

Then('the {string} search suggests nothing', async ({ page }, tab) => {
  const dashboard = new DashboardPage(page)
  await expect(dashboard.searchbox(tab)).not.toHaveValue('')
  await expect(
    dashboard.searchSuggestions(tab).getByRole('option')
  ).toHaveCount(0)
})

When(
  'I choose the {string} search suggestion {string}',
  async ({ page, consignments }, tab, reference) => {
    await new DashboardPage(page)
      .searchSuggestions(tab)
      .getByRole('option', {
        name: await consignments.resolve(reference),
        exact: true
      })
      .click()
  }
)

Then(
  'the {string} search box contains {string}',
  async ({ page, consignments }, tab, query) => {
    await expect(new DashboardPage(page).searchbox(tab)).toHaveValue(
      await consignments.resolve(query)
    )
  }
)

Then('results are displayed', async ({ page }) => {
  const dashboard = new DashboardPage(page)
  await expect(dashboard.topResult('Active')).toBeVisible()
})

Then(
  'the Completed tab count matches all notifications with the {string} status tag',
  async ({ page }, status) => {
    const dashboard = new DashboardPage(page)
    const tabName = 'Completed'
    const tab = dashboard.dashboardTab(tabName)
    await expect(tab).toHaveAttribute('aria-selected', 'true')

    const total = dashboard.notificationTotal(tabName)
    await expect(total).toHaveText(/^[1-9]\d*$/)
    const expectedCount = Number(await total.innerText())
    await expect(tab).toHaveText(`${tabName} (${expectedCount})`)

    await expectAllNotificationsWithStatus(
      dashboard,
      tabName,
      expectedCount,
      status
    )
  }
)

Then('the active filters show status {string}', async ({ page }, status) => {
  await expect(new DashboardPage(page).activeStatusFilter(status)).toBeVisible()
})

Given(
  'I record the dashboard notification count',
  async ({ page, entered }) => {
    const total = new DashboardPage(page).notificationTotal()
    await expect(total).toBeVisible()
    entered.notificationCount = Number(await total.innerText())
  }
)

Then(
  'the dashboard shows fewer notifications than before filtering',
  async ({ page, entered }) => {
    const total = new DashboardPage(page).notificationTotal()
    await expect(total).toBeVisible()
    expect(Number(await total.innerText())).toBeLessThan(
      entered.notificationCount
    )
  }
)

Then(
  'every displayed notification has the status tag {string}',
  async ({ page }, status) => {
    const dashboard = new DashboardPage(page)
    const notifications = dashboard.activeNotifications()
    await expect(notifications.first()).toBeVisible()
    for (const notification of await notifications.all()) {
      const tag = dashboard.notificationStatusTag(notification)
      await expect(tag).toBeVisible()
      await expect(tag).toHaveText(status)
    }
  }
)

Then(
  'every displayed notification has importer {string}',
  async ({ page }, importer) => {
    const dashboard = new DashboardPage(page)
    const notifications = dashboard.activeNotifications()
    await expect(notifications.first()).toBeVisible()
    for (const notification of await notifications.all()) {
      await expect(dashboard.detailIn(notification, 'Importer')).toHaveText(
        importer
      )
    }
  }
)

Then(
  'every displayed notification has exporting country {string}',
  async ({ page }, country) => {
    const dashboard = new DashboardPage(page)
    const notifications = dashboard.activeNotifications()
    await expect(notifications.first()).toBeVisible()
    for (const notification of await notifications.all()) {
      const exportingCountry = dashboard.detailIn(
        notification,
        'Exporting country'
      )
      await expect(exportingCountry).toBeVisible()
      await expect(exportingCountry).toHaveText(country)
    }
  }
)

When('I click Clear all on the dashboard', async ({ page }) => {
  await new DashboardPage(page).clearAllFilters()
})

When('I remove the active status filter {string}', async ({ page }, status) => {
  await new DashboardPage(page).removeStatusFilter(status)
})

Then(
  'the status filter {string} is no longer active',
  async ({ page }, status) => {
    await expect(
      new DashboardPage(page).activeStatusFilter(status)
    ).toBeHidden()
  }
)

Then('the Active status control is reset', async ({ page }) => {
  const status = new DashboardPage(page).statusFilter('Active')
  await expect(status.locator('option:checked')).toHaveText('All statuses')
})

Then(
  'the {string} exporting country control shows {string}',
  async ({ page }, tab, country) => {
    const control = new DashboardPage(page).exportingCountryFilter(tab)
    await expect(control.locator('option:checked')).toHaveText(country)
  }
)

Then(
  'the {string} risk indicator control shows {string}',
  async ({ page }, tab, indicator) => {
    const control = new DashboardPage(page).riskIndicatorFilter(tab)
    await expect(control.locator('option:checked')).toHaveText(indicator)
  }
)

Then(
  'the {string} arrival date {string} control is cleared and {string} keeps the selected date',
  async ({ page, entered }, tab, cleared, retained) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.arrivalDateFilter(tab, cleared)).toHaveValue('')
    await expect(dashboard.arrivalDateFilter(tab, retained)).toHaveValue(
      entered.arrivalFilterDate
    )
  }
)

Then('the {string} form filters are reset', async ({ page }, tab) => {
  const dashboard = new DashboardPage(page)
  await expect(
    dashboard.statusFilter(tab).locator('option:checked')
  ).toHaveText('All statuses')
  await expect(
    dashboard.exportingCountryFilter(tab).locator('option:checked')
  ).toHaveText('All origins')
  await expect(
    dashboard.riskIndicatorFilter(tab).locator('option:checked')
  ).toHaveText('All risk indicators')
  await expect(dashboard.arrivalDateFilter(tab, 'from')).toHaveValue('')
  await expect(dashboard.arrivalDateFilter(tab, 'to')).toHaveValue('')
})

Then(
  '{string} filters and sorting shows exactly these removable criteria:',
  async ({ page, entered }, tab, table) => {
    const dashboard = new DashboardPage(page)
    const labels = table.raw().flat()
    await expect(dashboard.activeCriteria(tab).getByRole('link')).toHaveCount(
      labels.length
    )
    for (const label of labels) {
      await expect(
        dashboard.removeCriterionLink(tab, criterionLabel(label, entered))
      ).toBeVisible()
    }
  }
)

When(
  'I remove the {string} criterion in the {string} tab',
  async ({ page, entered }, label, tab) => {
    await new DashboardPage(page)
      .removeCriterionLink(tab, criterionLabel(label, entered))
      .click()
  }
)

Then(
  '{string} filters and sorting has no removable criteria',
  async ({ page }, tab) => {
    const criteria = new DashboardPage(page).activeCriteria(tab)
    await expect(criteria.getByRole('link')).toHaveCount(0)
  }
)

Then(
  'the dashboard notification count returns to its original value',
  async ({ page, entered }) => {
    await expect(new DashboardPage(page).notificationTotal()).toHaveText(
      String(entered.notificationCount)
    )
  }
)

Then(
  'the active filters show exporting country {string}',
  async ({ page }, country) => {
    await expect(
      new DashboardPage(page)
        .activeTab()
        .getByText(`Exporting country: ${country}`, { exact: true })
    ).toBeVisible()
  }
)
