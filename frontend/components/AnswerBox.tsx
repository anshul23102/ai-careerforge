'use client'

import { Mic, Square } from 'lucide-react'
import { countWords, measureDelivery } from '../lib/delivery'
import { useSpeech } from '../lib/useSpeech'

const MAX_ANSWER = 2000
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Real interviews are spoken, so an answer can be said out loud or typed.
export default function AnswerBox({ id, value, onChange, disabled, rows = 10, label }: {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  rows?: number
  label?: string
}) {
  const speech = useSpeech((text) => onChange(text.slice(0, MAX_ANSWER)))
  const delivery = measureDelivery(speech.spoken, speech.seconds)
  const left = MAX_ANSWER - value.length

  return (
    <div>
      <textarea
        id={id}
        aria-label={label}
        className="input-field resize-y"
        rows={rows}
        maxLength={MAX_ANSWER}
        placeholder="Say what you did, why, and what happened."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        readOnly={speech.isListening}
        style={{ lineHeight: 1.65, ...(speech.isListening && { borderColor: 'rgba(192,132,252,0.6)' }) }}
      />

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/60">
        {speech.isSupported && (
          <button
            type="button"
            onClick={() => (speech.isListening ? speech.stop() : speech.start(value))}
            disabled={disabled}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold transition-colors disabled:opacity-50"
            style={speech.isListening
              ? { background: '#c084fc', color: '#07080f' }
              : { background: 'rgba(192,132,252,0.14)', color: '#d8b4fe' }}
          >
            {speech.isListening ? <Square size={14} fill="currentColor" /> : <Mic size={15} />}
            {speech.isListening ? `Stop, ${clock(speech.seconds)}` : value ? 'Speak to add more' : 'Speak your answer'}
          </button>
        )}
        <span>{countWords(value)} words, aim for 80 to 200</span>
        {left < 200 && <span className="text-amber-300">{left} characters left</span>}
      </div>

      {delivery && (
        <p className="mt-3 text-sm text-white/75" role="status">
          You spoke at {delivery.pace} words a minute, {delivery.paceNote}.{' '}
          {delivery.fillers === 0 ? 'No filler words caught.' : `Filler words caught: ${delivery.fillers}.`}
        </p>
      )}
      {speech.error && <p role="alert" className="mt-3 text-sm text-red-300">{speech.error}</p>}
      {speech.isSupported && (
        <p className="mt-3 text-xs text-white/50">
          Your browser turns speech into text, and may use its maker&apos;s online service to do it. We receive only the text, never audio.
        </p>
      )}
    </div>
  )
}
