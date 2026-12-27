import { describe, it, expect } from 'vitest'
import { ParseError } from '@ai-careerforge/parsers'
import { parseResume } from './resumeParser'

describe('parseResume', () => {
  it('returns the text', async () => {
    expect(await parseResume('cv.txt', Buffer.from('Ada Lovelace'))).toBe('Ada Lovelace')
  })

  it('passes on a readable reason for a bad file', async () => {
    await expect(parseResume('cv.pdf', Buffer.from('nope'))).rejects.toThrow(ParseError)
  })

  it('stops a file that takes too long', async () => {
    await expect(parseResume('cv.txt', Buffer.from('Ada'), 0)).rejects.toThrow('too long')
  })
})
