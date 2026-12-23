import { Box, Card, Chip, Divider, Stack, Typography } from '@mui/material'
import { FiCheckCircle, FiClipboard } from 'react-icons/fi'
import { actions, count, eventBalance, type Action, type State } from './model'

export default function ScanChecklist({state,eventId,action,vehicle}:{state:State;eventId:string;action:Action;vehicle:string}) {
 const event=state.events.find(e=>e.id===eventId)
 const transport=['load','pack','checkin','supplierReturn'].includes(action)
 const rows=state.items.map(item=>{
  const b=eventBalance(state,item.id,eventId)
  const planned=state.reservations.find(r=>r.itemId===item.id&&r.eventId===eventId)?.quantity||0
  const recorded=count(state,item.id,eventId,action,vehicle)
  const remaining=action==='load'?Math.max(0,planned-b.loaded):action==='pack'&&item.kind!=='consumable'?Math.max(0,b.missing):action==='checkin'?Math.max(0,count(state,item.id,eventId,'pack',vehicle)-count(state,item.id,eventId,'checkin',vehicle)):action==='supplierReturn'&&item.ownership==='rented'?Math.max(0,b.notReturnedToSupplier):0
  return {item,recorded,remaining}
 })
 const recorded=rows.filter(r=>r.recorded>0), remaining=rows.filter(r=>r.remaining>0)
 const total=recorded.reduce((n,r)=>n+r.recorded,0)
 const outstanding=remaining.reduce((n,r)=>n+r.remaining,0)
 return <Card component="section" aria-label="Scan checklist" sx={{p:{xs:1.75,sm:2.5},minWidth:0}}>
  <Stack spacing={1.8}>
   <Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',gap:1}}>
    <Box><Typography variant="h6">Scan checklist</Typography><Typography variant="caption" color="text.secondary">{actions[action]} · {vehicle}</Typography></Box>
    <Chip color="success" label={total+' recorded'} size="small"/>
   </Stack>
   {!event&&transport?<Typography variant="body2" color="text.secondary">Choose an event to see its checklist.</Typography>:<>
    <Typography sx={{fontSize:14,fontWeight:700,display:'flex',alignItems:'center',gap:1,color:'success.main'}}><FiCheckCircle/> Recorded on {vehicle}</Typography>
    {recorded.length?recorded.map(({item,recorded:n})=><Stack direction="row" key={item.id} sx={{alignItems:'center',justifyContent:'space-between',gap:1}}><Typography variant="body2" sx={{fontWeight:650,overflowWrap:'anywhere'}}>{item.name}</Typography><Chip size="small" color="success" variant="outlined" label={'× '+n}/></Stack>):<Typography variant="body2" color="text.secondary">No movements recorded yet.</Typography>}
    {transport&&<><Divider/><Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',gap:1}}><Typography sx={{fontSize:14,fontWeight:700,display:'flex',alignItems:'center',gap:.8}}><FiClipboard/>{action==='load'?'Remaining to plan':action==='checkin'?'Remaining in vehicle':'Remaining for event'}</Typography><Chip size="small" color={outstanding?'warning':'default'} label={outstanding}/></Stack>
    {remaining.length?remaining.map(({item,remaining:n})=><Stack direction="row" key={item.id} sx={{justifyContent:'space-between',alignItems:'center',gap:1}}><Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{item.name}</Typography><Chip size="small" variant="outlined" label={'× '+n}/></Stack>):<Typography variant="body2" color="text.secondary">{action==='load'?'No remaining planned items. Extra equipment can still be scanned.':'No outstanding items for this action.'}</Typography>}</>}
   </>}
  </Stack>
 </Card>
}
