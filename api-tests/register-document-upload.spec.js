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
  otherOrganisationId,
  problemTypes,
  recordedDocumentSet,
  registerUpload,
  registeredUpload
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
// Record one complete file against the upload ID (201) to show the registration took effect.
test('Register Document Uploads-01: registering an upload for an owned draft returns 201 with no body', async ({
  request
}) => {
  const before = await createDraft(request)
  const response = await registerUpload(request, before.id, randomUUID())

  expect(response.status()).toBe(201)
  expect(await response.text()).toBe('')
  expect(response.headers().location).toBeUndefined()
  await expectUnchanged(request, before)
  expect(await getAttachedDocuments(request, before.id)).toEqual([])

  const uploadId = await registeredUpload(request, before.id)
  await recordedDocumentSet(request, uploadId, [completeFile()])
})

// POST a vessel draft. Register two upload IDs for it (201 each).
// Record one complete file against each (201 each).
// GET the notification: both files are attached, in the order they were saved.
test('Register Document Uploads-02: a notification can have several upload sessions', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const firstUpload = await registeredUpload(request, id)
  const secondUpload = await registeredUpload(request, id)
  const first = completeFile()
  const second = completeFile()

  await recordedDocumentSet(request, firstUpload, [first])
  await recordedDocumentSet(request, secondUpload, [second])
  expect((await getNotification(request, id)).notification.documents).toEqual(
    attachments(first, second)
  )
})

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

// POST a vessel draft owned by test-org and GET it (200).
// Register a fresh upload ID using test-org-other. Expect 409, the conflict problem type and the
// "belongs to another organisation" detail.
// GET the draft: it is unchanged. Register the same upload ID with the owner (201).
test('Register Document Uploads-13: registering an upload with a different organisation returns 409', async ({
  request
}) => {
  const before = await createDraft(request)
  const uploadId = randomUUID()
  const response = await registerUpload(
    request,
    before.id,
    uploadId,
    otherOrganisationId
  )

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.otherOrganisation
  )
  await expectUnchanged(request, before)
  expect((await registerUpload(request, before.id, uploadId)).status()).toBe(
    201
  )
})

// POST a vessel draft and register an upload ID (201).
// Register the same ID for the same draft again. Expect 409 and the conflict problem type.
test('Register Document Uploads-14: registering an upload ID twice for the same notification returns 409', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = await registeredUpload(request, id)

  await expectProblem(
    await registerUpload(request, id, uploadId),
    409,
    problemTypes.conflict
  )
})

// POST two vessel drafts and register an upload ID for the first (201).
// Register the same ID for the second draft. Expect 409 and the conflict problem type.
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
    problemTypes.conflict
  )

  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])
  expect(
    (await getNotification(request, first.id)).notification.documents
  ).toEqual(attachments(file))
  await expectUnchanged(request, second)
})

// POST a vessel draft, register an upload ID and record a file against it (201 each).
// Register the same ID for the same draft again. Expect 409 and the conflict problem type.
test('Register Document Uploads-16: registering an upload ID that already has a saved document set returns 409', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = await registeredUpload(request, id)
  await recordedDocumentSet(request, uploadId, [completeFile()])

  await expectProblem(
    await registerUpload(request, id, uploadId),
    409,
    problemTypes.conflict
  )
})

// POST a vessel draft. Register an upload ID in capitals (201).
// Record a complete file against the same capitalised ID (201).
// GET documents: the file is listed with the upload ID exactly as registered, in capitals.
// Backend docs: upload IDs are stored and matched case-sensitively.
test('Register Document Uploads-19: an upload ID in capitals is kept exactly as registered', async ({
  request
}) => {
  const { id } = await createDraft(request)
  const uploadId = randomUUID().toUpperCase()
  expect((await registerUpload(request, id, uploadId)).status()).toBe(201)

  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])
  expect(await getAttachedDocuments(request, id)).toEqual([
    listed(uploadId, file)
  ])
})

// POST two vessel drafts. Register an upload ID in capitals for the first (201),
// then the same ID in lowercase for the second (201).
// Record a file against each spelling (201 each).
// GET documents for each draft: each lists only its own file, with its own spelling of the upload ID.
// Backend docs: two spellings that differ only by case are different upload IDs.
test('Register Document Uploads-20: the same upload ID in capitals and lowercase is two different uploads', async ({
  request
}) => {
  const first = await createDraft(request)
  const second = await createDraft(request)
  const upper = randomUUID().toUpperCase()
  const lower = upper.toLowerCase()
  expect((await registerUpload(request, first.id, upper)).status()).toBe(201)
  expect((await registerUpload(request, second.id, lower)).status()).toBe(201)

  const firstFile = completeFile()
  const secondFile = completeFile()
  await recordedDocumentSet(request, upper, [firstFile])
  await recordedDocumentSet(request, lower, [secondFile])
  expect(await getAttachedDocuments(request, first.id)).toEqual([
    listed(upper, firstFile)
  ])
  expect(await getAttachedDocuments(request, second.id)).toEqual([
    listed(lower, secondFile)
  ])
})
