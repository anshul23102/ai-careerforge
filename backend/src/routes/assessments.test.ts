import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { UserModel } from '../models/User'
import { signToken } from '../auth/jwt'
import { createApp } from '../app'

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || 'test-key'

const analysisReply = {
  scores: { technical: 60, resume: 60, public_work: null },
  notes: { technical: 'Solid basics.', resume: 'Clear.', public_work: null },
  strengths: [{ point: 'Good fundamentals', quote: 'Built things with React', source: 'resume' }],
  skills_check: [{ skill: 'dsa', evidence: 'none', note: 'Not shown.' }],
  job_requirements: null,
  improvements: [{ area: 'DSA', suggestion: 'Practice more', priority: 'High' }],
  action_plan: [{ timeframe: 'This Week', tasks: ['Solve problems'] }],
  summary: 'Solid candidate.',
  verdict: 'Ready for mid-level roles.',
}
const questionsReply = {
  questions: ['project', 'project', 'technical', 'gap', 'behavioral'].map((kind, i) => ({
    kind, topic: 'Topic', question: `Question ${i + 1}?`, why: 'Because.', look_for: ['SECRET MARKING GUIDE'],
  })),
}
const gradesReply = {
  grades: ['q1', 'q2', 'q3', 'q4', 'q5'].map((id) => ({
    id, substance: 10, clarity: 8, specificity: 8, went_well: 'Good.', to_improve: 'More.', stronger_answer: 'Better.',
  })),
}

const fixesReply = { fixes: [{ original: 'RESUME_LINE', problem: 'Vague.', rewrite: 'Built [what] with [tool]' }] }

const { groqCreate } = vi.hoisted(() => ({ groqCreate: vi.fn() }))
vi.mock('groq-sdk', () => ({
  default: class MockGroq {
    chat = { completions: { create: groqCreate } }
  },
}))

// Answers with whichever reply matches the request the app sent.
function replyNormally() {
  groqCreate.mockReset()
  groqCreate.mockImplementation(async ({ messages }: { messages: { content: string }[] }) => {
    const system = messages[0].content
    const reply = system.includes('technical recruiter improving') ? fixesReply : system.includes('grading interview answers') ? gradesReply : system.includes('preparing a realistic interview') ? questionsReply : analysisReply
    return { choices: [{ message: { content: JSON.stringify(reply) } }] }
  })
}

vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}), text: async () => '' }))

let mongod: MongoMemoryServer
const app = createApp()
let token: string
let userId: string

beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
})

afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})

beforeEach(async () => {
  replyNormally()
  const AssessmentModel = mongoose.models.Assessment
  await UserModel.deleteMany({})
  if (AssessmentModel) await AssessmentModel.deleteMany({})
  const user = await UserModel.create({ name: 'Ada Lovelace', email: 'ada@example.com', passwordHash: 'hash' })
  userId = String(user._id)
  token = signToken(userId, user.tokenVersion)
})

const validPayload = {
  targetRole: 'Software Engineer',
  experienceLevel: 'fresher',
  targetCompanies: '',
  resumeText: 'Built things with React and Node.',
  skills: { dsa: 5, systemDesign: 5, projects: 5, coding: 5, csFundamentals: 5 },
  githubUrl: '',
  linkedinUrl: '',
  portfolioUrl: '',
  communicationRating: 3,
  hasProjects: true,
}

describe('POST /assessments', () => {
  it('requires authentication', async () => {
    const response = await request(app).post('/assessments').send(validPayload)
    expect(response.status).toBe(401)
  })

  it('creates an assessment and returns the analysis result', async () => {
    const response = await request(app)
      .post('/assessments')
      .set('Authorization', `Bearer ${token}`)
      .send(validPayload)

    expect(response.status).toBe(201)
    expect(response.body.id).toEqual(expect.any(String))
    expect(response.body.result.overall_score).toBe(60)
  })

  it('returns 400 for missing required fields', async () => {
    const response = await request(app)
      .post('/assessments')
      .set('Authorization', `Bearer ${token}`)
      .send({ experienceLevel: 'fresher' })

    expect(response.status).toBe(400)
  })

  it('rejects out-of-range skill ratings', async () => {
    const response = await request(app)
      .post('/assessments')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPayload, skills: { ...validPayload.skills, dsa: 9999 } })

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('skills.dsa')
  })

  it('rejects an unknown experience level', async () => {
    const response = await request(app)
      .post('/assessments')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPayload, experienceLevel: 'wizard' })

    expect(response.status).toBe(400)
  })

  it('rejects an oversized resume', async () => {
    const response = await request(app)
      .post('/assessments')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPayload, resumeText: 'x'.repeat(30001) })

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('resumeText')
  })

  it('stores which model and prompt version produced the result', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    const stored = await mongoose.models.Assessment.findById(created.body.id).lean() as { meta?: { model?: string; promptVersion?: string; attempts?: number } }

    expect(stored.meta?.model).toBe('openai/gpt-oss-120b')
    expect(stored.meta?.promptVersion).toEqual(expect.any(String))
    expect(stored.meta?.attempts).toBe(1)
  })
})

describe('DELETE /assessments/:id/share', () => {
  it('revokes a share link so the public page stops working', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)
    expect((await request(app).get(`/assessments/${created.body.id}/public`)).status).toBe(200)

    const revoke = await request(app).delete(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)
    expect(revoke.status).toBe(200)
    expect(revoke.body.isPublic).toBe(false)
    expect((await request(app).get(`/assessments/${created.body.id}/public`)).status).toBe(404)
  })

  it('requires authentication', async () => {
    const response = await request(app).delete('/assessments/000000000000000000000000/share')
    expect(response.status).toBe(401)
  })

  it('returns 404 for a non-owner', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    const other = await UserModel.create({ name: 'Eve', email: 'eve-unshare@example.com', passwordHash: 'hash' })
    const otherToken = signToken(String(other._id), other.tokenVersion)

    const response = await request(app).delete(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${otherToken}`)
    expect(response.status).toBe(404)
  })
})

describe('DELETE /assessments/:id', () => {
  it('permanently deletes the assessment for its owner', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const response = await request(app).delete(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)
    expect(response.status).toBe(200)

    const after = await request(app).get(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)
    expect(after.status).toBe(404)
    expect(await mongoose.models.Assessment.countDocuments({ _id: created.body.id })).toBe(0)
  })

  it('also removes a shared assessment from the public page', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)
    await request(app).delete(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)

    expect((await request(app).get(`/assessments/${created.body.id}/public`)).status).toBe(404)
  })

  it('does not let another user delete it', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    const other = await UserModel.create({ name: 'Eve', email: 'eve-delete@example.com', passwordHash: 'hash' })
    const otherToken = signToken(String(other._id), other.tokenVersion)

    const response = await request(app).delete(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${otherToken}`)
    expect(response.status).toBe(404)
    expect(await mongoose.models.Assessment.countDocuments({ _id: created.body.id })).toBe(1)
  })

  it('requires authentication', async () => {
    const response = await request(app).delete('/assessments/000000000000000000000000')
    expect(response.status).toBe(401)
  })

  it('returns 404 for a malformed id', async () => {
    const response = await request(app).delete('/assessments/not-an-id').set('Authorization', `Bearer ${token}`)
    expect(response.status).toBe(404)
  })
})

describe('GET /assessments', () => {
  it('lists only the current user\'s assessments, newest first', async () => {
    await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    await new Promise((r) => setTimeout(r, 5))
    await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send({ ...validPayload, targetRole: 'Backend Developer' })

    const response = await request(app).get('/assessments').set('Authorization', `Bearer ${token}`)

    expect(response.status).toBe(200)
    expect(response.body.assessments).toHaveLength(2)
    expect(response.body.assessments[0].targetRole).toBe('Backend Developer')
    expect(response.body.assessments[0].overallScore).toBe(60)
  })

  it('does not include another user\'s assessments', async () => {
    await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const otherUser = await UserModel.create({ name: 'Bob', email: 'bob@example.com', passwordHash: 'hash' })
    const otherToken = signToken(String(otherUser._id), otherUser.tokenVersion)

    const response = await request(app).get('/assessments').set('Authorization', `Bearer ${otherToken}`)

    expect(response.status).toBe(200)
    expect(response.body.assessments).toHaveLength(0)
  })
})

describe('GET /assessments/:id', () => {
  it('returns the full assessment detail for its owner', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const response = await request(app).get(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)

    expect(response.status).toBe(200)
    expect(response.body.resumeText).toBe(validPayload.resumeText)
    expect(response.body.result.overall_score).toBe(60)
  })

  it('returns 404 for another user\'s assessment', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const otherUser = await UserModel.create({ name: 'Bob', email: 'bob@example.com', passwordHash: 'hash' })
    const otherToken = signToken(String(otherUser._id), otherUser.tokenVersion)

    const response = await request(app).get(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${otherToken}`)

    expect(response.status).toBe(404)
  })

  it('returns 404 for a malformed id', async () => {
    const response = await request(app).get('/assessments/not-a-valid-id').set('Authorization', `Bearer ${token}`)
    expect(response.status).toBe(404)
  })

  it('is not public by default', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    const response = await request(app).get(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)
    expect(response.body.isPublic).toBe(false)
  })
})

describe('PATCH /assessments/:id/share', () => {
  it('requires authentication', async () => {
    const response = await request(app).patch('/assessments/000000000000000000000000/share')
    expect(response.status).toBe(401)
  })

  it('marks the assessment public for its owner', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const shareResponse = await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)
    expect(shareResponse.status).toBe(200)
    expect(shareResponse.body.isPublic).toBe(true)

    const detail = await request(app).get(`/assessments/${created.body.id}`).set('Authorization', `Bearer ${token}`)
    expect(detail.body.isPublic).toBe(true)
  })

  it('returns 404 when a non-owner tries to share another user\'s assessment', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const otherUser = await UserModel.create({ name: 'Bob', email: 'bob-share@example.com', passwordHash: 'hash' })
    const otherToken = signToken(String(otherUser._id), otherUser.tokenVersion)

    const response = await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${otherToken}`)
    expect(response.status).toBe(404)
  })
})

describe('GET /assessments/:id/public', () => {
  it('requires no authentication', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)

    const response = await request(app).get(`/assessments/${created.body.id}/public`)

    expect(response.status).toBe(200)
    expect(response.body.result.overall_score).toBe(60)
  })

  it('does not include resumeText, skills, or contact URLs', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    await request(app).patch(`/assessments/${created.body.id}/share`).set('Authorization', `Bearer ${token}`)

    const response = await request(app).get(`/assessments/${created.body.id}/public`)

    expect(response.body.resumeText).toBeUndefined()
    expect(response.body.skills).toBeUndefined()
    expect(response.body.githubUrl).toBeUndefined()
  })

  it('returns 404 for an assessment that was never made public', async () => {
    const created = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)

    const response = await request(app).get(`/assessments/${created.body.id}/public`)

    expect(response.status).toBe(404)
  })

  it('returns 404 for a nonexistent id', async () => {
    const response = await request(app).get('/assessments/000000000000000000000000/public')
    expect(response.status).toBe(404)
  })
})

describe('assessment input', () => {
  it('works without the retired communication and projects fields', async () => {
    const { communicationRating: _c, hasProjects: _h, ...rest } = validPayload
    const response = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(rest)
    expect(response.status).toBe(201)
    expect(response.body.result.dimensions.communication).toBeNull()
  })

  it('answers 503 with a clear message when the AI service is rate limited', async () => {
    groqCreate.mockReset()
    groqCreate.mockRejectedValue(Object.assign(new Error('secret detail'), { status: 429 }))
    const response = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)
    expect(response.status).toBe(503)
    expect(response.body.error).toContain('busy')
    expect(response.body.error).not.toContain('secret')
  })

  it('returns JSON, not a stack trace, for a malformed body', async () => {
    const response = await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).set('Content-Type', 'application/json').send('{oops')
    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'Invalid request.' })
  })
})

describe('practice interview', () => {
  const auth = () => ({ Authorization: `Bearer ${token}` })
  const create = async () => (await request(app).post('/assessments').set(auth()).send(validPayload)).body.id as string
  const start = (id: string) => request(app).post(`/assessments/${id}/interview`).set(auth())
  const submit = (id: string, roundId: string, answers: { questionId: string; answer: string }[]) =>
    request(app).post(`/assessments/${id}/interview/answers`).set(auth()).send({ roundId, answers })

  it('creates five questions without revealing the marking guide', async () => {
    const id = await create()
    const response = await start(id)
    expect(response.status).toBe(201)
    expect(response.body.interview.questions).toHaveLength(5)
    const detail = await request(app).get(`/assessments/${id}`).set(auth())
    expect(JSON.stringify([response.body, detail.body])).not.toContain('SECRET')
  })

  it('returns the same open round on refresh without another model call', async () => {
    const id = await create()
    const first = await start(id)
    const calls = groqCreate.mock.calls.length
    const second = await start(id)
    expect(second.body.interview.id).toBe(first.body.interview.id)
    expect(groqCreate.mock.calls.length).toBe(calls)
  })

  it('gives two tabs that start together the same round', async () => {
    const id = await create()
    const [a, b] = await Promise.all([start(id), start(id)])
    expect(a.body.interview.id).toBe(b.body.interview.id)
  })

  it('grades answers, counts skipped ones as zero and updates the score', async () => {
    const id = await create()
    const { interview } = (await start(id)).body
    const response = await submit(id, interview.id, [{ questionId: 'q1', answer: 'A real answer.' }, { questionId: 'q2', answer: '   ' }])

    expect(response.status).toBe(200)
    // One of four technical questions answered (10/10), one of five overall (8/10)
    expect(response.body.interview.scores).toEqual({ technical: 25, communication: 16 })
    // The marking guide becomes study material once the round is over
    expect(response.body.interview.questions[0].covers.join()).toContain('SECRET')
    expect(response.body.result.dimensions).toMatchObject({ technical: 39, communication: 16 })

    const detail = await request(app).get(`/assessments/${id}`).set(auth())
    expect(detail.body.result).toEqual(response.body.result)
    expect(detail.body.interviewHistory).toHaveLength(1)
    const list = await request(app).get('/assessments').set(auth())
    expect(list.body.assessments[0].interviewed).toBe(true)
  })

  it('refuses a second submission of the same round', async () => {
    const id = await create()
    const { interview } = (await start(id)).body
    const answers = [{ questionId: 'q1', answer: 'A real answer.' }]
    const both = await Promise.all([submit(id, interview.id, answers), submit(id, interview.id, answers)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    const detail = await request(app).get(`/assessments/${id}`).set(auth())
    expect(detail.body.interviewHistory).toHaveLength(1)
  })

  it('starts a fresh round afterwards and tells the model what was already asked', async () => {
    const id = await create()
    const first = (await start(id)).body.interview
    await submit(id, first.id, [{ questionId: 'q1', answer: 'A real answer.' }])
    const second = await start(id)
    expect(second.body.interview.id).not.toBe(first.id)
    expect(groqCreate.mock.calls.at(-1)![0].messages[1].content).toContain('- Question 1?')
  })

  it('grades a second try without changing the score', async () => {
    const id = await create()
    const { interview } = (await start(id)).body
    const retry = (body: object) => request(app).post(`/assessments/${id}/interview/retry`).set(auth()).send({ roundId: interview.id, questionId: 'q2', answer: 'Better.', ...body })

    expect((await retry({})).status).toBe(404) // still open
    const { result } = (await submit(id, interview.id, [{ questionId: 'q1', answer: 'A real answer.' }])).body
    const response = await retry({})
    expect(response.status).toBe(200)
    expect(response.body.retry).toMatchObject({ answer: 'Better.', feedback: { questionId: 'q2', substance: 10 } })

    const detail = (await request(app).get(`/assessments/${id}`).set(auth())).body
    expect(detail.interview.retries.q2.answer).toBe('Better.')
    expect(detail.result).toEqual(result)
    expect((await retry({ answer: ' ' })).status).toBe(400)
    expect((await retry({ questionId: 'q2.x' })).status).toBe(400)
    expect((await retry({ questionId: 'q9' })).status).toBe(404)
    expect((await retry({ roundId: 'other' })).status).toBe(404)
  })

  it('rewrites resume lines once, for the owner only', async () => {
    const id = await create()
    fixesReply.fixes[0].original = validPayload.resumeText.slice(0, 60)
    const ask = () => request(app).post(`/assessments/${id}/resume-fixes`).set(auth())
    const first = await ask()
    expect(first.body.resumeFixes).toHaveLength(1)
    const calls = groqCreate.mock.calls.length
    expect((await ask()).body).toEqual(first.body)
    expect(groqCreate.mock.calls.length).toBe(calls)
    expect((await request(app).post(`/assessments/${id}/resume-fixes`)).status).toBe(401)

    await request(app).patch(`/assessments/${id}/share`).set(auth())
    const shared = await request(app).get(`/assessments/${id}/public`)
    expect(JSON.stringify(shared.body)).not.toContain('Built [what]')
  })

  it('rejects a blank interview without calling the model', async () => {
    const id = await create()
    const { interview } = (await start(id)).body
    const calls = groqCreate.mock.calls.length
    expect((await submit(id, interview.id, [{ questionId: 'q1', answer: ' ' }])).status).toBe(400)
    expect(groqCreate.mock.calls.length).toBe(calls)
  })

  it('is closed to other users and to anonymous requests', async () => {
    const id = await create()
    const { interview } = (await start(id)).body
    const eve = await UserModel.create({ name: 'Eve', email: 'eve-int@example.com', passwordHash: 'hash' })
    const eveAuth = { Authorization: `Bearer ${signToken(String(eve._id), eve.tokenVersion)}` }
    const body = { roundId: interview.id, answers: [{ questionId: 'q1', answer: 'x' }] }
    expect((await request(app).post(`/assessments/${id}/interview`).set(eveAuth)).status).toBe(404)
    expect((await request(app).post(`/assessments/${id}/interview/answers`).set(eveAuth).send(body)).status).toBe(404)
    expect((await request(app).post(`/assessments/${id}/interview`)).status).toBe(401)
    expect((await request(app).post('/assessments/bad-id/interview')).status).toBe(401)
  })

  it('works on an assessment stored before this version', async () => {
    const id = await create()
    await mongoose.models.Assessment.updateOne({ _id: id }, {
      $unset: { profileTechnical: 1, askedQuestions: 1, interviewHistory: 1, githubSummary: 1, jobDescription: 1 },
      $set: { result: {
        overall_score: 60, level: 'Intermediate', dimensions: { technical: 60, resume: 60, communication: 60, portfolio: 60 },
        strengths: ['Old'], improvements: [], action_plan: [], summary: 'Old.', hireability: 'Old.',
      } },
    })
    const { interview } = (await start(id)).body
    const response = await submit(id, interview.id, [{ questionId: 'q1', answer: 'A real answer.' }])
    expect(response.status).toBe(200)
    expect(response.body.result.dimensions.technical).toBe(39)
  })
})

describe('PATCH /assessments/:id/tasks', () => {
  it('remembers ticked tasks for the owner only', async () => {
    const id = (await request(app).post('/assessments').set('Authorization', `Bearer ${token}`).send(validPayload)).body.id
    const patch = (body: object, t = token) => request(app).patch(`/assessments/${id}/tasks`).set('Authorization', `Bearer ${t}`).send(body)

    expect((await patch({ completedTasks: ['0-0', '0-0', '1-2'] })).body.completedTasks).toEqual(['0-0', '1-2'])
    const detail = await request(app).get(`/assessments/${id}`).set('Authorization', `Bearer ${token}`)
    expect(detail.body.completedTasks).toEqual(['0-0', '1-2'])
    expect((await patch({ completedTasks: ['<script>'] })).status).toBe(400)

    const eve = await UserModel.create({ name: 'Eve', email: 'eve-task@example.com', passwordHash: 'hash' })
    expect((await patch({ completedTasks: [] }, signToken(String(eve._id), eve.tokenVersion))).status).toBe(404)
  })
})
