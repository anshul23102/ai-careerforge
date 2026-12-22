import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchPortfolioData } from './portfolio'
import * as urlSafety from './urlSafety'

afterEach(() => {
  vi.restoreAllMocks()
})

function mockFetch(html: string, ok = true, status = 200) {
  return vi.spyOn(urlSafety, 'fetchSafely').mockResolvedValue({ ok, status, text: async () => html } as Response)
}

describe('fetchPortfolioData', () => {
  it('returns the plain-fetch text when the page has real content', async () => {
    const longBio = 'Full-stack engineer building distributed systems. '.repeat(6)
    mockFetch(`<html><body><h1>Jane Smith</h1><p>${longBio}</p></body></html>`)
    const render = vi.fn()

    const result = await fetchPortfolioData('https://example.com', render)

    expect(result).toContain('Jane Smith')
    expect(render).not.toHaveBeenCalled()
  })

  it('falls back to headless rendering when the plain fetch looks like an empty SPA shell', async () => {
    mockFetch('<html><body><div id="root"></div></body></html>')
    const render = vi.fn().mockResolvedValue('<html><body><h1>Rendered Jane Smith</h1></body></html>')

    const result = await fetchPortfolioData('https://example.com', render)

    expect(render).toHaveBeenCalledWith('https://example.com')
    expect(result).toContain('Rendered Jane Smith')
  })

  it('returns null when both plain fetch and render fail to produce content', async () => {
    mockFetch('<html><body><div id="root"></div></body></html>')
    const render = vi.fn().mockResolvedValue(null)

    const result = await fetchPortfolioData('https://example.com', render)

    expect(result).toBeNull()
  })

  it('returns null for a non-ok response', async () => {
    mockFetch('', false, 404)

    const result = await fetchPortfolioData('https://example.com')

    expect(result).toBeNull()
  })

  it('returns null on fetch failure', async () => {
    vi.spyOn(urlSafety, 'fetchSafely').mockRejectedValue(new Error('timeout'))

    const result = await fetchPortfolioData('https://example.com')

    expect(result).toBeNull()
  })

  it('accepts an address typed without https://', async () => {
    const fetched = mockFetch(`<p>${'Real words here. '.repeat(20)}</p>`)
    expect(await fetchPortfolioData('example.com', vi.fn())).toContain('Real words here.')
    expect(String(fetched.mock.calls[0][0])).toMatch(/^https:\/\/example\.com/)
  })
})
