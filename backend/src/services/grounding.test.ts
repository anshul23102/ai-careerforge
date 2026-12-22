import { describe, it, expect } from 'vitest'
import { verifyQuote } from './grounding'

const sources = { resume: 'Built a job queue in C++ and Redis.\nCut latency by 40%, from 5s to 3s.', github: 'queuecraft: a job queue' }

describe('verifyQuote', () => {
  it('accepts a real quote despite case, spacing and punctuation', () => {
    expect(verifyQuote('cut  latency by 40% from 5s', 'resume', sources)?.source).toBe('resume')
  })
  it('rejects an invented quote', () => {
    expect(verifyQuote('Led a team of 12 engineers', 'resume', sources)).toBeNull()
  })
  it('rejects a changed number', () => {
    expect(verifyQuote('Cut latency by 90%', 'resume', sources)).toBeNull()
  })
  it('does not match part of a word', () => {
    expect(verifyQuote('uilt a job queue', 'resume', sources)).toBeNull()
  })
  it('does not confuse C++ with C', () => {
    expect(verifyQuote('a job queue in C and Redis', 'resume', sources)).toBeNull()
  })
  it('corrects a wrong source', () => {
    expect(verifyQuote('Built a job queue', 'github', sources)?.source).toBe('resume')
  })
  it('needs every piece of a shortened quote', () => {
    expect(verifyQuote('Built a job queue ... from 5s to 3s', 'resume', sources)).not.toBeNull()
    expect(verifyQuote('Built a job queue ... at Google', 'resume', sources)).toBeNull()
  })
  it.each([null, undefined, '', '...', 'Redis'])('rejects %s as too little to prove anything', (quote) =>
    expect(verifyQuote(quote, 'resume', sources)).toBeNull())
})
