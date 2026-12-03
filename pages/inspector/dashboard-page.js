import { BasePage } from '../base-page.js'

const RESULT_HEADING = /^Showing \d+(?: of \d+)? results?$/

export class DashboardPage extends BasePage {
  static path = '/inspections'

  async open() {
    await super.open(DashboardPage.path)
  }

  summaryCard(label) {
    return this.page
      .locator('.inspection-dashboard__summary-card')
      .filter({ has: this.page.getByText(label, { exact: true }) })
  }

  async applySummaryCard(label) {
    await this.summaryCard(label)
      .getByRole('link', { name: /^Apply filter\b/ })
      .click()
  }

  summaryCardCount(label) {
    return this.summaryCard(label).locator('[data-summary-count]')
  }

  removeSummaryCardFilter(label) {
    return this.summaryCard(label).getByRole('link', {
      name: /^Remove filter\b/
    })
  }

  async filterByStatusDropdown(status) {
    await this.page
      .getByRole('combobox', { name: 'Status', exact: true })
      .selectOption({ label: status })
  }

  async filterByExportingCountry(country) {
    await this.page
      .getByRole('combobox', { name: 'Exporting country', exact: true })
      .selectOption({ label: country })
  }

  dashboardTab(tabName) {
    return this.page.getByRole('tab', { name: `${tabName} (` })
  }

  async selectTab(tabName) {
    await this.dashboardTab(tabName).click()
  }

  tabPanel(tabName) {
    return this.page.getByRole('tabpanel', { name: `${tabName} (` })
  }

  activeTab() {
    return this.tabPanel('Active')
  }

  activeStatusFilter(status) {
    return this.activeTab().getByRole('link', {
      name: `Remove filter: Status: ${status}`,
      exact: true
    })
  }

  async clearAllFilters() {
    await this.activeTab()
      .getByRole('button', { name: 'Clear all', exact: true })
      .click()
  }

  async removeStatusFilter(status) {
    await this.activeStatusFilter(status).click()
  }

  notificationTotal(tabName = 'Active') {
    return this.tabPanel(tabName)
      .getByRole('heading', { name: RESULT_HEADING })
      .locator('strong')
      .last()
  }

  resultStatus(tabName) {
    return this.tabPanel(tabName)
      .getByRole('status')
      .filter({ has: this.page.getByRole('heading', { name: RESULT_HEADING }) })
  }

  searchbox(tabName) {
    return this.tabPanel(tabName).getByRole('searchbox', {
      name: 'Notification reference or importer name'
    })
  }

  notificationReferences(tabName) {
    return this.referenceIn(this.notifications(tabName))
  }

  activeNotifications() {
    return this.notifications('Active')
  }

  notifications(tabName) {
    return this.tabPanel(tabName).locator('.inspection-dashboard__stacked-row')
  }

  showMoreNotifications(tabName) {
    return this.tabPanel(tabName).getByRole('link', {
      name: 'Show more',
      exact: true
    })
  }

  notificationStatusTag(notification) {
    return this.statusIn(notification).locator('.govuk-tag')
  }

  async applyFilters() {
    await this.page.getByRole('button', { name: 'Apply', exact: true }).click()
  }

  async debugDashboard() {
    // Debug method to inspect page structure
    const selects = await this.page.locator('select').all()
    console.log(`Found ${selects.length} select elements`)
    
    for (let i = 0; i < selects.length; i++) {
      const name = await selects[i].getAttribute('name')
      const id = await selects[i].getAttribute('id')
      const labels = await this.page.locator('label').all()
      console.log(`Select ${i}: name="${name}", id="${id}"`)
    }
    
    // Check for all labels
    const allLabels = await this.page.locator('label').allInnerTexts()
    console.log('All labels on page:', allLabels)
  }

  async search(tabName, text) {
    await this.searchbox(tabName).fill(text)
    await this.tabPanel(tabName)
      .getByRole('button', { name: 'Apply', exact: true })
      .click()
  }

  async filterByStatus(tabName, status) {
    await this.page.getByLabel('Status', { exact: true }).selectOption({
      label: status
    })
    await this.page.getByRole('button', { name: 'Apply filters' }).click()
    await this.page.waitForLoadState('networkidle')
  }

  async sortBy(tabName, sortBy, direction) {
    await this.page.getByLabel('Sort by').selectOption({ label: sortBy })
    await this.page.waitForLoadState('networkidle')
    await this.page.getByLabel('Sort direction').selectOption({ label: direction })
    await this.page.getByRole('button', { name: 'Apply sort' }).click()
    await this.page.waitForLoadState('networkidle')
  }

  results(tabName) {
    // Results are shown as rows with notification reference and details
    return this.page.locator('tr').filter({ has: this.page.locator('.inspection-dashboard__reference') })
  }

  topResult(tabName) {
    return this.results(tabName).first()
  }

  referenceIn(result) {
    return result.locator('.inspection-dashboard__reference')
  }

  statusIn(result) {
    return result.locator('.inspection-dashboard__status')
  }

  detailIn(result, key) {
    return result
      .locator('.govuk-summary-list__row')
      .filter({ has: this.page.getByText(key, { exact: true }) })
      .locator('.govuk-summary-list__value')
  }
}
