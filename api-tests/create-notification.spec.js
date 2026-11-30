import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

const organisationId = 'test-org'

function createNotification(request, key, notification) {
  return request.post('/notifications', {
    headers: { 'Idempotency-Key': key },
    data: { organisationId, notification },
    maxRedirects: 0
  })
}

test('creating and replaying a valid request returns the same draft', async ({
  request
}) => {
  const key = randomUUID()
  const notification = { transport: { mode: 'VESSEL' } }
  const response = await createNotification(request, key, notification)

  expect(response.status()).toBe(201)
  const created = await response.json()
  expect(created).toMatchObject({
    id: key,
    reference: expect.stringMatching(/^GBN-FIS-\d{2}-[0-9A-Z]{5}$/),
    status: 'DRAFT',
    organisationId,
    notification
  })

  const replay = await createNotification(request, key, notification)

  expect(replay.status()).toBe(200)
  expect(await replay.json()).toEqual(created)
})

test('reusing a creation key with a different transport mode returns 409', async ({
  request
}) => {
  const key = randomUUID()
  const original = await createNotification(request, key, {
    transport: { mode: 'VESSEL' }
  })

  expect(original.status()).toBe(201)

  const conflict = await createNotification(request, key, {
    transport: { mode: 'AIR_FREIGHT' }
  })

  expect(conflict.status()).toBe(409)
})
