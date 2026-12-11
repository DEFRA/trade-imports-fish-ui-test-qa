import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ConsignmentDetailsPage } from '#pages/importer/consignment-details-page.js'
import { arrivalDate, arrivalDateTimeFromNow } from '../../utils/dates.js'
import { isEu, pickRandom } from '#utils/countries.js'

const { Given, When, Then } = createBdd(test)

Given('I reopen the consignment details page', async ({ page }) => {
  await new ConsignmentDetailsPage(page).open()
})

// Entry steps record what was entered in `entered`, so the database check can compare against it

When('I select the port of entry {string}', async ({ page, entered }, port) => {
  await new ConsignmentDetailsPage(page).selectPort(port)
  entered.port = port
})

Given('I have entered valid arrival details', async ({ page, entered }) => {
  const details = new ConsignmentDetailsPage(page)
  entered.port = 'Dover'
  entered.date = arrivalDate('tomorrow')
  entered.time = '09:30'
  await details.selectPort(entered.port)
  await details.enterDate(entered.date)
  await details.enterTime('09', '30')
})

async function selectCountry(page, entered, country) {
  await new ConsignmentDetailsPage(page).selectCountry(country.name)
  entered.country = country
}

When(
  'I select {string} as the country of export',
  async ({ page, entered }, name) => {
    const details = new ConsignmentDetailsPage(page)
    await details.selectCountry(name)
    const code = await details.countryOfExport().inputValue()
    entered.country = { code, name }
  }
)

// Picks from every country offered, so each run can use a different one. The choice is
// added to the test report so a failure can be repeated with the same country.
When(
  /^I select a random (EU|non-EU) country as the country of export$/,
  async ({ page, entered, $testInfo }, pot) => {
    const countries = await new ConsignmentDetailsPage(page).countries()
    const inPot = countries.filter(({ code }) => isEu(code) === (pot === 'EU'))
    expect(inPot, `No ${pot} countries are offered`).not.toHaveLength(0)
    const country = pickRandom(inPot)
    $testInfo.annotations.push({
      type: `${pot} country of export`,
      description: `${country.name} (${country.code})`
    })
    entered[pot] = country
    await selectCountry(page, entered, country)
  }
)

When(
  /^I select the same (EU|non-EU) country again as the country of export$/,
  async ({ page, entered }, pot) => {
    await selectCountry(page, entered, entered[pot])
  }
)

When(
  'I enter the CHED reference {string}',
  async ({ page, entered }, reference) => {
    await new ConsignmentDetailsPage(page).chedReference().fill(reference)
    entered.ched = reference
  }
)

Then(
  'the selected country of export is {string}',
  async ({ page }, country) => {
    await expect(new ConsignmentDetailsPage(page).selectedCountry()).toHaveText(
      country
    )
  }
)

Then(
  'the selected country of export is the one I chose',
  async ({ page, entered }) => {
    await expect(new ConsignmentDetailsPage(page).selectedCountry()).toHaveText(
      entered.country.name
    )
  }
)

Then('the CHED reference field is hidden', async ({ page }) => {
  const details = new ConsignmentDetailsPage(page)
  await expect(details.chedReference()).toBeHidden()
  await expect(details.chedGuidance()).toBeHidden()
})

Then('the CHED reference field contains {string}', async ({ page }, value) => {
  const field = new ConsignmentDetailsPage(page).chedReference()
  await expect(field).toBeVisible()
  await expect(field).toHaveValue(value)
})

Then(
  'the CHED reference field has an example and keyboard-accessible TRACES NT guidance',
  async ({ page }) => {
    const details = new ConsignmentDetailsPage(page)
    await expect(details.chedReference()).toHaveAccessibleDescription(
      'For example, CHEDP.GB.2026.1234567'
    )
    await details.chedGuidance().press('Enter')
    const link = details.tracesGuidanceLink()
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute(
      'href',
      'https://webgate.ec.europa.eu/imsoc-guide/tracesnt-help/Content/en/documents-certificates/ched.html'
    )
  }
)

Then(
  'the {string} error links to the field and says {string}',
  async ({ page }, fieldId, message) => {
    const details = new ConsignmentDetailsPage(page)
    const link = details.errorSummary().getByRole('link', {
      name: message,
      exact: true
    })
    await expect(link).toHaveAttribute('href', `#${fieldId}`)
    await expect(page.locator(`#${fieldId}-error`)).toContainText(message)
    const field = page.locator(`#${fieldId}`)
    await expect(field).toHaveAccessibleDescription(
      new RegExp(RegExp.escape(message))
    )
    await link.click()
    await expect(field).toBeFocused()
  }
)

// For dates that depend on today, use the step below instead
When(
  'I enter the arrival date day {string} month {string} year {string}',
  async ({ page }, day, month, year) => {
    await new ConsignmentDetailsPage(page).enterDate({ day, month, year })
  }
)

When(
  'I enter the arrival date of {string}',
  async ({ page, entered }, when) => {
    entered.date = arrivalDate(when)
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(
      !entered.date,
      'No UK clock change safely within the arrival window'
    )
    await new ConsignmentDetailsPage(page).enterDate(entered.date)
  }
)

async function enterArrivalFromNow(page, entered, minutes) {
  const { hour, minute, ...date } = arrivalDateTimeFromNow(minutes)
  const consignmentDetailsPage = new ConsignmentDetailsPage(page)
  await consignmentDetailsPage.enterDate(date)
  await consignmentDetailsPage.enterTime(hour, minute)
  entered.date = date
  entered.time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
  return date
}

When(
  'I enter an arrival date and time {int} minutes from now',
  async ({ page, entered }, minutes) => {
    await enterArrivalFromNow(page, entered, minutes)
  }
)

// Skipped late in the evening, when 3 hours from now is already tomorrow
When(
  'I enter today as the arrival date with a time 3 hours from now',
  async ({ page, entered }) => {
    const date = await enterArrivalFromNow(page, entered, 180)
    const today = arrivalDate('today')
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(
      date.day !== today.day || date.month !== today.month,
      'Three hours from now is not today'
    )
  }
)

When(
  'I enter the arrival time hour {string} minute {string}',
  async ({ page, entered }, hour, minute) => {
    await new ConsignmentDetailsPage(page).enterTime(hour, minute)
    entered.time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
  }
)

When('I save and continue', async ({ page }) => {
  await new ConsignmentDetailsPage(page).saveAndContinue()
})

Then('I am on the consignment details page', async ({ page }) => {
  await expect(page).toHaveURL(/\/notification\/consignment-details$/)
})

Then('I am redirected to commodity details', async ({ page }) => {
  await expect(page).toHaveURL(/\/notification\/commodity-details$/)
})

Then('the arrival time hint says {string}', async ({ page }, hint) => {
  await expect(new ConsignmentDetailsPage(page).timeHint(hint)).toBeVisible()
})

Then('the port of entry is {string}', async ({ page }, port) => {
  await expect(new ConsignmentDetailsPage(page).selectedPort()).toHaveText(port)
})

Then('the port of entry options are {string}', async ({ page }, ports) => {
  await expect(new ConsignmentDetailsPage(page).portOptions()).toHaveText(
    ports.split(', ')
  )
})

Then('the arrival date is the date I entered', async ({ page, entered }) => {
  const consignmentDetailsPage = new ConsignmentDetailsPage(page)
  const { day, month, year } = entered.date
  await expect(consignmentDetailsPage.field('Day')).toHaveValue(day)
  await expect(consignmentDetailsPage.field('Month')).toHaveValue(month)
  await expect(consignmentDetailsPage.field('Year')).toHaveValue(year)
})

Then(
  'the arrival time is hour {string} minute {string}',
  async ({ page }, hour, minute) => {
    const consignmentDetailsPage = new ConsignmentDetailsPage(page)
    await expect(consignmentDetailsPage.field('Hour')).toHaveValue(hour)
    await expect(consignmentDetailsPage.field('Minute')).toHaveValue(minute)
  }
)
