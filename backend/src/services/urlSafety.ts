import dns from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import ipaddr from 'ipaddr.js'

// Blocks server-side requests to internal/private infrastructure (SSRF).
// Users control `portfolioUrl`, which this backend both plain-fetches and
// navigates to with a full headless browser (see portfolioRenderer.ts) —
// without this check, that URL could point at the server's own internal
// network, localhost, or a cloud metadata endpoint (e.g. 169.254.169.254)
// and the app would happily fetch/render it and return the result.
export class UnsafeUrlError extends Error {}

function assertSafeHost(hostname: string): void {
  if (ipaddr.isValid(hostname)) {
    const range = ipaddr.process(hostname).range()
    // An allow-list: private, loopback, link-local, carrier-grade NAT and every
    // other special range all have their own names.
    if (range !== 'unicast') {
      throw new UnsafeUrlError(`URL resolves to a non-public address (${range}).`)
    }
  }
}

// Resolves the hostname and rejects if ANY resolved address is non-public.
// This is checked again on every redirect hop in fetchSafely/isSafeRedirect
// below, since a hostname that resolves to a public IP at the first check
// can still redirect to an internal one (DNS rebinding / open redirect).
export async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new UnsafeUrlError('Not a valid URL.')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(`Unsupported URL scheme "${url.protocol}".`)
  }

  await resolvePublicAddress(url.hostname)
  return url
}

const MAX_REDIRECTS = 5

// Resolves a hostname to one address that is known to be public. Connecting to
// this exact address, instead of resolving the name again, is what stops DNS
// rebinding: a name that looks public when checked and private when used.
export async function resolvePublicAddress(hostname: string): Promise<{ address: string; family: number }> {
  const host = hostname.replace(/^\[|\]$/g, '')
  assertSafeHost(host)
  let records: { address: string; family: number }[]
  try {
    records = await dns.lookup(host, { all: true, verbatim: true })
  } catch {
    throw new UnsafeUrlError('Could not resolve host.')
  }
  if (records.length === 0) throw new UnsafeUrlError('Could not resolve host.')
  for (const record of records) assertSafeHost(record.address)
  // The server may have no IPv6 route, so prefer IPv4 when there is a choice.
  return records.find((r) => r.family === 4) ?? records[0]
}

// Far more than any real portfolio page, far less than the server's memory.
export const MAX_PAGE_BYTES = 2 * 1024 * 1024

export async function pinnedGet(
  url: URL,
  { headers = {}, signal }: { headers?: Record<string, string>; signal?: AbortSignal } = {}
): Promise<Response> {
  const { address, family } = await resolvePublicAddress(url.hostname)
  const client = url.protocol === 'https:' ? https : http

  return new Promise((resolve, reject) => {
    const req = client.get(
      url,
      {
        // No compression, so a tiny reply cannot unpack into a huge one.
        headers: { ...headers, 'accept-encoding': 'identity' },
        signal,
        agent: false,
        lookup: (_host, options, callback) =>
          options.all ? callback(null, [{ address, family }]) : callback(null, address, family),
      },
      (res) => {
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > MAX_PAGE_BYTES) req.destroy(new UnsafeUrlError('Page is too large.'))
          else chunks.push(chunk)
        })
        res.on('error', reject)
        res.on('end', () => {
          const status = res.statusCode ?? 502
          const noBody = status === 204 || status === 205 || status === 304
          resolve(new Response(noBody ? null : Buffer.concat(chunks), {
            status,
            headers: {
              ...(res.headers.location && { location: res.headers.location }),
              ...(res.headers['content-type'] && { 'content-type': res.headers['content-type'] }),
            },
          }))
        })
      }
    )
    req.on('error', reject)
  })
}

// A safety-checked GET that validates the target (and every redirect hop)
// before connecting, and connects only to the address that was validated.
export async function fetchSafely(
  rawUrl: string,
  init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
  maxRedirects = MAX_REDIRECTS,
  get: typeof pinnedGet = pinnedGet
): Promise<Response> {
  let current = await assertSafeUrl(rawUrl)

  for (let i = 0; i <= maxRedirects; i++) {
    const res = await get(current, init)

    if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
      current = await assertSafeUrl(new URL(res.headers.get('location')!, current).toString())
      continue
    }

    return res
  }

  throw new UnsafeUrlError('Too many redirects.')
}
