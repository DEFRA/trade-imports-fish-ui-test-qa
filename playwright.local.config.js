/**
 * Runs the importer UI tests against the local services (Docker backend and MongoDB,
 * and the importer front end on localhost:3000), with the @db scenarios' database
 * checks switched on. CDP test suites cannot reach a service's MongoDB, so these
 * checks only run locally. Inspector tests are excluded: `npm run local:start` does
 * not start the inspector front end.
 *
 * In VS Code, select this config in the Testing panel. From a terminal:
 *   npx bddgen -c playwright.local.config.js
 *   npx playwright test -c playwright.local.config.js
 *
 * The variables must be set before the main config is loaded, because it reads them
 * on import. Workers inherit them from the runner.
 */
delete process.env.ENVIRONMENT
delete process.env.PLAYWRIGHT_ENVIRONMENT
process.env.MONGO_URI ??= 'mongodb://127.0.0.1:27017'

const { default: config } = await import('./playwright.config.js')

export default {
  ...config,
  testMatch: '**/importer/**/*.spec.js'
}
