import { Router, type Request, type Response } from 'express'
import { isValidObjectId } from 'mongoose'
import type { AnalysisResult } from '@ai-careerforge/shared'
import { requireAuth } from '../auth/requireAuth'
import { AssessmentModel } from '../models/Assessment'
import { fetchGitHubData } from '../services/github'
import { fetchPortfolioData } from '../services/portfolio'
import { AiBusyError, createGroqClient } from '../services/groq'
import { analyzeProfile, toPublicResult } from '../services/analysis'
import { applyInterview } from '../services/scoring'
import { createRound, generateQuestions, gradeRound, scoreRound, toClientRound, type StoredRound } from '../services/interview'
import { suggestResumeFixes } from '../services/resumeFixes'
import { assessmentInputSchema, completedTasksSchema, describeFieldErrors, interviewAnswersSchema, interviewRetrySchema } from '../validation'
import { assessmentLimiter, interviewLimiter } from '../rateLimiters'

export const assessmentsRouter = Router()

// The detail is logged server-side only: an upstream error can contain
// internal information that should not reach an API client.
function sendAiError(res: Response, error: unknown, message: string) {
  console.error(message, error)
  if (error instanceof AiBusyError) {
    res.status(503).json({ error: 'The AI service is busy right now. Please try again in a minute.' })
    return
  }
  res.status(500).json({ error: message })
}

// A malformed id gets the same 404 as a missing or foreign one, so responses
// never reveal which ids exist.
assessmentsRouter.param('id', (req, res, next, id) => {
  if (!isValidObjectId(id)) {
    // The public route is the only one reachable without an account.
    const isPublicView = req.path.endsWith('/public')
    if (isPublicView) res.status(404).json({ error: 'This shared result is unavailable.' })
    else requireAuth(req, res, () => { res.status(404).json({ error: 'Assessment not found.' }) })
    return
  }
  next()
})

assessmentsRouter.post('/assessments', requireAuth, assessmentLimiter, async (req: Request, res: Response) => {
  try {
    const parsedInput = assessmentInputSchema.safeParse(req.body)
    if (!parsedInput.success) {
      res.status(400).json({ error: describeFieldErrors(parsedInput.error) })
      return
    }
    const data = parsedInput.data

    const [github, portfolio] = await Promise.all([
      data.githubUrl ? fetchGitHubData(data.githubUrl) : null,
      data.portfolioUrl ? fetchPortfolioData(data.portfolioUrl) : null,
    ])

    const { result, meta } = await analyzeProfile(createGroqClient(), data, { github, portfolio })

    const assessment = await AssessmentModel.create({
      userId: res.locals.userId,
      targetRole: data.targetRole,
      experienceLevel: data.experienceLevel,
      targetCompanies: data.targetCompanies,
      jobDescription: data.jobDescription,
      resumeText: data.resumeText,
      githubSummary: github ?? '',
      profileTechnical: result.dimensions.technical,
      skills: data.skills,
      githubUrl: data.githubUrl || '',
      linkedinUrl: data.linkedinUrl || '',
      portfolioUrl: data.portfolioUrl || '',
      communicationRating: data.communicationRating,
      hasProjects: data.hasProjects,
      result,
      meta,
    })

    res.status(201).json({ id: String(assessment._id), result })
  } catch (error: unknown) {
    sendAiError(res, error, 'Assessment failed. Please try again.')
  }
})

assessmentsRouter.get('/assessments', requireAuth, async (_req: Request, res: Response) => {
  const assessments = await AssessmentModel.find({ userId: res.locals.userId })
    .sort({ createdAt: -1 })
    .select('targetRole experienceLevel createdAt result.overall_score result.level interviewHistory')
    .lean()

  res.status(200).json({
    assessments: assessments.map((a) => ({
      id: String(a._id),
      targetRole: a.targetRole,
      experienceLevel: a.experienceLevel,
      createdAt: a.createdAt,
      overallScore: (a.result as { overall_score?: number })?.overall_score,
      level: (a.result as { level?: string })?.level,
      interviewed: (a.interviewHistory ?? []).length > 0,
    })),
  })
})

assessmentsRouter.get('/assessments/:id', requireAuth, async (req: Request, res: Response) => {
  const assessment = await AssessmentModel.findOne({ _id: req.params.id, userId: res.locals.userId }).lean()

  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' })
    return
  }

  res.status(200).json({
    id: String(assessment._id),
    targetRole: assessment.targetRole,
    experienceLevel: assessment.experienceLevel,
    targetCompanies: assessment.targetCompanies ?? '',
    jobDescription: assessment.jobDescription ?? '',
    resumeText: assessment.resumeText,
    skills: assessment.skills,
    githubUrl: assessment.githubUrl,
    linkedinUrl: assessment.linkedinUrl,
    portfolioUrl: assessment.portfolioUrl,
    communicationRating: assessment.communicationRating,
    hasProjects: assessment.hasProjects,
    result: assessment.result,
    interview: assessment.interview ? toClientRound(assessment.interview as StoredRound) : null,
    interviewHistory: assessment.interviewHistory ?? [],
    resumeFixes: assessment.resumeFixes ?? [],
    completedTasks: assessment.completedTasks ?? [],
    isPublic: assessment.isPublic,
    createdAt: assessment.createdAt,
  })
})

// Marks an assessment shareable. Idempotent, owner-only — this is the only
// way isPublic ever becomes true, so a link can only start circulating if
// the owner explicitly asked to share it.
assessmentsRouter.patch('/assessments/:id/share', requireAuth, async (req: Request, res: Response) => {
  const assessment = await AssessmentModel.findOneAndUpdate(
    { _id: req.params.id, userId: res.locals.userId },
    { isPublic: true },
    { returnDocument: 'after' }
  ).lean()

  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' })
    return
  }

  res.status(200).json({ id: String(assessment._id), isPublic: true })
})

// Deliberately no requireAuth — this is the whole point. Returns only the
// AI's analysis, never the resume text, skills, contact URLs, or which
// account it belongs to, regardless of who's asking.
assessmentsRouter.get('/assessments/:id/public', async (req: Request, res: Response) => {
  const assessment = await AssessmentModel.findOne({ _id: req.params.id, isPublic: true })
    .select('result createdAt')
    .lean()

  if (!assessment) {
    res.status(404).json({ error: 'This shared result is unavailable.' })
    return
  }

  res.status(200).json({ result: toPublicResult(assessment.result as AnalysisResult), createdAt: assessment.createdAt })
})

// Revokes a share link. Without this, sharing was a one-way door: once an
// owner shared an assessment there was no way to take the link back.
assessmentsRouter.delete('/assessments/:id/share', requireAuth, async (req: Request, res: Response) => {
  const assessment = await AssessmentModel.findOneAndUpdate(
    { _id: req.params.id, userId: res.locals.userId },
    { isPublic: false },
    { returnDocument: 'after' }
  ).lean()

  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' })
    return
  }

  res.status(200).json({ id: String(assessment._id), isPublic: false })
})

// Permanently deletes one assessment, including the resume text stored with
// it. Owner-only; a non-owner gets the same 404 as a nonexistent id.
assessmentsRouter.delete('/assessments/:id', requireAuth, async (req: Request, res: Response) => {
  const deleted = await AssessmentModel.findOneAndDelete({ _id: req.params.id, userId: res.locals.userId }).lean()

  if (!deleted) {
    res.status(404).json({ error: 'Assessment not found.' })
    return
  }

  res.status(200).json({ deleted: true })
})

// Remembers which action plan items the owner has ticked off.
assessmentsRouter.patch('/assessments/:id/tasks', requireAuth, async (req: Request, res: Response) => {
  const parsed = completedTasksSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: describeFieldErrors(parsed.error) })
    return
  }
  const completedTasks = [...new Set(parsed.data.completedTasks)]
  const { matchedCount } = await AssessmentModel.updateOne({ _id: req.params.id, userId: res.locals.userId }, { completedTasks })
  if (matchedCount === 0) {
    res.status(404).json({ error: 'Assessment not found.' })
    return
  }
  res.status(200).json({ completedTasks })
})

// Starts a practice interview. An unfinished round is returned as is, so a
// page refresh does not cost another model call or change the questions.
assessmentsRouter.post('/assessments/:id/interview', requireAuth, interviewLimiter, async (req: Request, res: Response) => {
  try {
    const owned = { _id: req.params.id, userId: res.locals.userId }
    const assessment = await AssessmentModel.findOne(owned).lean()
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found.' })
      return
    }

    const current = assessment.interview as StoredRound | undefined
    if (current?.status === 'open') {
      res.status(200).json({ interview: toClientRound(current) })
      return
    }

    const questions = await generateQuestions(createGroqClient(), {
      targetRole: assessment.targetRole,
      experienceLevel: assessment.experienceLevel,
      resumeText: assessment.resumeText,
      github: assessment.githubSummary,
      jobDescription: assessment.jobDescription ?? '',
      result: assessment.result as AnalysisResult,
      alreadyAsked: assessment.askedQuestions ?? [],
    })
    const round = createRound(questions)

    // Two tabs can get here together. Only the first one's round is kept, and
    // the other is handed that same round.
    const saved = await AssessmentModel.findOneAndUpdate(
      { ...owned, 'interview.status': { $ne: 'open' } },
      { $set: { interview: round }, $push: { askedQuestions: { $each: questions.map((q) => q.question) } } },
      { returnDocument: 'after' }
    ).lean() ?? await AssessmentModel.findOne(owned).lean()
    if (!saved?.interview) {
      res.status(404).json({ error: 'Assessment not found.' })
      return
    }
    res.status(201).json({ interview: toClientRound(saved.interview as StoredRound) })
  } catch (error: unknown) {
    sendAiError(res, error, 'Could not prepare your interview. Please try again.')
  }
})

// Grades a whole round in one model call and folds it into the score.
assessmentsRouter.post('/assessments/:id/interview/answers', requireAuth, interviewLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = interviewAnswersSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: describeFieldErrors(parsed.error) })
      return
    }
    const { roundId, answers } = parsed.data

    const assessment = await AssessmentModel.findOne({ _id: req.params.id, userId: res.locals.userId }).lean()
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found.' })
      return
    }
    const round = assessment.interview as StoredRound | undefined
    if (!round || round.id !== roundId || round.status !== 'open') {
      res.status(409).json({ error: 'This interview was already submitted or replaced. Please reload the page.' })
      return
    }

    const byQuestion = new Map(answers.map((a) => [a.questionId, a.answer]))
    if (!round.questions.some((q) => byQuestion.get(q.id))) {
      res.status(400).json({ error: 'Answer at least one question before submitting.' })
      return
    }

    const feedback = await gradeRound(createGroqClient(), assessment, round.questions, byQuestion)
    const scores = scoreRound(round.questions, feedback)
    const previous = assessment.result as AnalysisResult
    // Assessments from before this feature have no stored starting point.
    const profileTechnical = assessment.profileTechnical ?? previous.dimensions.technical
    const result = applyInterview(previous, profileTechnical, scores)
    const completed: StoredRound = {
      ...round,
      status: 'completed',
      answers: round.questions.map((q) => ({ questionId: q.id, answer: byQuestion.get(q.id) ?? '' })),
      feedback,
      scores,
      completedAt: new Date().toISOString(),
    }

    const saved = await AssessmentModel.findOneAndUpdate(
      { _id: assessment._id, 'interview.id': roundId, 'interview.status': 'open' },
      {
        $set: { interview: completed, result, profileTechnical },
        $push: { interviewHistory: { completedAt: completed.completedAt, ...scores } },
      }
    ).lean()
    if (!saved) {
      res.status(409).json({ error: 'This interview was already submitted. Please reload the page.' })
      return
    }

    res.status(200).json({ interview: toClientRound(completed), result })
  } catch (error: unknown) {
    sendAiError(res, error, 'Could not grade your interview. Your answers are safe, please try again.')
  }
})

// A second try at one question after reading the feedback. Kept separate from
// the score, which should reflect the first, unprompted answer.
assessmentsRouter.post('/assessments/:id/interview/retry', requireAuth, interviewLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = interviewRetrySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: describeFieldErrors(parsed.error) })
      return
    }
    const { roundId, questionId, answer } = parsed.data
    const assessment = await AssessmentModel.findOne({ _id: req.params.id, userId: res.locals.userId }).lean()
    const round = assessment?.interview as StoredRound | undefined
    const question = round?.id === roundId && round.status === 'completed'
      ? round.questions.find((q) => q.id === questionId)
      : undefined
    if (!assessment || !question) {
      res.status(404).json({ error: 'This question is no longer available. Please reload the page.' })
      return
    }

    const [feedback] = await gradeRound(createGroqClient(), assessment, [question], new Map([[questionId, answer]]))
    const retry = { answer, feedback }
    await AssessmentModel.updateOne(
      { _id: assessment._id, 'interview.id': roundId },
      { $set: { [`interview.retries.${questionId}`]: retry } }
    )
    res.status(200).json({ retry })
  } catch (error: unknown) {
    sendAiError(res, error, 'Could not grade this answer. Please try again.')
  }
})

// Rewrites of the weakest resume lines. Made once and kept.
assessmentsRouter.post('/assessments/:id/resume-fixes', requireAuth, interviewLimiter, async (req: Request, res: Response) => {
  try {
    const assessment = await AssessmentModel.findOne({ _id: req.params.id, userId: res.locals.userId }).lean()
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found.' })
      return
    }
    if (assessment.resumeFixes?.length) {
      res.status(200).json({ resumeFixes: assessment.resumeFixes })
      return
    }
    const resumeFixes = await suggestResumeFixes(createGroqClient(), { ...assessment, jobDescription: assessment.jobDescription ?? '' })
    await AssessmentModel.updateOne({ _id: assessment._id }, { resumeFixes })
    res.status(200).json({ resumeFixes })
  } catch (error: unknown) {
    sendAiError(res, error, 'Could not review your resume lines. Please try again.')
  }
})
