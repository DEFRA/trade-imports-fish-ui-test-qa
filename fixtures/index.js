import { expect } from '@playwright/test'
import { test as base } from 'playwright-bdd'
import {
  baseUrlForDomain,
  domainFromSpecPath
} from '../utils/playwright/domain-base-urls.js'
import { isDbConfigured, openNotificationsReader } from '../utils/db.js'

/**
 * Playwright's test with each spec's baseURL set from its domain: the first
 * folder under tests/ (tests/importer/ or tests/inspector/).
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

  // One read-only database connection per worker, opened only when needed
  notificationsReader: [
    async ({}, use) => {
      let reader
      await use(async () => (reader ??= await openNotificationsReader()))
      await reader?.close()
    },
    { scope: 'worker' }
  ],

  // Finds the notifications an @db scenario created, by noting those that existed
  // before it started. Null when MONGO_URI is not set, so database checks are not run.
  newNotifications: [
    async ({ notificationsReader }, use, testInfo) => {
      if (!isDbConfigured()) {
        await use(null)
        return
      }
      if (!testInfo.tags.includes('@db')) {
        await use(async () => {
          throw new Error('Database steps need the scenario to be tagged @db')
        })
        return
      }
      const reader = await notificationsReader()
      const snapshot = await reader.snapshot()
      await use(() => reader.createdSince(snapshot))
    },
    { auto: true }
  ],

  // The values a scenario typed into a form, so later checks compare against
  // what was entered rather than recalculating it
  entered: async ({}, use) => {
    await use({})
  }
})

export { expect }
