import { BasePage } from '../base-page.js'

export class ConsignmentPage extends BasePage {
  static path(reference) {
    return `/inspection/${encodeURIComponent(reference)}`
  }

  static actionPath(reference) {
    return `${ConsignmentPage.path(reference)}/action`
  }

  // The action form's Show more and Show less controls are added by its script
  async open(reference) {
    await super.open(ConsignmentPage.path(reference))
    await this.page.waitForLoadState('load')
  }

  statusTag() {
    return this.page
      .getByLabel('Consignment status and risk tags')
      .locator('.govuk-tag')
      .first()
  }

  arrivalTimingTag() {
    return this.page
      .getByLabel('Arrival urgency and risk indicators')
      .locator('.govuk-tag:not(.inspection-overview__risk-tag)')
  }

  riskTags() {
    return this.page
      .getByLabel('Arrival urgency and risk indicators')
      .locator('.inspection-overview__risk-tag')
  }

  summaryCard(label) {
    return this.page.locator('.inspection-overview__summary-card').filter({
      has: this.page
        .locator('.inspection-overview__summary-label')
        .getByText(label, { exact: true })
    })
  }

  summaryLabels() {
    return this.page.locator(
      '.inspection-overview__summary-card .inspection-overview__summary-label'
    )
  }

  summaryValue(label) {
    return this.summaryCard(label).locator('.govuk-heading-m')
  }

  summaryDetail(label) {
    return this.summaryCard(label).locator(
      'p.govuk-body:not(.inspection-overview__summary-label)'
    )
  }

  sectionHeading(name) {
    return this.page.getByRole('heading', { level: 2, name, exact: true })
  }

  section(name) {
    return this.page
      .locator('section')
      .filter({ has: this.sectionHeading(name) })
  }

  documentInsightsWarning() {
    return this.page.locator('.inspection-overview__warning-text')
  }

  recentChanges() {
    return this.page.locator('section[aria-labelledby="recent-change-heading"]')
  }

  documentInsights() {
    return this.page.locator(
      'section[aria-labelledby="documents-insights-heading"]'
    )
  }

  documentInsightRows() {
    return this.documentInsights().locator('tbody tr')
  }

  documentInsightCells(row) {
    return row.locator('th, td')
  }

  riskFlagsPanel() {
    return this.documentInsights().getByRole('heading', {
      name: 'Potential risk flags',
      exact: true
    })
  }

  // Each flag has a decorative "!" icon before its text
  riskFlags() {
    return this.documentInsights().locator(
      '.inspection-case__risk-list li > span:not(.inspection-case__risk-icon)'
    )
  }

  weightComparison() {
    return this.page.locator('section[aria-labelledby="weight-heading"]')
  }

  weightComparisonSummary() {
    return this.weightComparison().locator(':scope > p.govuk-body')
  }

  weightComparisonColumns() {
    return this.weightComparison().locator('thead th')
  }

  // Each commodity code spans its species rows and a subtotal row, so the code
  // is carried down to every row and the subtotal row is labelled "Total"
  async weightComparisonRows() {
    return this.weightComparison()
      .locator('tbody')
      .evaluateAll((groups) =>
        groups.flatMap((group) => {
          const code = group
            .querySelector('th[scope="rowgroup"]')
            .textContent.trim()
          return [...group.querySelectorAll('tr')].map((row) => {
            const weights = [...row.querySelectorAll('td')].map((cell) =>
              cell.textContent.trim()
            )
            const species = row.querySelector(
              '.inspection-overview__comparison-species'
            )
            return [
              code,
              species ? species.textContent.trim() : 'Total',
              ...weights
            ]
          })
        })
      )
  }

  documentInsightRow(evidenceType) {
    return this.documentInsightRows().filter({
      has: this.page.getByRole('rowheader', { name: evidenceType, exact: true })
    })
  }

  // Catch certificates link to their evidence summaries from the Documents insights table
  catchCertificateLinks() {
    return this.documentInsightRow('Catch certificates').getByRole('link')
  }

  catchCertificateLink(id) {
    return this.catchCertificateLinks().and(
      this.page.getByRole('link', { name: id, exact: true })
    )
  }

  actionsGroup() {
    return this.page.getByRole('group', { name: 'Actions', exact: true })
  }

  action(name) {
    return this.actionsGroup().getByRole('radio', { name, exact: true })
  }

  // Additional actions are only reachable after expanding them
  async chooseAction(name) {
    const action = this.action(name)
    if (!(await action.isVisible())) {
      await this.actionsToggle('Show more options').click()
    }
    await action.check()
  }

  actionRadios() {
    return this.page.locator('input[name="inspection-action"]')
  }

  visibleActionLabels() {
    return this.page
      .locator('.govuk-radios__item:has(input[name="inspection-action"]) label')
      .filter({ visible: true })
  }

  actionsToggle(name) {
    return this.actionsGroup().getByRole('button', { name, exact: true })
  }

  outcomeGroup() {
    return this.page.getByRole('group', {
      name: 'Documentary check outcome',
      exact: true
    })
  }

  outcome(name) {
    return this.outcomeGroup().getByRole('radio', { name, exact: true })
  }

  outcomeLabels() {
    return this.outcomeGroup().locator('.govuk-radios__label')
  }

  outcomeRadios() {
    return this.page.locator('input[name="documentary-check-outcome"]')
  }

  notes() {
    return this.page.getByRole('textbox', { name: 'Notes', exact: true })
  }

  decisionConfirmation() {
    return this.page.locator('input[name="inspection-decision-declaration"]')
  }

  decisionConfirmationLabel() {
    return this.page.locator('label[for="inspection-decision-declaration"]')
  }

  informationConfirmation() {
    return this.page.locator('input[name="inspection-information-declaration"]')
  }

  enforcementConfirmation() {
    return this.page.locator('input[name="inspection-enforcement-declaration"]')
  }

  errorSummaryItems() {
    return this.errorSummary().locator('.govuk-error-summary__list li')
  }

  async submit() {
    await this.page.getByRole('button', { name: 'Submit', exact: true }).click()
  }

  successBanner() {
    return this.page.locator('.govuk-notification-banner')
  }
}
