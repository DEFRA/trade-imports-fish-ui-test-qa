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

  recentChanges() {
    return this.page.locator('section[aria-labelledby="recent-change-heading"]')
  }

  evidenceSection() {
    return this.page.locator('section[aria-labelledby="evidence-heading"]')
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
