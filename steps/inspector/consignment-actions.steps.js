import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { AccountPage } from '#pages/inspector/account-page.js'
import { ConsignmentPage } from '#pages/inspector/consignment-page.js'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'

const { Given, When, Then } = createBdd(test)

const listFrom = (dataTable) => dataTable.raw().map(([value]) => value)

Given(
  'I open consignment {string}',
  async ({ page, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    const consignment = new ConsignmentPage(page)
    await consignment.open(reference)
    await expect(consignment.pageHeading()).toHaveText(
      `Consignment ${reference}`
    )
  }
)

Given(
  'I record the consignment status and recent changes',
  async ({ page, entered }) => {
    const consignment = new ConsignmentPage(page)
    await expect(consignment.statusTag()).toBeVisible()
    entered.consignmentStatus = (
      await consignment.statusTag().innerText()
    ).trim()
    entered.recentChanges = (
      await consignment.recentChanges().innerText()
    ).trim()
  }
)

When('I select the {string} action', async ({ page }, name) => {
  await new ConsignmentPage(page).chooseAction(name)
})

When(
  'I give any other answers the {string} action requires',
  async ({ page }, name) => {
    const consignment = new ConsignmentPage(page)
    const confirmations = {
      'Issue a decision': consignment.decisionConfirmation(),
      'Request more information': consignment.informationConfirmation(),
      'Refer to enforcement': consignment.enforcementConfirmation()
    }
    if (name === 'Issue a decision') {
      await consignment.outcome('Satisfactory').check()
    }
    await confirmations[name]?.check()
  }
)

When(
  'I enter notes of {int} characters in the Notes field',
  async ({ page }, length) => {
    await new ConsignmentPage(page).notes().fill('n'.repeat(length))
  }
)

When('I reload the page', async ({ page }) => {
  await page.reload()
  await page.waitForLoadState('load')
})

When('I sign out from my inspector account', async ({ page }) => {
  const account = new AccountPage(page)
  await account.open()
  await account.signOut()
  await expect(new SignInPage(page).pageHeading()).toHaveText(
    SignInPage.heading
  )
})

When('I select the {string} outcome', async ({ page }, name) => {
  await new ConsignmentPage(page).outcome(name).check()
})

When('I select {string} in the Actions section', async ({ page }, name) => {
  await new ConsignmentPage(page).actionsToggle(name).click()
})

When('I enter {string} in the Notes field', async ({ page }, text) => {
  await new ConsignmentPage(page).notes().fill(text)
})

When('I clear the Notes field', async ({ page }) => {
  await new ConsignmentPage(page).notes().clear()
})

When('I select the decision confirmation', async ({ page }) => {
  await new ConsignmentPage(page).decisionConfirmation().check()
})

When('I deselect the decision confirmation', async ({ page }) => {
  await new ConsignmentPage(page).decisionConfirmation().uncheck()
})

// Recorded so scenarios can prove client-side validation blocked submission
When('I submit the action', async ({ page, entered }) => {
  if (!entered.postedPaths) {
    page.on('request', (request) => {
      if (request.method() === 'POST') {
        entered.postedPaths.push(new URL(request.url()).pathname)
      }
    })
  }
  entered.postedPaths = []
  await new ConsignmentPage(page).submit()
})

Then(
  'the Actions section is displayed beneath the {string} section',
  async ({ page }, sectionName) => {
    const consignment = new ConsignmentPage(page)
    const section = consignment.section(sectionName)
    await expect(section).toBeVisible()
    await expect(consignment.actionsGroup()).toBeVisible()

    const above = await section.boundingBox()
    const actions = await consignment.actionsGroup().boundingBox()
    expect(actions.y).toBeGreaterThanOrEqual(above.y + above.height)
  }
)

Then('the visible actions are:', async ({ page }, dataTable) => {
  await expect(new ConsignmentPage(page).visibleActionLabels()).toHaveText(
    listFrom(dataTable)
  )
})

Then(
  'the {string} control is visible in the Actions section',
  async ({ page }, name) => {
    await expect(new ConsignmentPage(page).actionsToggle(name)).toBeVisible()
  }
)

Then(
  'the {string} control is not visible in the Actions section',
  async ({ page }, name) => {
    await expect(new ConsignmentPage(page).actionsToggle(name)).toBeHidden()
  }
)

Then('only the {string} action is selected', async ({ page }, name) => {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.action(name)).toBeChecked()
  await expect(
    consignment.actionRadios().and(page.locator(':checked'))
  ).toHaveCount(1)
})

Then('the documentary check outcomes are not displayed', async ({ page }) => {
  await expect(new ConsignmentPage(page).outcomeGroup()).toBeHidden()
})

Then('the documentary check outcomes are:', async ({ page }, dataTable) => {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.outcomeGroup()).toBeVisible()
  await expect(consignment.outcomeLabels()).toHaveText(listFrom(dataTable))
})

Then('only the {string} outcome is selected', async ({ page }, name) => {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.outcome(name)).toBeChecked()
  await expect(
    consignment.outcomeRadios().and(page.locator(':checked'))
  ).toHaveCount(1)
})

Then('no documentary check outcome is selected', async ({ page }) => {
  await expect(
    new ConsignmentPage(page).outcomeRadios().and(page.locator(':checked'))
  ).toHaveCount(0)
})

Then('the error summary lists only {string}', async ({ page }, message) => {
  await expect(new ConsignmentPage(page).errorSummaryItems()).toHaveText([
    message
  ])
})

Then('the only field error says {string}', async ({ page }, message) => {
  const errors = new ConsignmentPage(page).fieldError()
  await expect(errors).toHaveCount(1)
  await expect(errors).toContainText(message)
})

Then(
  'the action for consignment {string} is not submitted',
  async ({ page, entered, consignments }, consignmentReference) => {
    const reference = await consignments.resolve(consignmentReference)
    expect(entered.postedPaths).not.toContain(
      ConsignmentPage.actionPath(reference)
    )
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === ConsignmentPage.path(reference) &&
        !url.searchParams.has('errorToken') &&
        !url.searchParams.has('successToken')
    )
    await expect(new ConsignmentPage(page).successBanner()).toHaveCount(0)
  }
)

Then('the Notes field contains {string}', async ({ page }, text) => {
  await expect(new ConsignmentPage(page).notes()).toHaveValue(text)
})

Then('the Notes field is empty', async ({ page }) => {
  await expect(new ConsignmentPage(page).notes()).toHaveValue('')
})

Then('the decision confirmation is not displayed', async ({ page }) => {
  await expect(new ConsignmentPage(page).decisionConfirmation()).toBeHidden()
})

Then('the decision confirmation says {string}', async ({ page }, text) => {
  const consignment = new ConsignmentPage(page)
  await expect(consignment.decisionConfirmation()).toBeVisible()
  await expect(consignment.decisionConfirmationLabel()).toHaveText(text)
})

Then('the decision confirmation is selected', async ({ page }) => {
  await expect(new ConsignmentPage(page).decisionConfirmation()).toBeChecked()
})

Then('the decision confirmation is not selected', async ({ page }) => {
  await expect(
    new ConsignmentPage(page).decisionConfirmation()
  ).not.toBeChecked()
})

Then(
  'the success banner says {string}',
  async ({ page, consignments }, message) => {
    await expect(new ConsignmentPage(page).successBanner()).toContainText(
      await consignments.resolve(message)
    )
  }
)

Then(
  'the consignment status and recent changes are unchanged',
  async ({ page, entered }) => {
    const consignment = new ConsignmentPage(page)
    await expect(consignment.statusTag()).toHaveText(entered.consignmentStatus)
    await expect(consignment.recentChanges()).toHaveText(entered.recentChanges)
  }
)

Then(
  'notification {string} in the {string} results still shows the recorded status',
  async ({ page, entered, consignments }, consignmentReference, tabName) => {
    const reference = await consignments.resolve(consignmentReference)
    const dashboard = new DashboardPage(page)
    await expect(
      dashboard.notificationStatusTag(
        dashboard.notification(tabName, reference)
      )
    ).toHaveText(entered.consignmentStatus)
  }
)
