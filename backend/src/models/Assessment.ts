import { Schema, model, type InferSchemaType } from 'mongoose'

const assessmentSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetRole: { type: String, required: true },
  experienceLevel: { type: String, required: true },
  targetCompanies: { type: String, default: '' },
  jobDescription: { type: String, default: '' },
  resumeText: { type: String, required: true },
  // Kept so the practice interview can ask about real projects without
  // fetching the profile again.
  githubSummary: { type: String, default: '' },
  skills: {
    dsa: { type: Number, required: true },
    systemDesign: { type: Number, required: true },
    projects: { type: Number, required: true },
    coding: { type: Number, required: true },
    csFundamentals: { type: Number, required: true },
  },
  githubUrl: { type: String, default: '' },
  linkedinUrl: { type: String, default: '' },
  portfolioUrl: { type: String, default: '' },
  communicationRating: { type: Number, required: true },
  hasProjects: { type: Boolean, required: true },
  result: { type: Schema.Types.Mixed, required: true },
  // Which model and prompt version produced `result`, how many attempts it
  // took, and how long the call ran. Lets output quality and latency be
  // compared across prompt versions instead of guessed at.
  meta: {
    model: { type: String },
    promptVersion: { type: String },
    attempts: { type: Number },
    latencyMs: { type: Number },
  },
  // The technical score before any interview. See applyInterview.
  profileTechnical: { type: Number },
  // Current practice round (StoredRound), plus what earlier rounds covered.
  interview: { type: Schema.Types.Mixed },
  askedQuestions: { type: [String], default: [] },
  interviewHistory: {
    type: [{ _id: false, completedAt: String, technical: Number, communication: Number }],
    default: [],
  },
  resumeFixes: { type: [{ _id: false, original: String, problem: String, rewrite: String }], default: [] },
  completedTasks: { type: [String], default: [] },
  isPublic: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
})

export type Assessment = InferSchemaType<typeof assessmentSchema>
export const AssessmentModel = model('Assessment', assessmentSchema)
