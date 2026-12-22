export interface AssessmentData {
  // Step 1: Profile
  name: string
  email: string
  targetRole: string
  experienceLevel: 'fresher' | 'intern' | '1-2years' | '3-5years'
  targetCompanies: string
  // The job post the candidate is aiming for. Optional; enables job matching.
  jobDescription: string

  // Step 2: Resume
  resumeText: string

  // Step 3: Technical Skills (1-10)
  skills: {
    dsa: number
    systemDesign: number
    projects: number
    coding: number
    csFundamentals: number
  }

  // Step 4: Portfolio & Communication
  githubUrl: string
  linkedinUrl: string
  portfolioUrl: string
  communicationRating: number // 1-5
  hasProjects: boolean
}

export type EvidenceSource = 'resume' | 'github' | 'portfolio'

export interface Evidence {
  point: string
  // An exact quote that the server confirmed appears in the source text.
  // Null when the model offered no quote, or one that could not be found.
  quote: string | null
  source: EvidenceSource | null
}

export type SkillKey = keyof AssessmentData['skills']

export interface SkillCheck {
  skill: SkillKey
  self_rating: number
  evidence: 'strong' | 'some' | 'none'
  note: string
}

export interface JobRequirement {
  requirement: string
  importance: 'must' | 'nice'
  status: 'met' | 'partial' | 'missing'
  quote: string | null
  source: EvidenceSource | null
  advice: string
}

export type ScoreKey = 'technical' | 'resume' | 'portfolio' | 'communication' | 'job_match'

export interface ScorePart {
  key: ScoreKey
  // Null means "not assessed": it is left out of the total, not counted as 0.
  score: number | null
  // Share of the total in percent, after redistributing unassessed parts.
  weight: number
}

// Fields marked optional do not exist on results stored before prompt v3.
export interface AnalysisResult {
  overall_score: number
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert'
  dimensions: {
    technical: number
    resume: number
    // Null until the practice interview is completed.
    communication: number | null
    // Null when no GitHub profile or portfolio could be read.
    portfolio: number | null
  }
  dimension_notes?: { technical: string; resume: string; portfolio: string }
  strengths: string[]
  evidence?: Evidence[]
  skills_check?: SkillCheck[]
  job_match?: { score: number; requirements: JobRequirement[] }
  score_breakdown?: ScorePart[]
  confidence?: { level: 'Low' | 'Medium' | 'High'; reason: string }
  improvements: Array<{
    area: string
    suggestion: string
    priority: 'High' | 'Medium' | 'Low'
  }>
  action_plan: Array<{
    timeframe: string
    tasks: string[]
  }>
  summary: string
  hireability: string
}

export interface InterviewQuestion {
  id: string
  kind: 'project' | 'technical' | 'gap' | 'behavioral'
  topic: string
  question: string
  why: string
  // What a strong answer covers. Only sent once the round is finished.
  covers?: string[]
}

export interface InterviewFeedback {
  questionId: string
  // 0 to 10 each
  substance: number
  clarity: number
  specificity: number
  went_well: string
  to_improve: string
  stronger_answer: string
}

export interface InterviewRound {
  id: string
  status: 'open' | 'completed'
  questions: InterviewQuestion[]
  answers?: Array<{ questionId: string; answer: string }>
  feedback?: InterviewFeedback[]
  scores?: { technical: number; communication: number }
  completedAt?: string
  // Latest second attempt per question. Practice only: never changes the score.
  retries?: Record<string, { answer: string; feedback: InterviewFeedback }>
}

// A weak line from the resume and a stronger way to write it.
export interface ResumeFix {
  original: string
  problem: string
  rewrite: string
}
