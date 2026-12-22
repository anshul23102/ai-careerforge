import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center text-center px-6 grid-bg">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">This page does not exist</h1>
      <p className="text-white/65 mb-8 max-w-md">The address may be mistyped, or the page may have moved.</p>
      <Link href="/" className="btn-primary">Go to the home page</Link>
    </main>
  )
}
