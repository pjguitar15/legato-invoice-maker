import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material'
import { useAuth } from '../auth/context'
import { getDashboardView } from './businessNavigation'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { user, loading, error, refresh } = useAuth()
  if (loading) return <Stack spacing={2} sx={{ p: 4 }} aria-label="Verifying session"><Skeleton variant="rounded" height={48} /><Skeleton variant="rounded" height={160} /><Skeleton variant="rounded" height={100} /></Stack>
  if (error) return <Box sx={{ p: 3 }}><Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error}</Alert></Box>
  if (!user) return <Navigate to="/login" state={{ returnTo: location.pathname + location.search }} replace />
  if (user.role !== 'admin' && !(['/inventory','/inventory/scan'].includes(location.pathname) || location.pathname === '/' && ['events','calendar'].includes(getDashboardView(location.search)))) return <Navigate to="/" replace />
  return <>{children}</>
}
