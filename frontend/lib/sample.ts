import type { AnalysisResult, InterviewFeedback, InterviewQuestion, ResumeFix } from '@ai-careerforge/shared'

// A made-up candidate, so visitors can see a full report before signing up.
// The total follows the real weights in backend/src/services/scoring.ts.
export const sampleResult: AnalysisResult = {
  overall_score: 62,
  level: 'Intermediate',
  dimensions: { technical: 62, resume: 70, communication: 66, portfolio: 48 },
  dimension_notes: {
    technical: 'You explain why you chose Redis for your queue very well. Database design is thin: nothing you show uses joins, indexes or transactions.',
    resume: 'Your project lines have real numbers. Your internship lines describe duties instead of results.',
    portfolio: 'One repository has a clear README and tests. The other four have no description, so a recruiter will skip them.',
  },
  strengths: [],
  evidence: [
    { point: 'You measure your own work, which most fresh graduates do not.', quote: 'Processed 12,000 jobs per hour with retry and backoff', source: 'resume' },
    { point: 'You test what you build.', quote: 'Wrote 45 unit tests', source: 'resume' },
    { point: 'You document decisions, not only setup steps.', quote: 'Why Redis and not RabbitMQ', source: 'github' },
  ],
  improvements: [
    { area: 'Show SQL', suggestion: 'This job asks for PostgreSQL and nothing you show uses it. Rebuild the MessMenu ratings on PostgreSQL, with one indexed report query you can talk about.', priority: 'High' },
    { area: 'Internship results', suggestion: 'Say what your six endpoints made possible, and for how many people.', priority: 'Medium' },
    { area: 'Empty repositories', suggestion: 'Add a three line description to each, or make them private.', priority: 'Low' },
  ],
  action_plan: [
    { timeframe: 'This week', tasks: ['Rewrite your two internship lines', 'Tidy or hide four empty repositories'] },
    { timeframe: 'Next 2 to 3 weeks', tasks: ['Move MessMenu ratings to PostgreSQL', 'Measure one slow query before and after an index'] },
    { timeframe: 'Next 1 to 2 months', tasks: ['Package both projects with Docker', 'Take a fresh practice interview'] },
  ],
  summary: 'You build small backend services carefully and can explain them. The gap is data: this job is built on SQL, and you have not shown any.',
  hireability: 'An interviewer would likely enjoy the queue project, then press you on databases.',
  confidence: { level: 'High', reason: 'Based on the resume, public work, and interview answers.' },
  score_breakdown: [
    { key: 'technical', score: 62, weight: 32 },
    { key: 'resume', score: 70, weight: 16 },
    { key: 'portfolio', score: 48, weight: 16 },
    { key: 'communication', score: 66, weight: 16 },
    { key: 'job_match', score: 65, weight: 20 },
  ],
  skills_check: [
    { skill: 'dsa', self_rating: 8, evidence: 'none', note: 'Nothing you shared shows this. Expect a coding round to test it.' },
    { skill: 'projects', self_rating: 5, evidence: 'strong', note: 'Two working projects with measured results. Say so with more confidence.' },
    { skill: 'systemDesign', self_rating: 6, evidence: 'some', note: 'The queue shows good thinking about failure. Nothing yet about scale.' },
    { skill: 'coding', self_rating: 7, evidence: 'strong', note: 'Tested, readable code in your main repository.' },
    { skill: 'csFundamentals', self_rating: 6, evidence: 'some', note: 'You used atomic operations correctly and explained why.' },
  ],
  job_match: {
    score: 65,
    requirements: [
      { requirement: 'SQL databases such as PostgreSQL', importance: 'must', status: 'missing', quote: null, source: null, advice: 'Add PostgreSQL to a project you already have.' },
      { requirement: 'REST API design', importance: 'must', status: 'met', quote: 'Built 6 REST endpoints in Express', source: 'resume', advice: '' },
      { requirement: 'Node.js or Python', importance: 'must', status: 'met', quote: 'a job queue built in Node.js and Redis', source: 'resume', advice: '' },
      { requirement: 'Unit testing', importance: 'must', status: 'met', quote: 'Wrote 45 unit tests', source: 'resume', advice: '' },
      { requirement: 'Docker', importance: 'nice', status: 'partial', quote: null, source: null, advice: 'It is in your skills list only. Package one project with it.' },
      { requirement: 'Kubernetes', importance: 'nice', status: 'missing', quote: null, source: null, advice: 'Fine to leave for now. Be ready to say what it solves.' },
    ],
  },
}

export const sampleFixes: ResumeFix[] = [
  {
    original: 'Backend intern at a logistics startup. Worked on REST endpoints and bugs.',
    problem: 'Says what you were near, not what you did.',
    rewrite: 'Built 6 REST endpoints in Express for shipment tracking, used by [how many people or teams]',
  },
]

export const sampleInterview: { question: InterviewQuestion; answer: string; feedback: InterviewFeedback } = {
  question: {
    id: 'q1',
    kind: 'project',
    topic: 'QueueCraft design',
    question: 'You chose Redis for your job queue. Why not RabbitMQ or a database table?',
    why: 'It shows whether you chose a tool or followed a tutorial.',
    covers: ['What a queue needs: fast push and pop, and no lost jobs', 'What the alternatives do better', 'What you gave up by choosing Redis'],
  },
  answer: 'Redis is very fast and I wanted to learn how retries work. RabbitMQ does that for you. A worker moves each job to a processing list in one step, so a crash does not lose it.',
  feedback: {
    questionId: 'q1',
    substance: 8,
    clarity: 7,
    specificity: 6,
    went_well: 'You explained how a crash cannot lose a job, which is the heart of the question.',
    to_improve: 'Name the cost. Redis keeps data in memory, so say what happens to queued jobs when the server restarts.',
    stronger_answer: 'I chose Redis because a worker can move a job to a processing list in one step, so a crash does not lose it. RabbitMQ handles retries for you, and I wanted to build that part to understand it. The cost is durability, which I handled by [how you saved the data].',
  },
}
