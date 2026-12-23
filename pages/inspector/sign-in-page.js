import { BasePage } from '../base-page.js'
import { submitFormOutsideBrowser } from '../../utils/playwright/submit-form-outside-browser.js'

// /auth/sign-in on the inspection frontend redirects to the Defra ID stub's
// Government Gateway sign-in form
export class SignInPage extends BasePage {
  static path = '/auth/sign-in'
  static heading = 'Sign in using Government Gateway'

  async open() {
    await super.open(SignInPage.path)
  }

  // The real password is an environment secret, so it is submitted outside the
  // browser to keep it out of traces and reports
  async signIn(userId, password) {
    await this.page.getByLabel('Government Gateway user ID').fill(userId)
    await submitFormOutsideBrowser(
      this.page,
      this.page.getByLabel('Password'),
      {
        password
      }
    )
  }

  // Only for passwords that are not secret: they are recorded in test artifacts
  async signInThroughForm(userId, password) {
    await this.page.getByLabel('Government Gateway user ID').fill(userId)
    await this.page.getByLabel('Password').fill(password)
    await this.page.getByRole('button', { name: 'Sign in' }).click()
  }
}
