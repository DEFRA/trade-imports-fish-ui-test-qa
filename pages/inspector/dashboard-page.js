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
    await this.activeTab()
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
    return this.page.locator(`#${tabName.toLowerCase()}`)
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
    return this.tabPanel(tabName).getByLabel(
      'Notification reference or importer name'
    )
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

  notification(tabName, reference) {
    return this.notifications(tabName).filter({
      has: this.page.getByRole('link', { name: reference, exact: true })
    })
  }

  groupedRows(tabName) {
    return this.tabPanel(tabName).locator(
      'tbody .inspection-dashboard__group-heading, tbody .inspection-dashboard__stacked-row'
    )
  }

  groupHeadings(tabName) {
    return this.tabPanel(tabName).locator(
      '.inspection-dashboard__group-heading'
    )
  }

  showMoreNotifications(tabName) {
    return this.tabPanel(tabName).getByRole('link', {
      name: 'Show more',
      exact: true
    })
  }

  goodsSummary(notification) {
    return notification.locator('.inspection-dashboard__goods-summary')
  }

  visibleGoodsLines(notification) {
    return notification.locator(
      '.inspection-dashboard__goods-table tbody:not([hidden]) tr'
    )
  }

  goodsToggle(notification) {
    return notification.getByRole('button', {
      name: /Show more|Show less/,
      exact: true
    })
  }

  reviewTags(notification) {
    return notification.locator('.inspection-dashboard__risk-tag')
  }

  notificationStatusTag(notification) {
    return this.statusIn(notification).locator('.govuk-tag')
  }

  async applyFilters(tabName = 'Active') {
    await this.tabPanel(tabName)
      .getByRole('button', { name: 'Apply', exact: true })
      .click()
  }

  async search(tabName, text) {
    await this.searchbox(tabName).fill(text)
    await this.applyFilters(tabName)
  }

  async filterByStatus(tabName, status) {
    const panel = this.tabPanel(tabName)
    await panel.getByLabel('Status', { exact: true }).selectOption({
      label: status
    })
    await panel.getByRole('button', { name: 'Apply', exact: true }).click()
  }

  async sortBy(tabName, sortBy, direction) {
    await this.selectSort(tabName, sortBy, direction)
    await this.applyFilters(tabName)
  }

  async selectSort(tabName, sortBy, direction) {
    const tabPanel = this.tabPanel(tabName)
    await tabPanel.getByLabel('Sort by').selectOption({ label: sortBy })
    await tabPanel
      .getByLabel('Sort direction')
      .selectOption({ label: direction })
  }

  results(tabName) {
    return this.notifications(tabName)
  }

  topResult(_tabName) {
    return this.results(_tabName).first()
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
