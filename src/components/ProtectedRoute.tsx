import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

const AUTH_KEY = 'legato-auth'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation()
  const isLoggedIn = localStorage.getItem(AUTH_KEY) === 'true'
  return isLoggedIn ? <>{children}</> : <Navigate to='/login' state={{ returnTo: location.pathname + location.search + location.hash }} replace />
}
