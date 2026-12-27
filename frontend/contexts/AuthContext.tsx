'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { signup as apiSignup, login as apiLogin, fetchMe, retryWhileWaking, BACKEND_URL, BackendError, type AuthUser } from '../lib/backend'

const TOKEN_STORAGE_KEY = 'ai-careerforge.token'

interface AuthContextValue {
  user: AuthUser | null
  token: string | null
  isLoading: boolean
  signup: (name: string, email: string, password: string) => Promise<void>
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isWaking, setIsWaking] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY)
    let cancelled = false

    async function restore() {
      try {
        if (!stored) {
          // Start waking the server now, so it is ready by the time a new
          // visitor has read the page and filled in the form.
          fetch(`${BACKEND_URL}/health`).catch(() => {})
          return
        }
        const { user } = await retryWhileWaking(() => fetchMe(stored), () => { if (!cancelled) setIsWaking(true) })
        if (cancelled) return
        setToken(stored)
        setUser(user)
      } catch (error) {
        // Only a rejected token ends the session, never a network problem.
        if (error instanceof BackendError && error.status === 401) localStorage.removeItem(TOKEN_STORAGE_KEY)
      } finally {
        if (!cancelled) {
          setIsWaking(false)
          setIsLoading(false)
        }
      }
    }

    restore()
    return () => { cancelled = true }
  }, [])

  function persistSession(nextToken: string, nextUser: AuthUser) {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken)
    setToken(nextToken)
    setUser(nextUser)
  }

  async function signup(name: string, email: string, password: string) {
    const { token, user } = await apiSignup(name, email, password)
    persistSession(token, user)
  }

  async function login(email: string, password: string) {
    const { token, user } = await apiLogin(email, password)
    persistSession(token, user)
  }

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, signup, login, logout }}>
      {children}
      {isWaking && (
        <p role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] w-max max-w-[90vw] rounded-2xl px-5 py-3 text-sm text-white/80 text-center" style={{ background: '#12141f', border: '1px solid rgba(255,255,255,0.12)' }}>
          Waking up the server. This can take up to a minute.
        </p>
      )}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
