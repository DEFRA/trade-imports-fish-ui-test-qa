import { BasePage } from '../base-page.js'

const RESULT_HEADING = /^Showing \d+(?: of \d+)? results?$/
const NOTIFICATION_ROW = '.inspection-dashboard__stacked-row'
const NOTIFICATION_REFERENCE = '.inspection-dashboard__reference'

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
    await this.statusFilter('Active').selectOption({ label: status })
  }

  statusFilter(tabName) {
    return this.tabPanel(tabName).getByRole('combobox', {
      name: 'Status',
      exact: true
    })
  }

  async filterByExportingCountry(country) {
    await this.exportingCountryFilter('Active').selectOption({ label: country })
  }

  exportingCountryFilter(tabName) {
    return this.tabPanel(tabName).getByRole('combobox', {
      name: 'Exporting country',
      exact: true
    })
  }

  riskIndicatorFilter(tabName) {
    return this.tabPanel(tabName).getByRole('combobox', {
      name: 'Risk indicator',
      exact: true
    })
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

  async monitorResults(tabName) {
    await this.resultStatus(tabName).waitFor()
    await this.notificationReferences(tabName).first().waitFor()
    return this.tabPanel(tabName).evaluateHandle(
      (panel, { headingPattern, referenceSelector }) => {
        const document = panel.ownerDocument
        const heading = new RegExp(headingPattern)
        const readResults = () => {
          const currentPanel = document.getElementById(panel.id)
          const status = [
            ...(currentPanel?.querySelectorAll('[role="status"]') ?? [])
          ].find((region) =>
            [
              ...region.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')
            ].some((element) => heading.test(element.textContent.trim()))
          )
          return {
            message: status?.getClientRects().length
              ? status.innerText.trim()
              : null,
            references: [
              ...(currentPanel?.querySelectorAll(referenceSelector) ?? [])
            ]
              .filter((reference) => reference.getClientRects().length)
              .map((reference) => reference.innerText.trim())
          }
        }

        const baseline = readResults()
        let change = null
        const check = () => {
          if (change) return
          const actual = readResults()
          if (JSON.stringify(actual) !== JSON.stringify(baseline)) {
            change = { baseline, actual }
          }
        }
        // Keep the first change even if the UI restores the original results.
        const observer = new document.defaultView.MutationObserver(check)
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true
        })
        return {
          stop: () => {
            observer.disconnect()
            check()
            return change
          }
        }
      },
      {
        headingPattern: RESULT_HEADING.source,
        referenceSelector: `${NOTIFICATION_ROW} ${NOTIFICATION_REFERENCE}`
      }
    )
  }

  searchbox(tabName) {
    return this.tabPanel(tabName).getByLabel(
      'Notification reference or importer name'
    )
  }

  searchSuggestions(tabName) {
    return this.tabPanel(tabName).getByRole('listbox')
  }

  async submitSearch(tabName, text) {
    await this.searchbox(tabName).fill(text)
    await this.tabPanel(tabName)
      .getByRole('button', { name: 'Search', exact: true })
      .click()
  }

  activeCriteria(tabName) {
    return this.tabPanel(tabName).getByRole('group', {
      name: 'Active filters and sorting',
      exact: true
    })
  }

  removeCriterionLink(tabName, label) {
    return this.activeCriteria(tabName).getByRole('link', {
      name: `Remove filter: ${label}`,
      exact: true
    })
  }

  arrivalDateFilter(tabName, bound) {
    return this.tabPanel(tabName).getByLabel(`Arrival date ${bound}`, {
      exact: true
    })
  }

  async enterArrivalDateRange(tabName, from, to) {
    await this.arrivalDateFilter(tabName, 'from').fill(from)
    await this.arrivalDateFilter(tabName, 'to').fill(to)
  }

  async submitRawArrivalDate(tabName, date) {
    const input = this.arrivalDateFilter(tabName, 'from')
    // Native date inputs sanitise impossible dates before submission.
    await input.evaluate((element) => {
      element.type = 'text'
    })
    await input.fill(date)
    await this.applyFilters(tabName)
  }

  notificationReferences(tabName) {
    return this.referenceIn(this.notifications(tabName))
  }

  activeNotifications() {
    return this.notifications('Active')
  }

  notifications(tabName) {
    return this.tabPanel(tabName).locator(NOTIFICATION_ROW)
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
    return result.locator(NOTIFICATION_REFERENCE)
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
