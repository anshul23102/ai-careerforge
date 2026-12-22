'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import ResultsDashboard from '../../../components/ResultsDashboard'
import Dots from '../../../components/Dots'
import InteractiveMesh from '../../../components/InteractiveMesh'
import { getPublicAssessment, retryWhileWaking, BackendError, type PublicAssessment } from '../../../lib/backend'

// Deliberately no auth guard: this is the public share page. It only ever
// shows what the backend's /assessments/:id/public endpoint returns, which
// is just the AI's analysis, never resume text, skills, or contact URLs.
export default function SharedResultsPage() {
  const params = useParams<{ id: string }>()
  const [assessment, setAssessment] = useState<PublicAssessment | null>(null)
  const [error, setError] = useState<'missing' | 'offline' | null>(null)
  const [loading, setLoading] = useState(true)
  const [isWaking, setIsWaking] = useState(false)

  useEffect(() => {
    retryWhileWaking(() => getPublicAssessment(params.id), () => setIsWaking(true))
      .then(setAssessment)
      .catch((err) => setError(err instanceof BackendError && err.status === 404 ? 'missing' : 'offline'))
      .finally(() => setLoading(false))
  }, [params.id])

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#07080f]">
        <InteractiveMesh />
        <div className="orb orb-purple" style={{ width: 400, height: 400, top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }} />
        <div className="relative z-10 text-center">
          <h2 className="text-2xl font-bold text-white mb-4">Loading shared result...</h2>
          <Dots />
          {isWaking && <p className="text-white/60 text-sm mt-8">Waking up the server. This can take up to a minute.</p>}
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
          <h2 className="text-2xl font-bold text-white mb-3">{error === 'offline' ? 'Could not reach the server' : 'This link isn\u2019t available'}</h2>
          <p className="text-white/50 mb-8">
            {error === 'offline' ? 'Please reload the page in a moment.' : 'The result may not exist, or the owner has stopped sharing it.'}
          </p>
          <Link href="/" className="btn-primary inline-flex items-center gap-2">
            Assess yourself
          </Link>
        </div>
      </div>
    )
  }

  return <ResultsDashboard result={assessment.result} candidateName={null} />
}
