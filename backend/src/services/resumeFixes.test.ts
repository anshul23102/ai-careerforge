import { describe, it, expect } from 'vitest'
import { keepHonestFixes } from './resumeFixes'

const resume = 'Worked on backend APIs for the billing team. Fixed 14 bugs in Express. Helped with testing of the app.'
const fix = (original: string, rewrite: string) => ({ original, problem: 'Vague.', rewrite })

describe('keepHonestFixes', () => {
  it('keeps rewrites that use known numbers or ask for missing ones', () => {
    expect(keepHonestFixes([
      fix('Fixed 14 bugs in Express.', 'Fixed 14 Express bugs, so that [what stopped failing, e.g. 30% fewer errors?]'),
      fix('Worked on backend APIs for the billing team.', 'Built [number] billing APIs in Express'),
    ], resume)).toHaveLength(2)
  })

  it('drops invented numbers, lines not in the resume, repeats and non-changes', () => {
    expect(keepHonestFixes([
      fix('Fixed 14 bugs in Express.', 'Fixed 14 critical bugs in Express'),
      fix('Worked on backend APIs for the billing team.', 'Built scalable billing APIs with Kafka'),
      fix('Helped with testing of the app.', 'Raised test coverage to 85%'),
      fix('Led a team of engineers.', 'Led engineers'),
      fix('Helped with testing of the app.', 'Tested the app'),
    ], resume)).toEqual([])
    expect(keepHonestFixes([
      fix('Fixed 14 bugs in Express.', 'Fixed 14 bugs in Express.'),
    ], resume)).toEqual([])
  })
})
