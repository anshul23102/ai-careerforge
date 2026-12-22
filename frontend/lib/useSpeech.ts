'use client'

import { useEffect, useRef, useState } from 'react'

// Browsers ship this without types, and only some ship it at all.
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  abort: () => void
  stop: () => void
}

function getRecognition(): (new () => Recognition) | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as Record<string, new () => Recognition>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings, or type your answer.',
  'service-not-allowed': 'This browser does not allow speech to text here. Please type your answer.',
  'audio-capture': 'No microphone was found. Please type your answer.',
  network: 'Speech to text needs an internet connection. Please type your answer.',
}

// Speech arrives as bare words. A finished phrase becomes a sentence, so a
// long answer stays readable.
export function asSentence(words: string): string {
  const start = words.charAt(0).toUpperCase() + words.slice(1)
  return /[.!?,]$/.test(start) ? start : `${start}.`
}

// Turns speech into text, adding to whatever is already written.
export function useSpeech(onText: (text: string) => void) {
  const [isListening, setIsListening] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [spoken, setSpoken] = useState('')
  const [error, setError] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const wanted = useRef(false)
  const emit = useRef(onText)

  useEffect(() => { emit.current = onText })

  useEffect(() => {
    if (!isListening) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [isListening])

  useEffect(() => () => {
    wanted.current = false
    recognition.current?.abort()
  }, [])

  function start(existing: string) {
    const Recognizer = getRecognition()
    if (!Recognizer || wanted.current) return
    setError('')
    let written = existing.trim()
    const r = new Recognizer()
    r.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US'
    // Android repeats earlier words when left running, so it goes phrase by phrase.
    r.continuous = !/android/i.test(navigator.userAgent)
    r.interimResults = true
    r.onresult = (event) => {
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const words = event.results[i][0].transcript.trim()
        if (event.results[i].isFinal) {
          if (!words) continue
          written = `${written} ${asSentence(words)}`.trim()
          setSpoken((s) => `${s} ${words}`.trim())
        } else pending = `${pending} ${words}`
      }
      emit.current(`${written} ${pending.trim()}`.trim())
    }
    r.onerror = ({ error }) => {
      // A pause or our own stop is not a problem worth reporting.
      if (error === 'no-speech' || error === 'aborted') return
      wanted.current = false
      setError(ERRORS[error] ?? 'Speech to text stopped working. Please type your answer.')
    }
    // Browsers stop listening after a silence. Keep going until told to stop.
    r.onend = () => {
      if (wanted.current) {
        try {
          r.start()
          return
        } catch {
          wanted.current = false
        }
      }
      setIsListening(false)
    }
    recognition.current = r
    wanted.current = true
    try {
      r.start()
      setIsListening(true)
    } catch {
      wanted.current = false
      setError(ERRORS['service-not-allowed'])
    }
  }

  function stop() {
    wanted.current = false
    recognition.current?.stop()
  }

  return { isSupported: getRecognition() !== undefined, isListening, seconds, spoken, error, start, stop }
}
