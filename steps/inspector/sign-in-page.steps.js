import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

Given('I am on the inspector sign in page', async ({ page }) => {
  await new SignInPage(page).open()
})

When('I try to sign in as {string}', async ({ page }, testUser) => {
  await new SignInPage(page).signInAs(testUser)
})

Then(
  'I am redirected to the inspector dashboard',
  async ({ page, baseURL }) => {
    const dashboard = new URL('/inspections', baseURL)
    await expect(page).toHaveURL(
      (url) =>
        url.origin === dashboard.origin && url.pathname === dashboard.pathname
    )
  }
)

Then('I see a 403 forbidden error', async ({ page }) => {
  await expect(page.locator('text=403')).toBeVisible()
  await expect(
    page.locator('text=You do not have permission to access this page')
  ).toBeVisible()
})
