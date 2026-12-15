import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

Given('I am on the inspector sign in page', async ({ page }) => {
  await new SignInPage(page).open()
})

When('I try to sign in as {string}', async ({ page, entered }, testUser) => {
  const signInURL = new URL(SignInPage.path, page.url()).href
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === signInURL && response.request().method() === 'POST'
    ),
    new SignInPage(page).signInAs(testUser)
  ])
  entered.signInResponse = response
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

Then('I see a 403 forbidden error', async ({ page, entered }) => {
  expect(entered.signInResponse.status()).toBe(403)
  await expect(page.locator('text=403')).toBeVisible()
  await expect(
    page.locator('text=You do not have permission to access this page')
  ).toBeVisible()
  const dashboard = new DashboardPage(page)
  for (const tab of ['Active', 'Completed']) {
    await expect(dashboard.dashboardTab(tab)).toHaveCount(0)
    await expect(dashboard.notifications(tab)).toHaveCount(0)
  }
})
