import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Dialog, Menu, MenuItem, Skeleton } from '@mui/material'
import { FiCheckCircle, FiClock, FiMail, FiMoreHorizontal, FiSearch, FiShield, FiUserPlus, FiUsers, FiUserX, FiX } from 'react-icons/fi'
import { api, type Role, type User } from '../auth/api'
import { useOutletContext } from 'react-router'
import './team.css'

const roleNames: Record<Role, string> = { admin: 'Admin', manager: 'Operations manager', crew: 'Crew' }
const roleDetails: Record<Role, string> = { admin: 'Full business and team access.', manager: 'Manage events and inventory, without financial access.', crew: 'View schedules and record equipment movements.' }
const statusNames = { active: 'Active', invited: 'Invited', disabled: 'Disabled' } as const
type Filter = 'all' | User['status']
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')
const errorText = (e: unknown) => e instanceof Error ? e.message : 'Unable to complete request.'

export default function Team() {
  const { colorMode } = useOutletContext<{ colorMode: 'dark' | 'light' }>()
  const portalPalette = colorMode === 'dark'
    ? { '--legato-panel': '#121c2a', '--legato-text': '#f8fafc', '--legato-muted': '#b4c2d3', '--legato-border': '#2b3a4b', '--legato-accent': '#2dd4bf', '--legato-field': '#0e1723', '--legato-soft': '#192536', '--legato-danger': '#fb7185', colorScheme: 'dark' }
    : { '--legato-panel': '#fff', '--legato-text': '#172131', '--legato-muted': '#566478', '--legato-border': '#dbe3ed', '--legato-accent': '#0f766e', '--legato-field': '#fff', '--legato-soft': '#edf2f6', '--legato-danger': '#be123c', colorScheme: 'light' }
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('crew')
  const [error, setError] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [notice, setNotice] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Filter>('all')
  const [menu, setMenu] = useState<{ anchor: HTMLElement; user: User } | null>(null)
  const [deactivate, setDeactivate] = useState<User | null>(null)

  const load = async () => {
    try { setUsers((await api<{ users: User[] }>('/api/auth/users')).users) }
    catch (e) { setError(errorText(e)) }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  const act = async (path: string, body?: unknown, success = 'Invitation sent.', inviting = false) => {
    setBusy(true); setError(''); setInviteError(''); setNotice('')
    try { await api(path, 'POST', body); setNotice(success); return true }
    catch (e) { if (inviting) setInviteError(errorText(e)); else setError(errorText(e)); return false }
    finally { await load(); setBusy(false) }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (await act('/api/auth/users', { name, email, role }, 'Invitation sent.', true)) {
      setInviteOpen(false); setName(''); setEmail(''); setRole('crew')
      setQuery(''); setStatus('all')
    }
  }
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'All members', count: users.length },
    ...(['active', 'invited', 'disabled'] as const).map(value => ({ value, label: statusNames[value], count: users.filter(u => u.status === value).length })),
  ]
  const filtered = users.filter(u => (status === 'all' || u.status === status) && [u.name, u.email, roleNames[u.role]].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  const closeInvite = () => { if (!busy) { setInviteOpen(false); setInviteError('') } }
  return <section className="team-page">
    <header className="team-heading">
      <div><h1>Team</h1><p>Manage your people and their workspace access.</p></div>
      <button className="team-primary" onClick={() => { setInviteError(''); setInviteOpen(true) }}><FiUserPlus aria-hidden="true" /> Invite member</button>
    </header>
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
    <div className="team-panel">
      <div className="team-panel-heading"><h2>Members</h2><span>{loading ? <Skeleton width={62} /> : users.length + (users.length === 1 ? ' member' : ' members')}</span></div>
      <div className="team-toolbar">
        <div className="team-filters" aria-label="Filter by status">
          {filters.map(f => <button key={f.value} type="button" onClick={() => setStatus(f.value)} aria-pressed={status === f.value}>{f.label} {!loading && <span>{f.count}</span>}</button>)}
        </div>
        <label className="team-search"><FiSearch aria-hidden="true" /><input aria-label="Search team" placeholder="Search members" value={query} onChange={e => setQuery(e.target.value)} />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><FiX /></button>}</label>
      </div>
      <div className="team-list-head" aria-hidden="true"><span>Name</span><span>Role</span><span>Status</span><span>Actions</span></div>
      {loading ? <div className="team-skeletons">{[0,1,2].map(i => <Skeleton key={i} variant="rounded" height={60} sx={{ bgcolor:'var(--legato-soft)' }} />)}</div> : filtered.length ? <ul className="team-list">
        {filtered.map(u => <li className="team-row" key={u.id}>
          <div className="team-person"><span className="team-avatar">{initials(u.name)}</span><div><strong>{u.name}</strong><small>{u.email}</small></div></div>
          <span className="team-role">{u.role === 'admin' ? <FiShield aria-hidden="true" /> : <FiUsers aria-hidden="true" />}{roleNames[u.role]}</span>
          <span className={'team-status team-status-' + u.status}>{u.status === 'active' ? <FiCheckCircle aria-hidden="true" /> : u.status === 'invited' ? <FiClock aria-hidden="true" /> : <FiUserX aria-hidden="true" />}{statusNames[u.status]}</span>
          <div className="team-row-action">{(u.status === 'invited' || (u.role !== 'admin' && u.status !== 'disabled')) && <button type="button" className="team-icon-button" aria-label={'Actions for ' + u.name} aria-haspopup="menu" aria-expanded={menu?.user.id === u.id} disabled={busy} onClick={e => setMenu({ anchor: e.currentTarget, user: u })}><FiMoreHorizontal /></button>}</div>
        </li>)}
      </ul> : <div className="team-empty"><FiUsers aria-hidden="true" /><h3>{users.length ? 'No matching members' : 'No team members yet'}</h3><p>{users.length ? 'Try another search or filter.' : 'Invite your first team member to get started.'}</p>{users.length ? <button onClick={() => { setStatus('all'); setQuery('') }}>Clear filters</button> : <button onClick={() => setInviteOpen(true)}>Invite member</button>}</div>}
    </div>
    <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { ...portalPalette, bgcolor: 'var(--legato-panel)', color: 'var(--legato-text)', border: '1px solid var(--legato-border)', minWidth: 190, borderRadius: 2, '& .MuiMenuItem-root': { gap: 1.2, fontSize: 14 } } } }}>
      {menu?.user.status === 'invited' && <MenuItem onClick={() => { const id = menu.user.id; setMenu(null); void act('/api/auth/users/' + id + '/resend') }}><FiMail /> Resend invitation</MenuItem>}
      {menu && menu.user.role !== 'admin' && menu.user.status !== 'disabled' && <MenuItem sx={{ color: 'var(--legato-danger)' }} onClick={() => { setError(''); setDeactivate(menu.user); setMenu(null) }}><FiUserX /> Deactivate</MenuItem>}
    </Menu>
    <Dialog open={inviteOpen} onClose={closeInvite} fullWidth maxWidth="xs" aria-labelledby="invite-title" slotProps={{ paper: { className: 'team-dialog', sx: portalPalette } }}>
      <div className="team-dialog-heading"><div><h2 id="invite-title">Invite a team member</h2><p>They’ll receive a secure link to create their password.</p></div><button className="team-icon-button" aria-label="Close invitation" disabled={busy} onClick={closeInvite}><FiX /></button></div>
      <form className="team-form" onSubmit={submit}>
        <label>Name<input required value={name} onChange={e => setName(e.target.value)} placeholder="Full name" autoComplete="name" /></label>
        <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" /></label>
        <label>Role<select value={role} onChange={e => setRole(e.target.value as Role)}>{Object.entries(roleNames).reverse().map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <p className="team-role-info"><FiShield aria-hidden="true" />{roleDetails[role]}</p>
        {inviteError && <Alert severity="error">{inviteError}</Alert>}
        <div className="team-dialog-actions"><button type="button" className="team-secondary" onClick={closeInvite} disabled={busy}>Cancel</button><button type="submit" className="team-primary" disabled={busy} aria-busy={busy} aria-label="Send invitation">{busy ? <Skeleton width={90} sx={{ bgcolor: '#ffffff45' }} /> : <><FiMail /> Send invitation</>}</button></div>
      </form>
    </Dialog>
    <Dialog open={!!deactivate} onClose={() => !busy && setDeactivate(null)} fullWidth maxWidth="xs" aria-labelledby="deactivate-title" slotProps={{ paper: { className: 'team-dialog', sx: portalPalette } }}>
      <div className="team-dialog-heading"><div><h2 id="deactivate-title">Deactivate account?</h2><p>{deactivate?.name} will lose access and their sessions will be revoked.</p></div></div>
      {error && <Alert severity="error">{error}</Alert>}
      <div className="team-dialog-actions"><button className="team-secondary" disabled={busy} onClick={() => setDeactivate(null)}>Cancel</button><button className="team-danger" disabled={busy} onClick={async () => { if (deactivate && await act('/api/auth/users/' + deactivate.id + '/deactivate', undefined, 'Account deactivated.')) setDeactivate(null) }}>Deactivate</button></div>
    </Dialog>
  </section>
}
