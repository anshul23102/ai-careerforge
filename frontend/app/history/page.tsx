'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Clock, ArrowRight, Brain, Trash2 } from 'lucide-react'
import Dots from '../../components/Dots'
import ScoreTrend from '../../components/ScoreTrend'
import { getLevelColor } from '../../lib/levels'
import { useAuth } from '../../contexts/AuthContext'
import { listAssessments, deleteAssessment, deleteAccount, BackendError, type AssessmentSummary } from '../../lib/backend'

export default function HistoryPage() {
  const router = useRouter()
  const { token, isLoading: isAuthLoading, logout } = useAuth()
  const [assessments, setAssessments] = useState<AssessmentSummary[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [showDeleteAccount, setShowDeleteAccount] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  // Stops the login check below from taking over once the account is gone.
  const isLeaving = useRef(false)

  async function handleDeleteAssessment(id: string) {
    if (!token) return
    if (!window.confirm('Delete this assessment permanently? This also deletes the resume text stored with it, and cannot be undone.')) return
    try {
      await deleteAssessment(token, id)
      setAssessments((current) => (current ? current.filter((a) => a.id !== id) : current))
    } catch {
      window.alert('Could not delete this assessment. Please try again.')
    }
  }

  async function handleDeleteAccount() {
    if (!token) return
    setDeleteError('')
    setIsDeleting(true)
    try {
      await deleteAccount(token, deletePassword)
      isLeaving.current = true
      logout()
      router.push('/')
    } catch (err) {
      setDeleteError(err instanceof BackendError ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsDeleting(false)
    }
  }

  useEffect(() => {
    if (isAuthLoading) return
    if (!token) {
      if (!isLeaving.current) router.push('/login')
      return
    }
    listAssessments(token)
      .then((data) => setAssessments(data.assessments))
      .catch(() => setLoadFailed(true))
  }, [isAuthLoading, token, router])

  return (
    <div className="min-h-screen px-4 py-16 relative">
      <div className="orb orb-blue" style={{ width: 400, height: 400, top: 0, left: 0, opacity: 0.08 }} />
      <div className="orb orb-purple" style={{ width: 350, height: 350, bottom: 0, right: 0, opacity: 0.08 }} />

      <div className="relative z-10 w-full max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold mb-2">
            Your <span className="gradient-text">Assessment History</span>
          </h1>
          <p className="text-white/50">See whether your preparation is working</p>
        </div>

        {loadFailed && (
          <p role="alert" className="glass-strong rounded-2xl p-6 text-center text-white/70">
            We could not load your history. The server may be waking up, so give it a moment and reload the page.
          </p>
        )}

        {assessments === null && !loadFailed && (
          <div className="flex justify-center py-16">
            <Dots />
          </div>
        )}

        {assessments?.length === 0 && (
          <div className="glass-strong rounded-3xl p-12 text-center gradient-border">
            <h2 className="text-xl font-bold text-white mb-2">No assessments yet</h2>
            <p className="text-white/50 mb-8">Take your first assessment to see it show up here.</p>
            <Link href="/assess" className="btn-primary inline-flex items-center gap-2">
              Start Assessment <ArrowRight size={16} />
            </Link>
          </div>
        )}

        {assessments && assessments.length > 0 && (
          <div className="space-y-4">
            <ScoreTrend assessments={assessments} />
            {assessments.map((a, i) => {
              // Newest first, so the previous attempt at this role comes later.
              const previous = assessments.slice(i + 1).find((b) => b.targetRole === a.targetRole)
              const change = previous?.overallScore !== undefined && a.overallScore !== undefined ? a.overallScore - previous.overallScore : null
              const color = getLevelColor(a.level)
              return (
                <div key={a.id} className="flex items-stretch gap-2">
                <Link
                  href={`/results/${a.id}`}
                  className="glass-strong rounded-2xl p-5 flex items-center justify-between gap-4 hover:border-white/20 transition-all duration-300 flex-1"
                  style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg flex-shrink-0"
                      style={{ background: `${color}18`, color, border: `1px solid ${color}33` }}
                    >
                      {a.overallScore ?? '?'}
                    </div>
                    <div>
                      <div className="font-semibold text-white">{a.targetRole}</div>
                      <div className="text-white/55 text-sm flex flex-wrap items-center gap-1.5">
                        <Clock size={12} />
                        {new Date(a.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                        {a.level && <span className="ml-1">&middot; {a.level}</span>}
                        {a.interviewed && <span className="ml-1">&middot; Interviewed</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    {!!change && (
                      <span className="text-sm font-semibold tabular-nums" style={{ color: change > 0 ? '#34d399' : '#f87171' }} title="Change since your last assessment for this role">
                        {change > 0 ? '+' : ''}{change}
                      </span>
                    )}
                    <ArrowRight size={18} className="text-white/40" />
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => handleDeleteAssessment(a.id)}
                  aria-label={`Delete assessment for ${a.targetRole}`}
                  className="glass-strong rounded-2xl px-4 text-white/30 hover:text-red-400 transition-colors"
                  style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <Trash2 size={16} />
                </button>
                </div>
              )
            })}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link href="/assess" className="btn-primary inline-flex items-center gap-2">
            <Brain size={16} />
            New Assessment
          </Link>
        </div>

        <div className="mt-16 text-center">
          {!showDeleteAccount ? (
            <button
              type="button"
              onClick={() => setShowDeleteAccount(true)}
              className="text-sm text-white/30 hover:text-red-400 transition-colors"
            >
              Delete my account and all my data
            </button>
          ) : (
            <div className="glass-strong rounded-2xl p-6 text-left space-y-4" style={{ border: '1px solid rgba(239,68,68,0.25)' }}>
              <p className="text-sm text-white/70">
                This permanently deletes your account, every assessment, and the resume text stored with them. Shared links stop working immediately. Enter your password to confirm.
              </p>
              <input
                type="password"
                className="input-field"
                placeholder="Your password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
              {deleteError && <div className="text-sm text-red-400">{deleteError}</div>}
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={isDeleting || !deletePassword}
                  onClick={handleDeleteAccount}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                  style={{ background: 'rgba(239,68,68,0.8)' }}
                >
                  {isDeleting ? 'Deleting...' : 'Delete everything'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowDeleteAccount(false); setDeletePassword(''); setDeleteError('') }}
                  className="px-4 py-2 rounded-xl text-sm text-white/60 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
