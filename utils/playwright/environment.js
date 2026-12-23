import { existsSync } from 'node:fs'

const PROD_ENVIRONMENT = 'prod'

// A blank ENVIRONMENT (e.g. copied from .env.example) counts as unset, so it
// does not mask PLAYWRIGHT_ENVIRONMENT.
export function getEnvironment() {
  return process.env.ENVIRONMENT || process.env.PLAYWRIGHT_ENVIRONMENT
}

export function throwIfProdEnvironment(environment = getEnvironment()) {
  if (environment?.toLowerCase() === PROD_ENVIRONMENT) {
    throw new Error(
      'Refusing to run Playwright tests against prod environment. Set ENVIRONMENT/PLAYWRIGHT_ENVIRONMENT to a non-prod value.'
    )
  }
}

// Local secrets such as DEFRA_ID_STUB_PASSWORD can live in a git-ignored .env.
// Variables already set (in the shell or by CDP) take priority over the file.
export function loadLocalEnvFile(path = '.env') {
  if (existsSync(path)) {
    process.loadEnvFile(path)
  }
}
