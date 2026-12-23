import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert, Skeleton } from '@mui/material'
import { FiArrowLeft, FiArrowRight, FiCheckCircle, FiEye, FiEyeOff, FiMoon, FiSun } from 'react-icons/fi'
import { useAuth } from '../auth/context'
import { api } from '../auth/api'
import './account.css'

export function AccountLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const [dark, setDark] = useState(() => localStorage.getItem('legato-color-mode') !== 'light')
  return <main className="account-screen" data-account-mode={dark ? 'dark' : 'light'}>
    <header className="account-header">
      <img src="/legato-logo.png" alt="Legato Sounds and Lights" />
      <button type="button" className="account-theme" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => { localStorage.setItem('legato-color-mode', dark ? 'light' : 'dark'); setDark(!dark) }}>{dark ? <FiSun /> : <FiMoon />}</button>
    </header>
    <div className="account-center">
      <section className="account-card" aria-labelledby="account-title">
        <h1 id="account-title">{title}</h1>
        <p className="account-subtitle">{subtitle}</p>
        {children}
      </section>
    </div>

  </main>
}

function PasswordField({ label, value, onChange, autoComplete, minLength }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string; minLength?: number }) {
  const [visible, setVisible] = useState(false)
  const id = label.toLowerCase().replaceAll(' ', '-')
  return <div className="account-field">
    <label htmlFor={id}>{label}</label>
    <div className="account-password">
      <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete} required minLength={minLength} value={value} onChange={e => onChange(e.target.value)} />
      <button type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => setVisible(!visible)}>{visible ? <FiEyeOff /> : <FiEye />}</button>
    </div>
    {minLength && <small>At least {minLength} characters</small>}
  </div>
}

function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className="account-field">
    <label htmlFor="account-email">Email</label>
    <input id="account-email" type="email" autoComplete="username" required value={value} onChange={e => onChange(e.target.value)} placeholder="you@example.com" />
  </div>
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
  return <AccountLayout title="Welcome back" subtitle="Sign in to your Legato workspace.">
    <form className="account-form" onSubmit={handleSubmit}>
      <EmailField value={email} onChange={setEmail} />
      <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
      <Link className="account-link account-forgot" to="/forgot-password">Forgot password?</Link>
      {error && <Alert severity="error">{error}</Alert>}
      <button className="account-primary" type="submit" disabled={busy} aria-label="Sign in" aria-busy={busy}>{busy ? <Skeleton width={80} sx={{ bgcolor: '#ffffff45' }} /> : <>Sign in <FiArrowRight aria-hidden="true" /></>}</button>
    </form>
    <p className="account-note">Need access? Ask your administrator for an invitation.</p>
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
  return <AccountLayout title={reset ? 'Reset password' : 'Create your password'} subtitle={reset ? 'Enter your email to receive a password reset link.' : 'Choose a password for your Legato account.'}>
    {done ? <div className="account-success" role="status"><FiCheckCircle aria-hidden="true" />
      <strong>{reset ? 'Check your inbox' : 'Password saved'}</strong>
      <p>{reset ? 'If your account is active, a reset link will be sent.' : <>Your password has been saved. You can now sign in.</>}</p>
    </div> : <form className="account-form" onSubmit={submit}>
      {reset ? <EmailField value={email} onChange={setEmail} /> : <>
        {!token && <Alert severity="error">Open the link from your invitation or password reset email.</Alert>}
        <PasswordField label="New password" autoComplete="new-password" minLength={12} value={password} onChange={setPassword} />
        <PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
      </>}
      {error && <Alert severity="error">{error}</Alert>}
      <button className="account-primary" type="submit" disabled={busy || (!reset && !token)} aria-busy={busy}>{busy ? <Skeleton width={100} sx={{ bgcolor: '#ffffff45' }} /> : <>{reset ? 'Send reset link' : 'Save password'} <FiArrowRight aria-hidden="true" /></>}</button>
    </form>}
    <Link className={'account-link account-back' + (done ? ' account-back-success' : '')} to="/login"><FiArrowLeft aria-hidden="true" /> Back to sign in</Link>
  </AccountLayout>
}
