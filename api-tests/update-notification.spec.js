/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["saveCommodities", "expectCommodityRejection"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { arrivalDate } from '../utils/dates.js'
import { createNotification, organisationId } from './notifications.js'

const transport = { mode: 'VESSEL' }
const ched = { reference: 'CHEDP.GB.2026.1234567' }
const euExport = { countryOfExport: 'FR' }
const restOfWorldExport = { countryOfExport: 'JP', ched }
const validationErrorType =
  'https://api.cdp.defra.cloud/problems/validation-error'

// The API takes one YYYY-MM-DD string, unlike the UI's separate date inputs.
function arrivalOn(
  { year, month, day },
  expectedArrivalTime,
  portOfEntry = 'DOVER'
) {
  return {
    portOfEntry,
    expectedArrivalDate: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
    expectedArrivalTime
  }
}

async function createDraft(request) {
  const response = await createNotification(request, randomUUID(), {
    transport
  })
  expect(response.status()).toBe(201)
  const { id } = await response.json()
  return id
}

function patchNotification(request, id, notification, owner = organisationId) {
  return request.patch(`/notifications/${id}`, {
    data: { organisationId: owner, notification },
    maxRedirects: 0
  })
}

// Read the draft back separately to check what the API actually saved.
async function getSavedDraft(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
  const saved = await response.json()
  expect(saved).toMatchObject({ id, organisationId, status: 'DRAFT' })
  return saved
}

async function getSavedNotification(request, id) {
  return (await getSavedDraft(request, id)).notification
}

// Transport Details
// Change a vessel draft to ROAD_VEHICLE using the same organisation.
// PATCH must return 200, and GET must show the new transport mode on that draft.
test('API-TRANSPORT-01: updating the transport mode with the same organisation returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const change = { transport: { mode: 'ROAD_VEHICLE' } }
  const response = await patchNotification(request, id, change)

  expect(response.status()).toBe(200)
  expect(await getSavedNotification(request, id)).toMatchObject(change)
})

// Try the same transport change with test-org-other instead of the draft's organisation.
// PATCH must return 409, and GET must show the original notification is unchanged.
test('API-TRANSPORT-02: updating a draft with a different organisation returns 409 and leaves it unchanged', async ({
  request
}) => {
  const id = await createDraft(request)
  const original = await getSavedNotification(request, id)
  const response = await patchNotification(
    request,
    id,
    { transport: { mode: 'ROAD_VEHICLE' } },
    'test-org-other'
  )

  expect(response.status()).toBe(409)
  expect(await getSavedNotification(request, id)).toEqual(original)
})

// Consignment Details
// Save a Dover arrival at 01:30 on the autumn clock-change date, when that local time occurs twice.
// GET must show the first occurrence, 00:30 UTC, rather than the second one at 01:30 UTC.
test('API-CONSIGNMENT-01: saving a repeated autumn arrival time uses the first 01:30 occurrence', async ({
  request
}) => {
  const date = arrivalDate('the next UK autumn clock change')
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(!date, 'No UK autumn clock change safely within the arrival window')

  const arrival = arrivalOn(date, '01:30')
  const id = await createDraft(request)
  const response = await patchNotification(request, id, { arrival })

  expect(response.status()).toBe(200)
  expect(await getSavedNotification(request, id)).toMatchObject({
    arrival: {
      ...arrival,
      // The first 01:30 is in BST; the second would be 01:30 UTC.
      expectedArrivalAt: `${arrival.expectedArrivalDate}T00:30:00Z`
    }
  })
})

// Try saving a Dover arrival at 01:30 on the spring clock-change date, when that time is skipped.
// PATCH must return a time validation error, and GET must show no arrival was saved.
test('API-CONSIGNMENT-02: saving a skipped spring arrival time returns 400 and does not save it', async ({
  request
}) => {
  const date = arrivalDate('the next UK spring clock change')
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(!date, 'No UK spring clock change safely within the arrival window')

  const id = await createDraft(request)
  const response = await patchNotification(request, id, {
    arrival: arrivalOn(date, '01:30')
  })

  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    type: validationErrorType,
    errors: {
      'notification.arrival.expectedArrivalTime':
        'Expected arrival time does not exist on this date because the UK clocks go forward'
    }
  })
  expect(await getSavedNotification(request, id)).not.toHaveProperty('arrival')
})

// Save Dover at midnight the day after tomorrow, then change it to Tilbury at 23:59 tomorrow.
// GET after each PATCH must show the latest arrival details on the same vessel draft.
test('API-CONSIGNMENT-03: saving and amending arrival details preserves the draft and transport', async ({
  request
}) => {
  const id = await createDraft(request)
  const firstArrival = arrivalOn(arrivalDate('the day after tomorrow'), '00:00')
  const amendedArrival = arrivalOn(arrivalDate('tomorrow'), '23:59', 'TILBURY')

  for (const arrival of [firstArrival, amendedArrival]) {
    const response = await patchNotification(request, id, { arrival })

    expect(response.status()).toBe(200)
    expect(await getSavedNotification(request, id)).toMatchObject({
      transport,
      arrival
    })
  }
})

// Start with an otherwise valid Dover arrival for tomorrow at noon.
// Each case expects 400 with errors on the listed fields. Undefined values are omitted from the JSON.
for (const { testId, reason, changes, fields } of [
  {
    // Send an empty arrival object; expect errors for the port, date and time.
    testId: 'API-CONSIGNMENT-04',
    reason: 'an empty arrival section',
    changes: {
      portOfEntry: undefined,
      expectedArrivalDate: undefined,
      expectedArrivalTime: undefined
    },
    fields: ['portOfEntry', 'expectedArrivalDate', 'expectedArrivalTime']
  },
  {
    // Omit just the port while keeping the date and time.
    testId: 'API-CONSIGNMENT-05',
    reason: 'a missing port',
    changes: { portOfEntry: undefined },
    fields: ['portOfEntry']
  },
  {
    // Omit just the date while keeping the port and time.
    testId: 'API-CONSIGNMENT-06',
    reason: 'a missing arrival date',
    changes: { expectedArrivalDate: undefined },
    fields: ['expectedArrivalDate']
  },
  {
    // Omit just the time while keeping the port and date.
    testId: 'API-CONSIGNMENT-07',
    reason: 'a missing arrival time',
    changes: { expectedArrivalTime: undefined },
    fields: ['expectedArrivalTime']
  },
  {
    // Send 31 February 2027, a correctly formatted date that does not exist.
    testId: 'API-CONSIGNMENT-08',
    reason: 'an impossible calendar date',
    changes: { expectedArrivalDate: '2027-02-31' },
    fields: ['expectedArrivalDate']
  },
  {
    // Send 27-01-01 with a two-digit year instead of YYYY-MM-DD.
    testId: 'API-CONSIGNMENT-09',
    reason: 'a malformed arrival year',
    changes: { expectedArrivalDate: '27-01-01' },
    fields: ['expectedArrivalDate']
  },
  {
    // Send 24:00; the latest valid hour is 23.
    testId: 'API-CONSIGNMENT-10',
    reason: 'an invalid arrival hour',
    changes: { expectedArrivalTime: '24:00' },
    fields: ['expectedArrivalTime']
  },
  {
    // Send 09:60; the latest valid minute is 59.
    testId: 'API-CONSIGNMENT-11',
    reason: 'an invalid arrival minute',
    changes: { expectedArrivalTime: '09:60' },
    fields: ['expectedArrivalTime']
  }
]) {
  test(`${testId}: saving ${reason} returns 400`, async ({ request }) => {
    const id = await createDraft(request)
    const response = await patchNotification(request, id, {
      arrival: { ...arrivalOn(arrivalDate('tomorrow'), '12:00'), ...changes }
    })

    expect(response.status()).toBe(400)
    expect(await response.json()).toMatchObject({
      type: validationErrorType,
      errors: Object.fromEntries(
        fields.map((field) => [
          `notification.arrival.${field}`,
          expect.any(String)
        ])
      )
    })
  })
}

// Try saving an arrival at Dover at noon yesterday. Expect a 400 error for an arrival in the past.
test('API-CONSIGNMENT-12: saving an arrival in the past returns 400', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, {
    arrival: arrivalOn(arrivalDate('yesterday'), '12:00')
  })

  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    type: validationErrorType,
    errors: {
      'notification.arrival.expectedArrivalTime':
        'Expected arrival must not be in the past'
    }
  })
})

// Save France (FR) without a CHED. GET must show region EU, no CHED, and the original vessel transport.
test('API-CONSIGNMENT-13: saving an EU country without a CHED returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, euExport)

  expect(response.status()).toBe(200)
  const saved = await getSavedNotification(request, id)
  expect(saved).toMatchObject({ transport, ...euExport, exportRegion: 'EU' })
  expect(saved).not.toHaveProperty('ched')
})

// Save Japan (JP) with CHEDP.GB.2026.1234567.
// GET must return the CHED, the derived REST_OF_WORLD region and unchanged vessel transport.
test('API-CONSIGNMENT-14: saving a rest-of-world country with a valid CHED returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, restOfWorldExport)

  expect(response.status()).toBe(200)
  expect(await getSavedNotification(request, id)).toMatchObject({
    transport,
    ...restOfWorldExport,
    exportRegion: 'REST_OF_WORLD'
  })
})

// Save Japan with a valid CHED, then switch to France. GET must show EU and no CHED.
// Trying to switch back to Japan without a CHED must return 400 and leave the France details unchanged.
test('API-CONSIGNMENT-15: changing from a rest-of-world country to an EU country removes the saved CHED', async ({
  request
}) => {
  const id = await createDraft(request)
  const initial = await patchNotification(request, id, restOfWorldExport)
  expect(initial.status()).toBe(200)

  const response = await patchNotification(request, id, euExport)

  expect(response.status()).toBe(200)
  const saved = await getSavedNotification(request, id)
  expect(saved).toMatchObject({ ...euExport, exportRegion: 'EU' })
  expect(saved).not.toHaveProperty('ched')

  const missingChed = await patchNotification(request, id, {
    countryOfExport: restOfWorldExport.countryOfExport
  })
  expect(missingChed.status()).toBe(400)
  expect(await getSavedNotification(request, id)).toEqual(saved)
})

// Send FRA instead of the two-letter country code FR, with a valid CHED in the request.
// Expect 400 with an error on the country of export field.
test('API-CONSIGNMENT-16: updating the country of export with a three-letter code returns 400', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, {
    countryOfExport: 'FRA',
    // Include a valid CHED so a missing reference doesn't mask the code error.
    ched
  })

  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    errors: { 'notification.countryOfExport': expect.any(String) }
  })
})

// Each case sends an invalid PATCH to a fresh vessel draft and expects a 400 validation response.
for (const { testId, reason, notification } of [
  {
    // Send ROAD_VECHILE instead of ROAD_VEHICLE.
    testId: 'API-TRANSPORT-03',
    reason: 'a misspelled transport mode',
    notification: { transport: { mode: 'ROAD_VECHILE' } }
  },
  {
    // Send a valid CHED reference without a country of export.
    testId: 'API-CONSIGNMENT-17',
    reason: 'a CHED without a country of export',
    notification: { ched }
  },
  {
    // Send Japan (JP) without the required CHED.
    testId: 'API-CONSIGNMENT-18',
    reason: 'a rest-of-world country without a CHED',
    notification: { countryOfExport: restOfWorldExport.countryOfExport }
  },
  {
    // Send France (FR) with a CHED even though an EU export must not include one.
    testId: 'API-CONSIGNMENT-19',
    reason: 'an EU country with a CHED',
    notification: { ...euExport, ched }
  }
]) {
  test(`${testId}: updating a notification with ${reason} returns 400`, async ({
    request
  }) => {
    const id = await createDraft(request)
    const response = await patchNotification(request, id, notification)

    expect(response.status()).toBe(400)
    expect(await response.json()).toMatchObject({
      status: 400,
      type: validationErrorType
    })
  })
}

// Save Japan with each malformed or unsupported CHED reference. Expect 400 on the CHED reference field.
for (const [testId, reference] of [
  // Omit the dot between GB and the year.
  ['API-CONSIGNMENT-20', 'CHEDP.GB2026.1234567'],
  // Use six digits for the final part instead of seven.
  ['API-CONSIGNMENT-21', 'CHEDP.GB.2026.123456'],
  // Send CHEDD instead of CHEDP.
  ['API-CONSIGNMENT-22', 'CHEDD.GB.2026.1234567'],
  // Use FR instead of the required GB in the reference.
  ['API-CONSIGNMENT-23', 'CHEDP.FR.2026.1234567']
]) {
  test(`${testId}: saving the invalid CHED reference ${reference} returns 400`, async ({
    request
  }) => {
    const id = await createDraft(request)
    const response = await patchNotification(request, id, {
      ...restOfWorldExport,
      ched: { reference }
    })

    expect(response.status()).toBe(400)
    expect(await response.json()).toMatchObject({
      type: validationErrorType,
      errors: { 'notification.ched.reference': expect.any(String) }
    })
  })
}

// Commodity Details
const atlanticSalmon = {
  commodityCode: '03021400',
  description:
    'Fresh or chilled Atlantic salmon "Salmo salar" and Danube salmon "Hucho hucho"',
  species: [
    {
      speciesCode: 'SAL',
      commonName: 'Atlantic salmon',
      scientificName: 'Salmo salar',
      netWeightKg: 456
    }
  ],
  totalNetWeightKg: 456
}

const corkwingWrasse = {
  commodityCode: '03019985',
  description:
    'Live saltwater fish (excl. ornamental fish, trout [Salmo trutta, Oncorhynchus mykiss, Oncorhynchus clarki, Oncorhynchus aguabonita, Oncorhynchus gilae, Oncorhynchus apache and Oncorhynchus chrysogaster], eels [Anguilla spp.], Atlantic and Pacific bluefin tunas [Thunnus thynnus, Thunnus orientalis] and southern bluefin tunas [Thunnus maccoyii])',
  species: [
    {
      speciesCode: 'YFM',
      commonName: 'Corkwing wrasse',
      scientificName: 'Symphodus melops',
      netWeightKg: 123
    }
  ],
  totalNetWeightKg: 123
}

async function saveCommodities(request, id, expectedCommodities) {
  const commodities = expectedCommodities.map(
    ({ commodityCode, species, totalNetWeightKg }) => ({
      commodityCode,
      species: species.map(({ speciesCode, netWeightKg }) => ({
        speciesCode,
        netWeightKg
      })),
      totalNetWeightKg
    })
  )
  const response = await patchNotification(request, id, { commodities })
  expect(response.status()).toBe(200)
  const saved = await getSavedDraft(request, id)
  expect(saved.notification.commodities).toEqual(expectedCommodities)
  return saved
}

async function expectCommodityRejection(
  request,
  before,
  commodities,
  field,
  message = expect.any(String)
) {
  const response = await patchNotification(request, before.id, { commodities })
  expect.soft(response.status()).toBe(400)
  expect(await getSavedDraft(request, before.id)).toEqual(before)
  if (field && response.status() === 400) {
    expect(await response.json()).toMatchObject({
      type: validationErrorType,
      errors: { [field]: message }
    })
  }
}

// Save 456 kg of Atlantic salmon (03021400 / SAL) on a vessel draft.
// GET must return the saved commodity, including its official labels, and keep transport as VESSEL.
test('API-COMMODITY-01: saves a commodity on the existing draft without changing transport', async ({
  request
}) => {
  const id = await createDraft(request)
  const saved = await saveCommodities(request, id, [atlanticSalmon])
  expect(saved.notification.transport).toEqual(transport)
})

// Each case saves Atlantic salmon first, then tries to replace it with invalid data.
// The PATCH must return 400, and GET must still return the original draft.
for (const { caseName, changes } of [
  {
    // Replace the valid commodity code with 00000000; keep the species and weight.
    caseName: 'API-COMMODITY-02: rejects an unknown commodity code',
    changes: { commodityCode: '00000000' }
  },
  {
    // Keep commodity code 03021400 but replace species code SAL with ZZQ.
    caseName: 'API-COMMODITY-03: rejects an unknown species code',
    changes: {
      species: [{ ...atlanticSalmon.species[0], speciesCode: 'ZZQ' }]
    }
  },
  {
    // Pair Corkwing wrasse (YFM) with 03021400 rather than its valid code, 03019985.
    caseName:
      'API-COMMODITY-04: rejects a valid species paired with the wrong commodity code',
    changes: {
      species: [{ ...corkwingWrasse.species[0], netWeightKg: 456 }]
    }
  }
]) {
  test(caseName, async ({ request }) => {
    const id = await createDraft(request)
    const before = await saveCommodities(request, id, [atlanticSalmon])
    await expectCommodityRejection(request, before, [
      { ...atlanticSalmon, ...changes }
    ])
  })
}

// Save Atlantic salmon, then omit each required code, weight or species list in turn.
// An empty species list is also rejected. Each PATCH must return 400 and leave the draft unchanged.
test('API-COMMODITY-05: rejects missing required commodity or species details', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const [species] = atlanticSalmon.species
  const commodityPath = 'notification.commodities[0]'

  for (const field of ['commodityCode', 'species', 'totalNetWeightKg']) {
    await test.step(`omit ${field}`, async () => {
      await expectCommodityRejection(
        request,
        before,
        [{ ...atlanticSalmon, [field]: undefined }],
        `${commodityPath}.${field}`
      )
    })
  }
  for (const field of ['speciesCode', 'netWeightKg']) {
    await test.step(`omit species ${field}`, async () => {
      await expectCommodityRejection(
        request,
        before,
        [{ ...atlanticSalmon, species: [{ ...species, [field]: undefined }] }],
        `${commodityPath}.species[0].${field}`
      )
    })
  }

  await test.step('send an empty species list', async () => {
    await expectCommodityRejection(
      request,
      before,
      [{ ...atlanticSalmon, species: [] }],
      `${commodityPath}.species`
    )
  })
})

// Try replacing the saved salmon weight of 456 kg with 0, -2 or the string "456".
// Each PATCH must return 400, and GET must still show the original weight.
test('API-COMMODITY-06: rejects zero, negative and string species weights', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const [species] = atlanticSalmon.species

  for (const netWeightKg of [0, -2, '456']) {
    await test.step(`send weight ${JSON.stringify(netWeightKg)}`, async () => {
      const stringWeight = typeof netWeightKg === 'string'
      await expectCommodityRejection(
        request,
        before,
        [
          {
            ...atlanticSalmon,
            species: [{ ...species, netWeightKg }],
            totalNetWeightKg: stringWeight ? 456 : 0
          }
        ],
        stringWeight
          ? undefined
          : 'notification.commodities[0].species[0].netWeightKg'
      )
    })
  }
})

// Keep the salmon species weight at 456 kg, but send 457 kg as the commodity total.
// The PATCH must return a total-weight error, and GET must still show the original total.
test('API-COMMODITY-07: rejects a commodity total that differs from the sum of its species weights', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])

  await expectCommodityRejection(
    request,
    before,
    [{ ...atlanticSalmon, totalNetWeightKg: 457 }],
    'notification.commodities[0].totalNetWeightKg'
  )
})

// Send an empty list (commodities: []) after saving Atlantic salmon.
// The PATCH must return 400, and GET must confirm the saved salmon was not cleared.
test('API-COMMODITY-08: rejects an empty commodity list without clearing saved commodities', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])

  await expectCommodityRejection(
    request,
    before,
    [],
    'notification.commodities'
  )
})

// Save arrival and France export details, then save Atlantic salmon on its own.
// Send a second PATCH with both the salmon and Corkwing wrasse. GET after each save
// must show the exact list, the original notification reference and unchanged consignment details.
test('API-COMMODITY-09: saves a second commodity under the same notification reference without changing consignment details', async ({
  request
}) => {
  const id = await createDraft(request)
  const arrival = arrivalOn(arrivalDate('tomorrow'), '12:12')
  const consignment = { arrival, ...euExport }
  const response = await patchNotification(request, id, consignment)
  expect(response.status()).toBe(200)
  const before = await getSavedDraft(request, id)
  expect(before).toMatchObject({
    reference: expect.any(String),
    notification: { transport, ...consignment, exportRegion: 'EU' }
  })

  for (const commodities of [
    [atlanticSalmon],
    [atlanticSalmon, corkwingWrasse]
  ]) {
    const saved = await saveCommodities(request, id, commodities)
    expect(saved.reference).toBe(before.reference)
    expect(saved.notification).toEqual({ ...before.notification, commodities })
  }
})

// Save Atlantic mackerel (12.5 kg) and Pacific chub mackerel (2.25 kg) under code 03024400.
// GET must return both species in one commodity entry with their own weights and a 14.75 kg total.
test('API-COMMODITY-10: saves two species with decimal weights under one commodity code', async ({
  request
}) => {
  const id = await createDraft(request)

  await saveCommodities(request, id, [
    {
      commodityCode: '03024400',
      description:
        'Fresh or chilled mackerel "Scomber scombrus, Scomber australasicus, Scomber japonicus"',
      species: [
        {
          speciesCode: 'MAC',
          commonName: 'Atlantic mackerel',
          scientificName: 'Scomber scombrus',
          netWeightKg: 12.5
        },
        {
          speciesCode: 'MAS',
          commonName: 'Pacific chub mackerel',
          scientificName: 'Scomber japonicus',
          netWeightKg: 2.25
        }
      ],
      totalNetWeightKg: 14.75
    }
  ])
})

// Try saving two SAL entries under the same salmon commodity code, at 456 kg and 123 kg.
// Even with a correct total of 579 kg, the PATCH must return 400 and leave the single saved species intact.
test('API-COMMODITY-11: rejects a duplicate commodity code and species pair even when the weights differ', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const [species] = atlanticSalmon.species

  await expectCommodityRejection(request, before, [
    {
      ...atlanticSalmon,
      species: [species, { ...species, netWeightKg: 123 }],
      totalNetWeightKg: 579
    }
  ])
})

// Save Atlantic salmon and Corkwing wrasse, then PATCH the list with only Corkwing wrasse.
// GET must show the salmon is gone, the wrasse is unchanged and the notification reference is the same.
test('API-COMMODITY-12: removes only the commodity omitted from the replacement list', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [
    atlanticSalmon,
    corkwingWrasse
  ])

  const after = await saveCommodities(request, id, [corkwingWrasse])

  expect(after.reference).toBe(before.reference)
})

// Save Atlantic salmon, then change transport from VESSEL to ROAD_VEHICLE without sending commodities.
// GET must show the new transport mode and the original commodity list.
test('API-COMMODITY-13: preserves saved commodities when only transport is updated', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const change = { transport: { mode: 'ROAD_VEHICLE' } }
  const response = await patchNotification(request, id, change)
  expect(response.status()).toBe(200)

  const after = await getSavedDraft(request, id)
  expect(after.notification).toEqual({ ...before.notification, ...change })
})

// Save Atlantic salmon, then try replacing it with Corkwing wrasse using test-org-other.
// The PATCH must return 409, and GET must show the original organisation and commodity are unchanged.
test('API-COMMODITY-14: rejects a commodity update from a different organisation', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const response = await patchNotification(
    request,
    id,
    { commodities: [corkwingWrasse] },
    'test-org-other'
  )

  expect.soft(response.status()).toBe(409)
  expect(await getSavedDraft(request, id)).toEqual(before)
})

// Send valid Corkwing wrasse first and salmon with a mismatched total second in the same list.
// The PATCH must reject the entire list; GET must show only the original, unmodified salmon.
test('API-COMMODITY-15: rejects the entire commodity update when one entry is invalid', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])

  await expectCommodityRejection(
    request,
    before,
    [corkwingWrasse, { ...atlanticSalmon, totalNetWeightKg: 457 }],
    'notification.commodities[1].totalNetWeightKg'
  )
})

// Send valid Atlantic salmon codes and weights with deliberately incorrect description and species names.
// The PATCH must succeed, but GET must show the official labels rather than the submitted text.
test('API-COMMODITY-16: saves reference-data labels instead of submitted labels', async ({
  request
}) => {
  const id = await createDraft(request)
  const [species] = atlanticSalmon.species
  const response = await patchNotification(request, id, {
    commodities: [
      {
        ...atlanticSalmon,
        description: 'Incorrect commodity description',
        species: [
          {
            ...species,
            commonName: 'Incorrect common name',
            scientificName: 'Incorrect scientific name'
          }
        ]
      }
    ]
  })

  expect(response.status()).toBe(200)
  const saved = await getSavedNotification(request, id)
  expect(saved.commodities).toEqual([atlanticSalmon])
})

// Send two separate entries for 03019985: one with Corkwing wrasse and one with Goldsinny-wrasse.
// The PATCH must reject the duplicate commodity code, and GET must still show the original salmon.
test('API-COMMODITY-17: rejects separate entries with the same commodity code and different species', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])

  await expectCommodityRejection(
    request,
    before,
    [
      corkwingWrasse,
      {
        commodityCode: corkwingWrasse.commodityCode,
        species: [{ speciesCode: 'TBR', netWeightKg: 2 }],
        totalNetWeightKg: 2
      }
    ],
    'notification.commodities[1].commodityCode',
    'Duplicate commodity code'
  )
})

// Send commodities: null alongside a valid transport change on a draft with saved salmon.
// The PATCH must return 400, and GET must confirm neither transport nor the commodity list changed.
test('API-COMMODITY-18: rejects a null commodity list without clearing saved commodities', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const response = await patchNotification(request, id, {
    transport: { mode: 'ROAD_VEHICLE' },
    commodities: null
  })

  expect.soft(response.status()).toBe(400)
  expect(await getSavedDraft(request, id)).toEqual(before)
})

// Send "SAL" and " sal " under the same commodity code, with different weights.
// The PATCH must identify a duplicate, not an unknown species, and GET must show the original draft.
test('API-COMMODITY-19: rejects duplicate species codes that differ only by case and whitespace', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const [species] = atlanticSalmon.species

  await expectCommodityRejection(
    request,
    before,
    [
      {
        ...atlanticSalmon,
        species: [species, { speciesCode: ' sal ', netWeightKg: 123 }],
        totalNetWeightKg: 579
      }
    ],
    'notification.commodities[0].species[1].speciesCode',
    'Duplicate species code for commodity'
  )
})
