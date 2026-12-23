import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { OrganisationPage } from '#pages/inspector/organisation-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'
import { stubPassword, userIdFor } from '../../utils/inspector-users.js'

const { Given, When, Then } = createBdd(test)

async function signInAs(page, userName, organisation) {
  const signInPage = new SignInPage(page)
  await signInPage.open()
  await signInPage.signIn(userIdFor(userName), stubPassword())
  if (organisation) {
    await new OrganisationPage(page).choose(organisation)
  }
  await expect(page).toHaveURL(/\/inspections/)
}

Given(
  'I am signed in to the inspector service as {string}',
  async ({ page }, userName) => {
    await signInAs(page, userName)
  }
)

Given(
  'I am signed in to the inspector service as {string} for {string}',
  async ({ page }, userName, organisation) => {
    await signInAs(page, userName, organisation)
  }
)

Given('I am on the inspector sign in page', async ({ page }) => {
  const signInPage = new SignInPage(page)
  await signInPage.open()
  await expect(signInPage.pageHeading()).toHaveText(SignInPage.heading)
})

When('I try to sign in as {string}', async ({ page }, userName) => {
  await new SignInPage(page).signIn(userIdFor(userName), stubPassword())
})

When(
  'I try to sign in as {string} with an incorrect password',
  async ({ page }, userName) => {
    await new SignInPage(page).signInThroughForm(
      userIdFor(userName),
      'not-the-stub-password'
    )
  }
)

When('I choose the organisation {string}', async ({ page }, organisation) => {
  await new OrganisationPage(page).choose(organisation)
})

Then(
  'I am asked to choose an organisation from {string}',
  async ({ page }, organisations) => {
    const organisationPage = new OrganisationPage(page)
    await expect(organisationPage.pageHeading()).toHaveText(
      OrganisationPage.heading
    )
    await expect(organisationPage.organisationLabels()).toHaveText(
      organisations
        .split(',')
        .map((name) => new RegExp(`^\\s*${name.trim()} - SBI \\d+\\s*$`))
    )
  }
)

Then('I see the sign in error {string}', async ({ page }, message) => {
  const signInPage = new SignInPage(page)
  await expect(signInPage.pageHeading()).toHaveText(SignInPage.heading)
  await expect(signInPage.errorSummary()).toContainText(message)
})

Then(
  'I am redirected to the inspector dashboard',
  async ({ page, baseURL }) => {
    const dashboard = new URL(DashboardPage.path, baseURL)
    await expect(page).toHaveURL(
      (url) =>
        url.origin === dashboard.origin && url.pathname === dashboard.pathname
    )
  }
)

// The rejected user still gets a session, so every protected page refuses it
Then('I see a 403 forbidden error', async ({ page, baseURL }) => {
  await expect(page).toHaveURL((url) => url.origin === new URL(baseURL).origin)
  const response = await page.reload()
  expect(response.status()).toBe(403)
  await expect(page.locator('h1')).toHaveText('403')
  await expect(page.getByRole('main')).toContainText('Forbidden')
  const dashboard = new DashboardPage(page)
  for (const tab of ['Active', 'Completed']) {
    await expect(dashboard.dashboardTab(tab)).toHaveCount(0)
    await expect(dashboard.notifications(tab)).toHaveCount(0)
  }
})
