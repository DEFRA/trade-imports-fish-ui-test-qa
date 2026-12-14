import { BasePage } from '../base-page.js'

export class CommodityDetailsPage extends BasePage {
  static path = '/notification/commodity-details'

  async open() {
    await super.open(CommodityDetailsPage.path)
  }

  commodityCode() {
    return this.page.getByRole('combobox', {
      name: 'Commodity code',
      exact: true
    })
  }

  species() {
    return this.page.getByRole('combobox', { name: /^Species\b/ })
  }

  speciesOptions() {
    return this.page.locator('#species-options').getByRole('option')
  }

  weight() {
    return this.page.getByRole('textbox', { name: 'Weight in kilograms' })
  }

  // The commodity picker's script only responds once the page has loaded
  async selectCode(code) {
    await this.page.waitForLoadState('load')
    await this.commodityCode().fill(code)
    await this.page
      .getByRole('option', { name: new RegExp(`^${code}\\b`) })
      .click()
  }

  async selectSpecies(species) {
    await this.species().click()
    await this.speciesOptions()
      .filter({ hasText: new RegExp(`^${RegExp.escape(species)}$`) })
      .click()
  }

  async addCommodity() {
    await this.page.waitForLoadState('load')
    await this.page
      .getByRole('button', { name: 'Add commodity', exact: true })
      .click()
  }

  rows() {
    return this.page
      .getByRole('main')
      .getByRole('table')
      .locator('tbody')
      .getByRole('row')
  }

  row(code, species) {
    return this.rows()
      .filter({ has: this.page.getByRole('cell', { name: code, exact: true }) })
      .filter({
        has: this.page.getByRole('cell', { name: species, exact: true })
      })
  }
}
