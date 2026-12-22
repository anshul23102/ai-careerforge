'use client'

import { useState, useEffect, useRef, type ChangeEvent, type DragEvent, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Boxes, Brain, Briefcase, CheckCircle, ChevronLeft, ChevronRight, ClipboardList,
  Code2, Cpu, FileText, GitBranch, Globe, Loader2, Network, Rocket,
} from 'lucide-react'
import { MAX_FILE_SIZE_BYTES, SUPPORTED_EXTENSIONS } from '@ai-careerforge/parsers/constants'
import { useAuth } from '../contexts/AuthContext'
import { parseResume, createAssessment, getAssessment, BackendError, type AssessmentSubmission } from '../lib/backend'
import Dots from './Dots'

const ROLES = [
  'Software Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'AI Engineer',
  'ML Engineer',
  'Data Scientist',
  'Data Analyst',
  'DevOps Engineer',
  'Product Manager',
]
const OTHER = 'Other'

const EXPERIENCE_LEVELS = [
  { value: 'fresher', label: 'Fresher', subtitle: 'No experience yet' },
  { value: 'intern', label: 'Intern/Student', subtitle: 'Currently studying or interning' },
  { value: '1-2years', label: '1 to 2 Years', subtitle: 'Junior engineer' },
  { value: '3-5years', label: '3 to 5 Years', subtitle: 'Mid-level engineer' },
] as const

const SKILLS = [
  { key: 'dsa', label: 'Data Structures & Algorithms', icon: Boxes },
  { key: 'systemDesign', label: 'System Design', icon: Network },
  { key: 'projects', label: 'Projects & Practical Experience', icon: Rocket },
  { key: 'coding', label: 'Coding Proficiency', icon: Code2 },
  { key: 'csFundamentals', label: 'CS Fundamentals', icon: Cpu },
] as const

const STEPS = ['Your goal', 'Your evidence', 'Your view']
const MAX_RESUME = 30000
const MAX_JOB = 15000

function skillTone(v: number): { label: string; color: string } {
  if (v <= 3) return { label: 'Beginner', color: '#f97316' }
  if (v <= 6) return { label: 'Intermediate', color: '#eab308' }
  if (v <= 9) return { label: 'Advanced', color: '#6eb4ff' }
  return { label: 'Expert', color: '#34d399' }
}

const emptyForm: AssessmentSubmission = {
  targetRole: '',
  experienceLevel: 'fresher',
  targetCompanies: '',
  jobDescription: '',
  resumeText: '',
  skills: { dsa: 5, systemDesign: 5, projects: 5, coding: 5, csFundamentals: 5 },
  githubUrl: '',
  portfolioUrl: '',
}

const stepVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
}

// A refresh should not cost someone their work. The draft is kept for this tab
// only, and per account, so the next person to log in here never sees it.
const draftKey = (userId: string) => `ai-careerforge.draft.${userId}`

function readDraft(userId: string): AssessmentSubmission | null {
  try {
    const saved = sessionStorage.getItem(draftKey(userId))
    return saved ? { ...emptyForm, ...JSON.parse(saved) } : null
  } catch {
    return null
  }
}

function writeDraft(userId: string, draft: AssessmentSubmission | null) {
  try {
    if (draft) sessionStorage.setItem(draftKey(userId), JSON.stringify(draft))
    else sessionStorage.removeItem(draftKey(userId))
  } catch {
    // Storage can be full or blocked. The form still works without it.
  }
}

export default function AssessmentForm() {
  const router = useRouter()
  const { user, token, isLoading } = useAuth()
  const from = useSearchParams().get('from')
  const [earlier, setEarlier] = useState<AssessmentSubmission | null>(null)
  const [earlierFailed, setEarlierFailed] = useState(false)

  useEffect(() => {
    if (!isLoading && !token) router.push('/login')
  }, [isLoading, token, router])

  // Reassessing: start from what was submitted last time.
  useEffect(() => {
    if (!token || !from) return
    getAssessment(token, from)
      .then((a) => setEarlier({
        targetRole: a.targetRole,
        experienceLevel: a.experienceLevel,
        targetCompanies: a.targetCompanies,
        jobDescription: a.jobDescription,
        resumeText: a.resumeText,
        skills: a.skills,
        githubUrl: a.githubUrl,
        portfolioUrl: a.portfolioUrl,
      }))
      .catch(() => setEarlierFailed(true))
  }, [token, from])

  if (isLoading || !token || !user || (from && !earlier && !earlierFailed)) {
    return <div className="min-h-screen flex items-center justify-center"><Dots /></div>
  }

  return <Steps token={token} userId={user.id} firstName={user.name.split(' ')[0]} earlier={earlier} />
}

function Steps({ token, userId, firstName, earlier }: {
  token: string
  userId: string
  firstName: string
  earlier: AssessmentSubmission | null
}) {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [direction, setDirection] = useState(1)
  const [form, setForm] = useState<AssessmentSubmission>(() => earlier ?? readDraft(userId) ?? emptyForm)
  const [isOtherRole, setIsOtherRole] = useState(() => !!form.targetRole && !ROLES.includes(form.targetRole))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [fileName, setFileName] = useState('')
  const [isPasting, setIsPasting] = useState(false)
  const [isParsing, setIsParsing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isSubmitting) writeDraft(userId, form)
  }, [userId, form, isSubmitting])

  function update<K extends keyof AssessmentSubmission>(key: K, value: AssessmentSubmission[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: '' }))
  }

  async function handleFile(file: File) {
    const fail = (message: string) => setErrors((prev) => ({ ...prev, resumeText: message }))
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!SUPPORTED_EXTENSIONS.includes(ext)) {
      fail(`"${ext}" files are not supported. Use PDF, DOCX, DOC, RTF, TEX, TXT or MD.`)
      return
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      fail('This file is larger than 5MB. Please upload a smaller file.')
      return
    }

    setIsParsing(true)
    fail('')
    try {
      const { text } = await parseResume(token, file)
      update('resumeText', text.slice(0, MAX_RESUME))
      setFileName(file.name)
    } catch (err) {
      fail(err instanceof BackendError ? err.message : 'We could not read that file. Check your connection and try again.')
    } finally {
      setIsParsing(false)
    }
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  function validate(): boolean {
    const found: Record<string, string> = {}
    if (step === 1 && !form.targetRole.trim()) {
      found.targetRole = isOtherRole ? 'Type the role you are aiming for' : 'Please select a role'
    }
    if (step === 2) {
      if (form.resumeText.trim().length < 100) found.resumeText = 'We need at least 100 characters of resume text to assess you'
      const github = form.githubUrl.trim()
      if (github && !/^((https?:\/\/)?(www\.)?github\.com\/|@)?[a-z\d][a-z\d-]*([/?#].*)?$/i.test(github)) {
        found.githubUrl = 'Enter a link like https://github.com/yourusername'
      }
      if (form.portfolioUrl.trim() && !/^(https?:\/\/)?[^\s/]+\.[^\s/]+/i.test(form.portfolioUrl.trim())) {
        found.portfolioUrl = 'Enter a link like https://yourportfolio.dev'
      }
    }
    setErrors(found)
    return Object.keys(found).length === 0
  }

  function go(delta: 1 | -1) {
    if (delta === 1 && !validate()) return
    setDirection(delta)
    setStep((s) => s + delta)
  }

  async function handleSubmit() {
    setIsSubmitting(true)
    setErrors({})
    try {
      const { id } = await createAssessment(token, form)
      writeDraft(userId, null)
      router.push(`/results/${id}`)
    } catch (err) {
      setErrors({ submit: err instanceof BackendError ? err.message : 'We could not reach the server. Your answers are saved, please try again.' })
      setIsSubmitting(false)
    }
  }

  const showResumeText = !!form.resumeText || isPasting

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 pt-24 pb-16 relative">
      <div className="orb orb-blue" style={{ width: 400, height: 400, top: 0, left: 0, opacity: 0.08 }} />
      <div className="orb orb-purple" style={{ width: 350, height: 350, bottom: 0, right: 0, opacity: 0.08 }} />

      <div className="relative z-10 w-full max-w-2xl">
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold mb-3">
            <span className="gradient-text">Interview Readiness</span> Assessment
          </h1>
          <p className="text-white/60">
            {earlier ? 'Your last answers are filled in. Update what has changed.' : 'Show us what you have. We check it, then interview you on it.'}
          </p>
        </div>

        {/* Progress */}
        <ol className="flex gap-3 mb-6">
          {STEPS.map((label, i) => (
            <li key={label} className="flex-1" aria-current={step === i + 1 ? 'step' : undefined}>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: step > i ? '100%' : '0%' }} />
              </div>
              <div className={`mt-2 text-xs sm:text-sm font-medium flex items-center gap-1.5 ${step >= i + 1 ? 'text-white/80' : 'text-white/40'}`}>
                {step > i + 1 && <CheckCircle size={13} className="text-green-400" />}
                {label}
              </div>
            </li>
          ))}
        </ol>

        <div className="glass-strong rounded-3xl p-6 sm:p-8 gradient-border overflow-hidden">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={step}
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
            >
              {step === 1 && (
                <div className="space-y-6">
                  <StepHeading title={`Hey ${firstName}, what are you aiming for?`}>
                    Everything is judged against this goal.
                  </StepHeading>

                  <Field id="role" label="Target role" icon={<Briefcase size={14} />} error={errors.targetRole}>
                    <select
                      id="role"
                      className="input-field"
                      value={isOtherRole ? OTHER : form.targetRole}
                      onChange={(e) => {
                        const other = e.target.value === OTHER
                        setIsOtherRole(other)
                        update('targetRole', other ? '' : e.target.value)
                      }}
                    >
                      <option value="" disabled>Select your target role</option>
                      {[...ROLES, OTHER].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    {isOtherRole && (
                      <input
                        type="text"
                        aria-label="Your target role"
                        className="input-field mt-3"
                        maxLength={100}
                        placeholder="e.g. Security Engineer"
                        value={form.targetRole}
                        onChange={(e) => update('targetRole', e.target.value)}
                      />
                    )}
                  </Field>

                  <fieldset>
                    <legend className="block text-sm font-medium text-white/70 mb-3">Experience level</legend>
                    <div className="grid grid-cols-2 gap-3">
                      {EXPERIENCE_LEVELS.map((el) => {
                        const active = form.experienceLevel === el.value
                        return (
                          <button
                            key={el.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => update('experienceLevel', el.value)}
                            className="text-left p-4 rounded-2xl border transition-colors duration-200"
                            style={{
                              background: active ? 'rgba(165,180,252,0.15)' : 'rgba(255,255,255,0.03)',
                              borderColor: active ? 'rgba(165,180,252,0.5)' : 'rgba(255,255,255,0.08)',
                            }}
                          >
                            <div className="font-semibold text-white text-sm">{el.label}</div>
                            <div className="text-white/50 text-xs mt-0.5">{el.subtitle}</div>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  <Field
                    id="job"
                    label="Job post"
                    icon={<ClipboardList size={14} />}
                    hint="Optional, but worth it: we check you against each requirement."
                  >
                    <textarea
                      id="job"
                      className="input-field resize-y"
                      rows={5}
                      maxLength={MAX_JOB}
                      placeholder="Paste the full job description here"
                      value={form.jobDescription}
                      onChange={(e) => update('jobDescription', e.target.value)}
                    />
                  </Field>

                  <Field id="companies" label="Target companies" hint="Optional">
                    <input
                      id="companies"
                      type="text"
                      className="input-field"
                      maxLength={300}
                      placeholder="e.g. Google, Razorpay, early startups"
                      value={form.targetCompanies}
                      onChange={(e) => update('targetCompanies', e.target.value)}
                    />
                  </Field>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6">
                  <StepHeading title="Your evidence">
                    Scores come from what these show, so more proof means a firmer result.
                  </StepHeading>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="resume" className="text-sm font-medium text-white/70">
                        <FileText size={14} className="inline mr-1.5" />
                        Resume
                      </label>
                      {showResumeText && (
                        <button
                          type="button"
                          onClick={() => fileInput.current?.click()}
                          disabled={isParsing}
                          className="text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors"
                        >
                          {isParsing ? 'Reading...' : 'Upload a different file'}
                        </button>
                      )}
                    </div>
                    <input
                      ref={fileInput}
                      type="file"
                      accept={SUPPORTED_EXTENSIONS.join(',')}
                      onChange={handleInputChange}
                      className="hidden"
                    />

                    {showResumeText ? (
                      <>
                        <textarea
                          id="resume"
                          className="input-field resize-y"
                          rows={10}
                          maxLength={MAX_RESUME}
                          placeholder="Paste your resume text here"
                          value={form.resumeText}
                          onChange={(e) => update('resumeText', e.target.value)}
                          style={{ lineHeight: 1.6 }}
                        />
                        <p className="text-white/50 text-xs mt-2">
                          {fileName ? `Read from ${fileName}. Fix anything that looks off.` : 'Check that this is complete before you continue.'}
                        </p>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
                          onDragLeave={() => setIsDragging(false)}
                          onDrop={handleDrop}
                          onClick={() => fileInput.current?.click()}
                          disabled={isParsing}
                          className="w-full rounded-2xl border-2 border-dashed p-9 text-center transition-colors duration-200"
                          style={{
                            borderColor: isDragging ? 'rgba(165,180,252,0.6)' : 'rgba(255,255,255,0.18)',
                            background: isDragging ? 'rgba(165,180,252,0.08)' : 'rgba(255,255,255,0.02)',
                          }}
                        >
                          {isParsing
                            ? <Loader2 size={28} className="mx-auto mb-3 text-white/50 animate-spin" />
                            : <FileText size={28} className="mx-auto mb-3 text-white/50" />}
                          <span className="block text-white/80 text-sm font-medium">
                            {isParsing ? 'Reading your resume...' : 'Drop your resume here, or click to browse'}
                          </span>
                          <span className="block text-white/50 text-xs mt-2">PDF, DOC, DOCX, RTF, TEX, TXT or MD, up to 5MB</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsPasting(true)}
                          className="mt-3 text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors"
                        >
                          Paste the text instead
                        </button>
                      </>
                    )}
                    <FieldError>{errors.resumeText}</FieldError>
                  </div>

                  <Field
                    id="github"
                    label="GitHub profile"
                    icon={<GitBranch size={14} />}
                    hint="Optional. We read your strongest repositories and their READMEs."
                    error={errors.githubUrl}
                  >
                    <input
                      id="github"
                      type="text"
                      inputMode="url"
                      className="input-field"
                      maxLength={300}
                      placeholder="https://github.com/yourusername"
                      value={form.githubUrl}
                      onChange={(e) => update('githubUrl', e.target.value)}
                    />
                  </Field>

                  <Field
                    id="portfolio"
                    label="Portfolio website"
                    icon={<Globe size={14} />}
                    hint="Optional. We read the page you link to."
                    error={errors.portfolioUrl}
                  >
                    <input
                      id="portfolio"
                      type="text"
                      inputMode="url"
                      className="input-field"
                      maxLength={300}
                      placeholder="https://yourportfolio.dev"
                      value={form.portfolioUrl}
                      onChange={(e) => update('portfolioUrl', e.target.value)}
                    />
                  </Field>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <StepHeading title="How do you rate yourself?">
                    This does not change your score. We compare it with your evidence to show where you oversell or undersell yourself.
                  </StepHeading>

                  <div className="space-y-6">
                    {SKILLS.map(({ key, label, icon: Icon }) => {
                      const value = form.skills[key]
                      const tone = skillTone(value)
                      return (
                        <div key={key}>
                          <div className="flex items-center justify-between gap-3 mb-3">
                            <label htmlFor={key} className="text-sm font-medium text-white/80 flex items-center gap-2">
                              <Icon size={16} className="text-white/50 flex-shrink-0" />
                              {label}
                            </label>
                            <span className="text-sm font-semibold whitespace-nowrap" style={{ color: tone.color }}>
                              {tone.label} <span className="text-base font-bold tabular-nums">{value}</span>
                            </span>
                          </div>
                          <input
                            id={key}
                            type="range"
                            min={1}
                            max={10}
                            value={value}
                            aria-valuetext={`${value} out of 10, ${tone.label}`}
                            onChange={(e) => update('skills', { ...form.skills, [key]: Number(e.target.value) })}
                            className="w-full block"
                            style={{
                              background: `linear-gradient(90deg, ${tone.color} ${((value - 1) / 9) * 100}%, rgba(255,255,255,0.1) 0)`,
                            }}
                          />
                        </div>
                      )
                    })}
                  </div>

                  {errors.submit && (
                    <div role="alert" className="p-4 rounded-xl text-red-300 text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
                      {errors.submit}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between mt-6">
          {step > 1 ? (
            <button type="button" onClick={() => go(-1)} className="btn-ghost flex items-center gap-2" style={{ padding: '0.75rem 1.5rem' }}>
              <ChevronLeft size={18} />
              Back
            </button>
          ) : <span />}

          {step < STEPS.length ? (
            <button type="button" onClick={() => go(1)} disabled={isParsing} className="btn-primary flex items-center gap-2 disabled:opacity-60">
              Continue
              <ChevronRight size={18} />
            </button>
          ) : (
            <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="btn-primary flex items-center gap-2 disabled:opacity-60">
              Assess me
              <Brain size={18} />
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isSubmitting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="status"
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center px-6"
            style={{ background: 'rgba(5,5,15,0.92)', backdropFilter: 'blur(12px)' }}
          >
            <h2 className="text-2xl font-bold text-white mb-6">Checking your evidence</h2>
            <ul className="space-y-3 mb-10 text-white/60 text-sm">
              <li>Reading your resume</li>
              {form.githubUrl.trim() && <li>Reading your strongest GitHub projects</li>}
              {form.portfolioUrl.trim() && <li>Reading your portfolio site</li>}
              {form.jobDescription.trim() && <li>Comparing you with each job requirement</li>}
              <li>Confirming every quote against your own words</li>
            </ul>
            <Dots />
            <p className="text-white/50 text-xs mt-8">Usually under 20 seconds</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function StepHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-white mb-2">{title}</h2>
      <p className="text-white/60 text-sm leading-relaxed">{children}</p>
    </div>
  )
}

function FieldError({ children }: { children?: string }) {
  return children ? <p role="alert" className="text-red-400 text-xs mt-2">{children}</p> : null
}

function Field({ id, label, icon, hint, error, children }: {
  id: string
  label: string
  icon?: ReactNode
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium text-white/70 mb-2">
        {icon}
        {label}
      </label>
      {children}
      {hint && <p className="text-white/50 text-xs mt-2">{hint}</p>}
      <FieldError>{error}</FieldError>
    </div>
  )
}
