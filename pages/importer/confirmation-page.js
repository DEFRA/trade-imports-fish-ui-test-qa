import { BasePage } from '../base-page.js'

export class ConfirmationPage extends BasePage {
  static urlPattern =
    /\/notification\/confirmation\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

  panelTitle() {
    return this.page.locator('.govuk-panel__title')
  }

  panelBody() {
    return this.page.locator('.govuk-panel__body')
  }

  reference() {
    return this.panelBody().locator('strong')
  }

  viewSubmittedNotification() {
    return this.page.getByRole('button', {
      name: 'View submitted notification'
    })
  }
}
