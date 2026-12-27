import { describe, it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseDocx } from './docx'
import JSZip from 'jszip'
import { ParseError } from './errors'

const fixtures = join(__dirname, '__fixtures__')

describe('parseDocx', () => {
  it('extracts text from a valid DOCX file', async () => {
    const buffer = await readFile(join(fixtures, 'sample.docx'))
    const text = await parseDocx(buffer)
    expect(text).toContain('John Doe')
    expect(text).toContain('Acme Corp')
  })

  it('throws a ParseError for a corrupted DOCX', async () => {
    const buffer = await readFile(join(fixtures, 'corrupted.docx'))
    await expect(parseDocx(buffer)).rejects.toThrow(ParseError)
  })
})

describe('zip bombs', () => {
  it('refuses a tiny DOCX that unpacks to far more than any resume', async () => {
    const zip = new JSZip()
    zip.file('word/document.xml', Buffer.alloc(60 * 1024 * 1024, 'a'))
    const bomb = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    expect(bomb.length).toBeLessThan(200_000)
    await expect(parseDocx(bomb)).rejects.toThrow('too large once opened')
  })
})
