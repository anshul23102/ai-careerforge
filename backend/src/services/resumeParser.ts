import { createRequire } from 'node:module'
import { Worker } from 'node:worker_threads'
import { ParseError } from '@ai-careerforge/parsers'

const PARSE_TIMEOUT_MS = 20_000
const parsersPath = createRequire(__filename).resolve('@ai-careerforge/parsers')

const WORKER = `
const { parentPort, workerData } = require('node:worker_threads')
require(workerData.parsersPath)
  .parseResumeFile(workerData.filename, Buffer.from(workerData.bytes))
  .then((text) => parentPort.postMessage({ text }))
  .catch((error) => parentPort.postMessage({ error: error.message, expected: error.name === 'ParseError' }))
`

// Uploaded files are untrusted and parsing them is heavy. A separate thread
// keeps a slow or hostile file from freezing the server for everyone, and it
// can be stopped, which a stuck parser on the main thread cannot.
export function parseResume(filename: string, buffer: Buffer, timeoutMs = PARSE_TIMEOUT_MS): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER, {
      eval: true,
      workerData: { parsersPath, filename, bytes: buffer },
      resourceLimits: { maxOldGenerationSizeMb: 192 },
      // The parser needs no secrets, so it gets none.
      env: {},
    })
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      settle()
      void worker.terminate()
    }
    const timer = setTimeout(
      () => finish(() => reject(new ParseError('This file took too long to read. Please try a simpler file, or paste your resume as text.'))),
      timeoutMs
    )
    worker.once('message', (reply: { text?: string; error?: string; expected?: boolean }) =>
      finish(() => {
        if (reply.text !== undefined) resolve(reply.text)
        else reject(reply.expected ? new ParseError(reply.error!) : new Error(reply.error))
      })
    )
    worker.once('error', (error) => finish(() => reject(error)))
    worker.once('exit', () => finish(() => reject(new Error('The parser stopped unexpectedly.'))))
  })
}
