'use client'

import { useEffect } from 'react'

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <main className="min-h-screen flex flex-col items-center justify-center text-center px-6 grid-bg">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">Something broke on this page</h1>
      <p className="text-white/65 mb-8 max-w-md">Your saved results are safe. Try again, and reload the page if it keeps happening.</p>
      <button type="button" onClick={retry} className="btn-primary">Try again</button>
    </main>
  )
}
