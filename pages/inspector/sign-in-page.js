import { BasePage } from '../base-page.js'

// /auth/sign-in on the inspection frontend redirects to the Defra ID stub's
// Government Gateway sign-in form
export class SignInPage extends BasePage {
  static path = '/auth/sign-in'
  static heading = 'Sign in using Government Gateway'

  async open() {
    await super.open(SignInPage.path)
  }

  async signIn(userId, password) {
    await this.page.getByLabel('Government Gateway user ID').fill(userId)
    await this.page.getByLabel('Password').fill(password)
    await this.page.getByRole('button', { name: 'Sign in' }).click()
  }
}
