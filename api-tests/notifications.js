import { arrivalDate } from '../utils/dates.js'

export const organisationId = 'test-org'
export const acceptedByUserId = 'test-user'
export const declaration = {
  optionVersion: 'v1',
  statements: [{ code: 'IMPORT_NOTIFICATION_DECLARATION', accepted: true }]
}
export const commodities = [
  {
    commodityCode: '03021400',
    species: [{ speciesCode: 'SAL', netWeightKg: 456 }],
    totalNetWeightKg: 456
  }
]

export function arrivalTomorrow() {
  const { year, month, day } = arrivalDate('tomorrow')
  return {
    portOfEntry: 'DOVER',
    expectedArrivalDate: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
    expectedArrivalTime: '12:00'
  }
}

export function createNotification(
  request,
  key,
  notification,
  owner = organisationId
) {
  return request.post('/notifications', {
    headers: { 'Idempotency-Key': key },
    data: { organisationId: owner, notification },
    // Check the API response itself, not the result of following a redirect.
    maxRedirects: 0
  })
}
