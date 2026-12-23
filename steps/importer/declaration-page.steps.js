import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { BasePage } from '#pages/base-page.js'
import { CommodityDetailsPage } from '#pages/importer/commodity-details-page.js'
import { ConsignmentDetailsPage } from '#pages/importer/consignment-details-page.js'
import { DeclarationPage } from '#pages/importer/declaration-page.js'
import { ReviewExtractedInformationPage } from '#pages/importer/review-extracted-information-page.js'
import { TransportDetailsPage } from '#pages/importer/transport-details-page.js'

const { When, Then } = createBdd(test)

const journeyPaths = {
  'transport details': TransportDetailsPage.path,
  'consignment details': ConsignmentDetailsPage.path,
  'commodity details': CommodityDetailsPage.path,
  'review extracted information': ReviewExtractedInformationPage.path,
  declaration: DeclarationPage.path
}

function journeyPath(name) {
  const path = journeyPaths[name]
  if (!path) {
    throw new Error(`No journey page is called "${name}"`)
  }
  return path
}

When('I open the {string} page by URL', async ({ page }, name) => {
  await new BasePage(page).open(journeyPath(name))
})

When(
  'I open the {string} page in another tab',
  async ({ context, tabs }, name) => {
    tabs.other = await context.newPage()
    await new BasePage(tabs.other).open(journeyPath(name))
  }
)

When(
  'in another tab I add commodity code {string}, species {string} and weight {string} and save and continue',
  async ({ context, tabs }, code, species, weight) => {
    tabs.other = await context.newPage()
    const details = new CommodityDetailsPage(tabs.other)
    await details.open()
    await details.selectCode(code)
    await details.selectSpecies(species)
    await details.weight().fill(weight)
    await details.addCommodity()
    await details.saveAndContinue()
    await expect(tabs.other).toHaveURL(
      /\/notification\/upload-documents(\?.*)?$/
    )
  }
)

When('I follow the Back link from the declaration', async ({ page }) => {
  await new DeclarationPage(page).backLink().click()
})

When('I tick the declaration', async ({ page }) => {
  const confirmation = new DeclarationPage(page).confirmation()
  await confirmation.check()
  await expect(confirmation).toBeChecked()
})

When(
  'I go back from the declaration using the {string}',
  async ({ page }, route) => {
    if (route === 'Back link') {
      await new DeclarationPage(page).backLink().click()
    } else if (route === 'browser Back') {
      await page.goBack()
    } else {
      throw new Error(`No way back from the declaration is called "${route}"`)
    }
  }
)

When(
  'I save and continue without confirming the declaration',
  async ({ page }) => {
    await new DeclarationPage(page).saveAndContinue()
  }
)

When('I confirm the declaration and submit', async ({ page }) => {
  await new DeclarationPage(page).confirmAndSubmit()
})

When(
  'I confirm the declaration and submit in the other tab',
  async ({ tabs }) => {
    await new DeclarationPage(tabs.other).confirmAndSubmit()
  }
)

Then('I am on the declaration page', async ({ page }) => {
  await expect(page).toHaveURL(/\/notification\/declaration$/)
})

// After a rejected submission the page reloads with a ?result= marker
Then('I remain on the declaration page', async ({ page }) => {
  await expect(page).toHaveURL(/\/notification\/declaration(\?result=[\w-]+)?$/)
})

Then('the page caption is {string}', async ({ page }, caption) => {
  await expect(new DeclarationPage(page).caption()).toHaveText(caption)
})

Then(
  'the only checkbox is {string} and it is not ticked',
  async ({ page }, label) => {
    const declaration = new DeclarationPage(page)
    await expect(declaration.checkboxes()).toHaveCount(1)
    await expect(page.getByRole('checkbox', { name: label })).not.toBeChecked()
  }
)
