import { BasePage } from '../base-page.js'
import { ConsignmentPage } from './consignment-page.js'

export class EvidencePage extends BasePage {
  static catchCertificatePath(reference, id) {
    return `${ConsignmentPage.path(reference)}/evidence/catch-certificate/${encodeURIComponent(id)}`
  }

  static originalDocumentPath(reference, id) {
    return `${EvidencePage.catchCertificatePath(reference, id)}/file`
  }

  caption() {
    return this.page.locator('.govuk-caption-l')
  }

  summaryValue(key, scope = this.page) {
    return scope
      .locator('.govuk-summary-list__row')
      .filter({
        has: this.page
          .locator('.govuk-summary-list__key')
          .getByText(key, { exact: true })
      })
      .locator('.govuk-summary-list__value')
  }

  validationStatusTag() {
    return this.summaryValue('Validation status').locator('.govuk-tag')
  }

  speciesTable() {
    return this.page.locator('table.govuk-table').filter({
      has: this.page.getByRole('columnheader', {
        name: 'Product code',
        exact: true
      })
    })
  }

  speciesColumns() {
    return this.speciesTable().locator('thead th')
  }

  async speciesRows() {
    return this.speciesTable()
      .locator('tbody tr')
      .evaluateAll((rows) =>
        rows.map((row) =>
          Array.from(row.querySelectorAll('th, td'), (cell) =>
            cell.textContent.trim()
          )
        )
      )
  }

  sectionTitles() {
    return this.page.locator('.govuk-summary-card__title')
  }

  sectionValue(section, field) {
    const card = this.page.locator('.govuk-summary-card').filter({
      has: this.sectionTitles().getByText(section, { exact: true })
    })
    return this.summaryValue(field, card)
  }

  viewOriginalDocumentLink() {
    return this.page.getByRole('link', {
      name: 'View original document (opens in new tab)',
      exact: true
    })
  }

  link(name) {
    return this.page.getByRole('link', { name, exact: true })
  }

  documentPagination() {
    return this.page.getByRole('navigation', { name: 'Evidence documents' })
  }

  paginationTitles() {
    return this.documentPagination().locator('.govuk-pagination__link-title')
  }

  paginationLabels() {
    return this.documentPagination().locator('.govuk-pagination__link-label')
  }

  paginationLinks() {
    return this.documentPagination().locator('a.govuk-pagination__link')
  }

  paginationLink(direction) {
    return this.paginationLinks().filter({
      has: this.page
        .locator('.govuk-pagination__link-title')
        .getByText(direction, { exact: true })
    })
  }

  formControls() {
    return this.page
      .getByRole('main')
      .locator('form, input, select, textarea, button')
  }
}
