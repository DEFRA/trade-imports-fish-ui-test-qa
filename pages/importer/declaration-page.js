import { BasePage } from '../base-page.js'

export class DeclarationPage extends BasePage {
  static path = '/notification/declaration'

  async open() {
    await super.open(DeclarationPage.path)
  }

  caption() {
    return this.page.locator('.govuk-caption-l')
  }

  checkboxes() {
    return this.page.getByRole('checkbox')
  }

  confirmation() {
    return this.page.getByRole('checkbox', {
      name: 'I confirm the declaration above.'
    })
  }

  backLink() {
    return this.page.getByRole('link', { name: 'Back', exact: true })
  }

  async confirmAndSubmit() {
    await this.confirmation().check()
    await this.saveAndContinue()
  }
}
