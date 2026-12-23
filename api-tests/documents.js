import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  acceptedByUserId,
  arrivalTomorrow,
  commodities,
  createNotification,
  declaration,
  organisationId
} from './notifications.js'

export const problemTypes = {
  validation: 'https://api.cdp.defra.cloud/problems/validation-error',
  notFound: 'https://api.cdp.defra.cloud/problems/not-found',
  conflict: 'https://api.cdp.defra.cloud/problems/conflict'
}

// 409 details confirmed by dev (FISB-248 Q16)
export const conflictDetails = {
  notOwnedDraft:
    'Only a draft belonging to the same organisation can be updated',
  otherOrganisation: 'Notification belongs to another organisation',
  uploadSessionExists: 'An upload session already exists for the uploadId',
  documentSetExists: 'A document set already exists for the uploadId'
}

// The expected result is not agreed yet: record the question and fail so it stays visible
export function unresolved(question) {
  test.info().annotations.push({ type: 'unresolved', description: question })
  throw new Error(`UNRESOLVED: ${question}`)
}

// FISB-188: reading a notification needs the owning organisation in X-Organisation-Id
export async function getNotification(request, id, owner = organisationId) {
  const response = await request.get(`/notifications/${id}`, {
    headers: { 'X-Organisation-Id': owner },
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
  return response.json()
}

// POST a vessel draft (201) and return the saved record from GET.
export async function createDraft(request, owner = organisationId) {
  const response = await createNotification(
    request,
    randomUUID(),
    { transport: { mode: 'VESSEL' } },
    owner
  )
  expect(response.status()).toBe(201)
  return getNotification(request, (await response.json()).id, owner)
}

// A rejected request must not change the stored record in any way
export async function expectUnchanged(request, before) {
  expect(
    await getNotification(request, before.id, before.organisationId)
  ).toEqual(before)
}

// Save the answers submission needs (arrival, EU export and one commodity), as the UI would
export async function completeAnswers(request, id) {
  for (const notification of [
    { arrival: arrivalTomorrow() },
    { countryOfExport: 'FR' },
    { commodities }
  ]) {
    const response = await request.patch(`/notifications/${id}`, {
      data: { organisationId, notification },
      maxRedirects: 0
    })
    expect(response.status()).toBe(200)
  }
}

// Submit the given version of the notification with the declaration
export function submit(request, id, concurrencyToken) {
  return request.post(`/notifications/${id}/submit`, {
    data: { organisationId, acceptedByUserId, concurrencyToken, declaration },
    maxRedirects: 0
  })
}

// Complete the draft's answers, submit its current version (200) and return the SUBMITTED record
export async function submitDraft(request, id) {
  await completeAnswers(request, id)
  const { concurrencyToken } = await getNotification(request, id)
  expect((await submit(request, id, concurrencyToken)).status()).toBe(200)
  const saved = await getNotification(request, id)
  expect(saved.status).toBe('SUBMITTED')
  return saved
}

export function registerUpload(
  request,
  notificationId,
  uploadId,
  owner = organisationId
) {
  return request.post(`/notifications/${notificationId}/document-uploads`, {
    data: { organisationId: owner, uploadId },
    maxRedirects: 0
  })
}

// Register a fresh upload ID for the notification (201) and return it.
export async function registeredUpload(
  request,
  notificationId,
  owner = organisationId
) {
  const uploadId = randomUUID()
  const response = await registerUpload(
    request,
    notificationId,
    uploadId,
    owner
  )
  expect(response.status()).toBe(201)
  return uploadId
}

// A draft with one registered upload session, as the frontend prepares before uploading
export async function draftWithUpload(request, owner = organisationId) {
  const draft = await createDraft(request, owner)
  const uploadId = await registeredUpload(request, draft.id, owner)
  return { draft, uploadId }
}

export function completeFile(changes = {}) {
  const fileId = randomUUID()
  return {
    fileId,
    filename: 'catch-certificate.pdf',
    fileStatus: 'complete',
    uploadStartedAt: '2026-12-11T10:09:00Z',
    s3Bucket: 'trade-imports-fish-documents',
    s3Key: `scanned/${fileId}`,
    ...changes
  }
}

export function rejectedFile(changes = {}) {
  return {
    fileId: randomUUID(),
    filename: 'infected.pdf',
    fileStatus: 'rejected',
    uploadStartedAt: '2026-12-11T10:09:00Z',
    errorCode: 'VIRUS',
    errorMessage: 'The selected file contains a virus',
    ...changes
  }
}

// The final CDP Uploader result the frontend records once the upload is ready
export function documentSet(files, changes = {}) {
  return { organisationId, uploadStatus: 'ready', files, ...changes }
}

export function recordDocumentSet(request, uploadId, data) {
  return request.post(`/document-uploads/${uploadId}/document-sets`, {
    data,
    maxRedirects: 0
  })
}

// Record the set and check 201 with no body or Location header.
export async function recordedDocumentSet(
  request,
  uploadId,
  files,
  owner = organisationId
) {
  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet(files, { organisationId: owner })
  )
  expect(response.status()).toBe(201)
  expect(await response.text()).toBe('')
  expect(response.headers().location).toBeUndefined()
}

// A draft with one upload session whose complete files (and optional rejected file) are recorded in one set
export async function draftWithDocuments(
  request,
  { owner = organisationId, completeFiles = 2, withRejected = false } = {}
) {
  const { draft, uploadId } = await draftWithUpload(request, owner)
  const files = Array.from({ length: completeFiles }, () => completeFile())
  const rejected = withRejected ? rejectedFile() : undefined
  await recordedDocumentSet(
    request,
    uploadId,
    withRejected ? [...files, rejected] : files,
    owner
  )
  const saved = await getNotification(request, draft.id, owner)
  return { owner, uploadId, files, rejected, saved }
}

// Pass owner as null to leave organisationId out of the query string.
export function getDocuments(request, notificationId, owner = organisationId) {
  return request.get(`/notifications/${notificationId}/documents`, {
    params: owner === null ? {} : { organisationId: owner },
    maxRedirects: 0
  })
}

export async function getAttachedDocuments(
  request,
  notificationId,
  owner = organisationId
) {
  const response = await getDocuments(request, notificationId, owner)
  expect(response.status()).toBe(200)
  return (await response.json()).documents
}

export function deleteDocument(
  request,
  uploadId,
  fileId,
  owner = organisationId
) {
  return request.delete(
    `/document-uploads/${uploadId}/document-sets/files/${fileId}`,
    {
      params: owner === null ? {} : { organisationId: owner },
      maxRedirects: 0
    }
  )
}

// The notification references stored for attached files
export function attachments(...files) {
  return files.map(({ fileId }) => ({
    documentId: fileId,
    documentType: 'CATCH_CERTIFICATE'
  }))
}

// What GET documents returns for an attached file: exactly these four keys
export function listed(uploadId, file) {
  return {
    fileId: file.fileId,
    uploadId,
    filename: file.filename ?? null,
    uploadStartedAt: file.uploadStartedAt ?? null
  }
}

// Pass detail to also check the problem's message.
export async function expectProblem(response, status, type, detail) {
  expect(response.status()).toBe(status)
  expect(response.headers()['content-type']).toContain(
    'application/problem+json'
  )
  expect(await response.json()).toMatchObject(
    detail === undefined ? { status, type } : { status, type, detail }
  )
}
