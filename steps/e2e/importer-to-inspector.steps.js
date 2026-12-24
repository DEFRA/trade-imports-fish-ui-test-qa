import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ConsignmentPage } from '#pages/inspector/consignment-page.js'
import { DashboardPage } from '#pages/inspector/dashboard-page.js'
import { EvidencePage } from '#pages/inspector/evidence-page.js'
import { SignInPage } from '#pages/inspector/sign-in-page.js'
import { stubPassword, userIdFor } from '../../utils/defra-id-users.js'

// The inspector's part of a tests/e2e/ journey. It runs in `inspectorPage`, while `page` stays
// on the importer service, and checks the notification the importer submitted (entered.reference).
const { When, Then } = createBdd(test)

When(
  'the inspector {string} signs in to the inspector service',
  async ({ inspectorPage }, userName) => {
    const signInPage = new SignInPage(inspectorPage)
    await signInPage.open()
    await signInPage.signIn(userIdFor(userName), stubPassword())
    await expect(inspectorPage).toHaveURL(
      (url) => url.pathname === DashboardPage.path
    )
  }
)

When(
  'the inspector searches the {string} tab for my notification',
  async ({ inspectorPage, entered }, tabName) => {
    await new DashboardPage(inspectorPage).search(tabName, entered.reference)
  }
)

When(
  'the inspector opens my notification from the {string} results',
  async ({ inspectorPage, entered }, tabName) => {
    const dashboard = new DashboardPage(inspectorPage)
    await dashboard
      .referenceIn(dashboard.notification(tabName, entered.reference))
      .click()
  }
)

When(
  'the inspector selects the catch certificate in the Documents insights',
  async ({ inspectorPage, entered }) => {
    await new ConsignmentPage(inspectorPage)
      .catchCertificateLink(entered.catchCertificate)
      .click()
  }
)

When(
  'the inspector selects View original document',
  async ({ inspectorPage, tabs }) => {
    const [popup] = await Promise.all([
      inspectorPage.waitForEvent('popup'),
      new EvidencePage(inspectorPage).viewOriginalDocumentLink().click()
    ])
    tabs.originalDocument = popup
  }
)

Then(
  'the inspector sees my notification with the status {string}',
  async ({ inspectorPage, entered }, status) => {
    const consignment = new ConsignmentPage(inspectorPage)
    await expect(inspectorPage).toHaveURL(
      (url) => url.pathname === ConsignmentPage.path(entered.reference)
    )
    await expect(consignment.pageHeading()).toHaveText(
      `Consignment ${entered.reference}`
    )
    await expect(consignment.statusTag()).toHaveText(status)
  }
)

// entered.date is the UK date the importer typed, so it is compared as a calendar date
Then(
  'the inspector sees the arrival date I entered, at {string} at port {string}',
  async ({ inspectorPage, entered }, time, port) => {
    const consignment = new ConsignmentPage(inspectorPage)
    const arrival = consignment.summaryValue('Estimated arrival')
    await expect(arrival).toHaveText(
      /^\d{1,2} [A-Za-z]{3,4} \d{4}, \d{1,2}:\d{2} ?[ap]m$/
    )
    const [shownDate, shownTime] = (await arrival.innerText()).split(', ')
    const { day, month, year } = entered.date
    expect(new Date(Date.parse(`${shownDate} UTC`)).toISOString()).toBe(
      new Date(Date.UTC(year, month - 1, day)).toISOString()
    )
    expect(shownTime).toBe(time)
    await expect(consignment.summaryDetail('Estimated arrival')).toHaveText(
      port
    )
  }
)

Then(
  'the inspector sees these consignment summary values:',
  async ({ inspectorPage }, dataTable) => {
    const consignment = new ConsignmentPage(inspectorPage)
    for (const { summary, value, detail } of dataTable.hashes()) {
      await expect(consignment.summaryValue(summary)).toHaveText(value)
      await expect(consignment.summaryDetail(summary)).toHaveText(
        detail ? [detail] : []
      )
    }
  }
)

Then(
  'the inspector sees these commodity weight comparison rows:',
  async ({ inspectorPage }, dataTable) => {
    const consignment = new ConsignmentPage(inspectorPage)
    const [columns, ...rows] = dataTable.raw()
    await expect(consignment.weightComparisonColumns()).toHaveText(columns)
    expect(await consignment.weightComparisonRows()).toEqual(rows)
  }
)

// The certificate is identified by the ID the uploader gave the file, which only the inspector sees
Then(
  'the inspector sees {int} catch certificate linked in the Documents insights',
  async ({ inspectorPage, entered }, count) => {
    const links = new ConsignmentPage(inspectorPage).catchCertificateLinks()
    await expect(links).toHaveCount(count)
    entered.catchCertificate = await links.first().innerText()
    await expect(links.first()).toHaveAttribute(
      'href',
      EvidencePage.catchCertificatePath(
        entered.reference,
        entered.catchCertificate
      )
    )
  }
)

Then(
  'the inspector sees the evidence summary of the catch certificate for my notification',
  async ({ inspectorPage, entered }) => {
    const evidence = new EvidencePage(inspectorPage)
    const id = entered.catchCertificate
    await expect(inspectorPage).toHaveURL(
      (url) =>
        url.pathname ===
        EvidencePage.catchCertificatePath(entered.reference, id)
    )
    await expect(evidence.caption()).toHaveText('Catch certificate')
    await expect(evidence.pageHeading()).toHaveText(id)
    await expect(evidence.summaryValue('Consignment reference')).toHaveText(
      entered.reference
    )
  }
)

// Only checks that the original document opens in a new tab. By user decision (23/12/2026), the
// response status and PDF content are not asserted while View original document returns 500 on
// CDP test. Once that is fixed, add the checks from evidence-summary.steps.js (200,
// application/pdf, %PDF- bytes) here and remove @fixme from EV-06 in evidence-summary.feature.
Then(
  'the original document of the catch certificate opens in a new inspector tab',
  async ({ tabs, entered }) => {
    await expect(tabs.originalDocument).toHaveURL(
      (url) =>
        url.pathname ===
        EvidencePage.originalDocumentPath(
          entered.reference,
          entered.catchCertificate
        )
    )
  }
)
