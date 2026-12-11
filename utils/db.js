import { MongoClient } from 'mongodb'
import { getEnvironment } from './playwright/environment.js'

const DATABASE = 'trade-imports-fish-be'
const COLLECTION = 'notifications'

// Database checks may only run against local Docker or the CDP TEST environment
const ALLOWED_ENVIRONMENTS = ['local', 'test']

const LOCAL_MONGO_URI = /^mongodb:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/

// Allows for the test runner's clock and the backend's clock differing
const CLOCK_SKEW_MS = 10 * 60 * 1000

export function isDbConfigured() {
  return Boolean(process.env.MONGO_URI)
}

function assertDbAllowed() {
  const environment = getEnvironment() || 'local'
  if (!ALLOWED_ENVIRONMENTS.includes(environment)) {
    throw new Error(
      `Database checks only run against ${ALLOWED_ENVIRONMENTS.join(' or ')}, not "${environment}".`
    )
  }
  if (!isDbConfigured()) {
    throw new Error('Database checks need MONGO_URI to be set.')
  }
  // The UI and the database must be the same environment, or every check is meaningless
  const localDatabase = LOCAL_MONGO_URI.test(process.env.MONGO_URI)
  if (localDatabase !== (environment === 'local')) {
    throw new Error(
      `MONGO_URI points at ${localDatabase ? 'a local' : 'a remote'} database but the tests run against "${environment}". Use playwright.local.config.js for local database checks.`
    )
  }
}

/**
 * Read-only access to the backend's notifications. This is the only module
 * that may import the MongoDB driver (see eslint.config.js), and it only
 * offers reads: nothing here inserts, updates or deletes.
 */
export async function openNotificationsReader() {
  assertDbAllowed()
  const client = new MongoClient(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000
  })
  await client.connect()
  const notifications = client.db(DATABASE).collection(COLLECTION)

  return {
    /**
     * Records which notifications already exist, so later checks can tell
     * which ones the scenario created without relying on matching clocks.
     */
    async snapshot() {
      const since = new Date(Date.now() - CLOCK_SKEW_MS)
      const existing = await notifications
        .find({ createdAt: { $gte: since } }, { projection: { _id: 1 } })
        .toArray()
      return { since, existingIds: existing.map(({ _id }) => _id) }
    },

    // Notifications created after the snapshot was taken, oldest first
    async createdSince({ since, existingIds }) {
      return notifications
        .find({ createdAt: { $gte: since }, _id: { $nin: existingIds } })
        .sort({ createdAt: 1 })
        .toArray()
    },

    async close() {
      await client.close()
    }
  }
}
