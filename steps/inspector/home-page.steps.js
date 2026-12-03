import { createBdd } from 'playwright-bdd'
import { test } from '#fixtures'
import { HomePage } from '#pages/inspector/home-page.js'

const { Given } = createBdd(test)

Given('I am on the inspector home page', async ({ page }) => {
  await new HomePage(page).open()
})
