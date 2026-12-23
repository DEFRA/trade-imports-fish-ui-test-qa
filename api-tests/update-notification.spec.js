/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["saveCommodities", "expectCommodityRejection"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { arrivalDate } from '../utils/dates.js'
import {
  arrivalTomorrow,
  commodities,
  createNotification,
  organisationId
} from './notifications.js'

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

// POST /notifications with VESSEL and a fresh key. Check 201 and use the returned draft ID.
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

// GET the saved draft by ID. Check 200 and the original organisation and DRAFT status.
async function getSavedDraft(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    headers: { 'X-Organisation-Id': organisationId },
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
// POST a vessel draft (201).
// PATCH the draft's transport mode to ROAD_VEHICLE using its owning organisation (200).
// GET the same ID (200) and confirm the transport is now ROAD_VEHICLE.
test('Update Notifications-01: updating the transport mode with the same organisation returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const change = { transport: { mode: 'ROAD_VEHICLE' } }
  const response = await patchNotification(request, id, change)

  expect(response.status()).toBe(200)
  expect(await getSavedNotification(request, id)).toMatchObject(change)
})

// POST a vessel draft (201).
// GET its starting state (200).
// PATCH that ID to ROAD_VEHICLE using test-org-other (409).
// GET again (200) and compare the notification with the starting state to check nothing changed.
test('Update Notifications-02: updating a draft with a different organisation returns 409 and leaves it unchanged', async ({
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
// POST a vessel draft (201).
// PATCH a Dover arrival at 01:30 on the autumn clock-change date (200).
// GET the draft (200) and check that the saved time is the first 01:30, which is 00:30 UTC.
test('Update Notifications-03: saving a repeated autumn arrival time uses the first 01:30 occurrence', async ({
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

// POST a vessel draft (201).
// PATCH a Dover arrival at 01:30 on the spring clock-change date. Expect 400 with a time error
// because that local time does not exist.
// GET the draft (200) to confirm no arrival was saved.
test('Update Notifications-04: saving a skipped spring arrival time returns 400 and does not save it', async ({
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

// POST a vessel draft (201).
// PATCH Dover at midnight the day after tomorrow (200).
// GET the draft and verify the Dover arrival and unchanged vessel transport.
// PATCH Tilbury at 23:59 tomorrow (200).
// GET the same draft and verify the updated Tilbury arrival and unchanged vessel transport.
test('Update Notifications-05: saving and amending arrival details preserves the draft and transport', async ({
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

// POST a fresh vessel draft for each case (201).
// PATCH tomorrow's noon arrival at Dover with the changes below. Undefined values are omitted from the JSON.
// Expect 400 with errors for the listed fields. These cases don't read the draft back.
for (const { testId, reason, changes, fields } of [
  {
    // Send an empty arrival object; expect errors for the port, date and time.
    testId: 'Update Notifications-06',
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
    testId: 'Update Notifications-07',
    reason: 'a missing port',
    changes: { portOfEntry: undefined },
    fields: ['portOfEntry']
  },
  {
    // Omit just the date while keeping the port and time.
    testId: 'Update Notifications-08',
    reason: 'a missing arrival date',
    changes: { expectedArrivalDate: undefined },
    fields: ['expectedArrivalDate']
  },
  {
    // Omit just the time while keeping the port and date.
    testId: 'Update Notifications-09',
    reason: 'a missing arrival time',
    changes: { expectedArrivalTime: undefined },
    fields: ['expectedArrivalTime']
  },
  {
    // Send 31 February 2027, a correctly formatted date that does not exist.
    testId: 'Update Notifications-10',
    reason: 'an impossible calendar date',
    changes: { expectedArrivalDate: '2027-02-31' },
    fields: ['expectedArrivalDate']
  },
  {
    // Send 27-01-01 with a two-digit year instead of YYYY-MM-DD.
    testId: 'Update Notifications-11',
    reason: 'a malformed arrival year',
    changes: { expectedArrivalDate: '27-01-01' },
    fields: ['expectedArrivalDate']
  },
  {
    // Send 24:00; the latest valid hour is 23.
    testId: 'Update Notifications-12',
    reason: 'an invalid arrival hour',
    changes: { expectedArrivalTime: '24:00' },
    fields: ['expectedArrivalTime']
  },
  {
    // Send 09:60; the latest valid minute is 59.
    testId: 'Update Notifications-13',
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

// POST a vessel draft (201).
// PATCH a Dover arrival for noon yesterday.
// Expect 400 with an arrival-time error saying the arrival must not be in the past.
test('Update Notifications-14: saving an arrival in the past returns 400', async ({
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

// POST a vessel draft (201).
// PATCH France (FR) without a CHED (200).
// GET the draft (200) and check France, the derived EU region, no CHED and unchanged vessel transport.
test('Update Notifications-15: saving an EU country without a CHED returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, euExport)

  expect(response.status()).toBe(200)
  const saved = await getSavedNotification(request, id)
  expect(saved).toMatchObject({ transport, ...euExport, exportRegion: 'EU' })
  expect(saved).not.toHaveProperty('ched')
})

// POST a vessel draft (201).
// PATCH Japan (JP) with a valid CHED-P (200).
// GET the draft (200) and check Japan, the saved CHED, the derived REST_OF_WORLD region and vessel transport.
test('Update Notifications-16: saving a rest-of-world country with a valid CHED returns 200', async ({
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

// POST a vessel draft (201).
// PATCH Japan with a valid CHED (200).
// PATCH France without a CHED (200).
// GET the draft and confirm the new country and EU region are saved and the old CHED is gone.
// PATCH Japan again without a CHED (400).
// GET the draft again to confirm the France state is unchanged.
test('Update Notifications-17: changing from a rest-of-world country to an EU country removes the saved CHED', async ({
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

// POST a vessel draft (201).
// PATCH FRA instead of the two-letter code FR, with a valid CHED.
// Expect 400 and an error on the country of export field.
test('Update Notifications-18: updating the country of export with a three-letter code returns 400', async ({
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

// POST a fresh vessel draft for each case (201).
// PATCH it with the invalid payload below.
// Expect 400 and the validation-error problem type. These cases don't read the draft back.
for (const { testId, reason, notification } of [
  {
    // Send ROAD_VECHILE instead of ROAD_VEHICLE.
    testId: 'Update Notifications-19',
    reason: 'a misspelled transport mode',
    notification: { transport: { mode: 'ROAD_VECHILE' } }
  },
  {
    // Send a valid CHED reference without a country of export.
    testId: 'Update Notifications-20',
    reason: 'a CHED without a country of export',
    notification: { ched }
  },
  {
    // Send Japan (JP) without the required CHED.
    testId: 'Update Notifications-21',
    reason: 'a rest-of-world country without a CHED',
    notification: { countryOfExport: restOfWorldExport.countryOfExport }
  },
  {
    // Send France (FR) with a CHED even though an EU export must not include one.
    testId: 'Update Notifications-22',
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

// POST a vessel draft for each case (201).
// PATCH Japan with the malformed or unsupported CHED reference below.
// Expect 400 and a validation error on the CHED reference field.
for (const [testId, reference] of [
  // Omit the dot between GB and the year.
  ['Update Notifications-23', 'CHEDP.GB2026.1234567'],
  // Use six digits for the final part instead of seven.
  ['Update Notifications-24', 'CHEDP.GB.2026.123456'],
  // Send CHEDD instead of CHEDP.
  ['Update Notifications-25', 'CHEDD.GB.2026.1234567'],
  // Use FR instead of the required GB in the reference.
  ['Update Notifications-26', 'CHEDP.FR.2026.1234567']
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

// PATCH codes and weights only.
// GET the draft and compare the saved list, including reference-data labels.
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

// PATCH with invalid commodities and expect rejection.
// GET the full draft and compare it with the pre-update snapshot.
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

// POST a vessel draft (201).
// PATCH it with 456 kg of Atlantic salmon (03021400 / SAL) (200).
// GET the same ID (200) and check the exact commodity, including official labels, and unchanged transport.
test('Update Notifications-27: saves a commodity on the existing draft without changing transport', async ({
  request
}) => {
  const id = await createDraft(request)
  const saved = await saveCommodities(request, id, [atlanticSalmon])
  expect(saved.notification.transport).toEqual(transport)
})

// POST a vessel draft for each case (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH again with the invalid code or pairing below (400).
// GET the draft again and compare it with the snapshot to confirm nothing changed.
for (const { caseName, changes } of [
  {
    // Replace the valid commodity code with 00000000; keep the species and weight.
    caseName: 'Update Notifications-28: rejects an unknown commodity code',
    changes: { commodityCode: '00000000' }
  },
  {
    // Keep commodity code 03021400 but replace species code SAL with ZZQ.
    caseName: 'Update Notifications-29: rejects an unknown species code',
    changes: {
      species: [{ ...atlanticSalmon.species[0], speciesCode: 'ZZQ' }]
    }
  },
  {
    // Pair Corkwing wrasse (YFM) with 03021400 rather than its valid code, 03019985.
    caseName:
      'Update Notifications-30: rejects a valid species paired with the wrong commodity code',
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH once per missing commodity or species field, then try an empty species list.
// Expect 400 with a field error each time.
// GET after each rejected request to confirm nothing changed.
test('Update Notifications-31: rejects missing required commodity or species details', async ({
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

// POST a vessel draft (201).
// PATCH Atlantic salmon at 456 kg (200).
// GET the saved draft as a snapshot to compare against.
// PATCH the species weight with 0, -2 or the string "456", one request per weight.
// Expect 400 each time and a species-weight field error for the two numeric cases.
// GET after each rejected request to confirm nothing changed.
test('Update Notifications-32: rejects zero, negative and string species weights', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH again with the species weight still at 456 kg but a 457 kg total.
// Expect 400 with a total-weight error.
// GET the draft again to confirm it still has the original total and data.
test('Update Notifications-33: rejects a commodity total that differs from the sum of its species weights', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH commodities: []. Expect 400 with a commodity-list error.
// GET the draft again to confirm the saved salmon and the rest of the draft did not change.
test('Update Notifications-34: rejects an empty commodity list without clearing saved commodities', async ({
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

// POST a vessel draft (201).
// PATCH the arrival and France export details (200).
// GET the starting draft and record its notification reference and consignment details.
// PATCH with salmon alone (200).
// GET the draft and verify the exact one-commodity list, reference and consignment details.
// PATCH with the full list of salmon and Corkwing wrasse (200).
// GET the draft and verify the exact two-commodity list, reference and consignment details.
test('Update Notifications-35: saves a second commodity under the same notification reference without changing consignment details', async ({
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

// POST /notifications to create a vessel draft (201) and take its returned ID.
// PATCH /notifications/{id} with one commodity (03024400): Atlantic mackerel (MAC) at 12.5 kg
// and Pacific chub mackerel (MAS) at 2.25 kg, with a 14.75 kg total. Expect 200.
// GET /notifications/{id} (200).
// Verify the saved list contains exactly one commodity with both species, their official names,
// the exact decimal weights and the 14.75 kg total.
test('Update Notifications-36: saves two species with decimal weights under one commodity code', async ({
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

// POST a vessel draft (201).
// PATCH one valid SAL entry (200).
// GET the saved draft as a snapshot to compare against.
// PATCH two SAL entries under the same code, at 456 kg and 123 kg.
// Expect 400 even though the total is correct (579 kg).
// GET the draft again to confirm the original single entry and draft are unchanged.
test('Update Notifications-37: rejects a duplicate commodity code and species pair even when the weights differ', async ({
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

// POST a vessel draft (201).
// PATCH it with Atlantic salmon and Corkwing wrasse (200).
// GET the draft and verify that its commodity list contains both.
// PATCH a replacement list containing only Corkwing wrasse (200).
// GET the draft again and verify the salmon is gone, the wrasse is unchanged and the reference is the same.
test('Update Notifications-38: removes only the commodity omitted from the replacement list', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH only the transport to ROAD_VEHICLE (200), omitting commodities altogether.
// GET the draft again and confirm that only the transport changed in the notification payload.
test('Update Notifications-39: preserves saved commodities when only transport is updated', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH it with Corkwing wrasse using test-org-other (409).
// GET the draft again to confirm it is unchanged, including its organisation and salmon.
test('Update Notifications-40: rejects a commodity update from a different organisation', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH one list with valid Corkwing wrasse first and salmon with a mismatched total second.
// Expect 400 with an error on the second total.
// GET the draft again to verify the wrasse wasn't added and everything else is unchanged.
test('Update Notifications-41: rejects the entire commodity update when one entry is invalid', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon codes and weights with a deliberately incorrect description and species names (200).
// GET the draft (200) and verify the saved list uses the official labels rather than the submitted text.
test('Update Notifications-42: saves reference-data labels instead of submitted labels', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH two entries for 03019985: one with Corkwing wrasse and one with Goldsinny-wrasse.
// Expect 400 with a duplicate-code error on the second entry.
// GET the draft again to confirm it is unchanged.
test('Update Notifications-43: rejects separate entries with the same commodity code and different species', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH commodities: null alongside a valid change to ROAD_VEHICLE (400).
// GET the draft again and verify it is unchanged, including transport and the commodity list.
test('Update Notifications-44: rejects a null commodity list without clearing saved commodities', async ({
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

// POST a vessel draft (201).
// PATCH valid Atlantic salmon (200).
// GET the saved draft as a snapshot to compare against.
// PATCH two species entries, "SAL" and " sal ", with different weights under one code.
// Expect 400 with a duplicate-species error, not an unknown-species error.
// GET the draft again to confirm it is unchanged.
test('Update Notifications-45: rejects duplicate species codes that differ only by case and whitespace', async ({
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

// POST a vessel draft (201).
// For each weight, PATCH one Atlantic salmon entry with that weight and total (200).
// GET the draft and verify the weight and total are saved exactly as sent.
// The weights cover the smallest value, the 3 decimal place limit and the 10,000 kg ceiling used in the UI tests.
test('Update Notifications-46: saves species weights with up to 3 decimal places exactly as sent', async ({
  request
}) => {
  const id = await createDraft(request)
  const [species] = atlanticSalmon.species

  for (const netWeightKg of [0.001, 1.123, 9999.999, 10000]) {
    await test.step(`save weight ${netWeightKg}`, async () => {
      await saveCommodities(request, id, [
        {
          ...atlanticSalmon,
          species: [{ ...species, netWeightKg }],
          totalNetWeightKg: netWeightKg
        }
      ])
    })
  }
})

// POST a vessel draft (201).
// PATCH two species under one code with weights of 0.1 kg and 0.2 kg and a 0.3 kg total (200).
// These weights do not add up exactly in floating point arithmetic (0.1 + 0.2 = 0.30000000000000004).
// GET the draft and verify the weights and the 0.3 kg total are saved exactly as sent.
test('Update Notifications-47: accepts a total that matches decimal species weights which do not add up exactly in floating point', async ({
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
          netWeightKg: 0.1
        },
        {
          speciesCode: 'MAS',
          commonName: 'Pacific chub mackerel',
          scientificName: 'Scomber japonicus',
          netWeightKg: 0.2
        }
      ],
      totalNetWeightKg: 0.3
    }
  ])
})

// POST a vessel draft (201).
// PATCH two species under one code with weights of 0.1 kg and 0.2 kg and a 0.4 kg total.
// Expect 400 with a total-weight error, because 0.1 + 0.2 is 0.3 kg.
// GET the draft to confirm nothing was saved.
test('Update Notifications-48: rejects a total that differs from the sum of decimal species weights', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await getSavedDraft(request, id)

  await expectCommodityRejection(
    request,
    before,
    [
      {
        commodityCode: '03024400',
        species: [
          { speciesCode: 'MAC', netWeightKg: 0.1 },
          { speciesCode: 'MAS', netWeightKg: 0.2 }
        ],
        totalNetWeightKg: 0.4
      }
    ],
    'notification.commodities[0].totalNetWeightKg'
  )
})

// POST a vessel draft (201).
// PATCH Atlantic salmon at 456 kg (200).
// GET the saved draft as a snapshot to compare against.
// PATCH the species weight with null, true or false, one request per value.
// Expect 400 each time. The total matches the coerced weight, so only the weight type can cause rejection.
// GET after each rejected request to confirm nothing changed.
test('Update Notifications-49: rejects null and boolean species weights', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])
  const [species] = atlanticSalmon.species

  for (const netWeightKg of [null, true, false]) {
    await test.step(`send weight ${JSON.stringify(netWeightKg)}`, async () => {
      await expectCommodityRejection(request, before, [
        {
          ...atlanticSalmon,
          species: [{ ...species, netWeightKg }],
          totalNetWeightKg: netWeightKg === true ? 1 : 0
        }
      ])
    })
  }
})

// POST a vessel draft (201).
// PATCH Atlantic salmon at 456 kg (200).
// GET the saved draft as a snapshot to compare against.
// PATCH the total weight with 0, -456 or the string "456", one request per value.
// Expect 400 each time.
// GET after each rejected request to confirm nothing changed.
test('Update Notifications-50: rejects zero, negative and string total weights', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await saveCommodities(request, id, [atlanticSalmon])

  for (const totalNetWeightKg of [0, -456, '456']) {
    await test.step(`send total ${JSON.stringify(totalNetWeightKg)}`, async () => {
      await expectCommodityRejection(request, before, [
        { ...atlanticSalmon, totalNetWeightKg }
      ])
    })
  }
})

// The backend only checks that a weight is above 0 and finite. The importer UI and its server
// enforce the 3 decimal place limit, so nothing with more places reaches the backend through the service.
// POST a vessel draft (201).
// PATCH one Atlantic salmon entry with a weight and total of 1.23456 kg, called directly (200).
// GET the draft and verify 1.23456 is saved exactly as sent, not rounded.
test('Update Notifications-51: saves a weight with more than 3 decimal places exactly as sent when the API is called directly', async ({
  request
}) => {
  const id = await createDraft(request)
  const [species] = atlanticSalmon.species

  await saveCommodities(request, id, [
    {
      ...atlanticSalmon,
      species: [{ ...species, netWeightKg: 1.23456 }],
      totalNetWeightKg: 1.23456
    }
  ])
})

// Version (concurrencyToken)
// Backend docs (notification-api.md, submission): every successful PATCH, including an unchanged
// answer, adds 1 to the version. The frontend submits the version the user reviewed.

// POST a vessel draft (201) and GET it.
// PATCH the transport, then the arrival, then the country of export, then the commodities (200 each).
// After each save, GET the draft: concurrencyToken is 1 higher than before.
test('Update Notifications-52: each saved change adds 1 to the version', async ({
  request
}) => {
  const id = await createDraft(request)
  let before = await getSavedDraft(request, id)

  for (const [answer, change] of [
    ['transport', { transport: { mode: 'ROAD_VEHICLE' } }],
    ['arrival', { arrival: arrivalTomorrow() }],
    ['country of export', euExport],
    ['commodities', { commodities }]
  ]) {
    await test.step(`save the ${answer}`, async () => {
      expect((await patchNotification(request, id, change)).status()).toBe(200)
      const after = await getSavedDraft(request, id)
      expect(after.concurrencyToken).toBe(before.concurrencyToken + 1)
      before = after
    })
  }
})

// POST a vessel draft (201).
// PATCH the same VESSEL transport twice (200 each).
// GET after each save: concurrencyToken is 1, then 2.
test('Update Notifications-53: saving an unchanged answer still adds 1 to the version', async ({
  request
}) => {
  const id = await createDraft(request)

  for (const expected of [1, 2]) {
    expect((await patchNotification(request, id, { transport })).status()).toBe(
      200
    )
    expect((await getSavedDraft(request, id)).concurrencyToken).toBe(expected)
  }
})

// POST a vessel draft (201) and GET it.
// PATCH from another organisation (409), then PATCH an arrival in the past (400).
// GET the draft: the whole record, including concurrencyToken and updatedAt, is unchanged.
test('Update Notifications-54: a rejected change leaves the version unchanged', async ({
  request
}) => {
  const id = await createDraft(request)
  const before = await getSavedDraft(request, id)

  const otherOrganisation = await patchNotification(
    request,
    id,
    { transport: { mode: 'ROAD_VEHICLE' } },
    'test-org-other'
  )
  expect(otherOrganisation.status()).toBe(409)
  const pastArrival = await patchNotification(request, id, {
    arrival: arrivalOn(arrivalDate('yesterday'), '12:00')
  })
  expect(pastArrival.status()).toBe(400)

  expect(await getSavedDraft(request, id)).toEqual(before)
})
