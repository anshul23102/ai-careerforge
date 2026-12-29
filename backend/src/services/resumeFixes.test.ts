import { describe, it, expect } from 'vitest'
import { dutyLines, keepHonestFixes } from './resumeFixes'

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

  it('replaces a problem that talks about our own rules', () => {
    for (const problem of ['The verb "Made" is not allowed.', 'Uses an unsupported verb and lacks detail.', 'Missing brackets.']) {
      const [kept] = keepHonestFixes([{ original: 'Helped with testing of the app.', problem, rewrite: 'Tested the app [how?]' }], resume)
      expect(kept.problem).toBe('A recruiter cannot tell what you did here, or what came of it.')
    }
    const [kept] = keepHonestFixes([fix('Helped with testing of the app.', 'Tested the app [how?]')], resume)
    expect(kept.problem).toBe('Vague.')
  })
})

describe('dutyLines', () => {
  it('finds lines that name a duty and no result', () => {
    expect(dutyLines([
      'EXPERIENCE',
      '- Worked on APIs and helped the team with various tasks.',
      '\u2022 Responsible for database related work.',
      '- Worked on search, cutting load time by 40%.',
      '- Built a REST API with Express.',
    ].join('\n'))).toEqual(['Worked on APIs and helped the team with various tasks.', 'Responsible for database related work.'])
  })
})
