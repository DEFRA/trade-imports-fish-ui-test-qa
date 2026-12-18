export const organisationId = 'test-org'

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
