// The EU-27 member states. Exports from these countries need no CHED reference; every
// other country does. Kept here, not read from the service, so the tests check the rule.
// The SPS agreement exemption is deferred until MDM provides country data.
const EU_27 = new Set([
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE'
])

export function isEu(code) {
  return EU_27.has(code)
}

export function exportRegion(code) {
  return isEu(code) ? 'EU' : 'REST_OF_WORLD'
}

export function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)]
}
