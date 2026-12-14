import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { CommodityDetailsPage } from '#pages/importer/commodity-details-page.js'

const { When, Then } = createBdd(test)

async function enterCommodity(details, code, species, weight) {
  if (code) await details.selectCode(code)
  if (species) await details.selectSpecies(species)
  if (weight) await details.weight().fill(weight)
}

When(
  'I enter commodity code {string}, species {string} and weight {string}',
  async ({ page }, code, species, weight) => {
    await enterCommodity(new CommodityDetailsPage(page), code, species, weight)
  }
)

When(
  'I add commodity code {string}, species {string} and weight {string}',
  async ({ page }, code, species, weight) => {
    const details = new CommodityDetailsPage(page)
    await enterCommodity(details, code, species, weight)
    await details.addCommodity()
  }
)

When('I click Add commodity', async ({ page }) => {
  await new CommodityDetailsPage(page).addCommodity()
})

When('I clear the commodity entry fields', async ({ page }) => {
  const details = new CommodityDetailsPage(page)
  await details.commodityCode().fill('')
  await details.commodityCode().press('Escape')
  await details.weight().fill('')
})

When('I add these commodities:', async ({ page }, table) => {
  const details = new CommodityDetailsPage(page)
  for (const { code, species, weight } of table.hashes()) {
    await enterCommodity(details, code, species, weight)
    await details.addCommodity()
  }
})

When('I select commodity code {string}', async ({ page }, code) => {
  await new CommodityDetailsPage(page).selectCode(code)
})

When('I select commodity species {string}', async ({ page }, species) => {
  await new CommodityDetailsPage(page).selectSpecies(species)
})

When('I enter commodity weight {string}', async ({ page }, weight) => {
  await new CommodityDetailsPage(page).weight().fill(weight)
})

When('I dismiss the commodity code options', async ({ page }) => {
  await new CommodityDetailsPage(page).commodityCode().press('Escape')
})

When('I reopen Commodity details by URL', async ({ page }) => {
  await new CommodityDetailsPage(page).open()
  await expect(page).toHaveURL(/\/notification\/commodity-details$/)
})

When('I follow the Back link to Consignment details', async ({ page }) => {
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/\/notification\/consignment-details$/)
})

When(
  'I follow the Back link from review to Commodity details',
  async ({ page }) => {
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL(/\/notification\/commodity-details$/)
  }
)

When(
  'I remove commodity code {string} with species {string}',
  async ({ page }, code, species) => {
    await new CommodityDetailsPage(page)
      .row(code, species)
      .getByRole('button', { name: /^Remove\b/ })
      .click()
  }
)

Then('I am taken to review extracted information', async ({ page }) => {
  await expect(page).toHaveURL(/\/review-extracted-information$/)
})

Then('I remain on Commodity details', async ({ page }) => {
  await expect(page).toHaveURL(/\/notification\/commodity-details$/)
})

Then(
  'the commodity error summary contains only {string}',
  async ({ page }, errors) => {
    await expect(
      new CommodityDetailsPage(page).errorSummary().getByRole('link')
    ).toHaveText(errors.split(' | '))
  }
)

Then('the commodity row count is {int}', async ({ page }, count) => {
  await expect(new CommodityDetailsPage(page).rows()).toHaveCount(count)
})

Then('the commodity table shows:', async ({ page }, table) => {
  const details = new CommodityDetailsPage(page)
  const expected = table.hashes()
  await expect(details.rows()).toHaveCount(expected.length)
  for (const { code, species, weight } of expected) {
    const row = details.row(code, species)
    await expect(
      row.getByRole('cell', { name: weight, exact: true })
    ).toBeVisible()
    await expect(row.getByRole('button', { name: /^Remove\b/ })).toBeVisible()
  }
})

Then(
  'commodity code {string} with species {string} is not in the table',
  async ({ page }, code, species) => {
    await expect(new CommodityDetailsPage(page).row(code, species)).toHaveCount(
      0
    )
  }
)

Then('the commodity entry fields are cleared', async ({ page }) => {
  const details = new CommodityDetailsPage(page)
  await expect(details.commodityCode()).toHaveValue('')
  await expect(details.species()).toHaveText('')
  await expect(details.weight()).toHaveValue('')
})

Then('the species options are {string}', async ({ page }, options) => {
  const details = new CommodityDetailsPage(page)
  await details.species().click()
  await expect
    .poll(async () =>
      (await details.speciesOptions().allTextContents())
        .map((text) => text.trim())
        .sort()
    )
    .toEqual(options.split(' | ').sort())
  await details.species().click()
})
