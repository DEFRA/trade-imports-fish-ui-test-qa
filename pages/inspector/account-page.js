import { BasePage } from '../base-page.js'

export class AccountPage extends BasePage {
  static path = '/account'

  async open() {
    await super.open(AccountPage.path)
  }

  async signOut() {
    await this.page.getByRole('button', { name: 'Sign out' }).click()
  }
}
