import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert, Box, Button, Skeleton, Stack, TextField, Typography } from '@mui/material'
import { useAuth } from '../auth/context'
import { api } from '../auth/api'

export function AccountLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', bgcolor: '#0b111b', color: '#f8fafc', p: 2 }}>
    <Box sx={{ width: '100%', maxWidth: 410, bgcolor: '#121c2a', border: '1px solid #2b3a4b', borderRadius: 4, p: { xs: 3, sm: 4 }, boxShadow: '0 16px 48px #0004', '& .MuiInputBase-root': { color: '#f8fafc', bgcolor: '#0e1723' }, '& .MuiInputLabel-root': { color: '#b4c2d3' }, '& .MuiOutlinedInput-notchedOutline': { borderColor: '#405168' } }}>
      <Box component="img" src="/legato-logo.png" alt="Legato Sounds and Lights" sx={{ width: 150, mb: 3 }} />
      <Typography component="h1" variant="h4" sx={{ fontWeight: 750, letterSpacing: '-.035em', mb: .8 }}>{title}</Typography>
      <Typography sx={{ color: '#b4c2d3', mb: 3 }}>{subtitle}</Typography>
      {children}
    </Box>
  </Box>
}
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate(), location = useLocation()
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      await login(email, password)
      const target = location.state?.returnTo
      navigate(typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') && !target.includes('\\') && !target.startsWith('/login') ? target : '/', { replace: true })
    } catch (e) { setError(e instanceof Error ? e.message : 'Sign in failed.') }
    finally { setBusy(false) }
  }
  return <AccountLayout title="Sign in" subtitle="Access your Legato workspace.">
    <Stack component="form" spacing={2} onSubmit={handleSubmit}>
      <TextField label="Email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
      <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" disabled={busy} aria-label="Sign in" sx={{ bgcolor: '#126e67', py: 1.2, textTransform: 'none' }}>{busy ? <Skeleton width={70} /> : 'Sign in'}</Button>
      <Box component={Link} to="/forgot-password" sx={{ color: '#75e9d9', fontSize: 14, textAlign: 'center' }}>Forgot password?</Box>
    </Stack>
  </AccountLayout>
}
export function PasswordPage({ reset = false }: { reset?: boolean }) {
  const [token] = useState(() => window.location.hash.slice(1))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    if (!reset && password !== confirm) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      await api('/api/auth/' + (reset ? 'forgot-password' : 'set-password'), 'POST', reset ? { email } : { token, password })
      if (!reset) window.history.replaceState(null, '', '/set-password')
      setDone(true)
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to continue.') }
    finally { setBusy(false) }
  }
  return <AccountLayout title={reset ? 'Reset password' : 'Create your password'} subtitle={reset ? 'Enter your account email.' : 'Choose a strong password to activate or recover your account.'}>
    {done ? <Alert severity="success">{reset ? 'If your account is active, a reset link will be sent.' : 'Your password has been saved. You can now sign in.'}</Alert> : <Stack component="form" spacing={2} onSubmit={submit}>
      {reset ? <TextField label="Email" type="email" required value={email} onChange={e => setEmail(e.target.value)} /> : <>
        {!token && <Alert severity="error">Open the link from your invitation or password reset email.</Alert>}
        <TextField label="New password" type="password" autoComplete="new-password" required helperText="At least 12 characters" value={password} onChange={e => setPassword(e.target.value)} slotProps={{ htmlInput: { minLength: 12 } }} />
        <TextField label="Confirm password" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} />
      </>}
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" disabled={busy || (!reset && !token)} sx={{ bgcolor: '#126e67', textTransform: 'none' }}>{busy ? <Skeleton width={100} /> : reset ? 'Send reset link' : 'Save password'}</Button>
    </Stack>}
    <Box component={Link} to="/login" sx={{ color: '#75e9d9', display: 'block', mt: 2, textAlign: 'center' }}>Back to sign in</Box>
  </AccountLayout>
}
