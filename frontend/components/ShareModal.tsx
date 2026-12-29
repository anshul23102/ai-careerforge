'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle, Download, Link2, X } from 'lucide-react'
import type { AnalysisResult } from '@ai-careerforge/shared'
import { getLevelColor } from '../lib/levels'

interface ShareModalProps {
  result: AnalysisResult
  // Null on a shared page, where the owner's name is not known.
  candidateName: string | null
  // Given on the owner's page, where sharing first makes the result public.
  // Without it the current address is already the public one.
  resolveShareUrl?: () => Promise<string>
  onClose: () => void
}

export default function ShareModal({ result, candidateName, resolveShareUrl, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  // Set when the browser refuses to copy, so the link can be copied by hand.
  const [linkToCopy, setLinkToCopy] = useState('')
  const dims = [
    { label: 'Technical', value: result.dimensions.technical, color: '#6eb4ff' },
    { label: 'Resume', value: result.dimensions.resume, color: '#a5b4fc' },
    { label: 'Communication', value: result.dimensions.communication, color: '#c084fc' },
    { label: 'Public work', value: result.dimensions.portfolio, color: '#34d399' },
  ].filter((d): d is { label: string; value: number; color: string } => d.value !== null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const [isPreparingShare, setIsPreparingShare] = useState(false)

  async function getShareUrl(): Promise<string> {
    if (resolveShareUrl) return resolveShareUrl()
    return window.location.href
  }

  async function handleCopyLink() {
    setIsPreparingShare(true)
    setError('')
    try {
      const url = await getShareUrl()
      try {
        await navigator.clipboard.writeText(url)
        setLinkToCopy('')
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch {
        setLinkToCopy(url)
      }
    } catch {
      setError('Could not create the share link. Please try again.')
    } finally {
      setIsPreparingShare(false)
    }
  }

  async function handleLinkedIn() {
    setIsPreparingShare(true)
    setError('')
    try {
      const shareUrl = await getShareUrl()
      const text = `Just assessed my Interview Readiness on AI CareerForge!\n\n My Score: ${result.overall_score}/100 - ${result.level} level\n ${dims.map((d) => `${d.label}: ${d.value}`).join(' | ')}\n\nCheck yours: ${window.location.origin}`
      const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}&summary=${encodeURIComponent(text)}`
      window.open(url, '_blank')
    } catch {
      setError('Could not create the share link. Please try again.')
    } finally {
      setIsPreparingShare(false)
    }
  }

  async function handleTwitter() {
    setIsPreparingShare(true)
    setError('')
    try {
      const shareUrl = await getShareUrl()
      const text = `Just got my Interview Readiness Score on AI CareerForge!\n\nScore: ${result.overall_score}/100 (${result.level})\nTechnical: ${result.dimensions.technical} | Resume: ${result.dimensions.resume}\n\nCheck yours for free:`
      const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`
      window.open(url, '_blank')
    } catch {
      setError('Could not create the share link. Please try again.')
    } finally {
      setIsPreparingShare(false)
    }
  }

  function handleDownloadCard() {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 630
    const ctx = canvas.getContext('2d')!

    // Background
    const bg = ctx.createLinearGradient(0, 0, 1200, 630)
    bg.addColorStop(0, '#07080f')
    bg.addColorStop(0.5, '#0d0520')
    bg.addColorStop(1, '#07080f')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 1200, 630)

    // Grid lines
    ctx.strokeStyle = 'rgba(165,180,252,0.08)'
    ctx.lineWidth = 1
    for (let x = 0; x < 1200; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 630); ctx.stroke() }
    for (let y = 0; y < 630; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1200, y); ctx.stroke() }

    // Glow orb left
    const glow1 = ctx.createRadialGradient(150, 150, 0, 150, 150, 300)
    glow1.addColorStop(0, 'rgba(110,180,255,0.15)')
    glow1.addColorStop(1, 'transparent')
    ctx.fillStyle = glow1
    ctx.fillRect(0, 0, 600, 400)

    // Glow orb right
    const glow2 = ctx.createRadialGradient(1050, 480, 0, 1050, 480, 280)
    glow2.addColorStop(0, 'rgba(165,180,252,0.2)')
    glow2.addColorStop(1, 'transparent')
    ctx.fillStyle = glow2
    ctx.fillRect(600, 200, 600, 430)

    // Brand
    ctx.font = 'bold 22px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.4)'
    ctx.fillText('AI CareerForge', 60, 60)

    // Title
    ctx.font = 'bold 42px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillText('Interview Readiness Score', 60, 130)

    // Name
    ctx.font = '500 26px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.fillText(candidateName ?? '', 60, 175)

    // Big score
    const scoreGrad = ctx.createLinearGradient(60, 200, 300, 380)
    scoreGrad.addColorStop(0, '#6eb4ff')
    scoreGrad.addColorStop(0.5, '#a5b4fc')
    scoreGrad.addColorStop(1, '#c084fc')
    ctx.font = 'bold 160px system-ui, sans-serif'
    ctx.fillStyle = scoreGrad
    ctx.fillText(`${result.overall_score}`, 60, 380)
    ctx.font = 'bold 36px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.fillText('/ 100', 60, 430)

    // Level badge
    const lc = getLevelColor(result.level)
    ctx.beginPath()
    ctx.roundRect(60, 460, 170, 46, 23)
    ctx.fillStyle = `${lc}22`
    ctx.fill()
    ctx.strokeStyle = `${lc}55`
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.font = 'bold 20px system-ui, sans-serif'
    ctx.fillStyle = lc
    ctx.textAlign = 'center'
    ctx.fillText(result.level, 145, 489)
    ctx.textAlign = 'left'

    // Dimension bars (right side)
    const startX = 520
    dims.forEach((d, i) => {
      const y = 200 + i * 95
      ctx.font = 'bold 20px system-ui, sans-serif'
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillText(d.label, startX, y)
      ctx.font = 'bold 24px system-ui, sans-serif'
      ctx.fillStyle = d.color
      ctx.textAlign = 'right'
      ctx.fillText(`${d.value}`, 1140, y)
      ctx.textAlign = 'left'
      // Track
      ctx.beginPath()
      ctx.roundRect(startX, y + 12, 580, 10, 5)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fill()
      // Fill
      ctx.beginPath()
      ctx.roundRect(startX, y + 12, (580 * d.value) / 100, 10, 5)
      ctx.fillStyle = d.color
      ctx.fill()
    })

    // Footer
    ctx.font = '18px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillText('ai-careerforge.vercel.app', 60, 590)

    // Download
    const link = document.createElement('a')
    link.download = `${(candidateName ?? 'interview').replace(/\s+/g, '-')}-readiness-score.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.85, y: 20 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="glass-strong rounded-3xl p-8 w-full max-w-md gradient-border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-xl font-bold text-white">Share Your Score</h3>
            <p className="text-white/40 text-sm mt-0.5">
              {result.overall_score}/100 - {result.level} level
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full hover:bg-white/8 transition-colors text-white/40 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {error && <p role="alert" className="text-red-400 text-sm mb-4">{error}</p>}

        {linkToCopy && (
          <div role="status" className="mb-4">
            <label htmlFor="share-link" className="block text-sm text-white/70 mb-2">Your link is ready, but the browser blocked copying. Copy it here:</label>
            <input id="share-link" readOnly className="input-field" value={linkToCopy} onFocus={(e) => e.target.select()} />
          </div>
        )}

        {/* Share options */}
        <div className="space-y-3">
          {/* LinkedIn */}
          <button
            onClick={handleLinkedIn}
            disabled={isPreparingShare}
            className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 hover:scale-[1.02] group"
            style={{ background: 'rgba(10,102,194,0.12)', border: '1px solid rgba(10,102,194,0.25)' }}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-lg font-bold"
              style={{ background: 'rgba(10,102,194,0.2)', color: '#0a66c2' }}>
              in
            </div>
            <div className="text-left">
              <div className="text-white font-semibold text-sm">Share on LinkedIn</div>
              <div className="text-white/40 text-xs">Post your score to your professional network</div>
            </div>
            <ArrowRight size={16} className="text-white/30 ml-auto group-hover:text-white/60 transition-colors" />
          </button>

          {/* Twitter / X */}
          <button
            onClick={handleTwitter}
            disabled={isPreparingShare}
            className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 hover:scale-[1.02] group"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 font-bold text-sm"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'white' }}>
              𝕏
            </div>
            <div className="text-left">
              <div className="text-white font-semibold text-sm">Share on X / Twitter</div>
              <div className="text-white/40 text-xs">Tweet your readiness score</div>
            </div>
            <ArrowRight size={16} className="text-white/30 ml-auto group-hover:text-white/60 transition-colors" />
          </button>

          {/* Copy Link */}
          <button
            onClick={handleCopyLink}
            disabled={isPreparingShare}
            className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 hover:scale-[1.02] group"
            style={{
              background: copied ? 'rgba(34,197,94,0.1)' : 'rgba(165,180,252,0.1)',
              border: `1px solid ${copied ? 'rgba(34,197,94,0.3)' : 'rgba(165,180,252,0.25)'}`,
              transition: 'all 0.3s ease',
            }}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: copied ? 'rgba(34,197,94,0.2)' : 'rgba(165,180,252,0.2)', color: copied ? '#34d399' : '#a5b4fc' }}>
              <Link2 size={18} />
            </div>
            <div className="text-left">
              <div className="font-semibold text-sm" style={{ color: copied ? '#34d399' : 'white' }}>
                {copied ? 'Link Copied!' : 'Copy Shareable Link'}
              </div>
              <div className="text-white/40 text-xs">Shows your score and advice, never your resume</div>
            </div>
            {copied && <CheckCircle size={16} className="text-green-400 ml-auto" />}
          </button>

          {/* Download Card */}
          <button
            onClick={handleDownloadCard}
            className="w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 hover:scale-[1.02] group"
            style={{ background: 'rgba(110,180,255,0.08)', border: '1px solid rgba(110,180,255,0.2)' }}
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(110,180,255,0.15)', color: '#6eb4ff' }}>
              <Download size={18} />
            </div>
            <div className="text-left">
              <div className="text-white font-semibold text-sm">Download Score Card</div>
              <div className="text-white/40 text-xs">Save a beautiful PNG card of your results</div>
            </div>
            <ArrowRight size={16} className="text-white/30 ml-auto group-hover:text-white/60 transition-colors" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
