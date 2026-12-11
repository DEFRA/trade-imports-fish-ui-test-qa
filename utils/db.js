import { MongoClient } from 'mongodb'
import { getEnvironment } from './playwright/environment.js'

const DATABASE = 'trade-imports-fish-be'
const COLLECTION = 'notifications'

// CDP test suites cannot reach a service's MongoDB, so database checks only run locally
const LOCAL_HOSTS = ['localhost', '127.0.0.1']

// Allows for the test runner's clock and the backend's clock differing
const CLOCK_SKEW_MS = 10 * 60 * 1000

export function isDbConfigured() {
  return Boolean(process.env.MONGO_URI)
}

// True only if every host in the URI (including replica set members) is this machine
function isLocalMongoUri(uri) {
  const match = /^mongodb:\/\/([^/?]*)/.exec(uri)
  if (!match) return false
  const hosts = match[1].slice(match[1].lastIndexOf('@') + 1).split(',')
  return hosts.every((host) => {
    const [name, port, ...rest] = host.split(':')
    return (
      LOCAL_HOSTS.includes(name) &&
      rest.length === 0 &&
      (port === undefined || /^\d+$/.test(port))
    )
  })
}

function assertDbAllowed() {
  // Any ENVIRONMENT (even "local") points the UI at a CDP domain; only unset means localhost
  const environment = getEnvironment()
  if (environment) {
    throw new Error(
      `Database checks only run against the local services, not "${environment}". Use playwright.local.config.js.`
    )
  }
  if (!isDbConfigured()) {
    throw new Error('Database checks need MONGO_URI to be set.')
  }
  // The UI and the database must be the same environment, or every check is meaningless
  if (!isLocalMongoUri(process.env.MONGO_URI)) {
    throw new Error(
      'MONGO_URI must point at the local MongoDB (localhost or 127.0.0.1) because the tests run against the local services.'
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
