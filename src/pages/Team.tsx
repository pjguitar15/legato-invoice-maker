import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Card, Chip, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material'
import { api, type Role, type User } from '../auth/api'
export default function Team() {
  const [users,setUsers] = useState<User[]>([])
  const [loading,setLoading] = useState(true)
  const [busy,setBusy] = useState(false)
  const [name,setName] = useState('')
  const [email,setEmail] = useState('')
  const [role,setRole] = useState<Role>('crew')
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const load = async () => {
    try { setUsers((await api<{users:User[]}>('/api/auth/users')).users) }
    catch (e) { setError(String(e instanceof Error ? e.message : e)) }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  const act = async (path:string, body?:unknown, success='Invitation sent.') => {
    setBusy(true); setError(''); setNotice('')
    try { await api(path,'POST',body); setNotice(success); return true }
    catch(e) { setError(e instanceof Error ? e.message : 'Unable to complete request.'); return false }
    finally { await load(); setBusy(false) }
  }
  const submit = async (e:FormEvent) => { e.preventDefault(); if (await act('/api/auth/users',{name,email,role})) { setName(''); setEmail(''); setRole('crew') } }
  return <Stack spacing={3} sx={{ p:{xs:2,md:4}, maxWidth:980, mx:'auto', color:'var(--legato-text)' }}>
    <Box><Typography variant="h4" sx={{fontWeight:750}}>Team</Typography><Typography sx={{color:'var(--legato-muted)'}}>Invite employees and manage access.</Typography></Box>
    <Card sx={{p:2.5, bgcolor:'var(--legato-panel)', color:'var(--legato-text)', border:'1px solid var(--legato-border)', '& .MuiInputBase-root':{color:'var(--legato-text)'}, '& .MuiInputLabel-root':{color:'var(--legato-muted)'}, '& .MuiOutlinedInput-notchedOutline':{borderColor:'var(--legato-border)'}}}>
      <Stack component="form" spacing={2} onSubmit={submit}>
        <Typography variant="h6" sx={{fontWeight:700}}>Invite a team member</Typography>
        <TextField label="Name" required value={name} onChange={e=>setName(e.target.value)} />
        <TextField label="Email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} />
        <TextField select label="Role" value={role} onChange={e=>setRole(e.target.value as Role)}><MenuItem value="crew">Crew</MenuItem><MenuItem value="manager">Operations manager</MenuItem><MenuItem value="admin">Admin</MenuItem></TextField>
        <Button type="submit" variant="contained" disabled={busy}>Send invitation</Button>
      </Stack>
    </Card>
    {error&&<Alert severity="error">{error}</Alert>}{notice&&<Alert severity="success">{notice}</Alert>}
    {loading?<Skeleton variant="rounded" height={140}/>:<Stack spacing={1}>{users.map(u=><Card key={u.id} sx={{p:2, bgcolor:'var(--legato-panel)', color:'var(--legato-text)', border:'1px solid var(--legato-border)'}}><Stack direction={{xs:'column',sm:'row'}} sx={{justifyContent:"space-between"}} spacing={1}><Box sx={{overflowWrap:'anywhere'}}><Typography sx={{fontWeight:700}}>{u.name}</Typography><Typography variant="body2" sx={{color:'var(--legato-muted)'}}>{u.email} · {u.role}</Typography></Box><Stack direction="row" useFlexGap sx={{flexWrap:"wrap",alignItems:"center"}} spacing={1}><Chip size="small" label={u.status} sx={{color:'var(--legato-text)'}}/>{u.status==='invited'&&<Button disabled={busy} onClick={()=>act('/api/auth/users/'+u.id+'/resend')}>Resend</Button>}{u.role!=='admin'&&u.status!=='disabled'&&<Button disabled={busy} color="error" onClick={()=>{if(window.confirm('Deactivate '+u.name+'? Their sessions will be revoked.')) void act('/api/auth/users/'+u.id+'/deactivate',undefined,'Account deactivated.')}}>Deactivate</Button>}</Stack></Stack></Card>)}</Stack>}
  </Stack>
}
