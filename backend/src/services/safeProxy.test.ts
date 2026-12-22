import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import net from 'node:net'
import { startSafeProxy } from './safeProxy'

let proxy: Awaited<ReturnType<typeof startSafeProxy>>
beforeAll(async () => { proxy = await startSafeProxy() })
afterAll(() => proxy.close())

const send = (request: string) => new Promise<string>((resolve, reject) => {
  const socket = net.connect(proxy.port, '127.0.0.1', () => socket.write(request))
  socket.on('data', (d) => { resolve(d.toString().split('\r\n')[0]); socket.destroy() })
  socket.on('error', reject)
})

describe('headless browser proxy', () => {
  it.each(['127.0.0.1:443', '169.254.169.254:80', '10.0.0.5:443', '[::1]:443', 'localhost:443', '93.184.216.34:22', 'nonsense'])(
    'refuses a tunnel to %s', async (target) => {
      expect(await send(`CONNECT ${target} HTTP/1.1\r\nHost: x\r\n\r\n`)).toContain('403')
    })

  it.each(['GET http://127.0.0.1/', 'GET http://169.254.169.254/latest/meta-data/', 'POST http://93.184.216.34/', 'GET /'])(
    'refuses %s', async (line) => {
      expect(await send(`${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)).toContain('403')
    })
})
