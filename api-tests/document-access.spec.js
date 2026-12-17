/* eslint playwright/expect-expect: ["warn", { "assertFunctionNames": ["expectOwnDocuments", "expectProblem", "expectUnchanged", "recordedDocumentSet"] }] */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  completeFile,
  conflictDetails,
  deleteDocument,
  documentSet,
  draftWithUpload,
  expectProblem,
  expectUnchanged,
  getAttachedDocuments,
  getDocuments,
  getNotification,
  listed,
  problemTypes,
  recordDocumentSet,
  recordedDocumentSet,
  registerUpload,
  registeredUpload,
  unresolved
} from './documents.js'

// FISB-248: an organisation can only see and change the supporting documents on its own drafts,
// and documents on one draft never appear on, or are changed through, another draft.

const northQuay = 'test-org-north-quay-seafood'
const southHarbour = 'test-org-south-harbour-fish'

// A draft owned by the organisation, with one upload session and two attached files
async function draftWithDocuments(request, owner) {
  const { draft, uploadId } = await draftWithUpload(request, owner)
  const files = [completeFile(), completeFile()]
  await recordedDocumentSet(request, uploadId, files, owner)
  const saved = await getNotification(request, draft.id)
  return { owner, uploadId, files, saved }
}

// North Quay Seafood has two drafts and South Harbour Fish has one, each with its own documents
async function draftsForTwoOrganisations(request) {
  return {
    quayDraft1: await draftWithDocuments(request, northQuay),
    quayDraft2: await draftWithDocuments(request, northQuay),
    harbourDraft: await draftWithDocuments(request, southHarbour)
  }
}

async function expectOwnDocuments(request, { saved, owner, uploadId, files }) {
  expect(await getAttachedDocuments(request, saved.id, owner)).toEqual(
    files.map((file) => listed(uploadId, file))
  )
}

async function expectAllUnchanged(request, drafts) {
  for (const { saved } of Object.values(drafts)) {
    await expectUnchanged(request, saved)
  }
}

// Create the three drafts.
// GET documents for each draft as its owner: each lists only its own two files.
test('Document Access-01: each draft lists only its own documents', async ({
  request
}) => {
  const { quayDraft1, quayDraft2, harbourDraft } =
    await draftsForTwoOrganisations(request)

  await expectOwnDocuments(request, quayDraft1)
  await expectOwnDocuments(request, quayDraft2)
  await expectOwnDocuments(request, harbourDraft)
})

// Create the three drafts.
// North Quay Seafood tries the action on South Harbour Fish's draft. Expect 409, the conflict
// problem type, the detail where the dev has confirmed one, and no file IDs in the response
// (apart from the request path echoed in instance).
// GET all three drafts: unchanged. South Harbour Fish can still do the same action.
for (const { testId, action, attempt, detail, ownerCanStill } of [
  {
    testId: 'Document Access-02',
    action: 'register an upload for',
    attempt: (request, { saved }, uploadId) =>
      registerUpload(request, saved.id, uploadId, northQuay),
    detail: conflictDetails.otherOrganisation,
    ownerCanStill: async (request, { saved }, uploadId) =>
      expect(
        (
          await registerUpload(request, saved.id, uploadId, southHarbour)
        ).status()
      ).toBe(201)
  },
  {
    testId: 'Document Access-03',
    action: 'repeat the saved document set of',
    attempt: (request, { uploadId, files }) =>
      recordDocumentSet(
        request,
        uploadId,
        documentSet(files, { organisationId: northQuay })
      ),
    detail: conflictDetails.otherOrganisation,
    ownerCanStill: async (request, { uploadId, files }) =>
      expect(
        (
          await recordDocumentSet(
            request,
            uploadId,
            documentSet(files, { organisationId: southHarbour })
          )
        ).status()
      ).toBe(200)
  },
  {
    testId: 'Document Access-04',
    action: 'list the documents of',
    attempt: (request, { saved }) => getDocuments(request, saved.id, northQuay),
    detail: conflictDetails.otherOrganisation,
    ownerCanStill: (request, harbourDraft) =>
      expectOwnDocuments(request, harbourDraft)
  },
  {
    // The delete 409 detail is not in the dev's list, so only the status and type are checked.
    testId: 'Document Access-05',
    action: 'delete a file from',
    attempt: (request, { uploadId, files }) =>
      deleteDocument(request, uploadId, files[0].fileId, northQuay),
    detail: undefined,
    ownerCanStill: async (request, { uploadId, files }) =>
      expect(
        (
          await deleteDocument(request, uploadId, files[0].fileId, southHarbour)
        ).status()
      ).toBe(204)
  }
]) {
  test(`${testId}: an organisation cannot ${action} another organisation's draft`, async ({
    request
  }) => {
    const drafts = await draftsForTwoOrganisations(request)
    const { harbourDraft } = drafts
    const uploadId = randomUUID()

    const response = await attempt(request, harbourDraft, uploadId)

    await expectProblem(response, 409, problemTypes.conflict, detail)
    // instance echoes the request path, which can contain the file ID that was sent.
    const problem = await response.json()
    delete problem.instance
    const body = JSON.stringify(problem)
    for (const { fileId } of harbourDraft.files) {
      expect(body).not.toContain(fileId)
    }
    await expectAllUnchanged(request, drafts)
    await ownerCanStill(request, harbourDraft, uploadId)
  })
}

// Create the three drafts. South Harbour Fish registers a new upload for its draft (201).
// North Quay Seafood records its own file against that upload. Expect 409, the conflict problem
// type and the "only a draft belonging to the same organisation" detail.
// GET all three drafts: unchanged. South Harbour Fish records its own file against the upload
// (201), which shows no set was kept for it, and the file is listed on its draft only.
test("Document Access-06: an organisation cannot save documents through another organisation's upload", async ({
  request
}) => {
  const drafts = await draftsForTwoOrganisations(request)
  const { quayDraft1, harbourDraft } = drafts
  const harbourUpload = await registeredUpload(
    request,
    harbourDraft.saved.id,
    southHarbour
  )
  harbourDraft.saved = await getNotification(request, harbourDraft.saved.id)

  const response = await recordDocumentSet(
    request,
    harbourUpload,
    documentSet([completeFile()], { organisationId: northQuay })
  )

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.notOwnedDraft
  )
  await expectAllUnchanged(request, drafts)
  const harbourFile = completeFile()
  await recordedDocumentSet(request, harbourUpload, [harbourFile], southHarbour)
  expect(
    await getAttachedDocuments(request, harbourDraft.saved.id, southHarbour)
  ).toContainEqual(listed(harbourUpload, harbourFile))
  await expectOwnDocuments(request, quayDraft1)
})

// Create the three drafts. South Harbour Fish registers a new upload for its draft (201) and
// records nothing against it yet.
// North Quay Seafood registers that upload ID for its own first draft. Expect 409, the conflict
// problem type and the "upload session already exists" detail.
// GET all three drafts: unchanged. South Harbour Fish records a file against its upload (201):
// the file is listed on its draft and not on North Quay Seafood's.
test("Document Access-07: an organisation cannot take over another organisation's registered upload", async ({
  request
}) => {
  const drafts = await draftsForTwoOrganisations(request)
  const { quayDraft1, harbourDraft } = drafts
  const harbourUpload = await registeredUpload(
    request,
    harbourDraft.saved.id,
    southHarbour
  )
  harbourDraft.saved = await getNotification(request, harbourDraft.saved.id)

  const response = await registerUpload(
    request,
    quayDraft1.saved.id,
    harbourUpload,
    northQuay
  )

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.uploadSessionExists
  )
  await expectAllUnchanged(request, drafts)
  const harbourFile = completeFile()
  await recordedDocumentSet(request, harbourUpload, [harbourFile], southHarbour)
  expect(
    await getAttachedDocuments(request, harbourDraft.saved.id, southHarbour)
  ).toContainEqual(listed(harbourUpload, harbourFile))
  await expectOwnDocuments(request, quayDraft1)
})

// Create the three drafts.
// North Quay Seafood registers the upload ID of South Harbour Fish's saved set for its own first
// draft. Expect 409, the conflict problem type and the "document set already exists" detail.
// GET all three drafts: unchanged. South Harbour Fish repeats its identical set (200).
test("Document Access-08: an organisation cannot take over another organisation's saved upload", async ({
  request
}) => {
  const drafts = await draftsForTwoOrganisations(request)
  const { quayDraft1, harbourDraft } = drafts

  const response = await registerUpload(
    request,
    quayDraft1.saved.id,
    harbourDraft.uploadId,
    northQuay
  )

  await expectProblem(
    response,
    409,
    problemTypes.conflict,
    conflictDetails.documentSetExists
  )
  await expectAllUnchanged(request, drafts)
  const replay = await recordDocumentSet(
    request,
    harbourDraft.uploadId,
    documentSet(harbourDraft.files, { organisationId: southHarbour })
  )
  expect(replay.status()).toBe(200)
})

// Create the three drafts.
// North Quay Seafood deletes one of South Harbour Fish's files through North Quay Seafood's own
// upload ID. Expect 404 and the not-found problem type.
// GET all three drafts: unchanged, and South Harbour Fish still lists both its files.
test("Document Access-09: an organisation cannot delete another organisation's file through its own upload", async ({
  request
}) => {
  const drafts = await draftsForTwoOrganisations(request)
  const { quayDraft1, harbourDraft } = drafts

  const response = await deleteDocument(
    request,
    quayDraft1.uploadId,
    harbourDraft.files[0].fileId,
    northQuay
  )

  await expectProblem(response, 404, problemTypes.notFound)
  await expectAllUnchanged(request, drafts)
  await expectOwnDocuments(request, harbourDraft)
})

// Create the three drafts.
// North Quay Seafood deletes a file on its second draft through its first draft's upload ID.
// Expect 404 and the not-found problem type.
// GET all three drafts: unchanged, and both North Quay Seafood drafts still list their own files.
test("Document Access-10: a file on one draft cannot be deleted through another draft's upload", async ({
  request
}) => {
  const drafts = await draftsForTwoOrganisations(request)
  const { quayDraft1, quayDraft2 } = drafts

  const response = await deleteDocument(
    request,
    quayDraft1.uploadId,
    quayDraft2.files[0].fileId,
    northQuay
  )

  await expectProblem(response, 404, problemTypes.notFound)
  await expectAllUnchanged(request, drafts)
  await expectOwnDocuments(request, quayDraft1)
  await expectOwnDocuments(request, quayDraft2)
})

// Create the three drafts. North Quay Seafood registers a new upload for its first draft (201).
// It records South Harbour Fish's file, with the same file ID and S3 key, against that upload.
// GET South Harbour Fish's draft: unchanged, still listing both its files.
// Unresolved: whether North Quay Seafood's request should be refused is not confirmed.
test('Document Access-11: an organisation attaches a file ID and S3 key saved by another organisation', async ({
  request
}) => {
  const { quayDraft1, harbourDraft } = await draftsForTwoOrganisations(request)
  const quayUpload = await registeredUpload(
    request,
    quayDraft1.saved.id,
    northQuay
  )

  const response = await recordDocumentSet(
    request,
    quayUpload,
    documentSet([harbourDraft.files[0]], { organisationId: northQuay })
  )

  await expectUnchanged(request, harbourDraft.saved)
  await expectOwnDocuments(request, harbourDraft)
  unresolved(
    `Should an organisation be able to attach a file ID and S3 key already saved by another organisation? The backend returned ${response.status()}.`
  )
})

// Create the three drafts. North Quay Seafood registers a new upload for its second draft (201).
// It records the file already attached to its first draft, with the same file ID, against that
// upload.
// GET the first draft: unchanged, still listing both its files.
// Unresolved: whether one file can be attached to two drafts is not confirmed.
test('Document Access-12: an organisation attaches a file already attached to its other draft', async ({
  request
}) => {
  const { quayDraft1, quayDraft2 } = await draftsForTwoOrganisations(request)
  const secondUpload = await registeredUpload(
    request,
    quayDraft2.saved.id,
    northQuay
  )

  const response = await recordDocumentSet(
    request,
    secondUpload,
    documentSet([quayDraft1.files[0]], { organisationId: northQuay })
  )

  await expectUnchanged(request, quayDraft1.saved)
  await expectOwnDocuments(request, quayDraft1)
  unresolved(
    `Should the same file be attachable to two drafts of the same organisation? The backend returned ${response.status()}.`
  )
})
