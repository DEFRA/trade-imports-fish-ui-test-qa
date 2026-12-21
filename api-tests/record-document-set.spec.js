/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectProblem", "expectUnchanged", "recordedDocumentSet"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { organisationId } from './notifications.js'
import {
  attachments,
  completeAnswers,
  completeFile,
  conflictDetails,
  deleteDocument,
  documentSet,
  draftWithUpload,
  expectProblem,
  expectUnchanged,
  getAttachedDocuments,
  getNotification,
  listed,
  problemTypes,
  recordDocumentSet,
  recordedDocumentSet,
  registeredUpload,
  rejectedFile,
  submit,
  submitDraft
} from './documents.js'

async function savedDocuments(request, id) {
  return (await getNotification(request, id)).notification.documents
}

// Create a draft with a registered upload and GET it (200).
// Record two complete files, one with every optional field. Expect 201 with no body or Location header.
// GET the notification: both are attached in request order as CATCH_CERTIFICATE, updatedAt is later,
// concurrencyToken has gone up by 1 and nothing else has changed. GET documents lists both in the same order.
test('Record Document Sets-01: recording complete files attaches them to the notification in request order', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const first = completeFile({
    contentType: 'application/pdf',
    detectedContentType: 'application/pdf',
    checksumSha256: 'n4bQgYhMfWWaL+qgxVrQFaO/TxsrC4Is0V1sFbDwCgg=',
    contentLength: 1024,
    removed: false
  })
  const second = completeFile({ filename: 'second-certificate.png' })

  await recordedDocumentSet(request, uploadId, [first, second])
  const after = await getNotification(request, draft.id)
  expect(after).toEqual({
    ...draft,
    updatedAt: after.updatedAt,
    concurrencyToken: draft.concurrencyToken + 1,
    notification: {
      ...draft.notification,
      documents: attachments(first, second)
    }
  })
  expect(Date.parse(after.updatedAt)).toBeGreaterThan(
    Date.parse(draft.updatedAt)
  )
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    listed(uploadId, first),
    listed(uploadId, second)
  ])
})

// Create a draft with a registered upload.
// Record a complete file, a rejected file, a complete file marked removed and another complete file (201).
// GET the notification and its documents: only the two complete, non-removed files are attached, in order.
test('Record Document Sets-02: rejected and removed files are not attached', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const first = completeFile()
  const last = completeFile()

  await recordedDocumentSet(request, uploadId, [
    first,
    rejectedFile(),
    completeFile({ removed: true }),
    last
  ])
  expect(await savedDocuments(request, draft.id)).toEqual(
    attachments(first, last)
  )
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    listed(uploadId, first),
    listed(uploadId, last)
  ])
})

// Create a draft with a registered upload and GET it (200).
// Record a set that attaches nothing (201).
// GET the notification: it is unchanged, including updatedAt. GET documents returns an empty list.
for (const { testId, reason, files } of [
  {
    testId: 'Record Document Sets-03',
    reason: 'only rejected files',
    files: () => [rejectedFile(), rejectedFile({ errorCode: 'EMPTY_FILE' })]
  },
  {
    testId: 'Record Document Sets-04',
    reason: 'only removed files',
    files: () => [
      completeFile({ removed: true }),
      completeFile({ removed: true })
    ]
  }
]) {
  test(`${testId}: recording ${reason} leaves the notification unchanged`, async ({
    request
  }) => {
    const { draft, uploadId } = await draftWithUpload(request)

    await recordedDocumentSet(request, uploadId, files())
    await expectUnchanged(request, draft)
    expect(await getAttachedDocuments(request, draft.id)).toEqual([])
  })
}

// Create a draft with a registered upload.
// Record a complete file whose ID is in capitals (201).
// GET the notification and documents: the file is attached under the same UUID, ignoring case.
// Dev (Q12, revised): case doesn't matter in UUIDs, so the ID may be stored in either case.
test('Record Document Sets-05: a file ID in capitals is accepted and stored as the same UUID', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile()
  file.fileId = file.fileId.toUpperCase()
  const sameFile = { ...file, fileId: file.fileId.toLowerCase() }
  const ignoringCase = (documents, key) =>
    documents.map((doc) => ({ ...doc, [key]: doc[key].toLowerCase() }))

  await recordedDocumentSet(request, uploadId, [file])
  expect(
    ignoringCase(await savedDocuments(request, draft.id), 'documentId')
  ).toEqual(attachments(sameFile))
  expect(
    ignoringCase(await getAttachedDocuments(request, draft.id), 'fileId')
  ).toEqual([listed(uploadId, sameFile)])
})

// Create a draft with a registered upload.
// Record a file whose start time uses +00:00 and nine fractional digits (201).
// GET documents: the time is returned in UTC with Z and all nine digits kept.
test('Record Document Sets-06: the upload start time is normalised to UTC without truncating fractions', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile({
    uploadStartedAt: '2026-12-11T10:09:00.123456789+00:00'
  })

  await recordedDocumentSet(request, uploadId, [file])
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    {
      ...listed(uploadId, file),
      uploadStartedAt: '2026-12-11T10:09:00.123456789Z'
    }
  ])
})

// Create a draft with a registered upload.
// Record a complete file with only the required fields: ID, status, bucket and key (201).
// GET the notification: the file is attached.
test('Record Document Sets-07: a complete file with only the required fields is accepted', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const fileId = randomUUID()
  const file = {
    fileId,
    fileStatus: 'complete',
    s3Bucket: 'trade-imports-fish-documents',
    s3Key: `scanned/${fileId}`
  }

  await recordedDocumentSet(request, uploadId, [file])
  expect(await savedDocuments(request, draft.id)).toEqual(attachments(file))
})

const withoutField = (field) => {
  const file = completeFile()
  delete file[field]
  return file
}

// Create a draft with a registered upload and GET it (200).
// Record the invalid set. Expect 400 and the validation-error problem type.
// GET the draft: it is unchanged. Record a valid set for the same upload ID (201) to show
// nothing was saved and the session can still be used.
for (const { testId, reason, data } of [
  {
    testId: 'Record Document Sets-08',
    reason: 'no organisation ID',
    data: () => {
      const set = documentSet([completeFile()])
      delete set.organisationId
      return set
    }
  },
  {
    testId: 'Record Document Sets-09',
    reason: 'a blank organisation ID',
    data: () => documentSet([completeFile()], { organisationId: ' ' })
  },
  {
    testId: 'Record Document Sets-10',
    reason: 'no upload status',
    data: () => {
      const set = documentSet([completeFile()])
      delete set.uploadStatus
      return set
    }
  },
  {
    testId: 'Record Document Sets-11',
    reason: 'an upload status of pending',
    data: () => documentSet([completeFile()], { uploadStatus: 'pending' })
  },
  {
    testId: 'Record Document Sets-12',
    reason: 'no files array',
    data: () => ({ organisationId, uploadStatus: 'ready' })
  },
  {
    testId: 'Record Document Sets-13',
    reason: 'an empty files array',
    data: () => documentSet([])
  },
  {
    testId: 'Record Document Sets-14',
    reason: 'a file without an ID',
    data: () => documentSet([withoutField('fileId')])
  },
  {
    testId: 'Record Document Sets-15',
    reason: 'a file ID that is not a UUID',
    data: () => documentSet([completeFile({ fileId: 'certificate-1' })])
  },
  {
    testId: 'Record Document Sets-16',
    reason: 'a file ID without hyphens',
    data: () =>
      documentSet([completeFile({ fileId: randomUUID().replaceAll('-', '') })])
  },
  {
    testId: 'Record Document Sets-17',
    reason: 'the same file ID twice',
    data: () => {
      const fileId = randomUUID()
      return documentSet([completeFile({ fileId }), completeFile({ fileId })])
    }
  },
  {
    // Dev (Q12, revised): case doesn't matter in UUIDs, so these are the same ID.
    testId: 'Record Document Sets-18',
    reason: 'the same file ID twice, once in capitals',
    data: () => {
      const fileId = randomUUID()
      return documentSet([
        completeFile({ fileId }),
        completeFile({ fileId: fileId.toUpperCase() })
      ])
    }
  },
  {
    testId: 'Record Document Sets-19',
    reason: 'a file without a status',
    data: () => documentSet([withoutField('fileStatus')])
  },
  {
    testId: 'Record Document Sets-20',
    reason: 'a file status of pending',
    data: () => documentSet([completeFile({ fileStatus: 'pending' })])
  },
  {
    testId: 'Record Document Sets-21',
    reason: 'a complete file without an S3 bucket',
    data: () => documentSet([withoutField('s3Bucket')])
  },
  {
    testId: 'Record Document Sets-22',
    reason: 'a complete file without an S3 key',
    data: () => documentSet([withoutField('s3Key')])
  },
  {
    testId: 'Record Document Sets-23',
    reason: 'a complete file with a blank S3 bucket',
    data: () => documentSet([completeFile({ s3Bucket: ' ' })])
  },
  {
    testId: 'Record Document Sets-24',
    reason: 'a complete file with a blank S3 key',
    data: () => documentSet([completeFile({ s3Key: ' ' })])
  },
  {
    testId: 'Record Document Sets-25',
    reason: 'a rejected file with an S3 location',
    data: () =>
      documentSet([
        rejectedFile({
          s3Bucket: 'trade-imports-fish-documents',
          s3Key: 'scanned/rejected'
        })
      ])
  },
  {
    testId: 'Record Document Sets-26',
    reason: 'removed sent as a string',
    data: () => documentSet([completeFile({ removed: 'true' })])
  },
  {
    testId: 'Record Document Sets-27',
    reason: 'a negative content length',
    data: () => documentSet([completeFile({ contentLength: -1 })])
  },
  {
    testId: 'Record Document Sets-28',
    reason: 'a decimal content length',
    data: () => documentSet([completeFile({ contentLength: 1.5 })])
  },
  {
    testId: 'Record Document Sets-29',
    reason: 'a null upload start time',
    data: () => documentSet([completeFile({ uploadStartedAt: null })])
  },
  {
    testId: 'Record Document Sets-30',
    reason: 'an upload start time without an offset',
    data: () =>
      documentSet([completeFile({ uploadStartedAt: '2026-12-11T10:09:00' })])
  },
  {
    testId: 'Record Document Sets-31',
    reason: 'an upload start time with a non-zero offset',
    data: () =>
      documentSet([
        completeFile({ uploadStartedAt: '2026-12-11T10:09:00+01:00' })
      ])
  },
  {
    testId: 'Record Document Sets-32',
    reason: 'an unknown top-level field',
    data: () => documentSet([completeFile()], { notificationId: randomUUID() })
  },
  {
    testId: 'Record Document Sets-33',
    reason: 'an unknown file field',
    data: () => documentSet([completeFile({ hasError: false })])
  },
  {
    testId: 'Record Document Sets-34',
    reason: 'an invalid file marked as removed',
    data: () =>
      documentSet([
        completeFile(),
        completeFile({ removed: true, fileId: 'certificate-2' })
      ])
  }
]) {
  test(`${testId}: recording a set with ${reason} returns 400`, async ({
    request
  }) => {
    const { draft, uploadId } = await draftWithUpload(request)
    const response = await recordDocumentSet(request, uploadId, data())

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, draft)
    await recordedDocumentSet(request, uploadId, [completeFile()])
  })
}

// Record a set against a fresh upload ID that was never registered.
// Expect 404, the not-found problem type and the "no active upload session" detail.
// Dev confirmed an expired session returns the same 404; expiry itself can't be automated.
test('Record Document Sets-35: recording a set for an unregistered upload returns 404', async ({
  request
}) => {
  const uploadId = randomUUID()
  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet([completeFile()])
  )

  await expectProblem(response, 404, problemTypes.notFound)
  expect((await response.json()).detail).toBe(
    `No active upload session for uploadId: ${uploadId}`
  )
})

// Recording a set with a different organisation: see Document Access-06.

// Create a draft with two registered uploads. Record file A against the first (201) and GET the draft.
// Record file B then file A against the second. Expect 409 and the conflict problem type.
// GET the draft: unchanged, so B was not attached. Record B alone against the second upload (201),
// which shows no set was kept for it.
test('Record Document Sets-37: recording a file that is already attached returns 409 and saves nothing', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const secondUpload = await registeredUpload(request, draft.id)
  const fileA = completeFile()
  const fileB = completeFile()
  await recordedDocumentSet(request, uploadId, [fileA])
  const before = await getNotification(request, draft.id)

  const response = await recordDocumentSet(
    request,
    secondUpload,
    documentSet([fileB, fileA])
  )

  await expectProblem(response, 409, problemTypes.conflict)
  await expectUnchanged(request, before)
  await recordedDocumentSet(request, secondUpload, [fileB])
  expect(await savedDocuments(request, draft.id)).toEqual(
    attachments(fileA, fileB)
  )
})

// Create a draft with a registered upload, record a set (201) and GET the draft.
// Repeat the identical request. Expect 200 with no body or Location header.
// GET the draft: unchanged, including updatedAt.
test('Record Document Sets-38: repeating an identical set returns 200 and changes nothing', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const data = documentSet([completeFile(), rejectedFile(), completeFile()])
  expect((await recordDocumentSet(request, uploadId, data)).status()).toBe(201)
  const before = await getNotification(request, draft.id)

  const response = await recordDocumentSet(request, uploadId, data)

  expect(response.status()).toBe(200)
  expect(await response.text()).toBe('')
  expect(response.headers().location).toBeUndefined()
  await expectUnchanged(request, before)
})

// Create a draft with a registered upload, record two files (201) and GET the draft.
// Repeat with a changed set. Expect 409 and the conflict problem type.
// GET the draft: unchanged.
for (const { testId, reason, change } of [
  {
    testId: 'Record Document Sets-39',
    reason: 'the files in a different order',
    change: ([first, second]) => [second, first]
  },
  {
    testId: 'Record Document Sets-40',
    reason: 'a different upload start time',
    change: ([first, second]) => [
      { ...first, uploadStartedAt: '2026-12-11T10:09:01Z' },
      second
    ]
  },
  {
    testId: 'Record Document Sets-41',
    reason: 'removed sent as false where it was omitted',
    change: ([first, second]) => [{ ...first, removed: false }, second]
  },
  {
    testId: 'Record Document Sets-42',
    reason: 'a different file',
    change: ([first]) => [first, completeFile()]
  }
]) {
  test(`${testId}: repeating a set with ${reason} returns 409`, async ({
    request
  }) => {
    const { draft, uploadId } = await draftWithUpload(request)
    const files = [completeFile(), completeFile()]
    await recordedDocumentSet(request, uploadId, files)
    const before = await getNotification(request, draft.id)

    const response = await recordDocumentSet(
      request,
      uploadId,
      documentSet(change(files))
    )

    await expectProblem(response, 409, problemTypes.conflict)
    await expectUnchanged(request, before)
  })
}

// Create a draft with a registered upload, record two files (201) and DELETE the first (204).
// GET the draft. Repeat the original request. Expect 200.
// GET the draft: unchanged, so the deleted file was not restored.
test('Record Document Sets-43: repeating a set after a file was deleted returns 200 without restoring it', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const [first, second] = [completeFile(), completeFile()]
  await recordedDocumentSet(request, uploadId, [first, second])
  expect((await deleteDocument(request, uploadId, first.fileId)).status()).toBe(
    204
  )
  const before = await getNotification(request, draft.id)

  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet([first, second])
  )

  expect(response.status()).toBe(200)
  await expectUnchanged(request, before)
  expect(before.notification.documents).toEqual(attachments(second))
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    listed(uploadId, second)
  ])
})

// Repeating a set with a different organisation: see Document Access-03.

// Create a draft with a registered upload and record file A (201).
// Register a second upload and record files B and C (201).
// GET the notification and documents: A, B and C in that order, each with its own upload ID.
test('Record Document Sets-45: a second upload session adds its files after the existing documents', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const fileA = completeFile()
  await recordedDocumentSet(request, uploadId, [fileA])
  const secondUpload = await registeredUpload(request, draft.id)
  const [fileB, fileC] = [completeFile(), completeFile()]

  await recordedDocumentSet(request, secondUpload, [fileB, fileC])
  expect(await savedDocuments(request, draft.id)).toEqual(
    attachments(fileA, fileB, fileC)
  )
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    listed(uploadId, fileA),
    listed(secondUpload, fileB),
    listed(secondUpload, fileC)
  ])
})

// Create a draft with a registered lowercase upload ID.
// Record a set against the same upload ID in capitals (201).
// GET documents: the file is attached under the lowercase upload ID.
// Backend docs (7c3306b): upload IDs are case-insensitive and lowercased before matching.
test('Record Document Sets-46: recording a set against the upload ID in capitals saves it to the same upload', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const file = completeFile()

  await recordedDocumentSet(request, uploadId.toUpperCase(), [file])
  expect(await getAttachedDocuments(request, draft.id)).toEqual([
    listed(uploadId, file)
  ])
})

// Create a draft with a registered upload and GET it (200).
// Record a valid set using the invalid upload ID in the path. Expect 400 and the validation-error problem type.
// GET the draft: unchanged.
// Backend docs: invalid upload UUIDs, including shortened forms, return 400.
for (const { testId, reason, pathId } of [
  {
    testId: 'Record Document Sets-47',
    reason: 'an upload ID in the path that is not a UUID',
    pathId: 'upload-123'
  },
  {
    testId: 'Record Document Sets-48',
    reason: 'a shortened UUID upload ID in the path',
    pathId: '1-1-1-1-1'
  }
]) {
  test(`${testId}: recording a set with ${reason} returns 400`, async ({
    request
  }) => {
    const { draft } = await draftWithUpload(request)
    const response = await recordDocumentSet(
      request,
      pathId,
      documentSet([completeFile()])
    )

    await expectProblem(response, 400, problemTypes.validation)
    await expectUnchanged(request, draft)
  })
}

// Create a draft with a registered upload, then complete and submit it (200).
// Record a set against the upload. Expect 409, the conflict problem type and the
// "only a draft belonging to the same organisation" detail.
// GET the notification: unchanged, still SUBMITTED, and no documents are listed.
// Backend docs: first creation requires an owned DRAFT (409 otherwise).
test('Record Document Sets-49: recording a set for a submitted notification returns 409 and attaches nothing', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const submitted = await submitDraft(request, draft.id)

  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet([completeFile()])
  )

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.notOwnedDraft
  )
  await expectUnchanged(request, submitted)
  expect(await getAttachedDocuments(request, draft.id)).toEqual([])
})

// Create a draft with a registered upload, record two files (201), then complete and submit it (200).
// Repeat the identical set. Expect 200 with no body.
// GET the notification: unchanged and still SUBMITTED.
// Backend docs: a replay needs the notification and matching owner, but not draft status.
test('Record Document Sets-50: repeating an identical set after submission returns 200 and changes nothing', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  const files = [completeFile(), completeFile()]
  await recordedDocumentSet(request, uploadId, files)
  const submitted = await submitDraft(request, draft.id)

  const response = await recordDocumentSet(
    request,
    uploadId,
    documentSet(files)
  )

  expect(response.status()).toBe(200)
  expect(await response.text()).toBe('')
  await expectUnchanged(request, submitted)
})

// Create a draft with a registered upload and complete its answers. GET it: the version the user reviewed.
// Record a file (201) and GET the draft. Submit the reviewed version. Expect 409.
// GET the notification: unchanged, still a DRAFT with the file attached.
// Backend docs: attaching documents increments concurrencyToken, so the reviewed token returns 409.
test('Record Document Sets-51: submitting the version reviewed before documents were attached returns 409', async ({
  request
}) => {
  const { draft, uploadId } = await draftWithUpload(request)
  await completeAnswers(request, draft.id)
  const reviewed = await getNotification(request, draft.id)
  await recordedDocumentSet(request, uploadId, [completeFile()])
  const before = await getNotification(request, draft.id)

  const response = await submit(request, draft.id, reviewed.concurrencyToken)

  expect(response.status()).toBe(409)
  await expectUnchanged(request, before)
  expect(before.status).toBe('DRAFT')
})
