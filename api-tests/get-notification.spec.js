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
    maxRedirects: 0
  })

  expect(response.status()).toBe(200)
  return response.json()
}

test('retrieving an existing notification returns the saved draft', async ({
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

test('retrieving a draft returns its saved arrival details and UTC timestamp', async ({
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

test('the same draft gains consignment details after transport is saved', async ({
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

test('retrieving two drafts by ID returns the correct draft for each', async ({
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

test('retrieving an unknown notification returns 404', async ({ request }) => {
  // A fresh UUID has a valid format but no matching draft.
  const response = await request.get(`/notifications/${randomUUID()}`, {
    maxRedirects: 0
  })

  expect(response.status()).toBe(404)
  expect(await response.json()).toMatchObject({
    status: 404,
    type: 'https://api.cdp.defra.cloud/problems/not-found'
  })
})

test('retrieving a notification with a malformed UUID returns 400', async ({
  request
}) => {
  const id = '00000000-0000-0000-0000-00000000000g'
  const response = await request.get(`/notifications/${id}`, {
    maxRedirects: 0
  })

  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({
    status: 400,
    type: 'https://api.cdp.defra.cloud/problems/validation-error'
  })
})
