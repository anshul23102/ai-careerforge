import http from 'node:http'
import net from 'node:net'
import { pinnedGet, resolvePublicAddress } from './urlSafety'

const WEB_PORTS = new Set([80, 443])
const MAX_TUNNEL_BYTES = 25 * 1024 * 1024

// The only way out for the headless browser. Checking requests from inside the
// page is not enough: Chrome resolves names again on its own, and WebSockets
// never reach the page's request hook. Going through this proxy means every
// connection, of any kind, is opened by us to an address we validated.
export async function startSafeProxy(): Promise<{ port: number; close: () => void }> {
  const sockets = new Set<net.Socket>()

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '')
      if (req.method !== 'GET' || url.protocol !== 'http:' || !WEB_PORTS.has(Number(url.port || 80))) throw new Error('blocked')
      const upstream = await pinnedGet(url, {
        headers: { 'user-agent': req.headers['user-agent'] ?? '' },
        signal: AbortSignal.timeout(8000),
      })
      res.writeHead(upstream.status, Object.fromEntries(upstream.headers))
      res.end(Buffer.from(await upstream.arrayBuffer()))
    } catch {
      res.writeHead(403).end()
    }
  })

  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('error', () => socket.destroy())
    socket.on('close', () => sockets.delete(socket))
  })

  server.on('connect', async (req, client: net.Socket, head: Buffer) => {
    try {
      const target = new URL(`http://${req.url}`)
      const port = Number(target.port || 80)
      if (!WEB_PORTS.has(port)) throw new Error('blocked')
      const { address, family } = await resolvePublicAddress(target.hostname)

      // The browser may have given up while the name was being resolved
      if (client.destroyed) return
      const upstream = net.connect({ host: address, port, family })
      sockets.add(upstream)
      let received = 0
      upstream.on('data', (chunk) => {
        received += chunk.length
        if (received > MAX_TUNNEL_BYTES) upstream.destroy()
      })
      upstream.on('connect', () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head.length) upstream.write(head)
        upstream.pipe(client).pipe(upstream)
      })
      upstream.on('error', () => client.destroy())
      upstream.on('close', () => { sockets.delete(upstream); client.destroy() })
      client.on('close', () => upstream.destroy())
    } catch {
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return {
    port: (server.address() as net.AddressInfo).port,
    close: () => {
      server.close()
      for (const socket of sockets) socket.destroy()
    },
  }
}
