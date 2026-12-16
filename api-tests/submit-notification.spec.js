/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectUnchanged"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { arrivalDate } from '../utils/dates.js'
import { createNotification, organisationId } from './notifications.js'

// FISB-67: POST /notifications/{id}/submit submits a reviewed draft with the declaration

const acceptedByUserId = 'test-user'
const declaration = {
  optionVersion: 'v1',
  statements: [{ code: 'IMPORT_NOTIFICATION_DECLARATION', accepted: true }]
}
const ched = { reference: 'CHEDP.GB.2026.1234567' }
const euExport = { countryOfExport: 'FR' }
const restOfWorldExport = { countryOfExport: 'JP', ched }
const commodities = [
  {
    commodityCode: '03021400',
    species: [{ speciesCode: 'SAL', netWeightKg: 456 }],
    totalNetWeightKg: 456
  }
]

function arrivalTomorrow() {
  const { year, month, day } = arrivalDate('tomorrow')
  return {
    portOfEntry: 'DOVER',
    expectedArrivalDate: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
    expectedArrivalTime: '12:00'
  }
}

async function createDraft(request) {
  const response = await createNotification(request, randomUUID(), {
    transport: { mode: 'VESSEL' }
  })
  expect(response.status()).toBe(201)
  return (await response.json()).id
}

async function saveAnswers(request, id, notification) {
  const response = await request.patch(`/notifications/${id}`, {
    data: { organisationId, notification },
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
}

async function getNotification(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
  return response.json()
}

// A draft with every answer submission requires, saved through the API as the UI would
async function readyDraft(request, exportDetails = euExport) {
  const id = await createDraft(request)
  await saveAnswers(request, id, { arrival: arrivalTomorrow() })
  await saveAnswers(request, id, exportDetails)
  await saveAnswers(request, id, { commodities })
  const saved = await getNotification(request, id)
  expect(saved.status).toBe('DRAFT')
  return saved
}

// The request the frontend sends for the version the user reviewed
function submission(saved, changes = {}) {
  return {
    organisationId,
    acceptedByUserId,
    concurrencyToken: saved.concurrencyToken,
    declaration,
    ...changes
  }
}

function submit(request, id, data) {
  return request.post(`/notifications/${id}/submit`, {
    data,
    maxRedirects: 0
  })
}

async function submitted(request, saved) {
  const response = await submit(request, saved.id, submission(saved))
  expect(response.status()).toBe(200)
  return response.json()
}

// A rejected request must not change the stored record in any way
async function expectUnchanged(request, before) {
  expect(await getNotification(request, before.id)).toEqual(before)
}

// Create a draft and save arrival, export details and one commodity (EU without CHED, or rest of world with CHED).
// Submit the reviewed version (200). Check the response and a GET read-back: SUBMITTED, same reference,
// version + 1, the accepted declaration with signer and timestamps, and the saved answers unchanged.
for (const { testId, region, exportDetails } of [
  {
    testId: 'Submit Notifications-01',
    region: 'an EU',
    exportDetails: euExport
  },
  {
    testId: 'Submit Notifications-02',
    region: 'a rest-of-world',
    exportDetails: restOfWorldExport
  }
]) {
  test(`${testId}: submitting ${region} draft with the declaration returns 200 and stores it as SUBMITTED`, async ({
    request
  }) => {
    const before = await readyDraft(request, exportDetails)
    const requestedAt = Date.now()
    const response = await submit(request, before.id, submission(before))

    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(body).toMatchObject({
      id: before.id,
      reference: before.reference,
      organisationId,
      status: 'SUBMITTED',
      createdAt: before.createdAt,
      concurrencyToken: before.concurrencyToken + 1
    })
    const { declaration: stored, ...answers } = body.notification
    expect(answers).toEqual(before.notification)
    expect(stored).toMatchObject({ acceptedByUserId, ...declaration })
    // Allow for clock differences between the test runner and the service
    for (const timestamp of [body.submittedAt, stored.acceptedAt]) {
      expect(Date.parse(timestamp)).toBeGreaterThan(requestedAt - 60_000)
    }
    expect(await getNotification(request, before.id)).toEqual(body)
  })
}

// Submit a ready draft (200). Send exactly the same request again.
// Expect 200 with the same record: version and timestamps do not change on a replay.
test('Submit Notifications-03: repeating the same submission returns 200 with the record unchanged', async ({
  request
}) => {
  const before = await readyDraft(request)
  const first = await submitted(request, before)
  const response = await submit(request, before.id, submission(before))

  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual(first)
  await expectUnchanged(request, first)
})

// Submit a draft that is missing answers, for each combination of missing arrival, export details
// and commodities (transport is always saved on creation). Expect 422 with an errors map keyed by
// JSON Pointer for exactly the missing sections required by the submitted schema, and the draft unchanged.
// The problem detail must not include any of the saved answer values.
for (const { testId, reason, answers, missing } of [
  {
    testId: 'Submit Notifications-04',
    reason: 'with only a transport method',
    answers: [],
    missing: [
      '/notification/arrival',
      '/notification/commodities',
      '/notification/countryOfExport',
      '/notification/exportRegion'
    ]
  },
  {
    testId: 'Submit Notifications-05',
    reason: 'without commodities',
    answers: [{ arrival: arrivalTomorrow() }, euExport],
    missing: ['/notification/commodities']
  },
  {
    testId: 'Submit Notifications-32',
    reason: 'without an arrival',
    answers: [euExport, { commodities }],
    missing: ['/notification/arrival']
  },
  {
    testId: 'Submit Notifications-33',
    reason: 'without export details',
    answers: [{ arrival: arrivalTomorrow() }, { commodities }],
    missing: ['/notification/countryOfExport', '/notification/exportRegion']
  },
  {
    testId: 'Submit Notifications-34',
    reason: 'with only an arrival',
    answers: [{ arrival: arrivalTomorrow() }],
    missing: [
      '/notification/commodities',
      '/notification/countryOfExport',
      '/notification/exportRegion'
    ]
  },
  {
    testId: 'Submit Notifications-35',
    reason: 'with only export details',
    answers: [euExport],
    missing: ['/notification/arrival', '/notification/commodities']
  },
  {
    testId: 'Submit Notifications-36',
    reason: 'with only commodities',
    answers: [{ commodities }],
    missing: [
      '/notification/arrival',
      '/notification/countryOfExport',
      '/notification/exportRegion'
    ]
  }
]) {
  test(`${testId}: submitting a draft ${reason} returns 422 and leaves it unchanged`, async ({
    request
  }) => {
    const id = await createDraft(request)
    for (const notification of answers) {
      await saveAnswers(request, id, notification)
    }
    const before = await getNotification(request, id)
    const response = await submit(request, id, submission(before))

    expect(response.status()).toBe(422)
    expect(response.headers()['content-type']).toContain(
      'application/problem+json'
    )
    const body = await response.text()
    for (const saved of ['VESSEL', 'DOVER', 'FR', '03021400', 'SAL']) {
      expect(body).not.toContain(saved)
    }
    const { errors } = JSON.parse(body)
    expect(Object.keys(errors).sort()).toEqual(missing)
    await expectUnchanged(request, before)
  })
}

// Create a draft without commodities and submit it (422). Save the commodities (version + 1)
// and submit the current version. Expect 200 and the notification stored as SUBMITTED.
test('Submit Notifications-37: submitting again after completing a draft that was not ready returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  await saveAnswers(request, id, { arrival: arrivalTomorrow() })
  await saveAnswers(request, id, euExport)
  const incomplete = await getNotification(request, id)
  const rejected = await submit(request, id, submission(incomplete))
  expect(rejected.status()).toBe(422)

  await saveAnswers(request, id, { commodities })
  const completed = await getNotification(request, id)
  expect(completed.concurrencyToken).toBe(incomplete.concurrencyToken + 1)
  const record = await submitted(request, completed)

  expect(record).toMatchObject({
    id,
    reference: incomplete.reference,
    status: 'SUBMITTED',
    concurrencyToken: completed.concurrencyToken + 1,
    notification: { commodities: completed.notification.commodities }
  })
  await expectUnchanged(request, record)
})

// Submit a ready draft with a declaration that is not the approved one. Expect 400 and the draft unchanged.
for (const { testId, reason, statements, optionVersion } of [
  {
    testId: 'Submit Notifications-06',
    reason: 'an unapproved declaration version',
    optionVersion: 'v2'
  },
  {
    testId: 'Submit Notifications-07',
    reason: 'the declaration not accepted',
    statements: [{ code: 'IMPORT_NOTIFICATION_DECLARATION', accepted: false }]
  },
  {
    testId: 'Submit Notifications-08',
    reason: 'an unknown declaration statement',
    statements: [{ code: 'OTHER_DECLARATION', accepted: true }]
  },
  {
    testId: 'Submit Notifications-09',
    reason: 'the declaration accepted twice',
    statements: [...declaration.statements, ...declaration.statements]
  },
  {
    testId: 'Submit Notifications-10',
    reason: 'no declaration statements',
    statements: []
  },
  {
    testId: 'Submit Notifications-25',
    reason: 'the declaration statement code in lower case',
    statements: [{ code: 'import_notification_declaration', accepted: true }]
  }
]) {
  test(`${testId}: submitting with ${reason} returns 400 and leaves the draft unchanged`, async ({
    request
  }) => {
    const before = await readyDraft(request)
    const response = await submit(
      request,
      before.id,
      submission(before, {
        declaration: {
          optionVersion: optionVersion ?? declaration.optionVersion,
          statements: statements ?? declaration.statements
        }
      })
    )

    expect(response.status()).toBe(400)
    await expectUnchanged(request, before)
  })
}

// Submit a ready draft with a malformed request body. Expect 400 and the draft unchanged.
for (const { testId, reason, changes } of [
  {
    testId: 'Submit Notifications-11',
    reason: 'no organisation',
    changes: { organisationId: undefined }
  },
  {
    testId: 'Submit Notifications-12',
    reason: 'a blank organisation',
    changes: { organisationId: ' ' }
  },
  {
    testId: 'Submit Notifications-13',
    reason: 'no signer',
    changes: { acceptedByUserId: undefined }
  },
  {
    testId: 'Submit Notifications-14',
    reason: 'no version',
    changes: { concurrencyToken: undefined }
  },
  {
    testId: 'Submit Notifications-15',
    reason: 'a version sent as text',
    changes: (saved) => ({ concurrencyToken: String(saved.concurrencyToken) })
  },
  {
    testId: 'Submit Notifications-16',
    reason: 'a negative version',
    changes: { concurrencyToken: -1 }
  },
  {
    testId: 'Submit Notifications-17',
    reason: 'no declaration',
    changes: { declaration: undefined }
  },
  {
    testId: 'Submit Notifications-18',
    reason: 'acceptance sent as text',
    changes: {
      declaration: {
        optionVersion: 'v1',
        statements: [
          { code: 'IMPORT_NOTIFICATION_DECLARATION', accepted: 'true' }
        ]
      }
    }
  },
  {
    testId: 'Submit Notifications-26',
    reason: 'no acceptance value',
    changes: {
      declaration: {
        optionVersion: 'v1',
        statements: [
          { code: 'IMPORT_NOTIFICATION_DECLARATION', accepted: null }
        ]
      }
    }
  }
]) {
  test(`${testId}: submitting with ${reason} returns 400 and leaves the draft unchanged`, async ({
    request
  }) => {
    const before = await readyDraft(request)
    const data = submission(
      before,
      typeof changes === 'function' ? changes(before) : changes
    )
    // JSON leaves out undefined properties, so these fields are missing from the request
    const response = await submit(request, before.id, data)

    expect(response.status()).toBe(400)
    await expectUnchanged(request, before)
  })
}

// Submit a valid request for an ID that does not exist. Expect 404.
test('Submit Notifications-19: submitting an unknown notification returns 404', async ({
  request
}) => {
  const response = await submit(
    request,
    randomUUID(),
    submission({ concurrencyToken: 0 })
  )

  expect(response.status()).toBe(404)
})

// Submit a valid request for a ready draft, with one character removed from the ID in the URL.
// Expect 400 and the draft unchanged.
test('Submit Notifications-38: submitting with an ID that is not a valid UUID returns 400 and leaves the draft unchanged', async ({
  request
}) => {
  const before = await readyDraft(request)
  const response = await submit(
    request,
    before.id.slice(0, -1),
    submission(before)
  )

  expect(response.status()).toBe(400)
  expect(response.headers()['content-type']).toContain(
    'application/problem+json'
  )
  await expectUnchanged(request, before)
})

// Submit a ready draft as test-org-other. Expect 409 and the draft unchanged.
test('Submit Notifications-20: submitting a draft for a different organisation returns 409 and leaves it unchanged', async ({
  request
}) => {
  const before = await readyDraft(request)
  const response = await submit(
    request,
    before.id,
    submission(before, { organisationId: 'test-org-other' })
  )

  expect(response.status()).toBe(409)
  await expectUnchanged(request, before)
})

// Read a ready draft, then change its transport (version + 1).
// Submit with the version read before the change. Expect 409 and the changed draft kept as it is.
// Submit again with the current version. Expect 200 and the changed answer submitted.
test('Submit Notifications-21: submitting a version that has since changed returns 409, and submitting the current version then returns 200', async ({
  request
}) => {
  const reviewed = await readyDraft(request)
  await saveAnswers(request, reviewed.id, {
    transport: { mode: 'ROAD_VEHICLE' }
  })
  const current = await getNotification(request, reviewed.id)
  expect(current.concurrencyToken).toBe(reviewed.concurrencyToken + 1)

  const response = await submit(request, reviewed.id, submission(reviewed))

  expect(response.status()).toBe(409)
  await expectUnchanged(request, current)

  const record = await submitted(request, current)
  expect(record).toMatchObject({
    status: 'SUBMITTED',
    concurrencyToken: current.concurrencyToken + 1,
    notification: { transport: { mode: 'ROAD_VEHICLE' } }
  })
  await expectUnchanged(request, record)
})

// Submit a ready draft (200). Submit it again with a different request. Expect 409 and the submitted record unchanged.
for (const { testId, reason, changes } of [
  {
    testId: 'Submit Notifications-22',
    reason: 'a different signer',
    changes: () => ({ acceptedByUserId: 'test-user-other' })
  },
  {
    testId: 'Submit Notifications-23',
    reason: 'the submitted version',
    changes: (record) => ({ concurrencyToken: record.concurrencyToken })
  }
]) {
  test(`${testId}: submitting again with ${reason} returns 409 and leaves the submitted record unchanged`, async ({
    request
  }) => {
    const before = await readyDraft(request)
    const record = await submitted(request, before)
    const response = await submit(
      request,
      before.id,
      submission(before, changes(record))
    )

    expect(response.status()).toBe(409)
    await expectUnchanged(request, record)
  })
}

// Submit a ready draft (200). PATCH its transport. Expect 409 and the submitted record unchanged.
test('Submit Notifications-24: changing a submitted notification returns 409 and leaves it unchanged', async ({
  request
}) => {
  const record = await submitted(request, await readyDraft(request))
  const response = await request.patch(`/notifications/${record.id}`, {
    data: {
      organisationId,
      notification: { transport: { mode: 'ROAD_VEHICLE' } }
    },
    maxRedirects: 0
  })

  expect(response.status()).toBe(409)
  await expectUnchanged(request, record)
})

// Read a ready draft and submit it with a version one higher than the one read.
// Expect 409, because only the version shown to the user can be submitted, and the draft unchanged.
test('Submit Notifications-27: submitting a version newer than the saved one returns 409 and leaves the draft unchanged', async ({
  request
}) => {
  const before = await readyDraft(request)
  const response = await submit(
    request,
    before.id,
    submission(before, { concurrencyToken: before.concurrencyToken + 1 })
  )

  expect(response.status()).toBe(409)
  await expectUnchanged(request, before)
})

// Send the same submission twice at the same time.
// Expect both to return 200 with the same record, and the version to go up by one only.
test('Submit Notifications-28: two identical submissions at the same time both return 200 and submit once', async ({
  request
}) => {
  const before = await readyDraft(request)
  const responses = await Promise.all([
    submit(request, before.id, submission(before)),
    submit(request, before.id, submission(before))
  ])

  expect(responses.map((response) => response.status())).toEqual([200, 200])
  const [first, second] = await Promise.all(
    responses.map((response) => response.json())
  )
  expect(second).toEqual(first)
  expect(first.concurrencyToken).toBe(before.concurrencyToken + 1)
  await expectUnchanged(request, first)
})

// Send two submissions with different signers at the same time.
// Expect one 200 and one 409, and the stored signer to be the one that succeeded.
test('Submit Notifications-29: two different submissions at the same time submit only one of them', async ({
  request
}) => {
  const before = await readyDraft(request)
  const signers = ['test-user', 'test-user-other']
  const responses = await Promise.all(
    signers.map((signer) =>
      submit(
        request,
        before.id,
        submission(before, { acceptedByUserId: signer })
      )
    )
  )

  const statuses = responses.map((response) => response.status())
  expect([...statuses].sort()).toEqual([200, 409])
  const winner = signers[statuses.indexOf(200)]
  const saved = await getNotification(request, before.id)
  expect(saved).toMatchObject({
    status: 'SUBMITTED',
    concurrencyToken: before.concurrencyToken + 1,
    notification: { declaration: { acceptedByUserId: winner } }
  })
})

// Send a submission and a transport change at the same time.
// Expect exactly one to succeed and the stored record to match it:
// either SUBMITTED with the reviewed answers, or still a DRAFT with the change saved.
test('Submit Notifications-30: a submission and a change at the same time leave the record consistent', async ({
  request
}) => {
  const before = await readyDraft(request)
  const [submitResponse, patchResponse] = await Promise.all([
    submit(request, before.id, submission(before)),
    request.patch(`/notifications/${before.id}`, {
      data: {
        organisationId,
        notification: { transport: { mode: 'ROAD_VEHICLE' } }
      },
      maxRedirects: 0
    })
  ])

  const statuses = [submitResponse.status(), patchResponse.status()]
  expect([...statuses].sort()).toEqual([200, 409])
  const saved = await getNotification(request, before.id)
  expect(saved.concurrencyToken).toBe(before.concurrencyToken + 1)
  // Whichever request reached the service first decides the expected record
  const submittedFirst = submitResponse.status() === 200
  expect(saved).toMatchObject(
    submittedFirst
      ? { status: 'SUBMITTED', notification: { transport: { mode: 'VESSEL' } } }
      : {
          status: 'DRAFT',
          notification: { transport: { mode: 'ROAD_VEHICLE' } }
        }
  )
})

// Create a rest-of-world draft with two commodities, one with two species. Submit it (200).
// GET it and check every answer the inspector needs is kept exactly as reviewed,
// including the fields the submitted schema requires.
test('Submit Notifications-31: submitting several commodities and species keeps them all exactly as saved', async ({
  request
}) => {
  const id = await createDraft(request)
  await saveAnswers(request, id, { arrival: arrivalTomorrow() })
  await saveAnswers(request, id, restOfWorldExport)
  await saveAnswers(request, id, {
    commodities: [
      {
        commodityCode: '03019985',
        species: [
          { speciesCode: 'YFM', netWeightKg: 1 },
          { speciesCode: 'TBR', netWeightKg: 2.123 }
        ],
        totalNetWeightKg: 3.123
      },
      {
        commodityCode: '03021180',
        species: [{ speciesCode: 'TRS', netWeightKg: 3 }],
        totalNetWeightKg: 3
      }
    ]
  })
  const before = await getNotification(request, id)
  await submitted(request, before)

  const { notification, submittedAt } = await getNotification(request, id)
  expect(submittedAt).toEqual(expect.any(String))
  expect(notification.commodities).toEqual(before.notification.commodities)
  expect(notification).toMatchObject({
    transport: { mode: 'VESSEL' },
    arrival: {
      portOfEntry: 'DOVER',
      expectedArrivalDate: before.notification.arrival.expectedArrivalDate,
      expectedArrivalTime: '12:00',
      expectedArrivalAt: expect.any(String)
    },
    countryOfExport: 'JP',
    exportRegion: 'REST_OF_WORLD',
    ched,
    commodities: [
      {
        commodityCode: '03019985',
        species: [
          { speciesCode: 'YFM', netWeightKg: 1 },
          { speciesCode: 'TBR', netWeightKg: 2.123 }
        ],
        totalNetWeightKg: 3.123
      },
      {
        commodityCode: '03021180',
        species: [{ speciesCode: 'TRS', netWeightKg: 3 }],
        totalNetWeightKg: 3
      }
    ]
  })
})
