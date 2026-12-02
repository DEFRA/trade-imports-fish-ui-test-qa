export const organisationId = 'test-org'

export function createNotification(request, key, notification) {
  return request.post('/notifications', {
    headers: { 'Idempotency-Key': key },
    data: { organisationId, notification },
    // Check the API response itself, not the result of following a redirect.
    maxRedirects: 0
  })
}
