import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

const seededReferences = {
  Felixstowe: {
    all: [
      10482,
      ...Array.from({ length: 42 }, (_, index) => 11001 + index).filter(
        (suffix) => suffix !== 11012
      )
    ],
    completed: [11006, 11014, 11027, 11035]
  },
  Dover: {
    all: [
      21001,
      21002,
      ...Array.from({ length: 40 }, (_, index) => 21004 + index)
    ],
    completed: [21009, 21017, 21030, 21038]
  }
}

async function loadAllNotifications(dashboard, tabName, expectedCount) {
  const notifications = dashboard.notifications(tabName)
  await expect(notifications.first()).toBeVisible()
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

Given(
  'I am signed in to the inspector service as {string}',
  async ({ page }, userName) => {
    const signInPage = new SignInPage(page)
    await signInPage.open()
    await signInPage.signInAs(userName)
    await expect(page).toHaveURL(/\/inspections/)
  }
)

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
  async ({ page }, tabName, text) => {
    await new DashboardPage(page).search(tabName, text)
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
  async ({ page }, tab, reference) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.notificationReferences(tab)).toHaveText([reference])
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
  'the unfiltered dashboard shows the seeded counts for {int} Active and {int} Completed notifications',
  async ({ page }, active, completed) => {
    const dashboard = new DashboardPage(page)
    await expect(dashboard.dashboardTab('Active')).toHaveText(
      `Active (${active})`
    )
    await expect(dashboard.dashboardTab('Completed')).toHaveText(
      `Completed (${completed})`
    )
    await expect(dashboard.notificationTotal()).toHaveText(String(active))
  }
)

Then(
  'all batches in the {string} tab show only the seeded {string} notifications',
  async ({ page }, tabName, port) => {
    const seed = seededReferences[port]
    expect(seed, `No seeded references for ${port}`).toBeDefined()
    const suffixes =
      tabName === 'Completed'
        ? seed.completed
        : seed.all.filter((suffix) => !seed.completed.includes(suffix))
    const expectedReferences = suffixes.map((suffix) => `GB-IUU-2026-${suffix}`)
    const dashboard = new DashboardPage(page)

    await loadAllNotifications(dashboard, tabName, expectedReferences.length)
    const actualReferences = await dashboard
      .notificationReferences(tabName)
      .allTextContents()
    expect(
      actualReferences.map((reference) => reference.trim()).sort()
    ).toEqual(expectedReferences.sort())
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

When(
  'I request the inspector dashboard directly without a session',
  async ({ page, entered }) => {
    entered.dashboardResponse = await page.request.get(DashboardPage.path, {
      maxRedirects: 0
    })
  }
)

Then(
  'the response redirects to sign-in without showing the dashboard or notification data',
  async ({ entered }) => {
    const response = entered.dashboardResponse
    expect(response.status()).toBe(302)
    expect(new URL(response.headers().location, response.url()).pathname).toBe(
      SignInPage.path
    )
    expect(await response.text()).not.toMatch(
      /inspection-dashboard__|GB-IUU-\d{4}-\d+/
    )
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

When('I apply the filters', async ({ page }) => {
  await new DashboardPage(page).applyFilters()
})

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
