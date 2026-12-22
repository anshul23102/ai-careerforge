import { z } from 'zod'
import { MAX_ANSWER_LENGTH, QUESTION_COUNT } from './services/interview'

// Request-body validation for POST /assessments. The route used to check only
// that required fields were truthy, so a 900KB "targetRole", a skill rating of
// 9999, or an experienceLevel of "wizard" were all accepted and then pasted
// straight into the LLM prompt and stored. Bounding every field closes that
// input-validation gap (CWE-20) and also caps prompt size and cost.
const rating = (min: number, max: number) => z.number().int().min(min).max(max)

const optionalUrl = z.string().trim().max(300).default('')

export const assessmentInputSchema = z.object({
  targetRole: z.string().trim().min(1).max(100),
  experienceLevel: z.enum(['fresher', 'intern', '1-2years', '3-5years']),
  targetCompanies: z.string().trim().max(300).default(''),
  resumeText: z.string().trim().min(1).max(30000),
  jobDescription: z.string().trim().max(15000).default(''),
  skills: z.object({
    dsa: rating(1, 10),
    systemDesign: rating(1, 10),
    projects: rating(1, 10),
    coding: rating(1, 10),
    csFundamentals: rating(1, 10),
  }),
  githubUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  // No longer asked for: communication is measured by the practice interview
  // and projects are read from the resume and GitHub. Still accepted so that a
  // browser tab opened before the change can submit.
  communicationRating: rating(1, 5).default(3),
  hasProjects: z.boolean().default(false),
})

export const interviewAnswersSchema = z.object({
  roundId: z.string().min(1).max(64),
  answers: z
    .array(z.object({ questionId: z.string().min(1).max(16), answer: z.string().trim().max(MAX_ANSWER_LENGTH) }))
    .min(1)
    .max(QUESTION_COUNT),
})

export const interviewRetrySchema = z.object({
  roundId: z.string().min(1).max(64),
  questionId: z.string().regex(/^q\d$/),
  answer: z.string().trim().min(1).max(MAX_ANSWER_LENGTH),
})

export const completedTasksSchema = z.object({
  // "phase-task" positions within the action plan
  completedTasks: z.array(z.string().regex(/^\d{1,2}-\d{1,2}$/)).max(60),
})

export type AssessmentInput = z.infer<typeof assessmentInputSchema>

export function describeFieldErrors(error: z.ZodError): string {
  const fields = [...new Set(error.issues.map((issue) => issue.path.join('.') || 'body'))]
  return `Missing or invalid fields: ${fields.join(', ')}`
}

// bcrypt only hashes the first 72 BYTES of its input and silently ignores the
// rest, so two long passwords sharing a 72-byte prefix would be equivalent.
// Rejecting anything longer is the standard fix.
export const MAX_PASSWORD_BYTES = 72
export const MAX_NAME_LENGTH = 100
export const MAX_EMAIL_LENGTH = 254
