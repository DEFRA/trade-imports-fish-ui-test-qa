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

  returnToYourImports() {
    return this.page.getByRole('link', { name: 'Return to your imports' })
  }
}
