import type { AssessmentData, AnalysisResult, InterviewFeedback, InterviewRound, ResumeFix } from '@ai-careerforge/shared'

export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'https://ai-careerforge-backend-mfcs.onrender.com'

export class BackendError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'BackendError'
  }
}

async function parseJsonOrThrow(res: Response): Promise<unknown> {
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error || `Request failed with status ${res.status}`
    throw new BackendError(message, res.status)
  }
  return data
}

// The free backend sleeps when idle and takes up to a minute to wake. Keeps
// trying through that, but gives up at once on a real answer such as 401 or 404.
export async function retryWhileWaking<T>(call: () => Promise<T>, onWaiting: () => void, delayMs = 3000, attempts = 25): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call()
    } catch (error) {
      const isRealAnswer = error instanceof BackendError && error.status !== undefined && error.status < 500
      if (isRealAnswer || attempt >= attempts) throw error
      onWaiting()
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

export interface AuthUser {
  id: string
  name: string
  email: string
}

export interface AuthResponse {
  token: string
  user: AuthUser
}

export async function signup(name: string, email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${BACKEND_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })
  return parseJsonOrThrow(res) as Promise<AuthResponse>
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  return parseJsonOrThrow(res) as Promise<AuthResponse>
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const res = await fetch(`${BACKEND_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  return parseJsonOrThrow(res) as Promise<{ message: string }>
}

export async function resetPassword(token: string, password: string): Promise<{ message: string }> {
  const res = await fetch(`${BACKEND_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  })
  return parseJsonOrThrow(res) as Promise<{ message: string }>
}

export async function fetchMe(token: string): Promise<{ user: AuthUser }> {
  const res = await fetch(`${BACKEND_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ user: AuthUser }>
}

export async function parseResume(token: string, file: File): Promise<{ text: string }> {
  const body = new FormData()
  body.set('file', file)
  const res = await fetch(`${BACKEND_URL}/resume/parse`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
  return parseJsonOrThrow(res) as Promise<{ text: string }>
}

export type AssessmentSubmission = Omit<
  AssessmentData,
  'name' | 'email' | 'linkedinUrl' | 'communicationRating' | 'hasProjects'
>

export async function createAssessment(
  token: string,
  data: AssessmentSubmission
): Promise<{ id: string; result: AnalysisResult }> {
  const res = await fetch(`${BACKEND_URL}/assessments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return parseJsonOrThrow(res) as Promise<{ id: string; result: AnalysisResult }>
}

export interface AssessmentSummary {
  id: string
  targetRole: string
  experienceLevel: string
  createdAt: string
  overallScore?: number
  level?: string
  interviewed?: boolean
}

export async function listAssessments(token: string): Promise<{ assessments: AssessmentSummary[] }> {
  const res = await fetch(`${BACKEND_URL}/assessments`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ assessments: AssessmentSummary[] }>
}

export interface AssessmentDetail extends AssessmentSubmission {
  id: string
  result: AnalysisResult
  interview: InterviewRound | null
  interviewHistory: Array<{ completedAt: string; technical: number; communication: number }>
  completedTasks: string[]
  resumeFixes: ResumeFix[]
  isPublic: boolean
  createdAt: string
}

export async function getAssessment(token: string, id: string): Promise<AssessmentDetail> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<AssessmentDetail>
}

export async function shareAssessment(token: string, id: string): Promise<{ id: string; isPublic: boolean }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/share`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ id: string; isPublic: boolean }>
}

export interface PublicAssessment {
  result: AnalysisResult
  createdAt: string
}

export async function getPublicAssessment(id: string): Promise<PublicAssessment> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/public`)
  return parseJsonOrThrow(res) as Promise<PublicAssessment>
}

export async function unshareAssessment(token: string, id: string): Promise<{ id: string; isPublic: boolean }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/share`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ id: string; isPublic: boolean }>
}

export async function deleteAssessment(token: string, id: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ deleted: boolean }>
}

export async function deleteAccount(token: string, password: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`${BACKEND_URL}/auth/me`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ password }),
  })
  return parseJsonOrThrow(res) as Promise<{ deleted: boolean }>
}

export async function saveCompletedTasks(token: string, id: string, completedTasks: string[]): Promise<{ completedTasks: string[] }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/tasks`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ completedTasks }),
  })
  return parseJsonOrThrow(res) as Promise<{ completedTasks: string[] }>
}

// Starts a round, or returns the one already in progress.
export async function startInterview(token: string, id: string): Promise<{ interview: InterviewRound }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/interview`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ interview: InterviewRound }>
}

export async function submitInterview(
  token: string,
  id: string,
  roundId: string,
  answers: Array<{ questionId: string; answer: string }>
): Promise<{ interview: InterviewRound; result: AnalysisResult }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/interview/answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ roundId, answers }),
  })
  return parseJsonOrThrow(res) as Promise<{ interview: InterviewRound; result: AnalysisResult }>
}

export async function retryAnswer(
  token: string,
  id: string,
  body: { roundId: string; questionId: string; answer: string }
): Promise<{ retry: { answer: string; feedback: InterviewFeedback } }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/interview/retry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return parseJsonOrThrow(res) as Promise<{ retry: { answer: string; feedback: InterviewFeedback } }>
}

export async function requestResumeFixes(token: string, id: string): Promise<{ resumeFixes: ResumeFix[] }> {
  const res = await fetch(`${BACKEND_URL}/assessments/${id}/resume-fixes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res) as Promise<{ resumeFixes: ResumeFix[] }>
}
