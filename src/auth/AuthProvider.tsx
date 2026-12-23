import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, type User } from './api'
import { AuthContext } from './context'
export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++generation.current
    try { const data = await api<{ user: User }>('/api/auth/me'); if (id === generation.current) { setUser(data.user); setError('') } }
    catch (e) { if (id === generation.current) { setUser(null); setError(e instanceof ApiError && e.status === 401 ? '' : 'Unable to verify your session. Please retry.') } }
    finally { if (id === generation.current) setLoading(false) }
  }, [])
  useEffect(() => { localStorage.removeItem('legato-auth'); void refresh() }, [refresh])
  const login = async (email: string, password: string) => {
    const data = await api<{ user: User }>('/api/auth/login', 'POST', { email, password })
    generation.current++; setLoading(false); setUser(data.user); setError(''); return data.user
  }
  const logout = async () => {
    await api('/api/auth/logout', 'POST')
    generation.current++; setLoading(false); setUser(null); setError('')
  }
  return <AuthContext.Provider value={{ user, loading, error, refresh, login, logout }}>{children}</AuthContext.Provider>
}
