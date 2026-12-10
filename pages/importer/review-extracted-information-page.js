import { BasePage } from '../base-page.js'

export class ReviewExtractedInformationPage extends BasePage {
  static path = '/notification/review-extracted-information'

  async open() {
    await super.open(ReviewExtractedInformationPage.path)
  }

  commodityDetails() {
    return this.page.locator('.govuk-summary-card').filter({
      has: this.page.getByRole('heading', {
        name: 'Commodity details',
        exact: true
      })
    })
  }

  changeCommodityDetails() {
    return this.commodityDetails().getByRole('link', {
      name: /^Change\b/
    })
  }

  commodityRows() {
    return this.commodityDetails()
      .getByRole('table')
      .locator('tbody')
      .getByRole('row')
  }
}
