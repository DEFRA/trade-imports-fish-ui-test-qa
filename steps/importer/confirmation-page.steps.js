import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { BasePage } from '#pages/base-page.js'
import { ConfirmationPage } from '#pages/importer/confirmation-page.js'

const { When, Then } = createBdd(test)

// Compares with the confirmation recorded when the notification was submitted,
// so a redirect to a different notification's confirmation would fail
async function expectConfirmationOfSubmittedNotification(page, entered) {
  await expect(page).toHaveURL(entered.confirmationUrl)
  await expect(new ConfirmationPage(page).reference()).toHaveText(
    entered.reference
  )
}

When('I save and continue in the other tab', async ({ tabs }) => {
  await new BasePage(tabs.other).saveAndContinue()
})

When('I go back in the browser', async ({ page }) => {
  await page.goBack()
})

When('I refresh the page', async ({ page }) => {
  await page.reload()
})

Then(
  'I see the submission confirmation with my FIS reference',
  async ({ page, entered }) => {
    const confirmation = new ConfirmationPage(page)
    await expect(page).toHaveURL(ConfirmationPage.urlPattern)
    await expect(confirmation.panelTitle()).toHaveText(
      'Import notification submitted'
    )
    await expect(confirmation.panelBody()).toContainText('Your FIS reference')
    await expect(confirmation.reference()).toHaveText(
      /^GBN-FIS-\d{2}-[A-Z0-9]{5}$/
    )
    await expect(confirmation.returnToYourImports()).toHaveAttribute(
      'href',
      '/'
    )
    entered.confirmationUrl = page.url()
    entered.reference = await confirmation.reference().innerText()
  }
)

Then(
  'I am shown the confirmation for my submitted notification',
  async ({ page, entered }) => {
    await expectConfirmationOfSubmittedNotification(page, entered)
  }
)

Then(
  'the other tab shows the confirmation for my submitted notification',
  async ({ tabs, entered }) => {
    await expectConfirmationOfSubmittedNotification(tabs.other, entered)
  }
)

Then(
  'the confirmation page of my submitted notification is not found',
  async ({ page, entered }) => {
    const response = await page.goto(entered.confirmationUrl)
    expect(response.status()).toBe(404)
  }
)
