'use client'

import { useState } from 'react'
import { Loader2, RotateCcw } from 'lucide-react'
import type { InterviewFeedback, InterviewQuestion } from '@ai-careerforge/shared'
import AnswerBox from './AnswerBox'

export const KIND_LABELS = { project: 'Your project', technical: 'Technical', gap: 'Closing a gap', behavioral: 'Behavioral' }

interface Attempt {
  answer: string
  feedback: InterviewFeedback
}

export default function FeedbackItem({ question, number, answer, feedback, retry, onRetry }: {
  question: InterviewQuestion
  number: number
  answer?: string
  feedback?: InterviewFeedback
  retry?: Attempt
  // Left out where nothing can be submitted, such as the sample report.
  onRetry?: (answer: string) => Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [isGrading, setIsGrading] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!onRetry || !draft?.trim()) return
    setIsGrading(true)
    setError('')
    try {
      await onRetry(draft)
      setDraft(null)
    } catch (err) {
      setError(err instanceof Error && err.name === 'BackendError' ? err.message : 'We could not reach the server. Please try again.')
    }
    setIsGrading(false)
  }

  return (
    <article className="glass rounded-2xl p-6">
      <p className="text-sm font-medium text-[#a5b4fc] mb-2">{KIND_LABELS[question.kind]}: {question.topic}</p>
      <h3 className="text-lg font-semibold text-white mb-4" style={{ lineHeight: 1.4 }}>{number}. {question.question}</h3>

      {feedback && <Review attempt={{ answer: answer ?? '', feedback }} />}

      <div className="space-y-4 text-sm leading-relaxed text-white/75 mt-4">
        {question.covers && (
          <div>
            <h4 className="font-semibold text-white/95 mb-1">A strong answer covers</h4>
            <ul className="list-disc pl-5 space-y-1">{question.covers.map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
        )}
        <Note title="Why they ask this">{question.why}</Note>
      </div>

      {retry && draft === null && (
        <div className="mt-6 rounded-xl p-5" style={{ background: 'rgba(52,211,153,0.06)' }}>
          <h4 className="font-semibold text-white mb-3">Your second try</h4>
          <Review attempt={retry} before={feedback} />
        </div>
      )}

      {onRetry && draft === null && (
        <button
          type="button"
          onClick={() => setDraft(retry?.answer ?? answer ?? '')}
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#a5b4fc] hover:text-white transition-colors"
        >
          <RotateCcw size={14} />
          {retry ? 'Try once more' : 'Try this one again'}
        </button>
      )}

      {draft !== null && (
        <div className="mt-6">
          <h4 className="font-semibold text-white mb-1">Answer it again</h4>
          <p className="text-sm text-white/60 mb-4">This is practice. It gets graded, but your score stays the same.</p>
          <AnswerBox id={`retry-${question.id}`} label="Your new answer" rows={7} value={draft} onChange={setDraft} disabled={isGrading} />
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
          <div className="flex gap-3 mt-5">
            <button type="button" onClick={submit} disabled={isGrading || !draft.trim()} className="btn-primary btn-small flex items-center gap-2">
              {isGrading ? <><Loader2 size={16} className="animate-spin" />Grading...</> : 'Grade my new answer'}
            </button>
            <button type="button" onClick={() => setDraft(null)} disabled={isGrading} className="btn-ghost btn-small">Cancel</button>
          </div>
        </div>
      )}
    </article>
  )
}

function Review({ attempt: { answer, feedback }, before }: { attempt: Attempt; before?: InterviewFeedback }) {
  return (
    <>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {(['substance', 'clarity', 'specificity'] as const).map((key) => {
          const mark = feedback[key]
          return (
            <div key={key} className="flex gap-1.5">
              <dt className="text-white/60 capitalize">{key}</dt>
              <dd className="font-bold tabular-nums" style={{ color: mark >= 7 ? '#34d399' : mark >= 4 ? '#fbbf24' : '#f87171' }}>
                {mark}/10
                {before && <span className="font-normal text-white/60"> was {before[key]}</span>}
              </dd>
            </div>
          )
        })}
      </dl>
      <div className="space-y-4 text-sm leading-relaxed text-white/75 mt-5">
        {answer && feedback.went_well && <Note title="What worked">{feedback.went_well}</Note>}
        <Note title="What to improve">{feedback.to_improve}</Note>
        {feedback.stronger_answer && <Note title="Your answer, made stronger">{feedback.stronger_answer}</Note>}
        {answer && (
          <details>
            <summary className="cursor-pointer text-white/60 hover:text-white">What you answered</summary>
            <p className="mt-2 whitespace-pre-wrap text-white/60">{answer}</p>
          </details>
        )}
      </div>
    </>
  )
}

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="font-semibold text-white/95 mb-1">{title}</h4>
      <p>{children}</p>
    </div>
  )
}
