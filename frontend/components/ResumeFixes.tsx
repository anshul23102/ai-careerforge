'use client'

import { useState } from 'react'
import { Check, Copy, Loader2, PenLine } from 'lucide-react'
import type { ResumeFix } from '@ai-careerforge/shared'

export default function ResumeFixes({ fixes, onRequest }: {
  fixes: ResumeFix[]
  onRequest?: () => Promise<ResumeFix[]>
}) {
  const [state, setState] = useState<'idle' | 'working' | 'none' | 'failed'>('idle')
  const [copied, setCopied] = useState<string | null>(null)

  async function request() {
    if (!onRequest) return
    setState('working')
    try {
      setState((await onRequest()).length ? 'idle' : 'none')
    } catch {
      setState('failed')
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      // Clipboard access can be denied. The text is on screen to copy by hand.
    }
  }

  if (fixes.length === 0) {
    return (
      <div>
        <p className="text-white/70 leading-relaxed max-w-xl mb-5">
          We can find the lines that hold your resume back and rewrite them, using only facts you already gave. Missing details are left in brackets for you to fill in.
        </p>
        <button type="button" onClick={request} disabled={state === 'working'} className="btn-ghost btn-small flex items-center gap-2">
          {state === 'working' ? <Loader2 size={16} className="animate-spin" /> : <PenLine size={16} />}
          {state === 'working' ? 'Reading your resume...' : 'Rewrite my weakest lines'}
        </button>
        {state === 'none' && <p role="status" className="mt-4 text-sm text-white/70">We found nothing we could improve without making things up. You can try again.</p>}
        {state === 'failed' && <p role="alert" className="mt-4 text-sm text-red-300">We could not do that right now. Please try again in a minute.</p>}
      </div>
    )
  }

  return (
    <ul className="glass rounded-2xl divide-y divide-white/5">
      {fixes.map((fix) => (
        <li key={fix.original} className="p-5 sm:p-6">
          <p className="text-sm text-white/60 leading-relaxed"><span className="sr-only">Now: </span><q>{fix.original}</q></p>
          <p className="text-sm text-amber-300/90 mt-2">{fix.problem}</p>
          <div className="flex items-start justify-between gap-4 mt-3">
            <p className="text-white leading-relaxed"><Rewrite text={fix.rewrite} /></p>
            <button type="button" onClick={() => copy(fix.rewrite)} aria-label="Copy the new line" className="p-2 -m-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 flex-shrink-0 transition-colors">
              {copied === fix.rewrite ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}

// Brackets are gaps only the candidate can fill, so they stand out.
function Rewrite({ text }: { text: string }) {
  return text.split(/(\[[^\]]*\])/).map((part, i) =>
    part.startsWith('[') ? <mark key={i} className="rounded px-1 bg-[#a5b4fc]/20 text-[#c7d2fe]">{part}</mark> : part
  )
}
