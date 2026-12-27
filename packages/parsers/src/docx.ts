import JSZip from 'jszip'
import mammoth from 'mammoth'
import { ParseError } from './errors'

// A real resume unpacks to a few megabytes at most.
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024

// A DOCX is a zip, and a tiny zip can unpack to gigabytes. Unpacks it in small
// pieces, keeping none of them, and stops at the limit. The sizes written in
// the file are not trusted.
async function assertReasonableSize(buffer: Buffer): Promise<void> {
  const zip = await JSZip.loadAsync(buffer)
  let total = 0
  for (const file of Object.values(zip.files)) {
    await new Promise<void>((resolve, reject) => {
      const stream = file.nodeStream()
      stream.on('data', (chunk: Buffer) => {
        total += chunk.length
        if (total > MAX_UNPACKED_BYTES) {
          stream.pause()
          reject(new ParseError('This document is too large once opened. Please upload a simpler file.'))
        }
      })
      stream.on('error', reject)
      stream.on('end', resolve)
    })
  }
}

export async function parseDocx(buffer: Buffer): Promise<string> {
  try {
    await assertReasonableSize(buffer)
    const result = await mammoth.extractRawText({ buffer })
    return result.value
  } catch (error) {
    if (error instanceof ParseError) throw error
    throw new ParseError('This DOCX file could not be read. It may be corrupted or not a valid Word document.')
  }
}
