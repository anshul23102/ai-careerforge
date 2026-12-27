import Groq from 'groq-sdk'
import { z } from 'zod'

export const MODEL = 'openai/gpt-oss-120b'
// Smaller, but it has its own separate rate limit. That makes it useful both
// when the main model is busy and for the corrective retry, which would
// otherwise push the main model over its tokens-per-minute limit.
export const FALLBACK_MODEL = 'openai/gpt-oss-20b'
const MODELS = [MODEL, FALLBACK_MODEL]

const TAGS = 'resume|github_data|portfolio_data|job_description|answer|question'

// Wraps untrusted text in a tag. Every tag the prompts use is removed from the
// text first, so a resume can neither close its own fence nor fake another.
// Something is left in its place, or "<res<resume>ume>" would heal into a tag.
export function fence(tag: string, text: string): string {
  return `<${tag}>\n${text.replace(new RegExp(`<\\s*/?\\s*(?:${TAGS})\\b[^>]*>`, 'gi'), '[removed]')}\n</${tag}>`
}

export class AiBusyError extends Error {}

export interface RunMeta {
  model: string
  attempts: number
  latencyMs: number
}

export function createGroqClient(): Groq {
  // Retries are handled below by switching model, which is faster than waiting.
  return new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 45_000 })
}

function stripCodeFence(text: string): string {
  return text.startsWith('```')
    ? text.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim()
    : text
}

export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join('.') || 'response'}: ${issue.message}`)
    .join('; ')
}

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status
}

// A bad key or malformed request fails the same way on any model. Rate limits
// (429), oversized requests (413), rejected JSON (400), timeouts and outages
// may not.
function worthAnotherModel(error: unknown): boolean {
  const status = statusOf(error)
  return status === undefined || status === 400 || status === 413 || status === 429 || status >= 500
}

// Asks for JSON, validates it against `schema`, and gives the model one more
// chance with the exact problem spelled out if the first reply is unusable.
export async function runStructured<S extends z.ZodTypeAny>(
  client: Groq,
  request: { system: string; prompt: string; schema: S; maxTokens: number; effort?: 'low' | 'medium' }
): Promise<{ data: z.output<S>; meta: RunMeta }> {
  const startedAt = Date.now()
  let problem = ''
  let busy = false

  for (const [index, model] of MODELS.entries()) {
    let raw: string
    try {
      const completion = await client.chat.completions.create({
        model,
        max_completion_tokens: request.maxTokens,
        // The same profile should get the same score. A fixed seed and zero
        // temperature make that as true as the provider allows.
        temperature: 0,
        seed: 7,
        reasoning_effort: request.effort ?? 'low',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: request.system },
          {
            role: 'user',
            content: problem && !busy
              ? `${request.prompt}\n\nA previous response was rejected because ${problem}. Avoid that mistake.`
              : request.prompt,
          },
        ],
      })
      raw = completion.choices[0]?.message?.content?.trim() || ''
    } catch (error) {
      if (!worthAnotherModel(error)) throw error
      busy = statusOf(error) !== 400
      problem = error instanceof Error ? error.message : 'the request failed'
      continue
    }

    busy = false
    try {
      const parsed = request.schema.safeParse(JSON.parse(stripCodeFence(raw)))
      if (parsed.success) {
        return { data: parsed.data, meta: { model, attempts: index + 1, latencyMs: Date.now() - startedAt } }
      }
      problem = `it did not match the required schema (${describeIssues(parsed.error)})`
    } catch {
      problem = 'it was not valid JSON'
    }
  }

  if (busy) throw new AiBusyError(problem)
  throw new Error(`Model output rejected after ${MODELS.length} attempts: ${problem}`)
}
