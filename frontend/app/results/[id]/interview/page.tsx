'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw } from 'lucide-react'
import type { InterviewRound } from '@ai-careerforge/shared'
import AnswerBox from '../../../../components/AnswerBox'
import FeedbackItem, { KIND_LABELS } from '../../../../components/FeedbackItem'
import Dots from '../../../../components/Dots'
import InteractiveMesh from '../../../../components/InteractiveMesh'
import { useAuth } from '../../../../contexts/AuthContext'
import { BackendError, getAssessment, retryAnswer, startInterview, submitInterview } from '../../../../lib/backend'


const messageOf = (err: unknown) =>
  err instanceof BackendError ? err.message : 'We could not reach the server. Please try again.'

// Answers survive a refresh until the round is submitted.
const answersKey = (roundId: string) => `ai-careerforge.answers.${roundId}`
function readAnswers(roundId: string): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(answersKey(roundId)) ?? '{}')
  } catch {
    return {}
  }
}
function writeAnswers(roundId: string, answers: Record<string, string> | null) {
  try {
    if (answers) sessionStorage.setItem(answersKey(roundId), JSON.stringify(answers))
    else sessionStorage.removeItem(answersKey(roundId))
  } catch {
    // Storage can be blocked. The interview still works without it.
  }
}

export default function InterviewPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { token, isLoading } = useAuth()
  const [round, setRound] = useState<InterviewRound | null>(null)
  const [score, setScore] = useState<{ before: number; after: number } | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'starting' | 'failed'>('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    if (isLoading) return
    if (!token) {
      router.push('/login')
      return
    }
    getAssessment(token, id)
      .then((a) => {
        setRound(a.interview)
        setScore({ before: a.result.overall_score, after: a.result.overall_score })
        setState('ready')
      })
      .catch((err) => {
        setError(messageOf(err))
        setState('failed')
      })
  }, [isLoading, token, id, router])

  async function start() {
    if (!token) return
    setState('starting')
    setError('')
    try {
      setRound((await startInterview(token, id)).interview)
      window.scrollTo(0, 0)
    } catch (err) {
      setError(messageOf(err))
    }
    setState('ready')
  }

  return (
    <main className="min-h-screen bg-[#07080f] relative">
      <InteractiveMesh />
      <div className="relative z-10 max-w-2xl mx-auto px-5 py-10">
        <Link href={`/results/${id}`} className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white transition-colors mb-10">
          <ArrowLeft size={14} />
          Back to results
        </Link>

        {error && (
          <p role="alert" className="mb-6 p-4 rounded-xl text-red-300 text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
            {error}
          </p>
        )}

        {state === 'loading' && <div className="py-24"><Dots /></div>}

        {state === 'starting' && (
          <div className="py-24 text-center">
            <h1 className="text-2xl font-bold text-white mb-3">Preparing your questions</h1>
            <p className="text-white/60 mb-8">Reading your projects and gaps, as an interviewer would.</p>
            <Dots />
          </div>
        )}

        {state === 'ready' && !round && <Intro onStart={start} />}

        {state === 'ready' && round?.status === 'open' && token && (
          <Questions
            key={round.id}
            round={round}
            onSubmit={async (answers) => {
              const graded = await submitInterview(token, id, round.id, answers)
              setScore((s) => ({ before: s?.after ?? graded.result.overall_score, after: graded.result.overall_score }))
              setRound(graded.interview)
              window.scrollTo(0, 0)
            }}
          />
        )}

        {state === 'ready' && round?.status === 'completed' && (
          <Feedback
            key={round.id}
            round={round}
            score={score}
            resultsHref={`/results/${id}`}
            onAgain={start}
            onRetry={async (questionId, answer) => {
              if (!token) return
              const { retry } = await retryAnswer(token, id, { roundId: round.id, questionId, answer })
              setRound((r) => (r ? { ...r, retries: { ...r.retries, [questionId]: retry } } : r))
            }}
          />
        )}
      </div>
    </main>
  )
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div>
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">Practice interview</h1>
      <p className="text-white/70 leading-relaxed mb-8">
        Five questions written for you: two on your own projects, one technical, one on a gap we found, and one behavioral.
        Say your answers out loud or type them. It takes about 15 minutes.
      </p>
      <ul className="glass rounded-2xl p-6 space-y-3 text-white/70 text-sm leading-relaxed mb-8">
        <li><strong className="text-white">What is graded:</strong> whether you are right, how clear you are, and how specific you are.</li>
        <li><strong className="text-white">What it changes:</strong> your technical score, and your communication score for the first time.</li>
        <li><strong className="text-white">Skipping:</strong> allowed, but a skipped question counts as 0.</li>
      </ul>
      <button type="button" onClick={onStart} className="btn-primary flex items-center gap-2">
        Start
        <ArrowRight size={18} />
      </button>
    </div>
  )
}

function Questions({ round, onSubmit }: {
  round: InterviewRound
  onSubmit: (answers: Array<{ questionId: string; answer: string }>) => Promise<void>
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>(() => readAnswers(round.id))
  const [isGrading, setIsGrading] = useState(false)
  const [error, setError] = useState('')
  const question = round.questions[index]
  const answer = answers[question.id] ?? ''
  const isLast = index === round.questions.length - 1
  const skipped = round.questions.filter((q) => !answers[q.id]?.trim()).length

  function update(value: string) {
    const next = { ...answers, [question.id]: value }
    setAnswers(next)
    writeAnswers(round.id, next)
  }

  async function submit() {
    if (skipped > 0 && !window.confirm(`You skipped ${skipped} of ${round.questions.length} questions. Each counts as 0. Submit anyway?`)) return
    setIsGrading(true)
    setError('')
    try {
      await onSubmit(round.questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? '' })))
      writeAnswers(round.id, null)
    } catch (err) {
      setError(messageOf(err))
      setIsGrading(false)
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-8" role="group" aria-label="Questions">
        {round.questions.map((q, i) => (
          <button
            key={q.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Question ${i + 1}${answers[q.id]?.trim() ? ', answered' : ''}`}
            aria-current={i === index ? 'step' : undefined}
            className="w-10 h-10 rounded-full text-sm font-bold flex items-center justify-center transition-colors"
            style={{
              background: i === index ? '#a5b4fc' : answers[q.id]?.trim() ? 'rgba(52,211,153,0.18)' : 'rgba(255,255,255,0.07)',
              color: i === index ? '#07080f' : answers[q.id]?.trim() ? '#34d399' : 'rgba(255,255,255,0.6)',
            }}
          >
            {i !== index && answers[q.id]?.trim() ? <Check size={16} /> : i + 1}
          </button>
        ))}
      </div>

      <p className="text-sm font-medium text-[#a5b4fc] mb-3">{KIND_LABELS[question.kind]}: {question.topic}</p>
      <h1 className="text-2xl font-bold text-white mb-6" style={{ lineHeight: 1.35 }}>
        <label htmlFor="answer">{question.question}</label>
      </h1>

      <AnswerBox key={question.id} id="answer" value={answer} onChange={update} disabled={isGrading} />

      {error && <p role="alert" className="mt-4 text-red-300 text-sm">{error}</p>}

      <div className="flex items-center justify-between mt-8">
        <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0 || isGrading} className="btn-ghost disabled:invisible" style={{ padding: '0.75rem 1.5rem' }}>
          Back
        </button>
        {isLast ? (
          <button type="button" onClick={submit} disabled={isGrading || skipped === round.questions.length} className="btn-primary flex items-center gap-2 disabled:opacity-60">
            {isGrading ? <><Loader2 size={18} className="animate-spin" />Grading...</> : 'Submit interview'}
          </button>
        ) : (
          <button type="button" onClick={() => setIndex(index + 1)} className="btn-primary flex items-center gap-2">
            {answer.trim() ? 'Next' : 'Skip for now'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>
    </div>
  )
}

function Feedback({ round, score, resultsHref, onAgain, onRetry }: {
  round: InterviewRound
  score: { before: number; after: number } | null
  resultsHref: string
  onAgain: () => void
  onRetry: (questionId: string, answer: string) => Promise<void>
}) {
  const change = score ? score.after - score.before : 0
  return (
    <div>
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">Your interview feedback</h1>
      {score && (
        <p className="text-white/70 leading-relaxed mb-8">
          Your readiness score is <strong className="text-white">{score.after}</strong>
          {change !== 0 && <>, {change > 0 ? 'up' : 'down'} {Math.abs(change)} from {score.before}</>}.
          {change < 0 && ' That is useful to learn here rather than in the real one.'}
        </p>
      )}

      {round.scores && (
        <div className="grid grid-cols-2 gap-4 mb-10">
          <Stat label="Technical answers" value={round.scores.technical} color="#6eb4ff" />
          <Stat label="Communication" value={round.scores.communication} color="#c084fc" />
        </div>
      )}

      <ol className="space-y-5">
        {round.questions.map((q, i) => (
          <li key={q.id}>
            <FeedbackItem
              question={q}
              number={i + 1}
              answer={round.answers?.find((a) => a.questionId === q.id)?.answer}
              feedback={round.feedback?.find((f) => f.questionId === q.id)}
              retry={round.retries?.[q.id]}
              onRetry={(answer) => onRetry(q.id, answer)}
            />
          </li>
        ))}
      </ol>

      <div className="flex flex-col sm:flex-row gap-4 mt-10">
        <Link href={resultsHref} className="btn-primary flex items-center justify-center gap-2">
          See updated results
          <ArrowRight size={18} />
        </Link>
        <button type="button" onClick={onAgain} className="btn-ghost flex items-center justify-center gap-2">
          <RotateCcw size={16} />
          New questions
        </button>
      </div>
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="text-3xl font-bold tabular-nums" style={{ color }}>{value}</div>
      <div className="text-white/60 text-sm mt-2">{label}</div>
    </div>
  )
}
