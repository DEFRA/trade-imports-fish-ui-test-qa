import http from 'node:http'
import https from 'node:https'

/**
 * Submits the form that `field` belongs to from Node instead of the browser,
 * with `secretFields` added to the values already in the form.
 *
 * Traces record what is passed to Playwright's API (including its request
 * contexts), the page's DOM and the browser's network traffic, and Allure step
 * names include filled values. A secret must stay out of all of them, so it is
 * never typed into the page or sent by the browser. The request carries the
 * browser's cookies, the response's cookies are added back to the browser,
 * and the browser then follows the redirect itself.
 */
export async function submitFormOutsideBrowser(page, field, secretFields) {
  const { action, values } = await field.evaluate((input) => ({
    action: input.form.action,
    values: [...new FormData(input.form)].filter(
      ([, value]) => typeof value === 'string'
    )
  }))
  const body = new URLSearchParams(values)
  for (const [name, value] of Object.entries(secretFields)) {
    body.set(name, value)
  }

  const context = page.context()
  const cookies = await context.cookies(action)
  const response = await post(action, body.toString(), {
    'content-type': 'application/x-www-form-urlencoded',
    cookie: cookies.map(({ name, value }) => `${name}=${value}`).join('; ')
  })

  const { statusCode, headers } = response
  if (statusCode < 300 || statusCode >= 400 || !headers.location) {
    throw new Error(
      `Submitting the form to ${action} returned ${statusCode} instead of a redirect`
    )
  }

  const setCookies = response.headersDistinct['set-cookie'] ?? []
  if (setCookies.length > 0) {
    await context.addCookies(
      setCookies.map((header) => toPlaywrightCookie(header, new URL(action)))
    )
  }
  await page.goto(new URL(headers.location, action).href)
}

// Sends the request through HTTP_PROXY when set (as CDP does), like the browser
function post(url, body, headers) {
  const { request, Agent } = url.startsWith('https:') ? https : http
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY
  const agent = new Agent({
    proxyEnv: proxy ? { ...process.env, HTTPS_PROXY: proxy } : {}
  })
  return new Promise((resolve, reject) => {
    request(url, { method: 'POST', headers, agent }, (response) => {
      response.resume()
      resolve(response)
    })
      .on('error', reject)
      .end(body)
  })
}

function toPlaywrightCookie(header, url) {
  const [pair, ...attributeParts] = header.split(';')
  const separator = pair.indexOf('=')
  const attributes = Object.fromEntries(
    attributeParts.map((part) => {
      const [key, ...value] = part.split('=')
      return [key.trim().toLowerCase(), value.join('=').trim()]
    })
  )
  const sameSite = attributes.samesite?.toLowerCase()
  const maxAge = Number(attributes['max-age'])
  let expires = -1
  if (attributes['max-age'] !== undefined && !Number.isNaN(maxAge)) {
    expires = Math.floor(Date.now() / 1000) + maxAge
  } else if (attributes.expires) {
    expires = Math.floor(Date.parse(attributes.expires) / 1000)
  }

  return {
    name: pair.slice(0, separator).trim(),
    value: pair.slice(separator + 1).trim(),
    // A leading dot shares the cookie with subdomains, as a Domain attribute does
    domain: attributes.domain
      ? `.${attributes.domain.replace(/^\./, '')}`
      : url.hostname,
    path:
      attributes.path ||
      url.pathname.slice(0, url.pathname.lastIndexOf('/')) ||
      '/',
    expires,
    httpOnly: 'httponly' in attributes,
    secure: 'secure' in attributes,
    ...(sameSite && {
      sameSite: sameSite[0].toUpperCase() + sameSite.slice(1)
    })
  }
}
