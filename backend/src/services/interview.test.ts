import { describe, it, expect } from 'vitest'
import { honestStrongerAnswer, sentence, withoutFillers } from './interview'

it('drops um and uh from an answer and nothing else', () => {
  expect(withoutFillers('Um, the queue uh needs an umbrella term. Uhm.')).toBe('the queue needs an umbrella term. ')
})

describe('honestStrongerAnswer', () => {
  it('hides a rewrite of an answer that was mostly wrong or empty', () => {
    expect(honestStrongerAnswer('OFFSET is constant time.', 'I used OFFSET because it is constant time.', 2)).toBe('')
    expect(honestStrongerAnswer('I cached it.', 'I cached it in Redis [for how long?].', 5)).toBe('I cached it in Redis [for how long?].')
  })

  it('never turns a plan into something they did', () => {
    const answer = 'I used OFFSET. I would move to cursor pagination.'
    expect(honestStrongerAnswer(answer, 'I used OFFSET, then switched to cursor pagination.', 8)).toBe('')
    expect(honestStrongerAnswer(answer, 'I used OFFSET, and I would move to cursor pagination.', 8)).toContain('I would move')
    expect(honestStrongerAnswer("I'd add an index.", 'I added an index [on which column?]', 6)).toBe('')
  })

  it('does not mistake other uses of would for a plan', () => {
    expect(honestStrongerAnswer('Without it the page would time out.', 'I added a cache because the page timed out.', 7)).not.toBe('')
  })
})

it('speaks to the candidate, not about them', () => {
  expect(sentence('they mentioned a 5 minute limit.')).toBe('You mentioned a 5 minute limit.')
  expect(sentence('Explain how they expire.')).toBe('Explain how they expire.')
})
