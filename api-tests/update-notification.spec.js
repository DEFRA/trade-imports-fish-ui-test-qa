import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

const transport = { mode: 'VESSEL' }
const ched = { reference: 'CHEDP.GB.2026.1234567' }
const euExport = { countryOfExport: 'FR' }
const restOfWorldExport = { countryOfExport: 'GB', ched }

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
})

test('updating the country of export with a three-letter code returns 400', async ({
  request
}) => {
  const id = await createDraft(request)
  const response = await patchNotification(request, id, {
    countryOfExport: 'FRA',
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
  },
  {
    reason: 'a CHED reference in the wrong format',
    notification: {
      ...restOfWorldExport,
      ched: { reference: 'CHEDA.GB.2026.1234567' }
    }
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
      type: 'https://api.cdp.defra.cloud/problems/validation-error'
    })
  })
}
