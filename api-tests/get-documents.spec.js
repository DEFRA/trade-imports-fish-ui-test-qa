/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectProblem"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  completeFile,
  conflictDetails,
  createDraft,
  draftWithUpload,
  expectProblem,
  getDocuments,
  otherOrganisationId,
  problemTypes,
  recordedDocumentSet,
  rejectedFile
} from './documents.js'

// FISB-248: GET /notifications/{id}/documents lists the files attached to a notification

// POST a vessel draft with no documents.
// GET its documents. Expect 200 and exactly {"documents":[]}.
test('Get Documents-01: a notification with no documents returns an empty list', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const response = await getDocuments(request, id)

  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ documents: [] })
})

// Create a draft with a registered upload. Record a complete file with every optional field,
// a rejected file and a second complete file (201).
// GET its documents. Expect 200 with the two complete files in attachment order, each with
// exactly fileId, uploadId, filename and uploadStartedAt: no S3 location, checksum, content type,
// size or scan result.
test('Get Documents-02: attached documents are listed in order with only their four public fields', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const first = completeFile({
    filename: 'first.pdf',
    uploadStartedAt: '2026-12-11T10:09:00Z',
    contentType: 'application/pdf',
    detectedContentType: 'application/pdf',
    checksumSha256: 'n4bQgYhMfWWaL+qgxVrQFaO/TxsrC4Is0V1sFbDwCgg=',
    contentLength: 2048
  })
  const second = completeFile({
    filename: 'second.jpg',
    uploadStartedAt: '2026-12-11T10:10:30.123Z'
  })
  await recordedDocumentSet(request, uploadId, [first, rejectedFile(), second])

  const response = await getDocuments(request, draft.id)

  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/json')
  expect(await response.json()).toEqual({
    documents: [
      {
        fileId: first.fileId,
        uploadId,
        filename: 'first.pdf',
        uploadStartedAt: '2026-12-11T10:09:00Z'
      },
      {
        fileId: second.fileId,
        uploadId,
        filename: 'second.jpg',
        uploadStartedAt: '2026-12-11T10:10:30.123Z'
      }
    ]
  })
})

// Create a draft with a registered upload. Record a complete file without a filename or start time (201).
// GET its documents. Expect 200 with both keys present and null.
test('Get Documents-03: a document without a filename or start time is listed with null values', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile()
  delete file.filename
  delete file.uploadStartedAt
  await recordedDocumentSet(request, uploadId, [file])

  const response = await getDocuments(request, draft.id)

  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({
    documents: [
      { fileId: file.fileId, uploadId, filename: null, uploadStartedAt: null }
    ]
  })
})

// GET documents for a fresh UUID that has no notification.
// Expect 404 and the not-found problem type.
test('Get Documents-04: listing documents for an unknown notification returns 404', async ({
  request
}) => {
  await expectProblem(
    await getDocuments(request, randomUUID()),
    404,
    problemTypes.notFound
  )
})

// Create a draft owned by test-org with an attached file.
// GET its documents using test-org-other. Expect 409, the conflict problem type and the
// "belongs to another organisation" detail, with no document details in the response.
test('Get Documents-05: listing documents with a different organisation returns 409', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])

  const response = await getDocuments(request, draft.id, otherOrganisationId)

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.otherOrganisation
  )
  expect(await response.text()).not.toContain(file.fileId)
})

// GET documents with the invalid organisation or notification ID.
// Expect 400 and the validation-error problem type.
for (const { testId, reason, owner, notificationId } of [
  { testId: 'Get Documents-06', reason: 'no organisation ID', owner: null },
  { testId: 'Get Documents-07', reason: 'a blank organisation ID', owner: ' ' },
  {
    testId: 'Get Documents-08',
    reason: 'a notification ID that is not a UUID',
    notificationId: '00000000-0000-0000-0000-00000000000g'
  }
]) {
  test(`${testId}: listing documents with ${reason} returns 400`, async ({
    request
  }) => {
    const id = notificationId ?? (await createDraft(request)).id
    const response = await getDocuments(request, id, owner)

    await expectProblem(response, 400, problemTypes.validation)
  })
}
