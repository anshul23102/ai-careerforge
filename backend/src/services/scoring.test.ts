import { describe, it, expect } from 'vitest'
import type { AnalysisResult } from '@ai-careerforge/shared'
import { applyInterview, buildBreakdown, jobMatchScore, levelFor, totalScore, withTotals } from './scoring'

const base: AnalysisResult = {
  overall_score: 0, level: 'Beginner',
  dimensions: { technical: 50, resume: 80, communication: null, portfolio: null },
  strengths: [], improvements: [], action_plan: [], summary: '', hireability: '',
}

describe('total score', () => {
  it('leaves unassessed parts out instead of counting them as zero', () => {
    // technical 40 and resume 20 share the total: (50*40 + 80*20) / 60
    expect(withTotals(base, false).overall_score).toBe(60)
  })

  it('counts a real zero', () => {
    expect(totalScore(buildBreakdown({ ...base.dimensions, portfolio: 0 }, null))).toBe(45)
  })

  it('stays within 0 to 100 at the extremes', () => {
    const all = (n: number) => totalScore(buildBreakdown({ technical: n, resume: n, communication: n, portfolio: n }, n))
    expect(all(100)).toBe(100)
    expect(all(0)).toBe(0)
  })

  it('lists job match only when there is a job', () => {
    expect(buildBreakdown(base.dimensions, null).map((p) => p.key)).not.toContain('job_match')
    expect(buildBreakdown(base.dimensions, 40).map((p) => p.key)).toContain('job_match')
  })

  it.each([[39, 'Beginner'], [40, 'Intermediate'], [70, 'Advanced'], [88, 'Expert']])('%i is %s', (n, level) =>
    expect(levelFor(n)).toBe(level))
})

describe('jobMatchScore', () => {
  it('weighs must-haves double and gives half credit for partial', () => {
    expect(jobMatchScore([
      { importance: 'must', status: 'met' },
      { importance: 'must', status: 'partial' },
      { importance: 'nice', status: 'missing' },
    ])).toBe(60)
  })
  it('handles no requirements', () => expect(jobMatchScore([])).toBe(0))
})

describe('applyInterview', () => {
  it('blends tested skill into technical and fills in communication', () => {
    const after = applyInterview(base, 50, { technical: 100, communication: 70 })
    expect(after.dimensions.technical).toBe(80)
    expect(after.dimensions.communication).toBe(70)
    expect(after.confidence?.level).toBe('Medium')
  })

  it('does not compound across repeat interviews', () => {
    const tested = { technical: 100, communication: 70 }
    const once = applyInterview(base, 50, tested)
    expect(applyInterview(once, 50, tested)).toEqual(once)
  })
})
