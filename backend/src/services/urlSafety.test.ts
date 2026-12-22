import { describe, it, expect, vi, beforeEach } from 'vitest'
import dns from 'node:dns/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { assertSafeUrl, fetchSafely, pinnedGet, UnsafeUrlError } from './urlSafety'

vi.mock('node:dns/promises', () => ({
  default: { lookup: vi.fn() },
}))

const mockedLookup = vi.mocked(dns.lookup)

beforeEach(() => {
  vi.resetAllMocks()
})

describe('assertSafeUrl', () => {
  it('rejects invalid URLs', async () => {
    await expect(assertSafeUrl('not a url')).rejects.toThrow(UnsafeUrlError)
  })

  it('rejects non-http(s) schemes', async () => {
    await expect(assertSafeUrl('file:///etc/passwd')).rejects.toThrow(UnsafeUrlError)
    await expect(assertSafeUrl('ftp://example.com')).rejects.toThrow(UnsafeUrlError)
  })

  it('rejects a literal loopback IP', async () => {
    await expect(assertSafeUrl('http://127.0.0.1/admin')).rejects.toThrow(UnsafeUrlError)
  })

  it('rejects a literal private IP', async () => {
    await expect(assertSafeUrl('http://10.0.0.5/')).rejects.toThrow(UnsafeUrlError)
    await expect(assertSafeUrl('http://192.168.1.1/')).rejects.toThrow(UnsafeUrlError)
  })

  it('rejects the cloud metadata link-local address', async () => {
    await expect(assertSafeUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(UnsafeUrlError)
  })

  it('rejects a hostname that resolves to a private address', async () => {
    mockedLookup.mockResolvedValue([{ address: '10.1.2.3', family: 4 }] as never)
    await expect(assertSafeUrl('http://internal.example.com/')).rejects.toThrow(UnsafeUrlError)
  })

  it('allows a hostname that resolves to a public address', async () => {
    mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never)
    const url = await assertSafeUrl('https://example.com/portfolio')
    expect(url.hostname).toBe('example.com')
  })

  it('rejects when DNS resolution fails', async () => {
    mockedLookup.mockRejectedValue(new Error('ENOTFOUND'))
    await expect(assertSafeUrl('https://nonexistent.invalid/')).rejects.toThrow(UnsafeUrlError)
  })
})

describe('special address ranges', () => {
  it.each(['http://100.64.0.1/', 'http://0.0.0.0/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/'])('rejects %s', async (url) => {
    mockedLookup.mockImplementation(async (host: unknown) => [{ address: String(host), family: 4 }] as never)
    await expect(assertSafeUrl(url)).rejects.toThrow(UnsafeUrlError)
  })
})

describe('fetchSafely', () => {
  const publicHost = () => mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never)

  it('validates the target before connecting', async () => {
    const get = vi.fn()
    await expect(fetchSafely('http://127.0.0.1/', {}, 5, get)).rejects.toThrow(UnsafeUrlError)
    expect(get).not.toHaveBeenCalled()
  })

  it('follows a redirect to another public URL', async () => {
    publicHost()
    const get = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://example.com/final' } }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
    expect((await fetchSafely('https://example.com/start', {}, 5, get)).status).toBe(200)
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('blocks a redirect into a private address', async () => {
    mockedLookup.mockImplementation(async (hostname: unknown) =>
      [{ address: hostname === 'example.com' ? '93.184.216.34' : '169.254.169.254', family: 4 }] as never)
    const get = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'http://internal.local/secret' } }))
    await expect(fetchSafely('https://example.com/start', {}, 5, get)).rejects.toThrow(UnsafeUrlError)
  })
})

describe('pinnedGet', () => {
  it('checks the address again at connect time, so a rebound name is refused', async () => {
    mockedLookup
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }] as never)
      .mockResolvedValue([{ address: '127.0.0.1', family: 4 }] as never)
    await expect(fetchSafely('http://rebind.example/')).rejects.toThrow('non-public')
  })

  it('connects to the checked address and stops an endless page', async () => {
    const realGet = http.get
    const server = http.createServer((req, res) => {
      if (req.url === '/small') return void res.end(`hello ${req.headers.host}`)
      const pump = () => { while (!res.destroyed && res.write(Buffer.alloc(65536))); if (!res.destroyed) res.once('drain', pump) }
      pump()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const port = (server.address() as AddressInfo).port
    mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never)
    const pinned: string[] = []
    // Send the connection to a local server, recording where it would have gone
    vi.spyOn(http, 'get').mockImplementation(((url: URL, options: http.RequestOptions, cb: never) => {
      options.lookup!('site.example', { all: false } as never, (_e, address) => pinned.push(String(address)))
      return realGet(url, { ...options, lookup: undefined, hostname: '127.0.0.1', port }, cb)
    }) as never)

    expect(await (await pinnedGet(new URL('http://site.example/small'))).text()).toContain('hello')
    expect(pinned).toEqual(['93.184.216.34'])
    await expect(pinnedGet(new URL('http://site.example/endless'))).rejects.toThrow('too large')
    vi.restoreAllMocks()
    server.closeAllConnections()
    server.close()
  })
})
