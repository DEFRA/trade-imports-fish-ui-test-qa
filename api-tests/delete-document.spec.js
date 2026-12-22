/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectDeleted", "expectProblem", "expectUnchanged"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  attachments,
  completeFile,
  deleteDocument,
  draftWithDocuments,
  draftWithUpload,
  expectProblem,
  expectUnchanged,
  getAttachedDocuments,
  getNotification,
  listed,
  problemTypes,
  recordedDocumentSet,
  submitDraft
} from './documents.js'

// FISB-248: DELETE /document-uploads/{uploadId}/document-sets/files/{fileId} removes a file

// Three attached files and one rejected file, saved in one set
const threeFilesAndRejected = { completeFiles: 3, withRejected: true }

async function expectDeleted(response) {
  expect(response.status()).toBe(204)
  expect(await response.text()).toBe('')
}

// Create a draft with attached files A, B and C and GET it (200).
// DELETE file A. Expect 204 with no body.
// GET the notification: A's reference is removed, updatedAt is later, concurrencyToken has gone up by 1
// and nothing else changed.
// GET documents no longer lists A.
test('Delete Documents-01: deleting an attached file removes it from the notification', async ({
  request
}) => {
  const { saved, uploadId, files } = await draftWithDocuments(
    request,
    threeFilesAndRejected
  )
  const [fileA, fileB, fileC] = files

  await expectDeleted(await deleteDocument(request, uploadId, fileA.fileId))
  const after = await getNotification(request, saved.id)
  expect(after).toEqual({
    ...saved,
    updatedAt: after.updatedAt,
    concurrencyToken: saved.concurrencyToken + 1,
    notification: {
      ...saved.notification,
      documents: attachments(fileB, fileC)
    }
  })
  expect(Date.parse(after.updatedAt)).toBeGreaterThan(
    Date.parse(saved.updatedAt)
  )
  expect(await getAttachedDocuments(request, saved.id)).toEqual([
    listed(uploadId, fileB),
    listed(uploadId, fileC)
  ])
})

// Create a draft with attached files A, B and C.
// DELETE file B (204).
// GET the notification and documents: A and C are still attached, in their original order.
test('Delete Documents-02: deleting one file keeps the other files attached in order', async ({
  request
}) => {
  const { saved, uploadId, files } = await draftWithDocuments(
    request,
    threeFilesAndRejected
  )
  const [fileA, fileB, fileC] = files

  await expectDeleted(await deleteDocument(request, uploadId, fileB.fileId))
  expect(
    (await getNotification(request, saved.id)).notification.documents
  ).toEqual(attachments(fileA, fileC))
  expect(await getAttachedDocuments(request, saved.id)).toEqual([
    listed(uploadId, fileA),
    listed(uploadId, fileC)
  ])
})

// Create a draft with attached files, DELETE file A (204) and GET the draft.
// DELETE file A again. Expect 204.
// GET the draft: unchanged, including updatedAt.
test('Delete Documents-03: deleting the same file again returns 204 and changes nothing', async ({
  request
}) => {
  const { saved, uploadId, files } = await draftWithDocuments(
    request,
    threeFilesAndRejected
  )
  await expectDeleted(await deleteDocument(request, uploadId, files[0].fileId))
  const before = await getNotification(request, saved.id)

  await expectDeleted(await deleteDocument(request, uploadId, files[0].fileId))
  await expectUnchanged(request, before)
})

// Create a draft with attached files and a rejected file, and GET it (200).
// DELETE the rejected file. Expect 204.
// GET the notification: unchanged, including updatedAt, because only the set changes.
test('Delete Documents-04: deleting a rejected file returns 204 and leaves the notification unchanged', async ({
  request
}) => {
  const { saved, uploadId, rejected } = await draftWithDocuments(
    request,
    threeFilesAndRejected
  )

  await expectDeleted(await deleteDocument(request, uploadId, rejected.fileId))
  await expectUnchanged(request, saved)
})

// Create a draft with attached files and GET it (200).
// DELETE using the unknown upload or file ID. Expect 404 and the not-found problem type.
// GET the draft: unchanged.
// Backend docs (7c3306b): the file ID's format is not validated, so a malformed one matches no file (404).
for (const { testId, reason, target } of [
  {
    testId: 'Delete Documents-05',
    reason: 'an unregistered upload ID',
    target: ({ files }) => [randomUUID(), files[0].fileId]
  },
  {
    testId: 'Delete Documents-06',
    reason: 'a file ID that is not in the set',
    target: ({ uploadId }) => [uploadId, randomUUID()]
  },
  {
    testId: 'Delete Documents-14',
    reason: 'a file ID that is not a UUID',
    target: ({ uploadId }) => [uploadId, 'certificate-1']
  }
]) {
  test(`${testId}: deleting a file with ${reason} returns 404`, async ({
    request
  }) => {
    const draft = await draftWithDocuments(request, threeFilesAndRejected)
    const response = await deleteDocument(request, ...target(draft))

    await expectProblem(response, 404, problemTypes.notFound)
    await expectUnchanged(request, draft.saved)
  })
}

// Create a draft with a registered upload. Record a complete file with a lowercase ID (201).
// DELETE using the same ID in capitals. Expect 204 and the file no longer attached.
// Dev (Q12, revised): case doesn't matter in UUIDs.
test('Delete Documents-07: a file can be deleted using its ID in capitals', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile()
  await recordedDocumentSet(request, uploadId, [file])

  await expectDeleted(
    await deleteDocument(request, uploadId, file.fileId.toUpperCase())
  )
  expect(await getAttachedDocuments(request, draft.id)).toEqual([])
})

// Deleting a file with a different organisation: see Document Access-05.

// Create a draft with attached files and GET it (200).
// DELETE file A with the invalid organisation ID. Expect 400 and the validation-error problem type.
// GET the draft: unchanged.
for (const { testId, reason, owner } of [
  { testId: 'Delete Documents-09', reason: 'no organisation ID', owner: null },
  {
    testId: 'Delete Documents-10',
    reason: 'a blank organisation ID',
    owner: ' '
  }
]) {
  test(`${testId}: deleting a file with ${reason} returns 400`, async ({
    request
  }) => {
    const { saved, uploadId, files } = await draftWithDocuments(
      request,
      threeFilesAndRejected
    )
    const response = await deleteDocument(
      request,
      uploadId,
      files[0].fileId,
      owner
    )

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, saved)
  })
}

// Create a draft with attached files A, B and C under a lowercase upload ID.
// DELETE file A using the upload ID in capitals. Expect 204.
// GET documents: only B and C are listed.
// Backend docs (7c3306b): upload IDs are case-insensitive and lowercased before matching.
test('Delete Documents-11: a file can be deleted using the upload ID in capitals', async ({
  request
}) => {
  const { saved, uploadId, files } = await draftWithDocuments(
    request,
    threeFilesAndRejected
  )
  const [fileA, fileB, fileC] = files

  await expectDeleted(
    await deleteDocument(request, uploadId.toUpperCase(), fileA.fileId)
  )
  expect(await getAttachedDocuments(request, saved.id)).toEqual([
    listed(uploadId, fileB),
    listed(uploadId, fileC)
  ])
})

// Create a draft with attached files and GET it (200).
// DELETE file A using the invalid upload ID in the path. Expect 400 and the validation-error problem type.
// GET the draft: unchanged.
// Backend docs: invalid upload UUIDs, including shortened forms, return 400.
for (const { testId, reason, pathId } of [
  {
    testId: 'Delete Documents-12',
    reason: 'an upload ID in the path that is not a UUID',
    pathId: 'upload-123'
  },
  {
    testId: 'Delete Documents-13',
    reason: 'a shortened UUID upload ID in the path',
    pathId: '1-1-1-1-1'
  }
]) {
  test(`${testId}: deleting a file with ${reason} returns 400`, async ({
    request
  }) => {
    const { saved, files } = await draftWithDocuments(
      request,
      threeFilesAndRejected
    )
    const response = await deleteDocument(request, pathId, files[0].fileId)

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, saved)
  })
}

// Create a draft with attached files A, B and C. For the repeat case, DELETE file A first (204).
// Complete and submit the draft (200). DELETE file A. Expect 409 and the conflict problem type.
// GET the notification: unchanged and still SUBMITTED.
// Backend docs: the notification must still be an owned draft, including for a repeat deletion.
for (const { testId, reason, prepare } of [
  {
    testId: 'Delete Documents-15',
    reason: 'an attached file',
    prepare: async () => {}
  },
  {
    testId: 'Delete Documents-16',
    reason: 'a file already deleted before submission',
    prepare: async (request, uploadId, fileId) =>
      expectDeleted(await deleteDocument(request, uploadId, fileId))
  }
]) {
  test(`${testId}: deleting ${reason} from a submitted notification returns 409`, async ({
    request
  }) => {
    const { saved, uploadId, files } = await draftWithDocuments(
      request,
      threeFilesAndRejected
    )
    await prepare(request, uploadId, files[0].fileId)
    const submitted = await submitDraft(request, saved.id)

    const response = await deleteDocument(request, uploadId, files[0].fileId)

    await expectProblem(response, 409, problemTypes.conflict)
    await expectUnchanged(request, submitted)
  })
}
