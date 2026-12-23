import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

// POST starts a draft with transport only; arrival and CHED details come later.
const vesselNotification = { transport: { mode: 'VESSEL' } }
const vesselDraft = { organisationId, notification: vesselNotification }

// POST /notifications with a vessel and a fresh Idempotency-Key.
// Expect 201 and a DRAFT with that ID, the requested organisation and transport, and a generated reference.
// POST the same body and key again.
// Expect 200 and the entire original draft, including its reference.
test('Create Notifications-01: creating and replaying a valid request returns the same draft', async ({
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

// POST /notifications with a fresh key for each transport mode.
// Expect 201 and a DRAFT with the requested mode and organisation and an ID matching the key.
for (const [testId, mode] of [
  // Use AIR_FREIGHT to check air transport is accepted at draft creation.
  ['Create Notifications-02', 'AIR_FREIGHT'],
  // Use ROAD_VEHICLE to check road transport is accepted at draft creation.
  ['Create Notifications-03', 'ROAD_VEHICLE']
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

// POST /notifications with VESSEL. Expect 201.
// POST again with the same key and organisation but change the mode to AIR_FREIGHT.
// Expect 409 because a changed body is not an exact replay.
test('Create Notifications-04: reusing a creation key with a different transport mode returns 409', async ({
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

// For each case, POST /notifications with one invalid or missing part of an otherwise valid
// vessel creation request.
// Expect 400. These cases don't read the draft back.
for (const { testId, reason, data = vesselDraft, headers } of [
  {
    // Send VESSLE instead of VESSEL.
    testId: 'Create Notifications-05',
    reason: 'a misspelled transport mode',
    data: { organisationId, notification: { transport: { mode: 'VESSLE' } } }
  },
  {
    // Keep the vessel details and a valid key, but omit organisationId from the body.
    testId: 'Create Notifications-06',
    reason: 'a missing organisation ID',
    data: { notification: vesselNotification }
  },
  {
    // Send the valid vessel draft without an Idempotency-Key header.
    testId: 'Create Notifications-07',
    reason: 'a missing idempotency key',
    headers: {}
  },
  {
    // Send not-a-uuid as the Idempotency-Key instead of a UUID.
    testId: 'Create Notifications-08',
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

// Backend docs (notification-api.md, submission): new drafts start at version 0, and a creation
// replay still returns the original draft at version 0 while the record is a draft.
// POST a vessel draft. Expect 201 and concurrencyToken 0.
// PATCH the transport to ROAD_VEHICLE (200). GET it: concurrencyToken is 1.
// POST the original request again with the same key. Expect 200 and the original draft at version 0.
test('Create Notifications-09: a new draft starts at version 0 and a replay still returns version 0', async ({
  request
}) => {
  const key = randomUUID()
  const response = await createNotification(request, key, vesselNotification)

  expect(response.status()).toBe(201)
  const created = await response.json()
  expect(created.concurrencyToken).toBe(0)

  const patch = await request.patch(`/notifications/${key}`, {
    data: {
      organisationId,
      notification: { transport: { mode: 'ROAD_VEHICLE' } }
    },
    maxRedirects: 0
  })
  expect(patch.status()).toBe(200)
  const current = await request.get(`/notifications/${key}`, {
    headers: { 'X-Organisation-Id': organisationId },
    maxRedirects: 0
  })
  expect((await current.json()).concurrencyToken).toBe(1)

  const replay = await createNotification(request, key, vesselNotification)

  expect(replay.status()).toBe(200)
  expect(await replay.json()).toEqual(created)
})
