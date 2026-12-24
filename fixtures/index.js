import { expect } from '@playwright/test'
import { test as base } from 'playwright-bdd'
import {
  baseUrlForDomain,
  domainFromSpecPath
} from '../utils/playwright/domain-base-urls.js'
import {
  resolveSubmittedNotifications,
  submittedNotification,
  SUBMISSION_TIMEOUT_MS
} from '../utils/submitted-notifications.js'

const INSPECTOR_JOURNEY_TIMEOUT_MS = 60_000

/**
 * Playwright's test with each spec's baseURL set from its domain: the first
 * folder under tests/ (tests/importer/ or tests/inspector/). tests/e2e/ uses
 * the importer, and reaches the inspector through `inspectorPage`.
 */
export const test = base.extend({
  javaScriptEnabled: async ({ javaScriptEnabled, $tags }, use) => {
    await use(javaScriptEnabled && !$tags.includes('@no-js'))
  },

  baseURL: async ({}, use, testInfo) => {
    const domain = domainFromSpecPath(testInfo.file, testInfo.project.testDir)
    await use(baseUrlForDomain(domain))
  },

  // Holds pages opened during a scenario in addition to the main one, by name
  tabs: async ({}, use) => {
    await use({})
  },

  // The inspector service in its own browser session, for tests/e2e/ scenarios
  // whose `page` is the importer service. Signing in to it adds the inspector's
  // part of the journey, so the scenario gets extra time when it is first used.
  inspectorPage: async ({ browser }, use, testInfo) => {
    testInfo.setTimeout(testInfo.timeout + INSPECTOR_JOURNEY_TIMEOUT_MS)
    const { locale, ignoreHTTPSErrors, proxy, viewport, userAgent } =
      testInfo.project.use
    const context = await browser.newContext({
      baseURL: baseUrlForDomain('inspector'),
      locale,
      ignoreHTTPSErrors,
      proxy,
      viewport,
      userAgent
    })
    const page = await context.newPage()
    await use(page)
    await context.close()
  },

  // The values a scenario typed into a form, so later checks compare against
  // what was entered rather than recalculating it
  entered: async ({}, use) => {
    await use({})
  },

  // Notifications submitted through the importer service for the inspector
  // tests, by name (see utils/submitted-notifications.js). Each is submitted
  // once per run and shared by every worker.
  submittedNotifications: [
    async ({ browser }, use, workerInfo) => {
      const byName = new Map()
      await use({
        isLoaded: (name) => byName.has(name),
        get(name) {
          if (!byName.has(name)) {
            const submitted = submittedNotification(
              browser,
              name,
              workerInfo.project.outputDir
            )
            submitted.catch(() => byName.delete(name))
            byName.set(name, submitted)
          }
          return byName.get(name)
        }
      })
    },
    { scope: 'worker' }
  ],

  // The submitted notifications a scenario refers to as "{name}" or
  // "{name:certificate N}" in its steps
  consignments: async ({ submittedNotifications }, use, testInfo) => {
    const get = (name) => {
      // The first scenario to need a notification waits for it to be submitted
      if (!submittedNotifications.isLoaded(name)) {
        testInfo.setTimeout(testInfo.timeout + SUBMISSION_TIMEOUT_MS)
      }
      return submittedNotifications.get(name)
    }
    await use({
      get,
      resolve: (text) => resolveSubmittedNotifications(text, get)
    })
  }
})

export { expect }
