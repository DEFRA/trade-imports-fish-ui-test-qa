/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectProblem", "expectUnchanged", "recordedDocumentSet"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { organisationId } from './notifications.js'
import {
  attachments,
  completeFile,
  conflictDetails,
  createDraft,
  expectProblem,
  expectUnchanged,
  getAttachedDocuments,
  getNotification,
  listed,
  problemTypes,
  recordedDocumentSet,
  registerUpload,
  registeredUpload
  // submitDraft, unresolved: re-add when Register Document Uploads-21 is re-enabled
} from './documents.js'

// The ID can be registered and used, which shows an earlier rejected request did not claim it.
async function expectUploadIdFree(request, uploadId) {
  const { id } = await createDraft(request)
  const response = await registerUpload(request, id, uploadId)
  expect(response.status()).toBe(201)
}

// POST a vessel draft and GET it (200).
// Register a fresh upload ID. Expect 201 with no body or Location header.
// GET again: the notification is unchanged and has no documents, because registering creates no set.
// Record one complete file against the same upload ID (201) to show the registration took effect.
test('Register Document Uploads-01: registering an upload for an owned draft returns 201 with no body', async ({
  request
}) => {
  const before = await createDraft(request)
  const uploadId = randomUUID()
  const response = await registerUpload(request, before.id, uploadId)

  expect(response.status()).toBe(201)
  expect(await response.text()).toBe('')
  expect(response.headers().location).toBeUndefined()
  await expectUnchanged(request, before)
  expect(await getAttachedDocuments(request, before.id)).toEqual([])

  await recordedDocumentSet(request, uploadId, [completeFile()])
})

// Several upload sessions on one notification: see Record Document Sets-45.

// POST a vessel draft and GET it (200).
// Register a fresh upload ID with the invalid organisation or notification ID.
// Expect 400 and the validation-error problem type. GET the draft: it is unchanged.
// Register the same upload ID on another draft (201) to show the rejected request did not claim it.
for (const { testId, reason, owner, notificationId } of [
  {
    testId: 'Register Document Uploads-04',
    reason: 'no organisation ID',
    owner: undefined
  },
  {
    testId: 'Register Document Uploads-05',
    reason: 'a blank organisation ID',
    owner: ' '
  },
  {
    testId: 'Register Document Uploads-06',
    reason: 'a notification ID that is not a UUID',
    owner: organisationId,
    notificationId: '00000000-0000-0000-0000-00000000000g'
  }
]) {
  test(`${testId}: registering an upload with ${reason} returns 400`, async ({
    request
  }) => {
    const before = await createDraft(request)
    const uploadId = randomUUID()
    const response = await request.post(
      `/notifications/${notificationId ?? before.id}/document-uploads`,
      { data: { organisationId: owner, uploadId }, maxRedirects: 0 }
    )

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, before)
    await expectUploadIdFree(request, uploadId)
  })
}

// POST a vessel draft and GET it (200).
// Register the invalid upload ID. Expect 400 and the validation-error problem type.
// GET the draft: it is unchanged.
// Dev (revised): upload IDs must be UUIDs.
for (const { testId, reason, uploadId } of [
  {
    testId: 'Register Document Uploads-03',
    reason: 'an upload ID that is not a UUID',
    uploadId: `Az09._-${randomUUID()}`
  },
  {
    testId: 'Register Document Uploads-07',
    reason: 'no upload ID',
    uploadId: undefined
  },
  {
    testId: 'Register Document Uploads-08',
    reason: 'an empty upload ID',
    uploadId: ''
  },
  {
    testId: 'Register Document Uploads-09',
    reason: 'an upload ID containing a space',
    uploadId: 'upload 123'
  },
  {
    testId: 'Register Document Uploads-10',
    reason: 'an upload ID containing a non-ASCII letter',
    uploadId: 'upload�123'
  },
  {
    testId: 'Register Document Uploads-11',
    reason: 'a 101-character upload ID',
    uploadId: randomUUID().padEnd(101, 'x')
  },
  {
    testId: 'Register Document Uploads-17',
    reason: 'a shortened UUID',
    uploadId: '1-1-1-1-1'
  },
  {
    testId: 'Register Document Uploads-18',
    reason: 'a 24-character hexadecimal upload ID',
    uploadId: '507f1f77bcf86cd799439011'
  }
]) {
  test(`${testId}: registering an upload with ${reason} returns 400`, async ({
    request
  }) => {
    const before = await createDraft(request)
    const response = await registerUpload(request, before.id, uploadId)

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, before)
  })
}

// Register a fresh upload ID for a fresh UUID that has no notification.
// Expect 404 and the not-found problem type. Register the same upload ID on a real draft (201).
test('Register Document Uploads-12: registering an upload for an unknown notification returns 404', async ({
  request
}) => {
  const uploadId = randomUUID()
  const response = await registerUpload(request, randomUUID(), uploadId)

  await expectProblem(response, 404, problemTypes.notFound)
  await expectUploadIdFree(request, uploadId)
})

// Registering with a different organisation: see Document Access-02.

// POST a vessel draft and register an upload ID (201).
// Register the same ID for the same draft again. Expect 409, the conflict problem type and the
// "upload session already exists" detail.
test('Register Document Uploads-14: registering an upload ID twice for the same notification returns 409', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = await registeredUpload(request, id)

  await expectProblem(
    await registerUpload(request, id, uploadId),
    409,
    problemTypes.conflict,
    conflictDetails.uploadSessionExists
  )
})

// POST two vessel drafts and register an upload ID for the first (201).
// Register the same ID for the second draft. Expect 409, the conflict problem type and the
// "upload session already exists" detail.
// Record a file against the upload ID (201): it is attached to the first draft only.
test('Register Document Uploads-15: registering an upload ID already used by another notification returns 409', async ({
  request
}) => {
  const first = await createDraft(request)
  const second = await createDraft(request)
  const uploadId = await registeredUpload(request, first.id)

  await expectProblem(
    await registerUpload(request, second.id, uploadId),
    409,
    problemTypes.conflict,
    conflictDetails.uploadSessionExists
  )

  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])
  expect(
    (await getNotification(request, first.id)).notification.documents
  ).toEqual(attachments(file))
  await expectUnchanged(request, second)
})

// POST a vessel draft, register an upload ID and record a file against it (201 each).
// Register the same ID for the same draft again. Expect 409, the conflict problem type and the
// "document set already exists" detail.
test('Register Document Uploads-16: registering an upload ID that already has a saved document set returns 409', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = await registeredUpload(request, id)
  await recordedDocumentSet(request, uploadId, [completeFile()])

  await expectProblem(
    await registerUpload(request, id, uploadId),
    409,
    problemTypes.conflict,
    conflictDetails.documentSetExists
  )
})

// POST a vessel draft. Register an upload ID in capitals (201).
// Record a complete file against the same capitalised ID (201).
// GET documents: the file is listed with the upload ID in lowercase.
// Backend docs (7c3306b): upload IDs are case-insensitive and lowercased before they are stored.
test('Register Document Uploads-19: an upload ID in capitals is accepted and stored in lowercase', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = randomUUID().toUpperCase()
  expect((await registerUpload(request, id, uploadId)).status()).toBe(201)

  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])
  expect(await getAttachedDocuments(request, id)).toEqual([
    listed(uploadId.toLowerCase(), file)
  ])
})

// POST two vessel drafts and GET the second (200). Register an upload ID in capitals for the first (201).
// Register the same ID in lowercase for the second. Expect 409, the conflict problem type and the
// "upload session already exists" detail. GET the second draft: unchanged.
// Record a file against the lowercase spelling (201): it is attached to the first draft only.
// Backend docs (7c3306b): two spellings that differ only by case refer to the same upload.
test('Register Document Uploads-20: the same upload ID in capitals and lowercase is the same upload', async ({
  request
}) => {
  const first = await createDraft(request)
  const second = await createDraft(request)
  const upper = randomUUID().toUpperCase()
  const lower = upper.toLowerCase()
  expect((await registerUpload(request, first.id, upper)).status()).toBe(201)

  await expectProblem(
    await registerUpload(request, second.id, lower),
    409,
    problemTypes.conflict,
    conflictDetails.uploadSessionExists
  )
  await expectUnchanged(request, second)

  const file = completeFile()
  await recordedDocumentSet(request, lower, [file])
  expect(await getAttachedDocuments(request, first.id)).toEqual([
    listed(lower, file)
  ])
  expect(await getAttachedDocuments(request, second.id)).toEqual([])
})

// POST a vessel draft, complete its answers and submit it (200).
// Register a fresh upload ID for the submitted notification.
// GET the notification: unchanged and still SUBMITTED.
// Unresolved: saving results for this upload returns 409 (Record Document Sets-49), but whether
// registration itself should be refused once the notification is no longer a draft is not confirmed.
// DISABLED 23/12: UNRESOLVED, should registering an upload for a submitted notification be refused? Needs a backend/BA answer. Re-enable when this is resolved.
/*
test('Register Document Uploads-21: registering an upload for a submitted notification', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const submitted = await submitDraft(request, id)

  const response = await registerUpload(request, id, randomUUID())

  await expectUnchanged(request, submitted)
  unresolved(
    `Should registering an upload for a submitted notification be refused? The backend returned ${response.status()}.`
  )
})
*/
