import { describe, it, expect } from 'vitest'
import { assessmentInputSchema } from '../validation'
import { buildPrompt, finalizeAnalysis, toPublicResult } from './analysis'
import { modelAnalysisSchema } from './analysisSchema'

const input = (extra = {}) => assessmentInputSchema.parse({
  targetRole: 'Backend Developer', experienceLevel: 'fresher',
  resumeText: 'Built a job queue in Node.js and Redis.',
  skills: { dsa: 9, systemDesign: 5, projects: 5, coding: 5, csFundamentals: 5 },
  ...extra,
})
const none = { github: null, portfolio: null }
const raw = (extra = {}) => modelAnalysisSchema.parse({
  scores: { technical: 60, resume: 60, public_work: 60 },
  notes: { technical: 't', resume: 'r', public_work: 'p' },
  strengths: [
    { point: 'Real', quote: 'Built a job queue in Node.js', source: 'resume' },
    { point: 'Fake', quote: 'Won a national award', source: 'resume' },
  ],
  skills_check: [{ skill: 'dsa', evidence: 'none', note: 'Nothing shown.' }],
  job_requirements: [
    { requirement: 'Redis', importance: 'must', status: 'met', quote: 'job queue in Node.js and Redis', source: 'resume' },
    { requirement: 'Kafka', importance: 'must', status: 'met', quote: 'Ran Kafka at scale', source: 'resume' },
  ],
  improvements: [{ area: 'a', suggestion: 's', priority: 'High' }],
  action_plan: [{ timeframe: 'w', tasks: ['t'] }],
  summary: 's', verdict: 'v',
  ...extra,
})

describe('finalizeAnalysis', () => {
  it('keeps real quotes and drops invented ones', () => {
    const { evidence } = finalizeAnalysis(raw(), input(), none)
    expect(evidence![0].quote).toBe('Built a job queue in Node.js')
    expect(evidence![1]).toEqual({ point: 'Fake', quote: null, source: null })
  })

  it('downgrades a requirement marked met without real proof', () => {
    const { job_match } = finalizeAnalysis(raw(), input({ jobDescription: 'Redis, Kafka' }), none)
    expect(job_match!.requirements.map((r) => r.status)).toEqual(['met', 'partial'])
    expect(job_match!.score).toBe(75)
  })

  it('has no job match without a job post, even if the model returns one', () => {
    expect(finalizeAnalysis(raw(), input(), none).job_match).toBeUndefined()
  })

  it('leaves portfolio unassessed when there was nothing to read', () => {
    const result = finalizeAnalysis(raw(), input({ githubUrl: 'github.com/x' }), none)
    expect(result.dimensions.portfolio).toBeNull()
    expect(result.dimension_notes!.portfolio).toContain('could not be read')
  })

  it('pairs each skill check with the self-rating it tests', () => {
    expect(finalizeAnalysis(raw(), input(), none).skills_check).toEqual([
      { skill: 'dsa', evidence: 'none', note: 'Nothing shown.', self_rating: 9 },
    ])
  })
})

describe('modelAnalysisSchema', () => {
  it('rounds and clamps scores but rejects non-numbers', () => {
    expect(raw({ scores: { technical: 140.6, resume: -5, public_work: 72.4 } }).scores).toEqual({ technical: 100, resume: 0, public_work: 72 })
    expect(() => raw({ scores: { technical: 'high', resume: 1 } })).toThrow()
  })
})

describe('buildPrompt', () => {
  it('fences each untrusted text and includes the job post', () => {
    const prompt = buildPrompt(input({ jobDescription: 'Needs Redis' }), { github: 'GH', portfolio: 'PF' })
    for (const part of ['<resume>\nBuilt', '<github_data>\nGH\n', '<portfolio_data>\nPF\n', '<job_description>\nNeeds Redis\n']) {
      expect(prompt).toContain(part)
    }
  })

  it('stays small enough for the rate limit with the largest allowed input', () => {
    const prompt = buildPrompt(input({ resumeText: 'x'.repeat(30000), jobDescription: 'y'.repeat(15000) }), { github: 'g'.repeat(4500), portfolio: 'p'.repeat(2500) })
    expect(prompt.length).toBeLessThan(25000)
  })
})

describe('toPublicResult', () => {
  it('removes resume quotes, self-ratings and the job match', () => {
    const shared = toPublicResult(finalizeAnalysis(raw(), input({ jobDescription: 'Redis' }), none))
    expect(JSON.stringify(shared)).not.toContain('Built a job queue')
    expect(shared.skills_check).toBeUndefined()
    expect(shared.job_match).toBeUndefined()
    expect(shared.evidence![0].point).toBe('Real')
  })
})
