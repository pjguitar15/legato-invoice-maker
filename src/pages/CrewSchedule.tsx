import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Card, Skeleton, Stack, TextField, Typography } from '@mui/material'
import { api } from '../auth/api'
import { useAuth } from '../auth/context'
import { getDashboardView } from '../components/businessNavigation'
import { useLocation } from 'react-router'
type Event = { id:string; name:string; eventDate:string; eventEndDate:string; eventTime:string; location:string; eventType:string; packageName:string }
const blank = ():Event=>({id:'',name:'',eventDate:'',eventEndDate:'',eventTime:'',location:'',eventType:'',packageName:''})
const monthNow=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Asia/Manila'}).format(new Date()).slice(0,7)
export default function CrewSchedule(){
  const {user}=useAuth(), loc=useLocation()
  const calendar=getDashboardView(loc.search)==='calendar'
  const [events,setEvents]=useState<Event[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [draft,setDraft]=useState<Event|null>(null)
  const [busy,setBusy]=useState(false)
  const [month,setMonth]=useState(monthNow)
  const load=async()=>{try{setEvents((await api<{data:Event[]}>('/api/schedule')).data)}catch(e){setError(e instanceof Error?e.message:'Unable to load schedule.')}finally{setLoading(false)}}
  useEffect(()=>{void load()},[])
  const save=async(e:FormEvent)=>{e.preventDefault();if(!draft)return;setBusy(true);setError('');try{await api('/api/schedule'+(draft.id?'/'+encodeURIComponent(draft.id):''),draft.id?'PUT':'POST',draft);setDraft(null);await load()}catch(e){setError(e instanceof Error?e.message:'Unable to save.')}finally{setBusy(false)}}
  const filtered=events.filter(e=>!calendar||e.eventDate.slice(0,7)<=month&&(e.eventEndDate||e.eventDate).slice(0,7)>=month)
  return <Stack spacing={2} sx={{p:{xs:2,md:4},maxWidth:1050,mx:'auto',color:'var(--legato-text)','& .MuiInputBase-root':{color:'var(--legato-text)'},'& .MuiInputLabel-root':{color:'var(--legato-muted)'},'& .MuiOutlinedInput-notchedOutline':{borderColor:'var(--legato-border)'}}}>
    <Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center"}}><Typography variant="h4" sx={{fontWeight:750}}>{calendar?'Calendar':'Events'}</Typography>{user?.role==='manager'&&<Button variant="contained" onClick={()=>setDraft(blank())}>Add event</Button>}</Stack>
    {calendar&&<Stack direction="row" spacing={1}><TextField label="Month" type="month" value={month} onChange={e=>setMonth(e.target.value)} slotProps={{inputLabel:{shrink:true}}}/><Button onClick={()=>setMonth(monthNow())}>Today</Button></Stack>}
    {error&&<Alert severity="error">{error}</Alert>}
    {draft&&<Card sx={{p:2,bgcolor:'var(--legato-panel)',color:'var(--legato-text)'}}><Stack component="form" spacing={2} onSubmit={save}>{(['name','eventDate','eventEndDate','eventTime','location','eventType','packageName'] as const).map((k,i)=><TextField key={k} label={['Event name','Start date','End date','Time','Venue','Service','Package'][i]} type={k==='eventDate'||k==='eventEndDate'?'date':k==='eventTime'?'time':'text'} slotProps={{inputLabel:{shrink:true}}} required={k==='name'||k==='eventDate'} value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>)}<Stack direction="row"><Button type="submit" disabled={busy} variant="contained">Save</Button><Button onClick={()=>setDraft(null)}>Cancel</Button></Stack></Stack></Card>}
    {loading?<Skeleton variant="rounded" height={160}/>:filtered.length===0?<Typography>No scheduled events.</Typography>:filtered.map(e=><Card key={e.id} sx={{p:2,bgcolor:'var(--legato-panel)',color:'var(--legato-text)',border:'1px solid var(--legato-border)'}}><Stack direction="row" sx={{justifyContent:"space-between"}}><Box><Typography sx={{fontWeight:700}}>{e.name}</Typography><Typography sx={{color:'var(--legato-muted)'}}>{e.eventDate}{e.eventEndDate&&e.eventEndDate!==e.eventDate?' to '+e.eventEndDate:''} {e.eventTime} · {e.location||'Venue not set'}</Typography><Typography variant="body2">{e.eventType} {e.packageName}</Typography></Box>{user?.role==='manager'&&<Button onClick={()=>setDraft({...blank(),...e})}>Edit</Button>}</Stack></Card>)}
  </Stack>
}
