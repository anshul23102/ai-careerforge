import type { AnalysisResult, JobRequirement, ScoreKey, ScorePart } from '@ai-careerforge/shared'

// The model rates each part of a profile. The total is arithmetic, so it lives
// here: the same parts always give the same score, and the UI can show exactly
// how the number was reached instead of asking people to trust it.
const BASE_WEIGHTS: Record<ScoreKey, number> = {
  technical: 40,
  resume: 20,
  portfolio: 20,
  communication: 20,
  job_match: 25,
}

// How much a completed interview outweighs what the profile merely suggests.
const TESTED_SHARE = 0.6

type Dimensions = AnalysisResult['dimensions']

export function buildBreakdown(dimensions: Dimensions, jobMatch: number | null): ScorePart[] {
  const scores: Record<ScoreKey, number | null> = { ...dimensions, job_match: jobMatch }
  const keys = (Object.keys(BASE_WEIGHTS) as ScoreKey[])
    // No job post means there is nothing to report, not an unassessed part.
    .filter((key) => key !== 'job_match' || jobMatch !== null)
  const total = keys.reduce((sum, key) => sum + (scores[key] === null ? 0 : BASE_WEIGHTS[key]), 0)

  return keys.map((key) => ({
    key,
    score: scores[key],
    weight: scores[key] === null ? 0 : (BASE_WEIGHTS[key] / total) * 100,
  }))
}

export function totalScore(parts: ScorePart[]): number {
  return Math.round(parts.reduce((sum, part) => sum + ((part.score ?? 0) * part.weight) / 100, 0))
}

export function levelFor(score: number): AnalysisResult['level'] {
  if (score < 40) return 'Beginner'
  if (score < 70) return 'Intermediate'
  if (score < 88) return 'Advanced'
  return 'Expert'
}

export function jobMatchScore(requirements: Pick<JobRequirement, 'importance' | 'status'>[]): number {
  const credit = { met: 1, partial: 0.5, missing: 0 }
  let earned = 0
  let possible = 0
  for (const { importance, status } of requirements) {
    const weight = importance === 'must' ? 2 : 1
    earned += weight * credit[status]
    possible += weight
  }
  return possible === 0 ? 0 : Math.round((earned / possible) * 100)
}

// How much checkable evidence stands behind the score.
export function confidenceFor(hasPublicWork: boolean, interviewed: boolean): NonNullable<AnalysisResult['confidence']> {
  if (hasPublicWork && interviewed) {
    return { level: 'High', reason: 'Based on your resume, your public work, and your interview answers.' }
  }
  if (interviewed) {
    return { level: 'Medium', reason: 'Based on your resume and interview answers. No public work could be read.' }
  }
  if (hasPublicWork) {
    return { level: 'Medium', reason: 'Based on your resume and public work. You have not been interviewed yet.' }
  }
  return { level: 'Low', reason: 'Based on your resume alone. Add public work or take the practice interview for a firmer score.' }
}

// Recomputes everything derived from the individual scores.
export function withTotals(result: AnalysisResult, interviewed: boolean): AnalysisResult {
  const breakdown = buildBreakdown(result.dimensions, result.job_match?.score ?? null)
  const overall = totalScore(breakdown)
  return {
    ...result,
    overall_score: overall,
    level: levelFor(overall),
    score_breakdown: breakdown.map((part) => ({ ...part, weight: Math.round(part.weight) })),
    confidence: confidenceFor(result.dimensions.portfolio !== null, interviewed),
  }
}

// `profileTechnical` is the score from before any interview. Always blending
// from it (not from the current score) keeps repeat interviews from compounding.
export function applyInterview(
  result: AnalysisResult,
  profileTechnical: number,
  tested: { technical: number; communication: number }
): AnalysisResult {
  return withTotals(
    {
      ...result,
      dimensions: {
        ...result.dimensions,
        technical: Math.round(profileTechnical * (1 - TESTED_SHARE) + tested.technical * TESTED_SHARE),
        communication: tested.communication,
      },
    },
    true
  )
}
