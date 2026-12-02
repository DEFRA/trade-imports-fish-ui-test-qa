export const organisationId = 'test-org'

export function createNotification(request, key, notification) {
  return request.post('/notifications', {
    headers: { 'Idempotency-Key': key },
    data: { organisationId, notification },
    maxRedirects: 0
  })
}
