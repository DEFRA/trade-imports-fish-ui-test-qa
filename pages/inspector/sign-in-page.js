import { BasePage } from '../base-page.js'

export class SignInPage extends BasePage {
  static path = '/mock-auth'

  async open() {
    await super.open(SignInPage.path)
  }

  async signInAs(userName) {
    await this.page.getByRole('radio', { name: userName }).check()
    await this.clickContinue()
  }
}
