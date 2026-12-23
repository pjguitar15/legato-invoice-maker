import { createContext, useContext } from 'react'
import type { User } from './api'
export type AuthState = { user: User | null; loading: boolean; error: string; refresh: () => Promise<void>; login: (email: string, password: string) => Promise<User>; logout: () => Promise<void> }
export const AuthContext = createContext<AuthState | null>(null)
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('Auth provider is missing')
  return context
}
