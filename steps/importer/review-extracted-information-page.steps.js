import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ReviewExtractedInformationPage } from '#pages/importer/review-extracted-information-page.js'

const { When, Then } = createBdd(test)

When('I open the review extracted information page', async ({ page }) => {
  await new ReviewExtractedInformationPage(page).open()
  await expect(page).toHaveURL(/\/review-extracted-information$/)
})

When('I select Change for the commodity details', async ({ page }) => {
  await new ReviewExtractedInformationPage(page)
    .changeCommodityDetails()
    .click()
})

When(
  'I leave Commodity details without saving by following the Back link',
  async ({ page }) => {
    await page.getByRole('link', { name: 'Back', exact: true }).click()
  }
)

Then(
  'I am taken to Commodity details from the review page',
  async ({ page }) => {
    await expect(page).toHaveURL(
      /\/notification\/commodity-details\?from=review&page=1$/
    )
  }
)

// Saving from Commodity details after Change returns to the review page with ?page=1
Then('I am returned to the review page', async ({ page }) => {
  await expect(page).toHaveURL(/\/review-extracted-information(\?page=1)?$/)
})

// Compares each row's cells in order, because the order added is part of the requirement
Then('the review commodity table shows:', async ({ page }, table) => {
  const rows = new ReviewExtractedInformationPage(page).commodityRows()
  const expected = table.hashes()
  await expect(rows).toHaveCount(expected.length)
  for (const [index, { code, species, weight }] of expected.entries()) {
    await expect(rows.nth(index).getByRole('cell')).toHaveText([
      code,
      species,
      weight
    ])
  }
})
