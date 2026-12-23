import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

// Create test data on demand so GET doesn't rely on a pre-existing draft.
async function createDraft(request, mode) {
  const key = randomUUID()
  const notification = { transport: { mode } }
  const created = await createNotification(request, key, notification)

  expect(created.status()).toBe(201)
  const draft = await created.json()
  expect(draft.id).toBe(key)
  return draft
}

async function getDraft(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    headers: { 'X-Organisation-Id': organisationId },
    maxRedirects: 0
  })

  expect(response.status()).toBe(200)
  return response.json()
}

// POST /notifications to create a vessel draft (201).
// GET /notifications/{id} using the returned ID.
// Expect 200 with the original ID, reference, organisation, DRAFT status and vessel transport.
test('Get Notifications-01: retrieving an existing notification returns the saved draft', async ({
  request
}) => {
  const { id, reference } = await createDraft(request, 'VESSEL')

  expect(await getDraft(request, id)).toMatchObject({
    id,
    reference,
    organisationId,
    status: 'DRAFT',
    notification: { transport: { mode: 'VESSEL' } }
  })
})

function nextSummerArrivalDate() {
  const now = new Date()
  const year = now.getUTCFullYear()
  // Use British Summer Time to check that GET returns a converted UTC time.
  // August provides a fallback when July is too close or has just passed.
  const summerDate = [
    Date.UTC(year, 6, 1),
    Date.UTC(year, 7, 1),
    Date.UTC(year + 1, 6, 1)
  ].find((date) => date - now.getTime() >= 2 * 24 * 60 * 60 * 1000)
  return new Date(summerDate).toISOString().slice(0, 10)
}

// POST a vessel draft (201).
// PATCH that ID with a Dover arrival at 12:30 UK time in summer (200).
// GET the same ID.
// Expect 200, the original vessel transport and the saved arrival with 12:30 local time and 11:30Z UTC.
test('Get Notifications-02: retrieving a draft returns its saved arrival details and UTC timestamp', async ({
  request
}) => {
  const expectedArrivalDate = nextSummerArrivalDate()
  const arrival = {
    portOfEntry: 'DOVER',
    expectedArrivalDate,
    expectedArrivalTime: '12:30'
  }
  const { id } = await createDraft(request, 'VESSEL')
  const updated = await request.patch(`/notifications/${id}`, {
    data: { organisationId, notification: { arrival } },
    maxRedirects: 0
  })

  expect(updated.status()).toBe(200)
  expect(await getDraft(request, id)).toMatchObject({
    id,
    notification: {
      transport: { mode: 'VESSEL' },
      arrival: {
        ...arrival,
        expectedArrivalAt: `${expectedArrivalDate}T11:30:00Z`
      }
    }
  })
})

// POST a vessel draft (201).
// GET it (200) to confirm it has no consignment fields.
// PATCH the same ID with a Tilbury arrival, GB export and a valid CHED (200).
// GET the draft again.
// Expect 200 with the new fields, derived region and UTC time. The draft identity, transport
// and creation time must stay the same, while the update time must be later.
test('Get Notifications-03: the same draft gains consignment details after transport is saved', async ({
  request
}) => {
  const { id, reference } = await createDraft(request, 'VESSEL')
  const before = await getDraft(request, id)
  const transport = { mode: 'VESSEL' }
  const draftIdentity = { id, reference, organisationId, status: 'DRAFT' }

  expect(before).toMatchObject({
    ...draftIdentity,
    notification: { transport }
  })
  expect(before.updatedAt).toBe(before.createdAt)
  for (const field of ['arrival', 'countryOfExport', 'exportRegion', 'ched']) {
    expect(before.notification).not.toHaveProperty(field)
  }

  const expectedArrivalDate = nextSummerArrivalDate()
  const arrival = {
    portOfEntry: 'TILBURY',
    expectedArrivalDate,
    expectedArrivalTime: '11:11'
  }
  const consignment = {
    arrival,
    countryOfExport: 'GB',
    ched: { reference: 'CHEDP.GB.2026.1234567' }
  }
  const updated = await request.patch(`/notifications/${id}`, {
    data: { organisationId, notification: consignment },
    maxRedirects: 0
  })

  expect(updated.status()).toBe(200)
  const after = await getDraft(request, id)
  expect(after).toMatchObject({
    ...draftIdentity,
    createdAt: before.createdAt,
    notification: {
      ...consignment,
      transport,
      exportRegion: 'REST_OF_WORLD',
      arrival: {
        ...arrival,
        expectedArrivalAt: `${expectedArrivalDate}T10:11:00Z`
      }
    }
  })
  expect(Date.parse(after.updatedAt)).toBeGreaterThan(
    Date.parse(before.updatedAt)
  )
})

// POST a vessel draft and a road draft (201 each). Check that their references differ.
// GET each returned ID.
// Expect 200 with the ID, reference and mode for the requested draft.
test('Get Notifications-04: retrieving two drafts by ID returns the correct draft for each', async ({
  request
}) => {
  const vessel = await createDraft(request, 'VESSEL')
  const road = await createDraft(request, 'ROAD_VEHICLE')

  expect(vessel.reference).toEqual(expect.any(String))
  expect(road.reference).toEqual(expect.any(String))
  expect(vessel.reference).not.toBe(road.reference)
  for (const [draft, mode] of [
    [vessel, 'VESSEL'],
    [road, 'ROAD_VEHICLE']
  ]) {
    expect(await getDraft(request, draft.id)).toMatchObject({
      id: draft.id,
      reference: draft.reference,
      notification: { transport: { mode } }
    })
  }
})

// GET /notifications/{id} using a fresh, valid UUID that hasn't been used to create a draft.
// Expect 404 and the not-found problem type.
test('Get Notifications-05: retrieving an unknown notification returns 404', async ({
  request
}) => {
  // A fresh UUID has a valid format but no matching draft.
  const response = await request.get(`/notifications/${randomUUID()}`, {
    headers: { 'X-Organisation-Id': organisationId },
    maxRedirects: 0
  })

  expect(response.status()).toBe(404)
  expect(await response.json()).toMatchObject({
    status: 404,
    type: 'https://api.cdp.defra.cloud/problems/not-found'
  })
})

// GET /notifications/{id} using an ID ending in "g", which is not hexadecimal.
// Expect 400 and the validation-error problem type, not a 404 for a valid but unknown ID.
test('Get Notifications-06: retrieving a notification with a malformed UUID returns 400', async ({
  request
}) => {
  const id = '00000000-0000-0000-0000-00000000000g'
  const response = await request.get(`/notifications/${id}`, {
    headers: { 'X-Organisation-Id': organisationId },
    maxRedirects: 0
  })

  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    status: 400,
    type: 'https://api.cdp.defra.cloud/problems/validation-error'
  })
})
