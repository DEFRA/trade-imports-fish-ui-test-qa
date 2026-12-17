import { BasePage } from '../base-page.js'
import { ConsignmentPage } from './consignment-page.js'

export class NotificationHistoryPage extends BasePage {
  static path(reference) {
    return `${ConsignmentPage.path(reference)}/history`
  }

  caption() {
    return this.page.locator('.govuk-caption-l')
  }
}
