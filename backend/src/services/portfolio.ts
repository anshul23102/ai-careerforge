import { stripHtmlToText } from '@ai-careerforge/shared'
import { renderPageHtml } from './portfolioRenderer'
import { fetchSafely, assertSafeUrl, UnsafeUrlError } from './urlSafety'

// A plain fetch returns just the empty app shell for client-rendered SPAs
// (React/Vue/etc with no server-rendered content) — this little text is the
// signal to fall back to headless rendering instead.
const LIKELY_SPA_SHELL_THRESHOLD = 200
const MAX_TEXT = 2500

// People type "me.dev" as often as "https://me.dev".
function withScheme(url: string): string {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`
}

// Returns the page's readable text, or null if there is none to be had.
export async function fetchPortfolioData(
  rawUrl: string,
  render: (url: string) => Promise<string | null> = renderPageHtml
): Promise<string | null> {
  const url = withScheme(rawUrl.trim())
  try {
    await assertSafeUrl(url)
  } catch (error) {
    if (error instanceof UnsafeUrlError) return null
    throw error
  }

  try {
    const res = await fetchSafely(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AI-CareerForge-bot/1.0)' },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null

    let text = stripHtmlToText(await res.text(), MAX_TEXT)

    if (text.length < LIKELY_SPA_SHELL_THRESHOLD) {
      const renderedHtml = await render(url)
      if (renderedHtml) text = stripHtmlToText(renderedHtml, MAX_TEXT)
    }

    return text || null
  } catch {
    return null
  }
}
