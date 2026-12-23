import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { AccountPage } from '#pages/importer/account-page.js'
import { SignInPage } from '#pages/importer/sign-in-page.js'
import { stubPassword, userIdFor } from '../../utils/defra-id-users.js'

const { Given, When } = createBdd(test)

Given('I am signed in as {string}', async ({ page, baseURL }, userName) => {
  // The stub skips its form while it has a session, so drop only the stub's
  // cookies: the importer's own cookies keep the draft across sign-ins. Locally
  // the stub shares the importer's localhost host, so match its session cookie
  // (trade-imports-defra-id-stub-session) by name as well as by the stub's domain
  await page.context().clearCookies({ name: /defra-id-stub/ })
  await page.context().clearCookies({ domain: /defra-id-stub/ })
  const signInPage = new SignInPage(page)
  await signInPage.open()
  await signInPage.signIn(userIdFor(userName), stubPassword())
  await expect(page).toHaveURL((url) => url.origin === new URL(baseURL).origin)
})

When('I sign out', async ({ page }) => {
  const accountPage = new AccountPage(page)
  await accountPage.open()
  await accountPage.signOut()
  await expect(new SignInPage(page).pageHeading()).toHaveText(
    SignInPage.heading
  )
})
