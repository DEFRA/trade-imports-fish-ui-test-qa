import { BasePage } from '../base-page.js'
import { ConsignmentPage } from './consignment-page.js'

export class EvidencePage extends BasePage {
  static catchCertificatePath(reference, id) {
    return `${ConsignmentPage.path(reference)}/evidence/catch-certificate/${encodeURIComponent(id)}`
  }

  caption() {
    return this.page.locator('.govuk-caption-l')
  }

  summaryValue(key) {
    return this.page
      .locator('.govuk-summary-list__row')
      .filter({
        has: this.page
          .locator('.govuk-summary-list__key')
          .getByText(key, { exact: true })
      })
      .locator('.govuk-summary-list__value')
  }
}
