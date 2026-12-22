'use client'

import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle, ArrowRight, Brain, Briefcase, Check, CheckCircle, CircleDashed, ClipboardList,
  FileText, ListChecks, MessageSquare, Mic, PenLine, Quote, RotateCcw, Scale, Share2, Target, TrendingUp, X,
} from 'lucide-react'
import Link from 'next/link'
import type { AnalysisResult, Evidence, InterviewFeedback, InterviewQuestion, JobRequirement, ResumeFix, ScoreKey, SkillCheck, SkillKey } from '@ai-careerforge/shared'
import { getLevelColor } from '../lib/levels'
import FeedbackItem from './FeedbackItem'
import ResumeFixes from './ResumeFixes'
import ShareModal from './ShareModal'

interface ResultsDashboardProps {
  result: AnalysisResult
  // Null on a shared page: visitors are looking at somebody else's result.
  candidateName: string | null
  resolveShareUrl?: () => Promise<string>
  // Present only for the owner. Shared pages are read-only.
  owner?: {
    assessmentId: string
    interview: 'none' | 'open' | 'completed'
    completedTasks: string[]
    onTasksChange: (tasks: string[]) => void
    resumeFixes: ResumeFix[]
    onRequestFixes: () => Promise<ResumeFix[]>
  }
  // Present only on the sample report for visitors.
  sample?: {
    fixes: ResumeFix[]
    interview: { question: InterviewQuestion; answer: string; feedback: InterviewFeedback }
  }
}

const PARTS: Record<ScoreKey, { label: string; icon: typeof Brain; color: string; rgb: string; what: string }> = {
  technical: { label: 'Technical', icon: Brain, color: '#6eb4ff', rgb: '110,180,255', what: 'Depth of what you built and explain' },
  resume: { label: 'Resume', icon: FileText, color: '#a5b4fc', rgb: '165,180,252', what: 'Clarity, measurable impact and fit for the role' },
  portfolio: { label: 'Public work', icon: Briefcase, color: '#34d399', rgb: '52,211,153', what: 'Quality of your GitHub and portfolio site' },
  communication: { label: 'Communication', icon: MessageSquare, color: '#c084fc', rgb: '192,132,252', what: 'How clearly and specifically you answer' },
  job_match: { label: 'Job match', icon: ClipboardList, color: '#fbbf24', rgb: '251,191,36', what: 'Requirements you can back up' },
}

const SKILL_LABELS: Record<SkillKey, string> = {
  dsa: 'Data structures and algorithms',
  systemDesign: 'System design',
  projects: 'Projects',
  coding: 'Coding',
  csFundamentals: 'CS fundamentals',
}

const SOURCE_LABELS = { resume: 'your resume', github: 'your GitHub', portfolio: 'your portfolio' }
const PRIORITY_COLORS = { High: '#f87171', Medium: '#fbbf24', Low: '#34d399' }

const STATUS = {
  met: { label: 'Shown', color: '#34d399', icon: Check },
  partial: { label: 'Partly shown', color: '#fbbf24', icon: CircleDashed },
  missing: { label: 'Not shown', color: '#f87171', icon: X },
}

function skillVerdict({ self_rating, evidence }: SkillCheck): { label: string; color: string } {
  if (evidence === 'none') {
    return self_rating >= 6 ? { label: 'Claimed, not shown', color: '#f87171' } : { label: 'Not shown yet', color: '#94a3b8' }
  }
  if (evidence === 'some') {
    return self_rating >= 8 ? { label: 'Rated above your evidence', color: '#fbbf24' } : { label: 'Partly backed up', color: '#6eb4ff' }
  }
  return self_rating <= 5 ? { label: 'You undersell this', color: '#c084fc' } : { label: 'Backed up', color: '#34d399' }
}

export default function ResultsDashboard({ result, candidateName, resolveShareUrl, owner, sample }: ResultsDashboardProps) {
  const [isSharing, setIsSharing] = useState(false)
  const closeShare = useCallback(() => setIsSharing(false), [])
  const { score_breakdown: breakdown, confidence, job_match: jobMatch, skills_check: skills } = result
  const levelColor = getLevelColor(result.level)
  // Results from before evidence was tracked only have plain strengths.
  const strengths: Evidence[] = result.evidence ?? result.strengths.map((point) => ({ point, quote: null, source: null }))
  const fixes = owner?.resumeFixes ?? sample?.fixes
  const sections = [
    { id: 'score', label: 'Score' },
    jobMatch && { id: 'job', label: 'Job match' },
    skills?.length && { id: 'skills', label: 'Skills' },
    { id: 'strengths', label: 'Strengths' },
    { id: 'fix', label: 'What to fix' },
    fixes && { id: 'resume', label: 'Resume lines' },
    sample && { id: 'interview', label: 'Interview' },
    { id: 'plan', label: 'Plan' },
  ].filter((x): x is { id: string; label: string } => !!x)
  const dimensions = ['technical', 'resume', 'portfolio', 'communication'] as const

  return (
    <div className="min-h-screen bg-[#07080f]">
      <nav className="fixed top-0 left-0 right-0 z-50 glass-nav">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-sm font-semibold text-white/80 hover:text-white transition-colors">
            <span className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #a5b4fc, #6eb4ff)' }}>
              <Target size={14} className="text-white" />
            </span>
            AI CareerForge
          </Link>
          {!owner && <Link href="/assess" className="btn-primary btn-small">Assess yourself</Link>}
          {owner && (
            <Link href="/history" className="text-sm font-medium text-white/60 hover:text-white transition-colors">History</Link>
          )}
        </div>
      </nav>

      {/* Score */}
      <section className="relative pt-28 pb-14 px-6 overflow-hidden grid-bg">
        <div className="orb orb-blue" style={{ width: 500, height: 500, top: '-20%', left: '-10%', opacity: 0.12 }} />
        <div className="orb orb-purple" style={{ width: 450, height: 450, bottom: '-20%', right: '-10%', opacity: 0.12 }} />

        <div className="relative z-10 max-w-5xl mx-auto grid md:grid-cols-[auto_1fr] gap-10 md:gap-14 items-center">
          <div className="flex flex-col items-center">
            <Gauge score={result.overall_score} />
            <div
              className="mt-5 inline-flex items-center gap-2 px-5 py-2 rounded-full font-bold"
              style={{ background: `${levelColor}18`, color: levelColor, border: `1px solid ${levelColor}40` }}
            >
              <TrendingUp size={16} />
              {result.level}
            </div>
          </div>

          <div className="text-center md:text-left">
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">
              {sample ? 'A sample report' : candidateName ? <>Where you stand, <span className="gradient-text">{candidateName.split(' ')[0]}</span></> : 'Interview readiness report'}
            </h1>
            {sample && <p className="text-[#a5b4fc] mb-3">Riya is made up, but this is exactly what you get for your own resume and job post.</p>}
            <p className="text-white/70 leading-relaxed mb-3">{result.summary}</p>
            <p className="text-white/70 leading-relaxed">{result.hireability}</p>
            {confidence && (
              <p className="mt-5 text-sm text-white/60">
                <strong className="text-white/90">{confidence.level} confidence.</strong> {confidence.reason}
              </p>
            )}
          </div>
        </div>
      </section>

      <nav aria-label="Report sections" className="sticky top-14 z-40 glass-nav mb-10">
        <ul className="max-w-5xl mx-auto px-4 flex gap-1 overflow-x-auto no-scrollbar">
          {sections.map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} className="block whitespace-nowrap px-3 py-3.5 text-sm font-medium text-white/65 hover:text-white transition-colors">{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="max-w-5xl mx-auto px-6 pb-16 space-y-16">
        {owner && <InterviewBanner assessmentId={owner.assessmentId} status={owner.interview} />}

        <Section id="score" icon={<Scale size={22} className="text-purple-400" />} title="How your score adds up">
          <div className="grid sm:grid-cols-2 gap-4">
            {dimensions.map((key) => {
              const { label, icon: Icon, color, rgb, what } = PARTS[key]
              const score = result.dimensions[key]
              const weight = breakdown?.find((p) => p.key === key)?.weight
              const note = key === 'communication'
                ? score === null
                  ? 'Not tested yet. It is measured from your interview answers, not from a guess.'
                  : breakdown ? 'Measured from how clear and specific your interview answers were.' : ''
                : result.dimension_notes?.[key] ?? ''
              return (
                <div key={key} className="glass rounded-2xl p-6" style={{ borderColor: `rgba(${rgb},0.22)` }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="p-2 rounded-xl" style={{ background: `rgba(${rgb},0.12)` }}><Icon size={18} style={{ color }} /></span>
                      <div>
                        <h3 className="font-semibold text-white">{label}</h3>
                        <p className="text-white/50 text-xs mt-1">{what}</p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-2xl font-bold tabular-nums" style={{ color: score === null ? 'rgba(255,255,255,0.4)' : color }}>
                        {score ?? 'N/A'}
                      </div>
                      {weight !== undefined && (
                        <div className="text-white/50 text-xs mt-1">{score === null ? 'not counted' : `${weight}% of total`}</div>
                      )}
                    </div>
                  </div>
                  <div className="progress-bar mt-4">
                    <div className="h-full rounded-full" style={{ width: `${score ?? 0}%`, background: color }} />
                  </div>
                  {note && <p className="mt-4 text-sm leading-relaxed text-white/70">{note}</p>}
                </div>
              )
            })}
          </div>
          {breakdown && (
            <p className="text-white/50 text-sm mt-4">
              The AI scores each part. The total is plain arithmetic{jobMatch ? `, and your job match counts for ${breakdown.find((p) => p.key === 'job_match')?.weight}%` : ''}. Self-ratings are not included.
            </p>
          )}
        </Section>

        {jobMatch && <JobMatch score={jobMatch.score} requirements={jobMatch.requirements} />}

        {skills && skills.length > 0 && (
          <Section id="skills" icon={<ListChecks size={22} className="text-blue-400" />} title="What you claim vs what you show">
            <ul className="glass rounded-2xl divide-y divide-white/5">
              {skills.map((check) => {
                const verdict = skillVerdict(check)
                return (
                  <li key={check.skill} className="p-5 grid sm:grid-cols-[13rem_1fr] gap-x-6 gap-y-2">
                    <div>
                      <div className="font-semibold text-white">{SKILL_LABELS[check.skill]}</div>
                      <div className="text-white/50 text-sm mt-1">You said {check.self_rating}/10</div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold mb-1" style={{ color: verdict.color }}>{verdict.label}</div>
                      <p className="text-white/70 text-sm leading-relaxed">{check.note}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Section>
        )}

        <Section id="strengths" icon={<CheckCircle size={22} className="text-green-400" />} title={candidateName ? 'Your strengths' : 'Strengths'}>
          <ul className="space-y-3">
            {strengths.map((item) => (
              <li key={item.point} className="glass rounded-2xl p-5" style={{ background: 'rgba(52,211,153,0.05)', borderColor: 'rgba(52,211,153,0.15)' }}>
                <p className="text-white/90 leading-relaxed">{item.point}</p>
                <Proof quote={item.quote} source={item.source} />
              </li>
            ))}
          </ul>
        </Section>

        <Section id="fix" icon={<AlertTriangle size={22} className="text-yellow-400" />} title="What to fix first">
          <ul className="space-y-3">
            {[...result.improvements]
              .sort((a, b) => ['High', 'Medium', 'Low'].indexOf(a.priority) - ['High', 'Medium', 'Low'].indexOf(b.priority))
              .map((imp) => (
                <li key={imp.area + imp.suggestion} className="glass rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h3 className="font-semibold text-white">{imp.area}</h3>
                    <span className="text-sm font-semibold flex-shrink-0" style={{ color: PRIORITY_COLORS[imp.priority] }}>{imp.priority} priority</span>
                  </div>
                  <p className="text-white/70 text-sm leading-relaxed">{imp.suggestion}</p>
                </li>
              ))}
          </ul>
        </Section>

        {fixes && (
          <Section id="resume" icon={<PenLine size={22} className="text-[#a5b4fc]" />} title="Stronger resume lines">
            <ResumeFixes fixes={fixes} onRequest={owner?.onRequestFixes} />
          </Section>
        )}

        {sample && (
          <Section id="interview" icon={<Mic size={22} className="text-purple-400" />} title="One of five graded answers">
            <FeedbackItem number={1} {...sample.interview} />
          </Section>
        )}

        <ActionPlan plan={result.action_plan} done={owner?.completedTasks} onChange={owner?.onTasksChange} />

        <div className="glass-strong rounded-3xl p-8 sm:p-10 gradient-border text-center">
          <h2 className="text-2xl font-bold text-white mb-3">{owner ? 'Made progress?' : 'Now find out where you stand'}</h2>
          <p className="text-white/60 mb-8 max-w-md mx-auto">
            {owner
              ? 'Update your resume or GitHub, then reassess. Your answers are filled in for you, and your history shows the change.'
              : 'Get your own evidence-based score and a practice interview, free.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {!sample && (
              <button type="button" onClick={() => setIsSharing(true)} className="btn-ghost flex items-center justify-center gap-2">
                <Share2 size={18} />
                Share
              </button>
            )}
            <Link href={owner ? `/assess?from=${owner.assessmentId}` : '/assess'} className="btn-primary flex items-center justify-center gap-2">
              {owner ? <><RotateCcw size={18} />Reassess</> : <>Assess yourself<ArrowRight size={18} /></>}
            </Link>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {isSharing && (
          <ShareModal result={result} candidateName={candidateName} resolveShareUrl={resolveShareUrl} onClose={closeShare} />
        )}
      </AnimatePresence>
    </div>
  )
}

function Section({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-32">
      <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2.5">{icon}{title}</h2>
      {children}
    </section>
  )
}

function Gauge({ score }: { score: number }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(0)
  const circumference = 2 * Math.PI * 70

  // Counts from the previous score, so finishing an interview shows the change.
  useEffect(() => {
    const controls = animate(shown, score, { duration: reduced ? 0 : 1.2, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` is only the starting point
  }, [score, reduced])

  return (
    <div className="relative" role="img" aria-label={`Score ${score} out of 100`}>
      <svg width="200" height="200" viewBox="0 0 200 200">
        <defs>
          <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6eb4ff" />
            <stop offset="50%" stopColor="#a5b4fc" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="70" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="12" />
        <circle
          cx="100" cy="100" r="70" fill="none" stroke="url(#scoreGrad)" strokeWidth="12" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="text-6xl font-bold text-white tabular-nums">{shown}</span>
        <span className="text-white/50 text-sm mt-1">out of 100</span>
      </div>
    </div>
  )
}

function InterviewBanner({ assessmentId, status }: { assessmentId: string; status: 'none' | 'open' | 'completed' }) {
  const copy = {
    none: { title: 'Now prove it', body: 'Five questions about your own projects and gaps. Your answers are graded and count towards your score.', cta: 'Start practice interview' },
    open: { title: 'Your interview is waiting', body: 'You started a round and have not submitted it yet.', cta: 'Continue interview' },
    completed: { title: 'Interview complete', body: 'Read the feedback on each answer, or try a fresh set of questions.', cta: 'View feedback' },
  }[status]
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-strong gradient-border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-6 justify-between"
    >
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">{copy.title}</h2>
        <p className="text-white/60 max-w-md leading-relaxed">{copy.body}</p>
      </div>
      <Link href={`/results/${assessmentId}/interview`} className="btn-primary flex items-center justify-center gap-2 flex-shrink-0">
        <Mic size={18} />
        {copy.cta}
      </Link>
    </motion.section>
  )
}

function Proof({ quote, source }: Pick<Evidence, 'quote' | 'source'>) {
  if (!quote || !source) return null
  return (
    <p className="mt-3 flex items-start gap-2 text-sm text-white/60">
      <Quote size={13} className="mt-1 flex-shrink-0 text-white/40" />
      <span><q className="italic">{quote}</q> <span className="text-white/50">from {SOURCE_LABELS[source]}</span></span>
    </p>
  )
}

function JobMatch({ score, requirements }: { score: number; requirements: JobRequirement[] }) {
  const order = { missing: 0, partial: 1, met: 2 }
  const sorted = [...requirements].sort(
    (a, b) => Number(b.importance === 'must') - Number(a.importance === 'must') || order[a.status] - order[b.status]
  )
  return (
    <Section id="job" icon={<ClipboardList size={22} className="text-amber-400" />} title="Match with this job">
      <p className="text-white/70 mb-5">
        You can back up <strong className="text-white">{score}%</strong> of what this job asks for. Must-haves count double.
      </p>
      <RequirementList requirements={sorted} />
    </Section>
  )
}

function ActionPlan({ plan, done = [], onChange }: {
  plan: AnalysisResult['action_plan']
  done?: string[]
  onChange?: (tasks: string[]) => void
}) {
  const total = plan.reduce((sum, phase) => sum + phase.tasks.length, 0)
  return (
    <Section id="plan" icon={<ArrowRight size={22} className="text-blue-400" />} title="Action plan">
      {onChange && <p className="text-white/60 text-sm mb-5">{done.length} of {total} done. Tick things off as you go, we remember.</p>}
      <div className="grid md:grid-cols-3 gap-4">
        {plan.map((phase, i) => (
          <div key={phase.timeframe + i} className="glass rounded-2xl p-5">
            <h3 className="font-semibold text-white mb-4">{phase.timeframe}</h3>
            <ul className="space-y-3">
              {phase.tasks.map((task, j) => {
                const id = `${i}-${j}`
                const isDone = done.includes(id)
                return (
                  <li key={id}>
                    {onChange ? (
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => onChange(isDone ? done.filter((t) => t !== id) : [...done, id])}
                          className="mt-1 w-4 h-4 flex-shrink-0 accent-[#a5b4fc]"
                        />
                        <span className={`text-sm leading-relaxed ${isDone ? 'text-white/45 line-through' : 'text-white/75'}`}>{task}</span>
                      </label>
                    ) : <p className="text-sm leading-relaxed text-white/75">{task}</p>}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  )
}

export function RequirementList({ requirements }: { requirements: JobRequirement[] }) {
  return (
    <ul className="glass rounded-2xl divide-y divide-white/5">
      {requirements.map((item) => {
        const { label, color, icon: Icon } = STATUS[item.status]
        return (
          <li key={item.requirement} className="p-5 flex gap-4">
            <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: `${color}1f`, color }}>
              <Icon size={15} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-semibold text-white">{item.requirement}</h3>
                <span className="text-sm" style={{ color }}>{label}</span>
                <span className="text-xs text-white/50">{item.importance === 'must' ? 'Must have' : 'Nice to have'}</span>
              </div>
              <Proof quote={item.quote} source={item.source} />
              {item.status !== 'met' && item.advice && <p className="text-white/70 text-sm leading-relaxed mt-2">{item.advice}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
