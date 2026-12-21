// Users seeded in trade-imports-defra-id-stub (src/data/mock.json), keyed by name.
// The organisation's ID decides which port's consignments the inspector sees.
const INSPECTOR_USERS = {
  'Mark Baker': '2100010103', // Port of Grimsby, CompetentAuthority
  'Tamsin Carpenter': '2100010104', // Port of Dover, CompetentAuthority
  'Helen Fisher': '2100010105', // Port of Grimsby and Port of Dover, CompetentAuthority
  'Oliver Cooper': '2100010106' // Alder Foods Ltd, Notifier only
}

export function userIdFor(name) {
  const userId = INSPECTOR_USERS[name]
  if (!userId) {
    throw new Error(
      `No Defra ID stub user called "${name}". Known users: ${Object.keys(INSPECTOR_USERS).join(', ')}`
    )
  }
  return userId
}

// The stub's shared password (its AUTH_PASSWORD) is an environment secret
export function stubPassword() {
  const password = process.env.DEFRA_ID_STUB_PASSWORD
  if (!password) {
    throw new Error(
      'DEFRA_ID_STUB_PASSWORD is not set. Set it to the Defra ID stub password for the environment under test.'
    )
  }
  return password
}
