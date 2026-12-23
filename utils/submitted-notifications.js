import { randomUUID } from 'node:crypto'
import {
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { expect } from '@playwright/test'
import { CommodityDetailsPage } from '../pages/importer/commodity-details-page.js'
import { ConfirmationPage } from '../pages/importer/confirmation-page.js'
import { ConsignmentDetailsPage } from '../pages/importer/consignment-details-page.js'
import { DeclarationPage } from '../pages/importer/declaration-page.js'
import { HomePage } from '../pages/importer/home-page.js'
import { SignInPage as ImporterSignInPage } from '../pages/importer/sign-in-page.js'
import { SupportingDocumentsPage } from '../pages/importer/supporting-documents-page.js'
import { TransportDetailsPage } from '../pages/importer/transport-details-page.js'
import { ConsignmentPage } from '../pages/inspector/consignment-page.js'
import { SignInPage as InspectorSignInPage } from '../pages/inspector/sign-in-page.js'
import { baseUrlForDomain } from './playwright/domain-base-urls.js'
import { arrivalDate } from './dates.js'
import { stubPassword, userIdFor } from './defra-id-users.js'
import { documentFile } from './supporting-documents.js'

/**
 * The inspector service shows submitted importer notifications from the backend, scoped by their
 * port of entry. Inspector tests submit the notifications they need through the importer service,
 * so they do not depend on data that may change or disappear. Feature files refer to them by name
 * in braces, for example "{grimsby}" (see resolveSubmittedNotifications).
 *
 * Inspector actions are not saved yet, so tests only read these notifications and one of each is
 * shared by every worker of a run.
 */
export const NOTIFICATIONS = {
  // At Mark Baker's port: one commodity, one species and one catch certificate
  grimsby: {
    port: 'Grimsby',
    inspector: 'Mark Baker',
    arrival: 'tomorrow',
    time: { hour: '09', minute: '30' },
    country: 'France',
    commodities: [{ code: '03019985', species: 'Rock cook', weight: '1200' }],
    documents: ['catch-certificate.pdf']
  },
  // At Grimsby: two commodity codes, three species and three catch certificates
  grimsbyMulti: {
    port: 'Grimsby',
    inspector: 'Mark Baker',
    arrival: 'the day after tomorrow',
    time: { hour: '14', minute: '05' },
    country: 'Spain',
    commodities: [
      { code: '03019985', species: 'Rock cook', weight: '400' },
      { code: '03019985', species: 'Goldsinny-wrasse', weight: '250' },
      { code: '03021400', species: 'Atlantic salmon', weight: '1500' }
    ],
    documents: [
      'catch-certificate-01.pdf',
      'catch-certificate-02.pdf',
      'catch-certificate-03.pdf'
    ]
  },
  // At Tamsin Carpenter's port
  dover: {
    port: 'Dover',
    inspector: 'Tamsin Carpenter',
    arrival: 'tomorrow',
    time: { hour: '11', minute: '15' },
    country: 'France',
    commodities: [{ code: '03019985', species: 'Rock cook', weight: '600' }],
    documents: ['catch-certificate.pdf']
  }
}

// The importer persona whose organisation submits every inspector test notification
const SUBMITTED_BY = 'Oliver Cooper'

// Submitting uploads and scans each document; other workers wait for it to finish
export const SUBMISSION_TIMEOUT_MS = 240_000
const LOCK_POLL_MS = 500

/**
 * The named notification for this run: read from the run's cache, or submitted now. The cache sits
 * in the Playwright output directory, which is emptied at the start of every run.
 */
export async function submittedNotification(browser, name, outputDir) {
  const notification = notificationCalled(name)
  const directory = join(outputDir, '.submitted-notifications')
  mkdirSync(directory, { recursive: true })
  const cachePath = join(directory, `${name}.json`)

  // Safe without the lock because the cache is only ever published whole (see writeCache)
  const cached = readCache(cachePath)
  if (cached) {
    return cached
  }

  return withLock(directory, name, async () => {
    const created =
      readCache(cachePath) ??
      (await submitNotification(browser, name, notification))
    writeCache(cachePath, created)
    return created
  })
}

function notificationCalled(name) {
  const notification = NOTIFICATIONS[name]
  if (!notification) {
    throw new Error(
      `No notification called "${name}". Known notifications: ${Object.keys(NOTIFICATIONS).join(', ')}`
    )
  }
  return notification
}

function readCache(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

// Written to a temporary file then renamed, so other workers never read a partly written cache
function writeCache(path, value) {
  const temporaryPath = `${path}.${process.pid}.tmp`
  writeFileSync(temporaryPath, JSON.stringify(value, null, 2))
  renameSync(temporaryPath, path)
}

/**
 * A lock, so only one worker submits each notification. Each holder exclusively creates the next
 * numbered lock file (grimsby.lock.1, grimsby.lock.2, ...) naming its process, and marks it
 * released when done. The next lock can only be taken once the latest is released or its owner's
 * process has exited, and only one worker can create it. Lock files are never deleted, so taking
 * over from a crashed worker cannot remove another worker's lock. Waiting workers give up after
 * SUBMISSION_TIMEOUT_MS rather than submitting alongside a live owner.
 */
async function withLock(directory, name, action) {
  const owner = `${process.pid}-${randomUUID()}`
  const deadline = Date.now() + SUBMISSION_TIMEOUT_MS
  for (;;) {
    const latest = latestLockNumber(directory, name)
    if (latest === 0 || isFree(lockPath(directory, name, latest))) {
      const next = lockPath(directory, name, latest + 1)
      if (createExclusively(next, owner)) {
        try {
          return await action()
        } finally {
          writeFileSync(`${next}.released`, '')
        }
      }
      // Another worker took the next lock first
      continue
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out waiting for another worker to release ${lockPath(directory, name, latest)}`
      )
    }
    await setTimeout(LOCK_POLL_MS)
  }
}

const lockPath = (directory, name, number) =>
  join(directory, `${name}.lock.${number}`)

function latestLockNumber(directory, name) {
  const pattern = new RegExp(`^${name}\\.lock\\.(\\d+)$`)
  return Math.max(
    0,
    ...readdirSync(directory).map((file) =>
      Number(file.match(pattern)?.[1] ?? 0)
    )
  )
}

// Hard-linked from a complete temporary file, so a lock is never seen without its owner
function createExclusively(path, owner) {
  const temporaryPath = `${path}.${owner}.tmp`
  writeFileSync(temporaryPath, owner)
  try {
    linkSync(temporaryPath, path)
    return true
  } catch (error) {
    if (error.code === 'EEXIST') {
      return false
    }
    throw error
  } finally {
    rmSync(temporaryPath, { force: true })
  }
}

function isFree(path) {
  return (
    existsSync(`${path}.released`) ||
    !isRunning(Number.parseInt(readFileSync(path, 'utf8'), 10))
  )
}

// Workers share the machine, so the owner is alive while its process is
function isRunning(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

async function submitNotification(browser, name, notification) {
  // Recorded as submitted, so checks do not recalculate it on a later (or different UTC) day
  const arrival = arrivalDate(notification.arrival)
  const reference = await inNewContext(browser, 'importer', (page) =>
    submitThroughImporter(page, notification, arrival)
  )
  // Catch certificates are identified by the ID the uploader gave the file, which only the
  // inspector service shows, so read them as the inspector of the notification's port
  const certificates = await inNewContext(browser, 'inspector', (page) =>
    readCertificates(page, notification.inspector, reference)
  )
  return {
    name,
    reference,
    certificates,
    arrivalDate: isoDate(arrival),
    ...notification
  }
}

function isoDate({ year, month, day }) {
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

async function inNewContext(browser, domain, action) {
  const context = await browser.newContext({
    baseURL: baseUrlForDomain(domain),
    ignoreHTTPSErrors: true,
    locale: 'en-GB',
    proxy: process.env.HTTP_PROXY
      ? { server: process.env.HTTP_PROXY }
      : undefined
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(30_000)
    return await action(page)
  } finally {
    await context.close()
  }
}

async function submitThroughImporter(page, notification, arrival) {
  const signIn = new ImporterSignInPage(page)
  await signIn.open()
  await signIn.signIn(userIdFor(SUBMITTED_BY), stubPassword())
  await expect(page).toHaveURL(
    (url) => url.origin === new URL(baseUrlForDomain('importer')).origin
  )

  await new HomePage(page).startNewImport()
  await new TransportDetailsPage(page).selectAndSave('Ship or vessel')

  const consignment = new ConsignmentDetailsPage(page)
  await consignment.selectPort(notification.port)
  await consignment.enterDate(arrival)
  await consignment.enterTime(notification.time.hour, notification.time.minute)
  await consignment.selectCountry(notification.country)
  await consignment.saveAndContinue()

  const commodities = new CommodityDetailsPage(page)
  await expect(page).toHaveURL(/\/notification\/commodity-details/)
  for (const { code, species, weight } of notification.commodities) {
    await commodities.selectCode(code)
    await commodities.selectSpecies(species)
    await commodities.weight().fill(weight)
    await commodities.addCommodity()
    await expect(commodities.row(code, species)).toBeVisible()
  }
  await commodities.saveAndContinue()

  const documents = new SupportingDocumentsPage(page)
  await expect(page).toHaveURL(/\/notification\/upload-documents/)
  for (const fileName of notification.documents) {
    await documents.chooseFiles([documentFile(fileName)])
    await expect(documents.statusTag(fileName)).toHaveText('Uploaded', {
      timeout: SupportingDocumentsPage.uploadTimeout
    })
  }
  await documents.saveAndContinue()

  await expect(page).toHaveURL(/\/notification\/review-extracted-information/)
  await documents.saveAndContinue()

  await expect(page).toHaveURL(new RegExp(DeclarationPage.path))
  await new DeclarationPage(page).confirmAndSubmit()

  const confirmation = new ConfirmationPage(page)
  await expect(page).toHaveURL(ConfirmationPage.urlPattern)
  await expect(confirmation.reference()).toHaveText(
    /^GBN-FIS-\d{2}-[A-Z0-9]{5}$/
  )
  return confirmation.reference().innerText()
}

async function readCertificates(page, inspector, reference) {
  const signIn = new InspectorSignInPage(page)
  await signIn.open()
  await signIn.signIn(userIdFor(inspector), stubPassword())
  await expect(page).toHaveURL(/\/inspections/)

  const consignment = new ConsignmentPage(page)
  await consignment.open(reference)
  await expect(consignment.pageHeading()).toHaveText(`Consignment ${reference}`)
  return consignment.catchCertificateLinks().allInnerTexts()
}

/**
 * Replaces each "{name}" in the text with the reference of that submitted notification,
 * "{name:suffix}" with the part of the reference after "GBN-FIS-" (a partial reference that only
 * it matches), "{name:certificate N}" with the ID of its Nth catch certificate and
 * "{name:arrival date}" with the arrival date it was submitted with, as YYYY-MM-DD. For example
 * "Action captured for {grimsby}." or "{grimsbyMulti:certificate 2}".
 */
export async function resolveSubmittedNotifications(text, notificationNamed) {
  const tokens = [
    ...text.matchAll(
      /\{([A-Za-z]+)(?::(suffix|arrival date|certificate (\d+)))?\}/g
    )
  ]
  let resolved = text
  for (const [token, name, detail, certificate] of tokens) {
    const notification = await notificationNamed(name)
    resolved = resolved.replace(
      token,
      tokenValue(notification, detail, Number(certificate))
    )
  }
  return resolved
}

function tokenValue(notification, detail, certificate) {
  if (detail === 'suffix') {
    return notification.reference.replace(/^GBN-FIS-/, '')
  }
  if (detail === 'arrival date') {
    return notification.arrivalDate
  }
  return detail
    ? certificateOf(notification, certificate)
    : notification.reference
}

function certificateOf(notification, position) {
  const id = notification.certificates[position - 1]
  if (!id) {
    throw new Error(
      `Notification "${notification.name}" has ${notification.certificates.length} catch certificate(s), not ${position}`
    )
  }
  return id
}
