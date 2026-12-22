import type { Metadata } from 'next'
import ResultsDashboard from '../../components/ResultsDashboard'
import { sampleFixes, sampleInterview, sampleResult } from '../../lib/sample'

export const metadata: Metadata = {
  title: 'Sample report - AI CareerForge',
  description: 'See a full readiness report, job match and graded interview answer for a made-up candidate.',
}

export default function SamplePage() {
  return <ResultsDashboard result={sampleResult} candidateName={null} sample={{ fixes: sampleFixes, interview: sampleInterview }} />
}
