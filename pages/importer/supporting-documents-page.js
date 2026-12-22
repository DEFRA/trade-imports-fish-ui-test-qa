import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@playwright/test'
import { BasePage } from '../base-page.js'

const seenStatusesKey = 'qaSeenUploadStatuses'

// Playwright cannot pass a file held in memory above 50MB, so larger files are written to the test's output folder
const largestInMemoryFile = 50 * 1024 * 1024

async function inputFiles(files) {
  if (files.every(({ buffer }) => buffer.length < largestInMemoryFile)) {
    return files
  }
  const folder = test.info().outputPath('upload-files')
  await mkdir(folder, { recursive: true })
  return Promise.all(
    files.map(async ({ name, buffer }) => {
      const file = path.join(folder, name)
      await writeFile(file, buffer)
      return file
    })
  )
}

export class SupportingDocumentsPage extends BasePage {
  static path = '/notification/upload-documents'

  // Scanning on CDP takes longer than locally, where the mock scan waits 3 seconds
  static uploadTimeout = 60_000

  async open() {
    await super.open(SupportingDocumentsPage.path)
  }

  caption() {
    return this.page.locator('.govuk-caption-l')
  }

  main() {
    return this.page.getByRole('main')
  }

  documentTypes() {
    return this.main().locator('ul.govuk-list--bullet > li')
  }

  uploadHint() {
    return this.page.locator('#supporting-document-hint')
  }

  // GOV.UK Frontend hides the real input and moves its id to the Choose files button, which is also the drop zone
  fileInput() {
    return this.page.locator(
      '[data-module="govuk-file-upload"] input[type="file"]'
    )
  }

  fileSelector() {
    return this.page.locator('#supporting-document')
  }

  // Shown instead of the file selector when no upload is open, for example after the "no documents" error
  chooseFilesButton() {
    return this.page.locator('#choose-files')
  }

  fileControl() {
    return this.page.locator('#supporting-document, #choose-files')
  }

  uploadButton() {
    return this.page.getByRole('button', { name: 'Upload documents' })
  }

  saveAndContinueButton() {
    return this.page.getByRole('button', { name: 'Save and continue' })
  }

  backLink() {
    return this.page.getByRole('link', { name: 'Back', exact: true })
  }

  uploadForm() {
    return this.page.locator('form[data-upload-batch-id]')
  }

  table() {
    return this.page.locator('[data-upload-table]')
  }

  rows() {
    return this.table().locator('tbody').getByRole('row')
  }

  row(name) {
    return this.rows().filter({
      has: this.page.getByRole('rowheader', { name, exact: true })
    })
  }

  fileNames() {
    return this.rows().getByRole('rowheader')
  }

  fileNameCell(name) {
    return this.row(name).getByRole('rowheader')
  }

  statusTag(name) {
    return this.row(name).locator('.govuk-tag')
  }

  statusTags() {
    return this.rows().locator('.govuk-tag')
  }

  // The reason a file failed is shown beneath its status tag
  statusReason(name) {
    return this.row(name).getByRole('cell').nth(0).locator('p')
  }

  uploadDate(name) {
    return this.row(name).getByRole('cell').nth(1)
  }

  uploadDates() {
    return this.rows().locator('td:nth-of-type(2)')
  }

  removeButton(name) {
    return this.page.getByRole('button', {
      name: `Remove ${name}`,
      exact: true
    })
  }

  sortButton(column) {
    return this.table().getByRole('button', { name: column, exact: true })
  }

  columnHeader(column) {
    return this.table().getByRole('columnheader', { name: column })
  }

  uploadedCount() {
    return this.page.locator('#uploaded-documents-count')
  }

  errorSummaryLinks() {
    return this.errorSummary().getByRole('link')
  }

  inlineErrors() {
    return this.main().locator('.govuk-error-message')
  }

  // The client script only uploads on selection once the page has loaded
  async ready() {
    await this.page.waitForLoadState('load')
  }

  // Choosing files posts them to the uploader, which redirects back with a new returnId each time
  async waitForReturnFromUploader() {
    const response = await this.page.waitForResponse(
      (candidate) =>
        /\/notification\/upload-documents\?.*returnId=/.test(candidate.url()) &&
        candidate.request().isNavigationRequest(),
      { timeout: SupportingDocumentsPage.uploadTimeout }
    )
    await this.page.waitForURL(response.url(), { waitUntil: 'load' })
  }

  async chooseFiles(files) {
    await this.ready()
    const returned = this.waitForReturnFromUploader()
    await this.fileInput().setInputFiles(await inputFiles(files))
    await returned
  }

  // For selections that may be refused before anything is sent to the uploader
  async selectFiles(files) {
    await this.ready()
    await this.fileInput().setInputFiles(await inputFiles(files))
  }

  // waitForReturn: false is for drops that may be refused before anything is sent to the uploader
  async dropFiles(files, { waitForReturn = true } = {}) {
    await this.ready()
    const dataTransfer = await this.fileSelector().evaluateHandle(
      (element, items) => {
        const view = element.ownerDocument.defaultView
        const transfer = new view.DataTransfer()
        for (const { name, mimeType, data } of items) {
          const bytes = Uint8Array.from(view.atob(data), (char) =>
            char.charCodeAt(0)
          )
          transfer.items.add(new view.File([bytes], name, { type: mimeType }))
        }
        return transfer
      },
      files.map(({ name, mimeType, buffer }) => ({
        name,
        mimeType,
        data: buffer.toString('base64')
      }))
    )
    const returned = waitForReturn ? this.waitForReturnFromUploader() : null
    await this.fileSelector().dispatchEvent('drop', { dataTransfer })
    await returned
  }

  // Without JavaScript the importer chooses files and then selects Upload documents
  async uploadWithoutJavaScript(files) {
    await this.ready()
    await this.fileInput().setInputFiles(files)
    const returned = this.waitForReturnFromUploader()
    await this.uploadButton().click()
    await returned
  }

  async uploadUrl() {
    const action = await this.uploadForm().getAttribute('action')
    return new URL(action, this.page.url()).href
  }

  // Holds the page's own status checks until release() is called, so an upload stays shown as in progress.
  // The upload itself still completes; only the page's view of it is held.
  async holdStatusChecks() {
    let release
    const released = new Promise((resolve) => {
      release = resolve
    })
    const isStatusCheck = (url) =>
      url.pathname.startsWith(`${SupportingDocumentsPage.path}/status/`)
    const handler = async (route) => {
      await released
      await route.continue().catch(() => {})
    }
    await this.page.route(isStatusCheck, handler)
    return {
      release: async () => {
        release()
        await this.page.unroute(isStatusCheck, handler)
      }
    }
  }

  // Lets a later check show that the page was updated in place rather than reloaded
  async markCurrentPage() {
    await this.page.evaluate(() => {
      globalThis.qaPageMarker = true
    })
  }

  async isSamePageAsMarked() {
    return this.page.evaluate(() => globalThis.qaPageMarker === true)
  }

  // Holds the browser's transfer of the next selection to the uploader until release() is called
  async holdNextTransfer() {
    const target = await this.uploadUrl()
    let release
    const released = new Promise((resolve) => {
      release = resolve
    })
    await this.page.route(
      (url) => url.href === target,
      async (route) => {
        await released
        await route.continue().catch(() => {})
      },
      { times: 1 }
    )
    return { release }
  }

  async interruptNextUpload() {
    const target = await this.uploadUrl()
    await this.page.route(
      (url) => url.href === target,
      (route) => route.abort('connectionreset'),
      { times: 1 }
    )
  }

  // Records every status tag text shown in the table, across page loads
  async recordStatusesShown() {
    await this.page.addInitScript((key) => {
      const { document, MutationObserver, sessionStorage } = globalThis
      const record = () => {
        const seen = new Set(JSON.parse(sessionStorage.getItem(key) ?? '[]'))
        for (const tag of document.querySelectorAll(
          '[data-upload-table] .govuk-tag'
        )) {
          seen.add(tag.textContent.trim())
        }
        sessionStorage.setItem(key, JSON.stringify([...seen]))
      }
      new MutationObserver(record).observe(document, {
        childList: true,
        subtree: true,
        characterData: true
      })
    }, seenStatusesKey)
  }

  async statusesShown() {
    return this.page.evaluate(
      (key) => JSON.parse(sessionStorage.getItem(key) ?? '[]'),
      seenStatusesKey
    )
  }

  async tabTo(target, maxPresses = 120) {
    const hasFocus = () =>
      target.evaluate(
        (element) => element === element.ownerDocument.activeElement
      )
    if (await hasFocus()) return
    for (let press = 0; press < maxPresses; press += 1) {
      await this.page.keyboard.press('Tab')
      if (await hasFocus()) return
    }
    throw new Error(`Could not reach ${target} with the Tab key`)
  }

  async chooseFilesWithKeyboard(files) {
    await this.ready()
    if (await this.chooseFilesButton().isVisible()) {
      await this.pressWithKeyboard(this.chooseFilesButton())
      await this.fileSelector().waitFor()
    }
    await this.tabTo(this.fileSelector())
    const chooser = this.page.waitForEvent('filechooser')
    const returned = this.waitForReturnFromUploader()
    await this.page.keyboard.press('Enter')
    await (await chooser).setFiles(files)
    await returned
  }

  async pressWithKeyboard(target) {
    await this.ready()
    await this.tabTo(target)
    await this.page.keyboard.press('Enter')
  }
}
