import type { Browser } from 'puppeteer-core'
import { startSafeProxy } from './safeProxy'
import { assertSafeUrl } from './urlSafety'

const RENDER_TIMEOUT_MS = 10_000

// The Docker image installs system Chromium via apt (see backend/Dockerfile)
// and sets PUPPETEER_EXECUTABLE_PATH accordingly. Locally, fall back to a
// developer-installed Chrome, overridable via LOCAL_CHROME_PATH.
const CHROME_PATH =
  process.env.PUPPETEER_EXECUTABLE_PATH ||
  process.env.LOCAL_CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

// Renders a page with headless Chrome and returns its final HTML, for sites
// whose content only appears after client-side JavaScript runs (a plain HTTP
// fetch returns just the empty SPA shell for these). Returns null on any
// failure so callers can fall back to their plain-fetch result rather than
// failing the whole request over one unreachable portfolio site.
let lastRender: Promise<unknown> = Promise.resolve()

// One browser at a time. Several at once would exhaust a small server.
export function renderPageHtml(url: string): Promise<string | null> {
  const next = lastRender.then(() => render(url))
  lastRender = next
  return next
}

async function render(url: string): Promise<string | null> {
  let browser: Browser | undefined
  let proxy: Awaited<ReturnType<typeof startSafeProxy>> | undefined
  try {
    proxy = await startSafeProxy()
    const puppeteer = (await import('puppeteer-core')).default
    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      timeout: RENDER_TIMEOUT_MS,
      // Without this, a page stuck in a loop holds the queue for three minutes
      protocolTimeout: RENDER_TIMEOUT_MS + 2000,
      // --no-sandbox is required because this runs as root in an
      // unprivileged Docker container (Render doesn't grant the extra
      // capabilities Chrome's own sandbox needs) — it trades away Chrome's
      // internal process sandbox, which the per-navigation URL allowlist
      // below and the container boundary itself are left to compensate for.
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        `--proxy-server=http://127.0.0.1:${proxy.port}`,
        // Chrome skips proxies for localhost unless told otherwise.
        '--proxy-bypass-list=<-loopback>',
        // WebRTC would send UDP around the proxy.
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      ],
    })
    const page = await browser.newPage()

    // Validate every navigation this page makes (initial load, redirects,
    // and subresources) against the same private-network blocklist used for
    // the plain fetch — a URL that resolves publicly at the top of this
    // function can still redirect to an internal address once Chrome is
    // driving it.
    await page.setRequestInterception(true)
    page.on('request', (request) => {
      assertSafeUrl(request.url())
        .then(() => request.continue())
        .catch(() => request.abort('blockedbyclient'))
    })

    await assertSafeUrl(url)
    await page.goto(url, { waitUntil: 'networkidle2', timeout: RENDER_TIMEOUT_MS })
    return await page.content()
  } catch {
    return null
  } finally {
    // A stuck page can ignore a polite close, so do not wait long for one
    if (browser) {
      await Promise.race([browser.close().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))])
      browser.process()?.kill('SIGKILL')
    }
    proxy?.close()
  }
}
