import { expect } from '@playwright/test'
import { test as base } from 'playwright-bdd'
import {
  baseUrlForDomain,
  domainFromSpecPath
} from '../utils/playwright/domain-base-urls.js'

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

  // The values a scenario typed into a form, so later checks compare against
  // what was entered rather than recalculating it
  entered: async ({}, use) => {
    await use({})
  }
})

export { expect }
