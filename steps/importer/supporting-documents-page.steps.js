import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { SupportingDocumentsPage } from '#pages/importer/supporting-documents-page.js'
import {
  documentFile,
  documentFiles,
  fileOfKind,
  mixedSelection,
  ukUploadDatesBetween
} from '../../utils/supporting-documents.js'

const { Given, When, Then } = createBdd(test)

const uploadTimeout = { timeout: SupportingDocumentsPage.uploadTimeout }
// FISB-79 adds a visitId query string to the page URL
const supportingDocumentsUrl = /\/notification\/upload-documents(\?.*)?$/
const uploadedPattern = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/
const heldUploads = new WeakMap()
const heldTransfers = new WeakMap()
const uploadsSent = new WeakMap()

// Waiting for scans can take longer than the default test timeout allows
function allowForUploads(testInfo, uploads = 1) {
  testInfo.setTimeout(
    testInfo.timeout + uploads * SupportingDocumentsPage.uploadTimeout
  )
}

function names(list) {
  return list.split(' | ')
}

function filesFromTable(table) {
  return table.hashes().map(({ name, kind }) => fileOfKind(name, kind))
}

async function chooseAndNoteTime(entered, files, choose) {
  const start = new Date()
  await choose(files)
  const end = new Date()
  entered.chosenAt ??= {}
  for (const { name } of files) {
    entered.chosenAt[name] = ukUploadDatesBetween(start, end)
  }
}

async function expectUploaded(details, fileNames) {
  for (const name of fileNames) {
    await expect(details.statusTag(name)).toHaveText('Uploaded', uploadTimeout)
  }
}

// A reason is matched on its opening words; an empty reason means none is shown
async function expectStatusAndReason(details, name, status, reason) {
  await expect(details.statusTag(name)).toHaveText(status, uploadTimeout)
  if (reason) {
    await expect(details.statusReason(name)).toHaveText(
      new RegExp(`^${reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    )
  } else {
    await expect(details.statusReason(name)).toHaveCount(0)
  }
}

function validNames(selection) {
  return selection
    .filter(({ status }) => status === 'Uploaded')
    .map(({ file }) => file.name)
}

function failedNames(selection) {
  return selection
    .filter(({ status }) => status === 'Failed')
    .map(({ file }) => file.name)
}

// Records requests to the uploader from now on, so a refused selection can be shown to send nothing
async function watchUploads(details) {
  const target = await details.uploadUrl()
  const sent = []
  details.page.on('request', (request) => {
    if (request.url() === target) sent.push(request)
  })
  uploadsSent.set(details.page, sent)
}

Given('I record every upload status shown', async ({ page }) => {
  await new SupportingDocumentsPage(page).recordStatusesShown()
})

When('I choose the file {string}', async ({ page, entered }, name) => {
  const details = new SupportingDocumentsPage(page)
  await chooseAndNoteTime(entered, [documentFile(name)], (files) =>
    details.chooseFiles(files)
  )
})

When('I choose the files {string} at once', async ({ page, entered }, list) => {
  const details = new SupportingDocumentsPage(page)
  await chooseAndNoteTime(entered, names(list).map(documentFile), (files) =>
    details.chooseFiles(files)
  )
})

When('I choose these files at once:', async ({ page, entered }, table) => {
  const details = new SupportingDocumentsPage(page)
  await chooseAndNoteTime(entered, filesFromTable(table), (files) =>
    details.chooseFiles(files)
  )
})

When(
  'I choose {int} valid files named {string} at once',
  async ({ page, entered }, count, prefix) => {
    const details = new SupportingDocumentsPage(page)
    await chooseAndNoteTime(entered, documentFiles(count, prefix), (files) =>
      details.chooseFiles(files)
    )
  }
)

// For selections that may be refused before anything reaches the uploader
When(
  'I select {int} valid files named {string} at once',
  async ({ page }, count, prefix) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    await watchUploads(details)
    await details.selectFiles(documentFiles(count, prefix))
  }
)

When('I select these files at once:', async ({ page }, table) => {
  const details = new SupportingDocumentsPage(page)
  await details.ready()
  await watchUploads(details)
  await details.selectFiles(filesFromTable(table))
})

When(
  'I drop {int} valid files named {string} onto the file selector',
  async ({ page }, count, prefix) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    await watchUploads(details)
    await details.dropFiles(documentFiles(count, prefix), {
      waitForReturn: false
    })
  }
)

// Opens the same draft in a second browser with JavaScript turned off, signed in as the same user.
// The Background needs JavaScript, so the @no-js tag cannot be used for the whole scenario.
When(
  'I upload {int} valid files named {string} at once with JavaScript turned off',
  async ({ page, browser, tabs, $testInfo }, count, prefix) => {
    allowForUploads($testInfo)
    const { ignoreHTTPSErrors, proxy, viewport, userAgent } =
      $testInfo.project.use
    const context = await browser.newContext({
      ignoreHTTPSErrors,
      proxy,
      viewport,
      userAgent,
      javaScriptEnabled: false,
      storageState: await page.context().storageState()
    })
    const noScriptPage = await context.newPage()
    tabs.noJavaScript = noScriptPage
    await noScriptPage.goto(page.url())
    await new SupportingDocumentsPage(noScriptPage).uploadWithoutJavaScript(
      documentFiles(count, prefix)
    )
  }
)

Then(
  'the number of documents listed without JavaScript is recorded',
  async ({ tabs, $testInfo }) => {
    const details = new SupportingDocumentsPage(tabs.noJavaScript)
    const listed = await details.rows().count()
    $testInfo.annotations.push({
      type: 'documents listed without JavaScript',
      description: String(listed)
    })
    await tabs.noJavaScript.context().close()
  }
)

When(
  'I choose a selection of 10 valid and 10 invalid files named {string}',
  async ({ page, entered, $testInfo }, prefix) => {
    allowForUploads($testInfo, 2)
    const selection = mixedSelection(prefix)
    entered.selections ??= {}
    entered.selections[prefix] = selection
    const details = new SupportingDocumentsPage(page)
    await chooseAndNoteTime(
      entered,
      selection.map(({ file }) => file),
      (files) => details.chooseFiles(files)
    )
  }
)

When(
  'I remove every failed file in the {string} selection',
  async ({ page, entered }, prefix) => {
    const details = new SupportingDocumentsPage(page)
    for (const name of failedNames(entered.selections[prefix])) {
      await details.removeButton(name).click()
      await expect(details.row(name)).toHaveCount(0, uploadTimeout)
    }
  }
)

When(
  'I choose {int} selections of {int} valid files, waiting for each to be uploaded',
  async ({ page, entered, $testInfo }, selections, count) => {
    allowForUploads($testInfo, selections * 2)
    const details = new SupportingDocumentsPage(page)
    const earlier = new Map()
    for (let selection = 1; selection <= selections; selection += 1) {
      const files = documentFiles(count, `selection-${selection}`)
      await chooseAndNoteTime(entered, files, (chosen) =>
        details.chooseFiles(chosen)
      )
      await expectUploaded(
        details,
        files.map(({ name }) => name)
      )
      // Earlier selections stay listed, uploaded and with the same date and time after each new one
      for (const [name, date] of earlier) {
        await expect(details.statusTag(name)).toHaveText('Uploaded')
        await expect(details.uploadDate(name)).toHaveText(date)
      }
      for (const { name } of files) {
        earlier.set(name, (await details.uploadDate(name).textContent()).trim())
      }
    }
  }
)

When(
  'I drop the files {string} onto the file selector',
  async ({ page, entered }, list) => {
    const details = new SupportingDocumentsPage(page)
    await chooseAndNoteTime(entered, names(list).map(documentFile), (files) =>
      details.dropFiles(files)
    )
  }
)

When(
  'I choose the file {string} and its upload is still in progress',
  async ({ page, entered }, name) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    heldUploads.set(page, await details.holdStatusChecks())
    await chooseAndNoteTime(entered, [documentFile(name)], (files) =>
      details.chooseFiles(files)
    )
  }
)

When(
  'I choose the files {string} at once and their uploads are still in progress',
  async ({ page, entered }, list) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    heldUploads.set(page, await details.holdStatusChecks())
    await chooseAndNoteTime(entered, names(list).map(documentFile), (files) =>
      details.chooseFiles(files)
    )
  }
)

When(
  'I choose these files at once and their uploads are still in progress:',
  async ({ page, entered }, table) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    heldUploads.set(page, await details.holdStatusChecks())
    await chooseAndNoteTime(entered, filesFromTable(table), (files) =>
      details.chooseFiles(files)
    )
  }
)

When(
  'I choose {int} JPEG files named {string} at once',
  async ({ page, entered }, count, prefix) => {
    const details = new SupportingDocumentsPage(page)
    const files = Array.from({ length: count }, (_, index) =>
      documentFile(`${prefix}-${String(index + 1).padStart(2, '0')}.jpg`)
    )
    await chooseAndNoteTime(entered, files, (chosen) =>
      details.chooseFiles(chosen)
    )
  }
)

When(
  'I choose the file {string} and it is still being sent',
  async ({ page, entered }, name) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    const transfer = await details.holdNextTransfer()
    await recordFileSelectorDisabled(page)
    const sent = page.waitForRequest(await details.uploadUrl())
    await chooseAndNoteTime(entered, [documentFile(name)], (files) =>
      details.selectFiles(files)
    )
    await sent
    heldTransfers.set(page, transfer)
  }
)

When('the file being sent finishes', async ({ page }) => {
  const details = new SupportingDocumentsPage(page)
  const returned = details.waitForReturnFromUploader()
  heldTransfers.get(page).release()
  await returned
})

When('the upload in progress finishes', async ({ page }) => {
  await new SupportingDocumentsPage(page).markCurrentPage()
  await heldUploads.get(page).release()
})

When(
  'I choose the file {string} and the upload is interrupted',
  async ({ page }, name) => {
    const details = new SupportingDocumentsPage(page)
    await details.ready()
    const supportingDocuments = page.url()
    await details.interruptNextUpload()
    const failed = page.waitForEvent('requestfailed')
    await details.fileInput().setInputFiles(documentFile(name))
    await failed
    // The browser shows its own error page, so the importer goes back to Supporting documents
    await page.waitForURL((url) => url.href.startsWith('chrome-error:'))
    await page.goto(supportingDocuments)
  }
)

When('I remove the document {string}', async ({ page }, name) => {
  const details = new SupportingDocumentsPage(page)
  await details.removeButton(name).click()
  await expect(details.row(name)).toHaveCount(0, uploadTimeout)
})

When('I sort the documents by {string}', async ({ page }, column) => {
  await new SupportingDocumentsPage(page).sortButton(column).click()
})

When('I reopen Supporting documents by URL', async ({ page }) => {
  await new SupportingDocumentsPage(page).open()
  await expect(page).toHaveURL(supportingDocumentsUrl)
})

When(
  'I follow the Back link from Supporting documents to Commodity details',
  async ({ page }) => {
    await new SupportingDocumentsPage(page).backLink().click()
    await expect(page).toHaveURL(/\/notification\/commodity-details$/)
  }
)

When(
  'I follow the Back link from review to Supporting documents',
  async ({ page }) => {
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL(supportingDocumentsUrl)
  }
)

// Shared by the journeys that pass through Supporting documents on the way to review
When(
  'I upload the supporting document {string} and wait for it to be uploaded',
  async ({ page, $testInfo }, name) => {
    allowForUploads($testInfo)
    const details = new SupportingDocumentsPage(page)
    await expect(page).toHaveURL(/\/notification\/upload-documents/)
    await details.chooseFiles([documentFile(name)])
    await expectUploaded(details, [name])
  }
)

When(
  'I note the date and time shown for each document',
  async ({ page, entered }) => {
    const details = new SupportingDocumentsPage(page)
    const fileNames = await details.fileNames().allTextContents()
    const dates = await details.uploadDates().allTextContents()
    entered.shownDates = {}
    for (const [index, raw] of fileNames.entries()) {
      const name = raw.trim()
      // Only uploaded documents are expected to stay; failed ones are checked separately
      if (
        (await details.statusTag(name).textContent())?.trim() === 'Uploaded'
      ) {
        entered.shownDates[name] = dates[index].trim()
      }
    }
  }
)

When(
  'I choose the files {string} using only the keyboard',
  async ({ page, entered }, list) => {
    const details = new SupportingDocumentsPage(page)
    await chooseAndNoteTime(entered, names(list).map(documentFile), (files) =>
      details.chooseFilesWithKeyboard(files)
    )
  }
)

When(
  'I remove the document {string} using only the keyboard',
  async ({ page }, name) => {
    const details = new SupportingDocumentsPage(page)
    await details.pressWithKeyboard(details.removeButton(name))
    await expect(details.row(name)).toHaveCount(0, uploadTimeout)
  }
)

When('I save and continue using only the keyboard', async ({ page }) => {
  const details = new SupportingDocumentsPage(page)
  await details.pressWithKeyboard(details.saveAndContinueButton())
})

When('I follow the error summary link', async ({ page }) => {
  await new SupportingDocumentsPage(page).errorSummaryLinks().first().click()
})

When(
  'I follow the error summary link using only the keyboard',
  async ({ page }) => {
    const details = new SupportingDocumentsPage(page)
    await details.pressWithKeyboard(details.errorSummaryLinks().first())
  }
)

When(
  'I sort the documents by {string} using only the keyboard',
  async ({ page }, column) => {
    const details = new SupportingDocumentsPage(page)
    await details.pressWithKeyboard(details.sortButton(column))
  }
)

Then('I am taken to Supporting documents', async ({ page }) => {
  await expect(page).toHaveURL(supportingDocumentsUrl)
  await expect(new SupportingDocumentsPage(page).pageHeading()).toHaveText(
    'Supporting documents'
  )
})

Then(
  'I remain on Supporting documents with an error summary and an inline error',
  async ({ page }) => {
    const details = new SupportingDocumentsPage(page)
    await expect(page).toHaveURL(/\/notification\/upload-documents/)
    await expect(details.errorSummary()).toBeVisible()
    await expect(details.errorSummaryLinks()).not.toHaveCount(0)
    await expect(details.inlineErrors().first()).toBeVisible()
  }
)

Then(
  'the error summary and inline error say {string}',
  async ({ page }, message) => {
    const details = new SupportingDocumentsPage(page)
    await expect(details.errorSummary()).toContainText(message)
    await expect(details.inlineErrors()).toContainText([message])
  }
)

// Checks which error is shown without fixing its full wording
Then(
  'the error tells me to wait for uploads to finish, not to upload a document',
  async ({ page }) => {
    const details = new SupportingDocumentsPage(page)
    for (const error of [details.errorSummary(), details.inlineErrors()]) {
      await expect(error).toContainText(/wait/i)
      await expect(error).not.toContainText(/upload at least one/i)
    }
  }
)

Then(
  'the error summary and inline error mention the maximum of {int} files',
  async ({ page }, maximum) => {
    const details = new SupportingDocumentsPage(page)
    const mentionsMaximum = new RegExp(`\\b${maximum}\\b`)
    await expect(details.errorSummary()).toContainText(mentionsMaximum)
    await expect(details.inlineErrors().first()).toContainText(mentionsMaximum)
  }
)

Then('the supporting document types listed are:', async ({ page }, table) => {
  await expect(new SupportingDocumentsPage(page).documentTypes()).toHaveText(
    table.raw().flat()
  )
})

Then('the upload hint includes {string}', async ({ page }, text) => {
  await expect(new SupportingDocumentsPage(page).uploadHint()).toContainText(
    text
  )
})

Then('the Supporting documents page says {string}', async ({ page }, text) => {
  await expect(new SupportingDocumentsPage(page).main()).toContainText(text)
})

Then(
  'the Supporting documents page does not say {string}',
  async ({ page }, text) => {
    await expect(new SupportingDocumentsPage(page).main()).not.toContainText(
      text
    )
  }
)

// Locators and evaluate wait for the held transfer's navigation, so the page records the state itself
const selectorDisabledKey = 'qa-file-selector-disabled-while-sending'

async function recordFileSelectorDisabled(page) {
  await page.evaluate((key) => {
    const { document, MutationObserver, sessionStorage } = globalThis
    const input = document.querySelector(
      '[data-module="govuk-file-upload"] input[type="file"]'
    )
    const button = document.querySelector('#supporting-document')
    sessionStorage.removeItem(key)
    new MutationObserver(() => {
      if (input.disabled && button.disabled) {
        sessionStorage.setItem(key, 'true')
      }
    }).observe(input.closest('[data-module="govuk-file-upload"]'), {
      attributes: true,
      attributeFilter: ['disabled'],
      subtree: true
    })
  }, selectorDisabledKey)
}

Then(
  'the file selector could not be used while the file was being sent',
  async ({ page }) => {
    expect(
      await page.evaluate(
        (key) => globalThis.sessionStorage.getItem(key),
        selectorDisabledKey
      )
    ).toBe('true')
  }
)

Then('the file selector can be used', async ({ page }) => {
  const details = new SupportingDocumentsPage(page)
  await expect(details.fileInput()).toBeEnabled()
  await expect(details.fileSelector()).toBeEnabled()
})

Then('there is no Upload documents button', async ({ page }) => {
  await expect(new SupportingDocumentsPage(page).uploadButton()).toBeHidden()
})

Then(
  'the document {string} is shown as {string}',
  async ({ page }, name, status) => {
    await expect(new SupportingDocumentsPage(page).statusTag(name)).toHaveText(
      status,
      uploadTimeout
    )
  }
)

Then(
  'the document {string} is shown with the date and time it was chosen in UK time',
  async ({ page, entered }, name) => {
    const date = new SupportingDocumentsPage(page).uploadDate(name)
    await expect(date).toHaveText(uploadedPattern)
    expect(entered.chosenAt[name]).toContain((await date.textContent()).trim())
  }
)

Then(
  'the document {string} becomes Uploaded without reloading the page',
  async ({ page, $testInfo }, name) => {
    allowForUploads($testInfo)
    const details = new SupportingDocumentsPage(page)
    await expectUploaded(details, [name])
    expect(await details.isSamePageAsMarked()).toBe(true)
  }
)

Then(
  'the documents {string} are uploaded',
  async ({ page, $testInfo }, list) => {
    allowForUploads($testInfo)
    await expectUploaded(new SupportingDocumentsPage(page), names(list))
  }
)

Then(
  'all {int} documents listed are uploaded',
  async ({ page, $testInfo }, count) => {
    allowForUploads($testInfo)
    const details = new SupportingDocumentsPage(page)
    await expect(details.rows()).toHaveCount(count)
    await expect(details.statusTags()).toHaveText(
      Array(count).fill('Uploaded'),
      uploadTimeout
    )
  }
)

Then('the documents listed are {string}', async ({ page }, list) => {
  const details = new SupportingDocumentsPage(page)
  await expect
    .poll(async () => (await details.fileNames().allTextContents()).sort())
    .toEqual(names(list).sort())
})

Then(
  'the documents are listed in the order {string}',
  async ({ page }, list) => {
    await expect(new SupportingDocumentsPage(page).fileNames()).toHaveText(
      names(list)
    )
  }
)

Then(
  'the {string} column is sorted {string}',
  async ({ page }, column, direction) => {
    await expect(
      new SupportingDocumentsPage(page).columnHeader(column)
    ).toHaveAttribute('aria-sort', direction)
  }
)

Then('the document {string} is listed', async ({ page }, name) => {
  await expect(new SupportingDocumentsPage(page).row(name)).toHaveCount(
    1,
    uploadTimeout
  )
})

Then('the document {string} is not listed', async ({ page }, name) => {
  await expect(new SupportingDocumentsPage(page).row(name)).toHaveCount(0)
})

Then('no documents are listed', async ({ page }) => {
  await expect(new SupportingDocumentsPage(page).rows()).toHaveCount(0)
})

Then('the uploaded documents count says {string}', async ({ page }, text) => {
  await expect(new SupportingDocumentsPage(page).uploadedCount()).toHaveText(
    text
  )
})

Then(
  'each document noted earlier is still uploaded with the same date and time',
  async ({ page, entered }) => {
    const details = new SupportingDocumentsPage(page)
    for (const [name, date] of Object.entries(entered.shownDates)) {
      await expect(details.statusTag(name)).toHaveText('Uploaded')
      await expect(details.uploadDate(name)).toHaveText(date)
    }
  }
)

Then('no document was ever shown as {string}', async ({ page }, status) => {
  const shown = await new SupportingDocumentsPage(page).statusesShown()
  expect(shown).toContain('Uploaded')
  expect(shown).not.toContain(status)
})

Then(
  'the document name {string} is shown as plain text',
  async ({ page }, name) => {
    const cell = new SupportingDocumentsPage(page).fileNameCell(name)
    await expect(cell).toHaveText(name)
    await expect(cell.locator('*')).toHaveCount(0)
  }
)

Then(
  'the document {string} has a Remove button named {string}',
  async ({ page }, name, buttonName) => {
    await expect(
      new SupportingDocumentsPage(page)
        .row(name)
        .getByRole('button', { name: buttonName, exact: true })
    ).toBeVisible()
  }
)

Then('the file selector has focus', async ({ page }) => {
  await expect(new SupportingDocumentsPage(page).fileControl()).toBeFocused()
})

Then(
  'these documents are shown with their status and a reason starting:',
  async ({ page }, table) => {
    const details = new SupportingDocumentsPage(page)
    for (const { name, status, reason } of table.hashes()) {
      await expectStatusAndReason(details, name, status, reason)
    }
  }
)

Then(
  'each file in the {string} selection is shown with its expected status and reason',
  async ({ page, entered }, prefix) => {
    const details = new SupportingDocumentsPage(page)
    for (const { file, status, reason } of entered.selections[prefix]) {
      await expectStatusAndReason(details, file.name, status, reason)
    }
  }
)

Then(
  'the failed files in the {string} selection are tagged differently from the uploaded ones',
  async ({ page, entered }, prefix) => {
    const details = new SupportingDocumentsPage(page)
    for (const name of validNames(entered.selections[prefix])) {
      await expect(details.statusTag(name)).toHaveClass(/govuk-tag--green/)
    }
    for (const name of failedNames(entered.selections[prefix])) {
      await expect(details.statusTag(name)).toHaveClass(/govuk-tag--red/)
    }
  }
)

Then(
  'only the valid files in the {string} selection are listed',
  async ({ page, entered }, prefix) => {
    const details = new SupportingDocumentsPage(page)
    const expected = validNames(entered.selections[prefix])
    await expect
      .poll(async () =>
        (await details.fileNames().allTextContents())
          .map((name) => name.trim())
          .filter((name) => name.startsWith(`${prefix}-`))
          .sort()
      )
      .toEqual(expected.sort())
    await expectUploaded(details, expected)
  }
)

Then('nothing was sent to the uploader', async ({ page }) => {
  expect(uploadsSent.get(page)).toEqual([])
})

Then(
  'the failed document {string} shows its name, date and time, a reason and a Remove button, with no link or preview',
  async ({ page }, name) => {
    const details = new SupportingDocumentsPage(page)
    const row = details.row(name)
    await expect(details.fileNameCell(name)).toHaveText(name)
    await expect(details.statusTag(name)).toHaveText('Failed')
    await expect(details.uploadDate(name)).toHaveText(uploadedPattern)
    await expect(details.statusReason(name)).not.toBeEmpty()
    await expect(details.removeButton(name)).toBeVisible()
    await expect(row.getByRole('link')).toHaveCount(0)
    await expect(row.getByRole('img')).toHaveCount(0)
  }
)

Then(
  'the status tags for {string} and {string} differ in text and colour',
  async ({ page }, uploaded, failed) => {
    const details = new SupportingDocumentsPage(page)
    await expect(details.statusTag(uploaded)).toHaveText('Uploaded')
    await expect(details.statusTag(uploaded)).toHaveClass(/govuk-tag--green/)
    await expect(details.statusTag(failed)).toHaveText('Failed')
    await expect(details.statusTag(failed)).toHaveClass(/govuk-tag--red/)
  }
)

// The file name may itself contain the word, so only the rest of each message is checked
Then(
  'the message for {string} does not mention a virus',
  async ({ page }, name) => {
    const details = new SupportingDocumentsPage(page)
    const messages = [
      ...(await details.errorSummary().allTextContents()),
      ...(await details.inlineErrors().allTextContents()),
      ...(await details.row(name).allTextContents())
    ].map((text) => text.replaceAll(name, ''))
    for (const message of messages) {
      expect(message).not.toMatch(/virus|infect|malware|malicious/i)
    }
  }
)
