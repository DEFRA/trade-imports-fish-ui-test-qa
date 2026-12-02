import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

// POST starts a draft with transport only; arrival and CHED details come later.
const vesselNotification = { transport: { mode: 'VESSEL' } }
const vesselDraft = { organisationId, notification: vesselNotification }

test('creating and replaying a valid request returns the same draft', async ({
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

// The replay test covers VESSEL; each remaining mode gets its own test.
for (const mode of ['AIR_FREIGHT', 'ROAD_VEHICLE']) {
  test(`creating a notification with ${mode} returns 201`, async ({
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

test('reusing a creation key with a different transport mode returns 409', async ({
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

// Each case changes one part of a valid request.
for (const { reason, data = vesselDraft, headers } of [
  {
    reason: 'a misspelled transport mode',
    data: { organisationId, notification: { transport: { mode: 'VESSLE' } } }
  },
  {
    reason: 'a missing organisation ID',
    data: { notification: vesselNotification }
  },
  {
    reason: 'a missing idempotency key',
    headers: {}
  },
  {
    reason: 'a malformed idempotency key',
    headers: { 'Idempotency-Key': 'not-a-uuid' }
  }
]) {
  test(`creating a notification with ${reason} returns 400`, async ({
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
