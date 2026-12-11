import { BasePage } from '../base-page.js'

export class ConsignmentDetailsPage extends BasePage {
  static path = '/notification/consignment-details'

  async open() {
    await super.open(ConsignmentDetailsPage.path)
  }

  async selectPort(port) {
    await this.page
      .getByRole('combobox', { name: 'What is the port of entry?' })
      .selectOption({ label: port })
  }

  selectedPort() {
    return this.page
      .getByRole('combobox', { name: 'What is the port of entry?' })
      .locator('option:checked')
  }

  // The first option is the empty "choose" entry, so only options with a value are the ports
  portOptions() {
    return this.page
      .getByRole('combobox', { name: 'What is the port of entry?' })
      .locator('option:not([value=""])')
  }

  countryOfExport() {
    return this.page.getByRole('combobox', {
      name: 'Country of export',
      exact: true
    })
  }

  async selectCountry(country) {
    await this.countryOfExport().selectOption({ label: country })
  }

  selectedCountry() {
    return this.countryOfExport().locator('option:checked')
  }

  // Every country offered, as { code, name }, leaving out the empty "Select a country" entry
  async countries() {
    return this.countryOfExport()
      .locator('option:not([value=""])')
      .evaluateAll((options) =>
        options.map((option) => ({
          code: option.value,
          name: option.textContent.trim()
        }))
      )
  }

  chedReference() {
    return this.field('CHED reference')
  }

  chedGuidance() {
    return this.page
      .locator('summary')
      .filter({ hasText: 'How to get a CHED reference' })
  }

  tracesGuidanceLink() {
    return this.page.getByRole('link', {
      name: 'guidance on CHEDs in TRACES NT (opens in a new tab)'
    })
  }

  async enterDate({ day, month, year }) {
    await this.field('Day').fill(day)
    await this.field('Month').fill(month)
    await this.field('Year').fill(year)
  }

  async enterTime(hour, minute) {
    await this.field('Hour').fill(hour)
    await this.field('Minute').fill(minute)
  }

  timeHint(hint) {
    return this.page.getByText(hint)
  }

  // Day, Month, Year, Hour and Minute are all plain text boxes with those labels
  field(label) {
    return this.page.getByRole('textbox', { name: label, exact: true })
  }
}
