import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { ukTimeToUtc } from '#utils/dates.js'
import { exportRegion } from '#utils/countries.js'

const { Then } = createBdd(test)

// Mirrors the importer test users' organisations and transport method values
const ORGANISATIONS = {
  'North Quay Importer': 'test-org-north-quay-seafood',
  'Westhaven Importer': 'test-org-westhaven-fish-imports',
  'Harbourgate Import Agent': 'test-org-harbourgate-customs-services'
}
const TRANSPORT_MODES = {
  'Ship or vessel': 'VESSEL',
  'Air freight': 'AIR_FREIGHT',
  'Road vehicle': 'ROAD_VEHICLE'
}

// Without MONGO_URI (as on CDP) the database checks are not run. Each check shows as a
// skipped step in the report, and the test is annotated
async function dbCheckNotRun(newNotifications, testInfo) {
  if (newNotifications) {
    return false
  }
  if (!testInfo.annotations.some(({ type }) => type === 'database check')) {
    testInfo.annotations.push({
      type: 'database check',
      description: 'Not run: MONGO_URI is not set'
    })
  }

  await test.step('Database check skipped: MONGO_URI is not set', (step) =>
    step.skip())

  return true
}

// Counts are only reliable when scenarios run one at a time (see playwright.config.js)
Then(
  'the database holds {int} new notification(s)',
  async ({ newNotifications, $testInfo }, count) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    await expect.poll(async () => (await newNotifications()).length).toBe(count)
  }
)

// Compares the whole transport section, so unexpected transport fields also fail
Then(
  'the database holds a draft for {string} with transport method {string}',
  async ({ newNotifications, $testInfo }, user, method) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    await expect
      .poll(async () =>
        (await newNotifications()).map((saved) => ({
          status: saved.status,
          organisationId: saved.organisationId,
          transport: saved.notification?.transport
        }))
      )
      .toContainEqual({
        status: 'DRAFT',
        organisationId: ORGANISATIONS[user],
        transport: { mode: TRANSPORT_MODES[method] }
      })
  }
)

// Commodity details: the commodities section only

// Each commodity scenario has exactly one draft, created when transport was saved
async function expectDraftCommodities(newNotifications, expected) {
  await expect
    .poll(async () =>
      (await newNotifications()).map(
        ({ notification = {} }) => notification.commodities
      )
    )
    .toEqual([expected])
}

// Rows are grouped by commodity code in the order they were added, with the total
// weight per code. Description, species code and scientific name come from reference
// data, so they are not compared
function expectedCommodities(rows) {
  const byCode = new Map()
  for (const { code, species, weight } of rows) {
    if (!byCode.has(code)) byCode.set(code, [])
    byCode.get(code).push({ commonName: species, netWeightKg: Number(weight) })
  }
  return [...byCode].map(([code, species]) =>
    expect.objectContaining({
      commodityCode: code,
      species: species.map((entry) => expect.objectContaining(entry)),
      totalNetWeightKg: Number(
        species
          .reduce((sum, { netWeightKg }) => sum + netWeightKg, 0)
          .toFixed(3)
      )
    })
  )
}

Then(
  'the saved notification in the database holds the commodities:',
  async ({ newNotifications, $testInfo }, table) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    await expectDraftCommodities(
      newNotifications,
      expectedCommodities(table.hashes())
    )
  }
)

// Commodities are only saved by Save and continue; Add commodity changes the page only
Then(
  'the draft in the database has no commodities',
  async ({ newNotifications, $testInfo }) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    await expectDraftCommodities(newNotifications, undefined)
  }
)

// Consignment details: arrival, country of export and CHED reference only

// Each consignment scenario has exactly one draft, created when transport was saved
async function expectDraftConsignment(newNotifications, expected) {
  await expect
    .poll(async () =>
      (await newNotifications()).map(({ notification = {} }) => ({
        arrival: notification.arrival,
        countryOfExport: notification.countryOfExport,
        exportRegion: notification.exportRegion,
        ched: notification.ched
      }))
    )
    .toEqual([expect.objectContaining(expected)])
}

function storedDate({ day, month, year }) {
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

Then(
  'the draft in the database has no consignment details',
  async ({ newNotifications, $testInfo }) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    await expectDraftConsignment(newNotifications, {
      arrival: undefined,
      countryOfExport: undefined,
      exportRegion: undefined,
      ched: undefined
    })
  }
)

// Compares the whole consignment section with what was entered. The backend also stores
// the arrival as a UTC instant, and keeps a CHED reference only for countries outside the EU
Then(
  'the draft in the database holds the consignment details I entered',
  async ({ newNotifications, $testInfo, entered }) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    const { port, date, time, country, ched } = entered
    const region = exportRegion(country.code)
    await expectDraftConsignment(newNotifications, {
      arrival: {
        portOfEntry: port.toUpperCase(),
        expectedArrivalDate: storedDate(date),
        expectedArrivalTime: time,
        expectedArrivalAt: ukTimeToUtc(date, time)
      },
      countryOfExport: country.code,
      exportRegion: region,
      ched: region === 'REST_OF_WORLD' ? { reference: ched } : undefined
    })
  }
)

Then(
  'the arrival in the database is at {string} UTC on the date I entered',
  async ({ newNotifications, $testInfo, entered }, time) => {
    if (await dbCheckNotRun(newNotifications, $testInfo)) return
    const instant = new Date(`${storedDate(entered.date)}T${time}:00Z`)
    await expectDraftConsignment(newNotifications, {
      arrival: expect.objectContaining({ expectedArrivalAt: instant })
    })
  }
)
