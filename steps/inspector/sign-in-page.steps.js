import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

Given('I am signed in as an inspector {string}', async ({ page }, testUser) => {
  const signInPage = new SignInPage(page)
  await signInPage.open()
  await signInPage.signInAs(testUser)
  await expect(page).not.toHaveURL(/\/mock-auth/)
})

Given('I am on the inspector sign in page', async ({ page }) => {
  await new SignInPage(page).open()
})

When('I try to sign in as {string}', async ({ page }, testUser) => {
  await new SignInPage(page).signInAs(testUser)
})

Then('I see a 403 forbidden error', async ({ page }) => {
  await expect(page.locator('text=403')).toBeVisible()
  await expect(
    page.locator('text=You do not have permission to access this page')
  ).toBeVisible()
})
