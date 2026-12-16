import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { createNotification, organisationId } from './notifications.js'

// FISB-248: supporting-document metadata routes (docs/document-api.md in trade-imports-fish-be)

export const otherOrganisationId = 'test-org-other'
export const problemTypes = {
  validation: 'https://api.cdp.defra.cloud/problems/validation-error',
  notFound: 'https://api.cdp.defra.cloud/problems/not-found',
  conflict: 'https://api.cdp.defra.cloud/problems/conflict'
}

export async function getNotification(request, id) {
  const response = await request.get(`/notifications/${id}`, {
    maxRedirects: 0
  })
  expect(response.status()).toBe(200)
  return response.json()
}

// POST a vessel draft (201) and return the saved record from GET.
export async function createDraft(request) {
  const response = await createNotification(request, randomUUID(), {
    transport: { mode: 'VESSEL' }
  })
  expect(response.status()).toBe(201)
  return getNotification(request, (await response.json()).id)
}

// A rejected request must not change the stored record in any way
export async function expectUnchanged(request, before) {
  expect(await getNotification(request, before.id)).toEqual(before)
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
export async function registeredUpload(request, notificationId) {
  const uploadId = randomUUID()
  const response = await registerUpload(request, notificationId, uploadId)
  expect(response.status()).toBe(201)
  return uploadId
}

// A draft with one registered upload session, as the frontend prepares before uploading
export async function draftWithUpload(request) {
  const draft = await createDraft(request)
  const uploadId = await registeredUpload(request, draft.id)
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
export async function recordedDocumentSet(request, uploadId, files) {
  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet(files)
  )
  expect(response.status()).toBe(201)
  expect(await response.text()).toBe('')
  expect(response.headers().location).toBeUndefined()
}

// Pass owner as null to leave organisationId out of the query string.
export function getDocuments(request, notificationId, owner = organisationId) {
  return request.get(`/notifications/${notificationId}/documents`, {
    params: owner === null ? {} : { organisationId: owner },
    maxRedirects: 0
  })
}

export async function getAttachedDocuments(request, notificationId) {
  const response = await getDocuments(request, notificationId)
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

export async function expectProblem(response, status, type) {
  expect(response.status()).toBe(status)
  expect(response.headers()['content-type']).toContain(
    'application/problem+json'
  )
  expect(await response.json()).toMatchObject({ status, type })
}
