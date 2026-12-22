import { z } from 'zod'

// The model is asked for JSON, but nothing forces it to comply. Everything
// downstream trusts this shape, so it is validated at the boundary.
//
// Scores are rounded and clamped rather than rejected, because "72.5" or "101"
// is a harmless slip; a missing field or a wrong type is not.
export const score = (max: number) =>
  z.number().finite().transform((n) => Math.min(max, Math.max(0, Math.round(n))))

export const text = z.string().trim().min(1).max(1500)

const quoted = {
  // Checked against the real text afterwards, so any string is fine here.
  quote: z.string().nullish(),
  source: z.string().nullish(),
}

export const SKILL_KEYS = ['dsa', 'systemDesign', 'projects', 'coding', 'csFundamentals'] as const

export const modelAnalysisSchema = z.object({
  scores: z.object({ technical: score(100), resume: score(100), public_work: score(100).nullish() }),
  notes: z.object({ technical: text, resume: text, public_work: z.string().trim().max(1500).nullish() }),
  strengths: z.array(z.object({ point: text, ...quoted })).min(1).max(8),
  skills_check: z
    .array(z.object({ skill: z.enum(SKILL_KEYS), evidence: z.enum(['strong', 'some', 'none']), note: text }))
    .max(10),
  job_requirements: z
    .array(
      z.object({
        requirement: text,
        importance: z.enum(['must', 'nice']),
        status: z.enum(['met', 'partial', 'missing']),
        advice: z.string().trim().max(1500).nullish(),
        ...quoted,
      })
    )
    .max(12)
    .nullish(),
  improvements: z
    .array(z.object({ area: text, suggestion: text, priority: z.enum(['High', 'Medium', 'Low']) }))
    .min(1)
    .max(8),
  action_plan: z.array(z.object({ timeframe: text, tasks: z.array(text).min(1).max(8) })).min(1).max(6),
  summary: text,
  verdict: text,
})

export type ModelAnalysis = z.output<typeof modelAnalysisSchema>
