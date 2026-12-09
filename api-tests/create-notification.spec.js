import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

// POST starts a draft with transport only; arrival and CHED details come later.
const vesselNotification = { transport: { mode: 'VESSEL' } }
const vesselDraft = { organisationId, notification: vesselNotification }

// POST a vessel draft with a fresh UUID, then repeat the exact request with the same key.
// The first POST must return 201; the replay must return 200 and the identical draft, including its reference.
test('API-CREATE-01: creating and replaying a valid request returns the same draft', async ({
  request
}) => {
  // The Idempotency-Key UUID identifies the draft and is reused for retries.
  const key = randomUUID()
  const response = await createNotification(request, key, vesselNotification)

  expect(response.status()).toBe(201)
  const created = await response.json()
  expect(created).toMatchObject({
    id: key,
    // The backend assigns the reference, so check its format, not a fixed value.
    reference: expect.stringMatching(/^GBN-FIS-\d{2}-[0-9A-Z]{5}$/),
    status: 'DRAFT',
    organisationId,
    notification: vesselNotification
  })

  const replay = await createNotification(request, key, vesselNotification)

  expect(replay.status()).toBe(200)
  // Compare the whole response, including server-generated fields.
  expect(await replay.json()).toEqual(created)
})

// Create a fresh draft for each mode. POST must return 201 with the requested mode, ID and organisation.
for (const [testId, mode] of [
  // Use AIR_FREIGHT to check air transport is accepted at draft creation.
  ['API-CREATE-02', 'AIR_FREIGHT'],
  // Use ROAD_VEHICLE to check road transport is accepted at draft creation.
  ['API-CREATE-03', 'ROAD_VEHICLE']
]) {
  test(`${testId}: creating a notification with ${mode} returns 201`, async ({
    request
  }) => {
    const key = randomUUID()
    const notification = { transport: { mode } }
    const response = await createNotification(request, key, notification)

    expect(response.status()).toBe(201)
    expect(await response.json()).toMatchObject({
      id: key,
      organisationId,
      status: 'DRAFT',
      notification
    })
  })
}

// Create a vessel draft, then reuse its key and organisation with AIR_FREIGHT instead of VESSEL.
// The second POST must return 409 rather than treating the changed request as a replay.
test('API-CREATE-04: reusing a creation key with a different transport mode returns 409', async ({
  request
}) => {
  const key = randomUUID()
  const original = await createNotification(request, key, vesselNotification)

  expect(original.status()).toBe(201)

  // Keep the key and organisation fixed so only the transport mode changes.
  const conflict = await createNotification(request, key, {
    transport: { mode: 'AIR_FREIGHT' }
  })

  expect(conflict.status()).toBe(409)
})

// Change one part of an otherwise valid vessel creation request. Each POST must return 400.
for (const { testId, reason, data = vesselDraft, headers } of [
  {
    // Send VESSLE instead of VESSEL.
    testId: 'API-CREATE-05',
    reason: 'a misspelled transport mode',
    data: { organisationId, notification: { transport: { mode: 'VESSLE' } } }
  },
  {
    // Keep the vessel details and a valid key, but omit organisationId from the body.
    testId: 'API-CREATE-06',
    reason: 'a missing organisation ID',
    data: { notification: vesselNotification }
  },
  {
    // Send the valid vessel draft without an Idempotency-Key header.
    testId: 'API-CREATE-07',
    reason: 'a missing idempotency key',
    headers: {}
  },
  {
    // Send not-a-uuid as the Idempotency-Key instead of a UUID.
    testId: 'API-CREATE-08',
    reason: 'a malformed idempotency key',
    headers: { 'Idempotency-Key': 'not-a-uuid' }
  }
]) {
  test(`${testId}: creating a notification with ${reason} returns 400`, async ({
    request
  }) => {
    const response = await request.post('/notifications', {
      // An empty headers object omits the key instead of using the default.
      headers: headers ?? { 'Idempotency-Key': randomUUID() },
      data,
      maxRedirects: 0
    })

    expect(response.status()).toBe(400)
  })
}
