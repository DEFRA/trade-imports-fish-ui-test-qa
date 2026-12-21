import { BasePage } from '../base-page.js'

// The Defra ID stub only shows this page to users in more than one organisation
export class OrganisationPage extends BasePage {
  static heading = 'Choose your organisation'

  organisationLabels() {
    return this.page.locator('.govuk-radios__label')
  }

  async choose(organisation) {
    await this.page
      .getByRole('radio', { name: new RegExp(`^${organisation} - SBI \\d+$`) })
      .check()
    await this.clickContinue()
  }
}
