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
async function getSavedNotification(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
  const saved = await response.json()
  expect(saved).toMatchObject({ id, organisationId, status: 'DRAFT' })
  return saved.notification
}

test('updating the transport mode with the same organisation returns 200', async ({
  request
}) => {
  const id = await createDraft(request)
  const change = { transport: { mode: 'ROAD_VEHICLE' } }
  const response = await patchNotification(request, id, change)

  expect(response.status()).toBe(200)
  expect(await getSavedNotification(request, id)).toMatchObject(change)
})

test('updating a draft with a different organisation returns 409 and leaves it unchanged', async ({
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

test('saving a repeated autumn arrival time uses the first 01:30 occurrence', async ({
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

test('saving a skipped spring arrival time returns 400 and does not save it', async ({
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

test('saving and amending arrival details preserves the draft and transport', async ({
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

// JSON omits properties set to undefined, so the API sees them as missing.
for (const { reason, changes, fields } of [
  {
    reason: 'an empty arrival section',
    changes: {
      portOfEntry: undefined,
      expectedArrivalDate: undefined,
      expectedArrivalTime: undefined
    },
    fields: ['portOfEntry', 'expectedArrivalDate', 'expectedArrivalTime']
  },
  {
    reason: 'a missing port',
    changes: { portOfEntry: undefined },
    fields: ['portOfEntry']
  },
  {
    reason: 'a missing arrival date',
    changes: { expectedArrivalDate: undefined },
    fields: ['expectedArrivalDate']
  },
  {
    reason: 'a missing arrival time',
    changes: { expectedArrivalTime: undefined },
    fields: ['expectedArrivalTime']
  },
  {
    reason: 'an impossible calendar date',
    changes: { expectedArrivalDate: '2027-02-31' },
    fields: ['expectedArrivalDate']
  },
  {
    reason: 'a malformed arrival year',
    changes: { expectedArrivalDate: '27-01-01' },
    fields: ['expectedArrivalDate']
  },
  {
    reason: 'an invalid arrival hour',
    changes: { expectedArrivalTime: '24:00' },
    fields: ['expectedArrivalTime']
  },
  {
    reason: 'an invalid arrival minute',
    changes: { expectedArrivalTime: '09:60' },
    fields: ['expectedArrivalTime']
  }
]) {
  test(`saving ${reason} returns 400`, async ({ request }) => {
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

test('saving an arrival in the past returns 400', async ({ request }) => {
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

test('saving an EU country without a CHED returns 200', async ({ request }) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, euExport)

  expect(response.status()).toBe(200)
  const saved = await getSavedNotification(request, id)
  expect(saved).toMatchObject({ transport, ...euExport, exportRegion: 'EU' })
  expect(saved).not.toHaveProperty('ched')
})

test('saving a rest-of-world country with a valid CHED returns 200', async ({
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

test('changing from a rest-of-world country to an EU country removes the saved CHED', async ({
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

test('updating the country of export with a three-letter code returns 400', async ({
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

for (const { reason, notification } of [
  {
    reason: 'a misspelled transport mode',
    notification: { transport: { mode: 'ROAD_VECHILE' } }
  },
  {
    reason: 'a CHED without a country of export',
    notification: { ched }
  },
  {
    reason: 'a rest-of-world country without a CHED',
    notification: { countryOfExport: restOfWorldExport.countryOfExport }
  },
  {
    reason: 'an EU country with a CHED',
    notification: { ...euExport, ched }
  }
]) {
  test(`updating a notification with ${reason} returns 400`, async ({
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

for (const reference of [
  'CHEDP.GB2026.1234567',
  'CHEDP.GB.2026.123456',
  'CHEDD.GB.2026.1234567',
  'CHEDP.FR.2026.1234567'
]) {
  test(`saving the invalid CHED reference ${reference} returns 400`, async ({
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
