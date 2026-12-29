'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import ResultsDashboard from '../../../components/ResultsDashboard'
import Dots from '../../../components/Dots'
import InteractiveMesh from '../../../components/InteractiveMesh'
import { useAuth } from '../../../contexts/AuthContext'
import { getAssessment, requestResumeFixes, saveCompletedTasks, shareAssessment, unshareAssessment, BackendError, type AssessmentDetail } from '../../../lib/backend'

export default function ResultsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { token, user, isLoading: isAuthLoading } = useAuth()
  const [assessment, setAssessment] = useState<AssessmentDetail | null>(null)
  const [error, setError] = useState<'missing' | 'offline' | null>(null)
  const [loading, setLoading] = useState(true)
  // One save at a time, so quick ticks cannot overwrite each other out of order.
  const lastSave = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    if (isAuthLoading) return
    if (!token) {
      router.push('/login')
      return
    }
    getAssessment(token, params.id)
      .then(setAssessment)
      .catch((err) => setError(err instanceof BackendError && err.status === 404 ? 'missing' : 'offline'))
      .finally(() => setLoading(false))
  }, [isAuthLoading, token, params.id, router])

  if (loading || isAuthLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#07080f]">
        <InteractiveMesh />
        <div className="orb orb-purple" style={{ width: 400, height: 400, top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }} />
        <div className="relative z-10 text-center">
          <h2 className="text-2xl font-bold text-white mb-4">Loading your results...</h2>
          <Dots />
        </div>
      </div>
    )
  }

  if (error || !assessment) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#07080f] px-6">
        <InteractiveMesh />
        <div className="orb orb-purple" style={{ width: 350, height: 350, top: '50%', left: '50%', transform: 'translate(-50%,-50%)', opacity: 0.1 }} />
        <div className="relative z-10 text-center glass-strong rounded-3xl p-12 max-w-md w-full gradient-border">
          <h2 className="text-2xl font-bold text-white mb-3">{error === 'offline' ? 'Could not load this result' : 'No results found'}</h2>
          <p className="text-white/50 mb-8">
            {error === 'offline'
              ? 'The server did not answer. It may be waking up, so give it a moment and reload the page.'
              : 'This assessment may have been deleted, or it belongs to a different account.'}
          </p>
          <Link href="/assess" className="btn-primary inline-flex items-center gap-2">
            Take the Assessment <span>→</span>
          </Link>
        </div>
      </div>
    )
  }

  async function resolveShareUrl(): Promise<string> {
    if (!token) return window.location.href
    await shareAssessment(token, params.id)
    setAssessment((current) => (current ? { ...current, isPublic: true } : current))
    return `${window.location.origin}/share/${params.id}`
  }

  function handleTasksChange(completedTasks: string[]) {
    if (!token || !assessment) return
    const previous = assessment.completedTasks
    const show = (tasks: string[]) => setAssessment((current) => (current ? { ...current, completedTasks: tasks } : current))
    show(completedTasks)
    lastSave.current = lastSave.current
      .then(() => saveCompletedTasks(token, params.id, completedTasks))
      .catch(() => show(previous))
  }

  async function handleStopSharing() {
    if (!token) return
    try {
      await unshareAssessment(token, params.id)
      setAssessment((current) => (current ? { ...current, isPublic: false } : current))
    } catch {
      window.alert('Could not stop sharing. Please try again.')
    }
  }

  return (
    <>
      {assessment.isPublic && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-max max-w-[92vw] rounded-2xl px-5 py-3 flex items-center gap-4 text-sm" style={{ background: '#12141f', border: '1px solid rgba(255,255,255,0.12)' }}>
          <span className="text-white/70">This result has a public link.</span>
          <button type="button" onClick={handleStopSharing} className="font-semibold whitespace-nowrap text-red-400 hover:text-red-300">
            Stop sharing
          </button>
        </div>
      )}
      <ResultsDashboard
        result={assessment.result}
        candidateName={user?.name ?? null}
        resolveShareUrl={resolveShareUrl}
        owner={{
          assessmentId: params.id,
          interview: assessment.interview?.status ?? 'none',
          completedTasks: assessment.completedTasks,
          onTasksChange: handleTasksChange,
          resumeFixes: assessment.resumeFixes ?? [],
          onRequestFixes: async () => {
            if (!token) return []
            const { resumeFixes } = await requestResumeFixes(token, params.id)
            setAssessment((current) => (current ? { ...current, resumeFixes } : current))
            return resumeFixes
          },
        }}
      />
    </>
  )
}
