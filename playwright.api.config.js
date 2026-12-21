import { defineConfig } from '@playwright/test'
import {
  getEnvironment,
  loadLocalEnvFile
} from './utils/playwright/environment.js'
import { reporters } from './utils/playwright/reporters.js'

loadLocalEnvFile()

const environment = getEnvironment() || 'local'
if (environment !== 'local' && environment !== 'test') {
  throw new Error('API tests only support ENVIRONMENT=local or test.')
}

export default defineConfig({
  testDir: './api-tests',
  outputDir: './test-results/api',
  forbidOnly: !!process.env.CI,
  reporter: reporters,
  use: {
    baseURL:
      environment === 'local'
        ? 'http://localhost:8085'
        : 'https://trade-imports-fish-be.test.cdp-int.defra.cloud'
  }
})
