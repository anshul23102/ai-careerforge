'use client'

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AssessmentSummary } from '../lib/backend'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function ScoreTrend({ assessments }: { assessments: AssessmentSummary[] }) {
  // Oldest first, reading left to right.
  const points = assessments
    .filter((a) => a.overallScore !== undefined)
    .map((a) => ({ id: a.id, score: a.overallScore, role: a.targetRole, date: day(a.createdAt) }))
    .reverse()
  if (points.length < 2) return null

  return (
    <figure className="glass-strong rounded-2xl p-5 mb-6">
      <figcaption className="text-sm font-medium text-white/70 mb-4">Your score over time</figcaption>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
          <XAxis dataKey="id" tickFormatter={(_, i) => points[i]?.date ?? ''} tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ stroke: 'rgba(255,255,255,0.15)' }}
            contentStyle={{ background: '#12141f', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, fontSize: 13 }}
            labelFormatter={(id) => { const p = points.find((x) => x.id === id); return p ? `${p.date}, ${p.role}` : '' }}
          />
          <Line type="linear" dataKey="score" name="Score" stroke="#a5b4fc" strokeWidth={2} dot={{ r: 4, fill: '#a5b4fc', strokeWidth: 0 }} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  )
}
