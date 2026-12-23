import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, Button, Card, Chip, CssBaseline, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Checkbox, MenuItem, Skeleton, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import { FiArrowLeft, FiBox, FiCamera, FiCheckCircle, FiClipboard, FiMinus, FiPlus, FiSearch, FiTruck, FiX } from 'react-icons/fi'
import { useBusinessAppearance, type ColorMode } from '../components/businessNavigation'
import { useAuth } from '../auth/context'
import QRCode from 'qrcode'
import { useLocation, useNavigate } from 'react-router'
import ScanChecklist from '../inventory/ScanChecklist'
import Scanner from '../inventory/Scanner'
import { InventoryApiError, requestInventory } from '../inventory/api'
import type { Command, Connection, Snapshot } from '../inventory/api'
import { actions, count, demo, eventBalance, reserve, stock, transact, otherReservations } from '../inventory/model'
import type { Action, Item, Movement, State, Kind } from '../inventory/model'

const key='legato-inventory-demo-v1'
const buildTheme=(mode:ColorMode)=>createTheme({
 palette:{mode,primary:{main:mode==='dark'?'#818cf8':'#4f46e5'},secondary:{main:mode==='dark'?'#2dd4bf':'#0f766e'},
 background:{default:mode==='dark'?'#0b111b':'#f5f7fa',paper:mode==='dark'?'#121c2a':'#fff'},
 text:{primary:mode==='dark'?'#f8fafc':'#111827',secondary:mode==='dark'?'#b4c2d3':'#667085'},divider:mode==='dark'?'#2b3a4b':'#dde5ef'},
 shape:{borderRadius:12},typography:{fontFamily:'Inter, system-ui, sans-serif',button:{textTransform:'none',fontWeight:650},h4:{fontWeight:750,letterSpacing:'-.045em'},h6:{fontWeight:700,letterSpacing:'-.02em'}},
 components:{MuiCard:{defaultProps:{variant:'outlined'},styleOverrides:{root:{backgroundImage:'none'}}}}
})

const categories=['Audio','Lighting','LED Walls','Accessories','Other']
const vehicles=['L300','Truck 2','Other vehicle']
const transportActions:Action[]=['load','pack','checkin','supplierReturn']
const conditionActions:Action[]=['damage','repair','good']
const liveOnly=!(import.meta.env.DEV&&import.meta.env.VITE_INVENTORY_LIVE_UI==='false')
const empty=():State=>({items:[],events:[],reservations:[],movements:[]})
const initial=()=>{try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as State:structuredClone(demo)}catch{return structuredClone(demo)}}
const previewKey='legato-inventory-preview-session-v1'
const storedSession=()=>localStorage.getItem(previewKey)||crypto.randomUUID()
const freshItem=():Item=>({id:'',code:'',name:'',category:'Audio',kind:'individual',quantity:1,condition:'good',ownership:'owned'})
const formatTime=(s:string)=>new Date(s).toLocaleString()
export default function Inventory({standalone=false}:{standalone?:boolean}){
 const {user}=useAuth()
 const {pathname}=useLocation()
 const navigate=useNavigate()
 const focused=pathname==='/inventory/scan'
 const canManage=user?.role!=='crew'
 const appearance=useBusinessAppearance()
 const theme=useMemo(()=>buildTheme(appearance),[appearance])
 const [state,setState]=useState<State>(()=>liveOnly?empty():initial())
 const [connection,setConnection]=useState<Connection|null>(null)
 const [connectionOpen,setConnectionOpen]=useState(false)
 const [sessionCode,setSessionCode]=useState(storedSession)
 const connectionMode=liveOnly?'live':'preview'
 const [accessToken,setAccessToken]=useState('')
 const [pending,setPending]=useState<Command|null>(null)
 const [busy,setBusy]=useState(false)
 const activeRequest=useRef(false)
 const version=useRef(-1)
 const [tab,setTab]=useState('catalog')
 const [search,setSearch]=useState('')
 const [category,setCategory]=useState('All')
 const [owned,setOwned]=useState('All')
 const [eventId,setEventId]=useState(state.events.find(e=>!e.completed&&!e.cancelled)?.id||'')
 const [backfill,setBackfill]=useState(false)
 const [vehicle,setVehicle]=useState(vehicles[0])
 const [actor,setActor]=useState(user?.name||'')
 const [action,setAction]=useState<Action>('load')
 const [code,setCode]=useState('')
 const [itemId,setItemId]=useState('')
 const [qty,setQty]=useState('1')
 const [reason,setReason]=useState('')
 const [method,setMethod]=useState<'scan'|'manual'>('manual')
 const [cameraActive,setCamera]=useState(false)
 const camera=focused&&cameraActive
 const [scanCount,setScanCount]=useState(0)
 const [lastScan,setLastScan]=useState('')
 const [feedbackPause,setFeedbackPause]=useState(false)
 const feedbackTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 useEffect(()=>()=>clearTimeout(feedbackTimer.current),[])
 const celebrate=(message:string)=>{
  setLastScan(message);setFeedbackPause(true);clearTimeout(feedbackTimer.current)
  feedbackTimer.current=setTimeout(()=>setFeedbackPause(false),1200)
 }
 const closeCamera=()=>{setCamera(false);setScanCount(0);setLastScan('');setFeedbackPause(false);clearTimeout(feedbackTimer.current)}
 useEffect(()=>{if(!focused){setCamera(false);setFeedbackPause(false);clearTimeout(feedbackTimer.current)}},[focused])
 const scannerPanel=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(camera&&window.matchMedia('(max-width: 600px)').matches)scannerPanel.current?.scrollIntoView({block:'start',behavior:'instant'})},[camera,itemId])
 const audio=useRef<AudioContext|null>(null)
 useEffect(()=>()=>{void audio.current?.close().catch(()=>{})},[])
 const unlockAudio=()=>{
  try{if(!audio.current||audio.current.state==='closed')audio.current=new AudioContext();void audio.current.resume().catch(()=>{})}catch{/* audio is optional */}
 }
 const scanFeedback=()=>{
  try{if(audio.current?.state==='running'){const ctx=audio.current,o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;g.gain.setValueAtTime(.07,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.14);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+.15)}}catch{/* audio is optional */}
  try{navigator.vibrate?.(70)}catch{/* haptics are optional */}
 }
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [confirm,setConfirm]=useState(false)
 const [add,setAdd]=useState(false)
 const [draft,setDraft]=useState<Item>(freshItem)
 const [label,setLabel]=useState<Item|null>(null)
 const [qr,setQr]=useState('')
 const [qrError,setQrError]=useState(false)
 const [planQty,setPlanQty]=useState('1')
 const item=state.items.find(i=>i.id===itemId)
 const event=state.events.find(e=>e.id===eventId)
 const archived=!!(event?.completed||event?.cancelled)
 const eventOptions=state.events.filter(e=>backfill?e.completed||e.cancelled:!e.completed&&!e.cancelled)
 const eventAllowed=!!event&&archived===backfill&&!(action==='load'&&event.cancelled)
 const changeMode=()=>{setBackfill(v=>!v);setEventId('');setConfirm(false);setReason('');setError('');setNotice('')}
 const openScanner=()=>{closeCamera();clearSelection();setBackfill(false);setEventId(old=>state.events.some(e=>e.id===old&&!e.completed&&!e.cancelled)?old:'');setError('');setNotice('');navigate('/inventory/scan')}
 const leaveScanner=()=>{closeCamera();clearSelection();setBackfill(false);setEventId(old=>state.events.some(e=>e.id===old&&!e.completed&&!e.cancelled)?old:'');setError('');setNotice('');navigate('/inventory')}
 
 const balance=item?eventBalance(state,item.id,eventId):null
 const repetitive=state.movements.some(m=>m.itemId===itemId&&m.eventId===eventId&&m.action===action&&m.vehicle===vehicle&&m.quantity===Number(qty)&&Math.abs(Date.now()-Date.parse(m.recordedAt||m.timestamp))<30000)
 useEffect(()=>{setQr('');setQrError(false);if(!label)return;let active=true;QRCode.toDataURL(label.code,{width:300,margin:2}).then(v=>{if(active)setQr(v)}).catch(()=>{if(active)setQrError(true)});return()=>{active=false}},[label])
 const save=(next:State)=>{localStorage.setItem(key,JSON.stringify(next));setState(next)}
 const accept=(reply:Snapshot)=>{if(reply.version>=version.current){version.current=reply.version;setState(reply.state);setEventId(old=>reply.state.events.some(e=>e.id===old)?old:(liveOnly?'':reply.state.events.find(e=>!e.completed&&!e.cancelled)?.id||''))}}
 useEffect(()=>{
  if(!connection)return
  let running=true
  const controller=new AbortController()
  const timer=setInterval(()=>{if(activeRequest.current)return;requestInventory(connection,undefined,controller.signal).then(reply=>{if(running)accept(reply)}).catch(()=>{})},10000)
  return()=>{running=false;clearInterval(timer);controller.abort()}
 },[connection])
 const attempt=async(fn:()=>void|Promise<void>)=>{
  if(activeRequest.current)return
  activeRequest.current=true;setBusy(true);setError('');setNotice('')
  try{await fn()}catch(e){setError(e instanceof Error?e.message:'Unable to save.')}finally{activeRequest.current=false;setBusy(false)}
 }
 const connect=()=>attempt(async()=>{
  const next:Connection={mode:connectionMode,session:sessionCode.trim(),token:accessToken.trim()}
  if(next.mode==='preview'&&!/^[a-f0-9-]{36}$/i.test(next.session))throw Error('Enter a valid preview session code.')
  const reply=await requestInventory(next)
  version.current=-1;accept(reply);setConnection(next)
  if(next.mode==='preview')localStorage.setItem(previewKey,next.session)
  setPending(JSON.parse(localStorage.getItem(next.mode==='live'?('legato-inventory-live-pending-v2-'+user?.id):'legato-inventory-pending-'+next.session)||'null'))
  setAccessToken('')
  setConnectionOpen(false);setItemId('');setNotice('Connected to '+next.mode+' inventory.')
 })
 useEffect(()=>{
  if(!liveOnly)return
  const controller=new AbortController()
  const next:Connection={mode:'live',session:'',token:''}
  setBusy(true)
  requestInventory(next,undefined,controller.signal).then(reply=>{
    if(controller.signal.aborted)return
    accept(reply);setConnection(next)
    try{setPending(JSON.parse(localStorage.getItem('legato-inventory-live-pending-v2-'+user?.id)||'null'))}catch{setPending(null)}
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Unable to connect.')}).finally(()=>{if(!controller.signal.aborted)setBusy(false)})
  return()=>controller.abort()
 },[user?.id])
 const disconnect=()=>{if(pending||busy)return;closeCamera();setConnection(null);version.current=-1;setState(liveOnly?empty():initial());setEventId(liveOnly?'':initial().events.find(e=>!e.completed&&!e.cancelled)?.id||'');setItemId('');setCode('');setReason('');setLabel(null);setNotice(liveOnly?'Disconnected from live inventory.':'Using local demo data.')}
 const storePending=(command:Command|null)=>{
  setPending(command)
  if(connection){const k=connection.mode==='live'?('legato-inventory-live-pending-v2-'+user?.id):'legato-inventory-pending-'+connection.session;if(command)localStorage.setItem(k,JSON.stringify(command));else localStorage.removeItem(k)}
 }
 const apply=async(command:Command,local:()=>State)=>{
  if(!connection){if(liveOnly)throw Error('Connect live inventory before saving equipment.');save(local());return}
  if(pending)throw Error('Retry or discard the pending request first.')
  storePending(command)
  try{const result=await requestInventory(connection,command);accept(result);storePending(null)}
  catch(e){
   // A rejected command was not applied; for failures of uncertain delivery, preserve its ID for safe retry.
   if(e instanceof InventoryApiError&&e.status>=400&&e.status<500&&e.status!==401&&e.status!==403){storePending(null);try{accept(await requestInventory(connection))}catch{/* retain last snapshot */}}
   throw e
  }
 }
 const retry=()=>attempt(async()=>{
  if(!connection||!pending)return
  try{accept(await requestInventory(connection,pending));storePending(null);setNotice('Pending request synchronised.')
   if(pending.type==='move'){const movement=pending.payload;if(camera&&movement.method==='scan'){setScanCount(n=>n+1);celebrate(actions[movement.action]+' saved for '+(state.items.find(i=>i.id===movement.itemId)?.name||'equipment'));scanFeedback()}clearSelection()}}
  catch(e){if(e instanceof InventoryApiError&&e.status>=400&&e.status<500&&e.status!==401&&e.status!==403){storePending(null);try{accept(await requestInventory(connection))}catch{/* keep snapshot */}}throw e}
 })
 const clearSelection=()=>{setItemId('');setCode('');setQty('1');setReason('');setConfirm(false);setMethod('manual')}
 const startCamera=()=>{if(activeRequest.current||pending||!eventAllowed&&transportActions.includes(action))return;unlockAudio();clearSelection();setError('');setNotice('');setScanCount(0);setLastScan('');setCamera(true)}
 const findCode=(value:string,source:'scan'|'manual')=>{
  if(activeRequest.current||pending||feedbackPause||(source==='scan'&&itemId))return
  if(source==='manual')closeCamera()
  setCode(value);setMethod(source);setConfirm(false);setError('');setNotice('');setReason('')
  const found=state.items.find(i=>i.code.toLowerCase()===value.trim().toLowerCase())
  if(!found){setItemId('');setError('No equipment matches that code.');return}
  setItemId(found.id);setQty(['damage','repair','good'].includes(action)?String(found.quantity):'1');if(source==='manual')setNotice('Equipment selected. Confirm the quantity and action.')
 }
 const selectItem=(id:string)=>{closeCamera();setReason('');setItemId(id);setCode(state.items.find(i=>i.id===id)?.code||'');setMethod('manual');setQty(['damage','repair','good'].includes(action)?String(state.items.find(i=>i.id===id)?.quantity||1):'1');setConfirm(false);setError('')}
 const addMovement=()=>{if(camera)unlockAudio();return attempt(async()=>{
  if(!item)throw Error('Scan or choose equipment first.')
  if(transportActions.includes(action)&&!eventAllowed)throw Error('Choose an event in the correct mode before recording a movement.')
  if(backfill&&archived&&!reason.trim())throw Error('Enter a reason for this backfill.')
  
  if(repetitive&&!confirm)throw Error('This matches the last movement. Confirm it is an intentional additional transaction.')
  const m:Movement={id:crypto.randomUUID(),itemId,eventId,action,quantity:Number(qty),actor,vehicle,timestamp:new Date().toISOString(),reason:backfill&&archived?'[Backfill] '+reason.trim():reason.trim(),method}
  await apply({id:m.id,type:'move',payload:{...m,confirmedDuplicate:confirm}},()=>transact(state,m))
  const message=actions[action]+' saved for '+item.name
  if(camera&&method==='scan'){setScanCount(n=>n+1);celebrate(message);scanFeedback()}else setNotice(message)
  clearSelection()
 })}
 const createItem=()=>attempt(async()=>{
  if(!draft.name.trim())throw Error('Enter the equipment name.')
  if(!Number.isSafeInteger(draft.quantity)||draft.quantity<1||(draft.kind==='individual'&&draft.quantity!==1))throw Error('Individual assets require quantity one; other types require a positive integer.')
  if(draft.ownership==='rented'&&(!draft.supplier?.trim()||!draft.eventId))throw Error('Enter the supplier and rental event.')
  const id=crypto.randomUUID(), value={...draft,id,code:'LGT-'+id.toUpperCase(),name:draft.name.trim()}
  await apply({id,type:'register',payload:value},()=>({...state,items:[...state.items,value]}));setAdd(false);setNotice('Equipment registered. Open its QR label to print.')
 })
 const filtered=state.items.filter(i=>(category==='All'||i.category===category)&&(owned==='All'||i.ownership===owned)&&[i.name,i.code,i.supplier||''].some(v=>v.toLowerCase().includes(search.toLowerCase())))
 const active=state.items.filter(i=>i.condition==='good')
 const issues=state.items.filter(i=>i.condition!=='good'||i.labelDamaged)
 const missing=state.items.reduce((n,i)=>n+(i.kind==='consumable'?0:eventBalance(state,i.id,eventId).missing),0)

 const contextPanel=<Card sx={{p:2.5,display:focused&&camera?"none":undefined}}><Stack spacing={2}><Typography variant="h6">Event &amp; transport</Typography><TextField select label="Event" disabled={camera||busy||!!pending} value={eventOptions.some(e=>e.id===eventId)?eventId:""} onChange={e=>{setEventId(e.target.value);setConfirm(false)}}><MenuItem value="">Choose event</MenuItem>{eventOptions.map(e=><MenuItem key={e.id} value={e.id}>{e.name} · {e.start}{e.cancelled?' (cancelled)':e.completed?' (completed)':''}</MenuItem>)}</TextField><Button size="small" variant="text" disabled={busy||camera||!!pending} onClick={changeMode}>{backfill?"Back to active events":"Backfill completed / cancelled events"}</Button>{backfill&&<Alert severity="warning">Historical reconciliation only. A reason is required; the record keeps today’s actual save time.</Alert>}{!eventOptions.length&&<Typography variant="body2" color="text.secondary">No {backfill?"archived":"active"} events.</Typography>}{event&&<Typography color="text.secondary" variant="body2">{event.start} to {event.end}</Typography>}<Stack direction={{xs:'column',sm:'row'}} spacing={1.5}><TextField fullWidth label="Crew member" sx={{display:focused&&liveOnly?"none":undefined}} value={actor} disabled={liveOnly||!canManage||camera||busy||!!pending} onChange={e=>setActor(e.target.value)}/><TextField select fullWidth label="Vehicle" disabled={camera||busy||!!pending} value={vehicle} onChange={e=>{setVehicle(e.target.value);setConfirm(false)}}>{vehicles.map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField></Stack></Stack></Card>
 const capturePanel=<Card sx={{p:focused?{xs:1.75,sm:2.5}:2.5}}><Stack spacing={focused?1.35:2}>{(!focused||!camera)&&<Typography variant="h6">Capture a movement</Typography>}<TextField select sx={{display:focused&&camera?"none":undefined}} label="Action" disabled={camera||busy||!!pending} value={action} onChange={e=>{setAction(e.target.value as Action);if(item)setQty(conditionActions.includes(e.target.value as Action)?String(item.quantity):'1');setConfirm(false)}}>{Object.entries(actions).filter(([key])=>canManage||!['repair','good','labelReplaced'].includes(key)).map(([v,l])=><MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>{!camera?<><Button variant="contained" color="primary" size="large" startIcon={<FiCamera/>} onClick={focused?startCamera:openScanner} disabled={busy||!!pending||(focused&&transportActions.includes(action)&&!eventAllowed)}>{focused?"Scan QR code":"Open scanner"}</Button>{focused&&transportActions.includes(action)&&!eventAllowed&&<Typography variant="caption" color="text.secondary">Choose a valid event before scanning.</Typography>}</>:<><Box ref={scannerPanel} sx={{p:1.5,borderRadius:2,bgcolor:'action.hover',scrollMarginTop: "76px"}}><Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center",gap:1}}><Box><Typography sx={{fontWeight:700,fontSize:14}}>{actions[action]} · {vehicle}</Typography><Typography variant="caption" color="text.secondary">{event?.name||'Equipment maintenance'}</Typography></Box><Chip color="success" variant="outlined" size="small" label={scanCount+' saved'}/></Stack></Box><Box hidden={!!itemId} sx={{display:itemId?'none':'block'}}><Scanner onResult={v=>findCode(v,'scan')} onClose={closeCamera} paused={!!itemId||busy||!!pending||feedbackPause} saved={feedbackPause}/></Box>{lastScan&&!itemId&&<Box role="status" sx={{display:"flex",alignItems:"center",gap:1.25,p:1.6,borderRadius:2,bgcolor:theme.palette.mode==="dark"?"#143d2a":"#dcfce7",color:theme.palette.mode==="dark"?"#a7f3d0":"#166534",border:"1px solid",borderColor:"success.main"}}><FiCheckCircle size={30}/><Box><Typography sx={{fontWeight:800,fontSize:18}}>Movement saved</Typography><Typography variant="body2">{lastScan}</Typography></Box></Box>}{error&&<Alert severity="error">{error}</Alert>}{pending&&<Alert severity="warning" action={<Button disabled={busy} onClick={retry}>Retry</Button>}>Scan paused until the pending movement is synchronised.</Alert>}</>}<Stack direction="row" spacing={1} sx={{display:camera?"none":"flex"}}><TextField fullWidth label="Equipment code" value={code} onChange={e=>setCode(e.target.value)}/><Button variant="outlined" onClick={()=>findCode(code,'manual')}>Find</Button></Stack><TextField select sx={{display:camera?"none":"block"}} label="Or search catalogue" value={itemId} onChange={e=>selectItem(e.target.value)}><MenuItem value="">Choose equipment</MenuItem>{state.items.map(i=><MenuItem key={i.id} value={i.id}>{i.name} · {i.code}</MenuItem>)}</TextField>{item&&balance&&<>{camera&&<Box><Typography variant="caption" sx={{color:"success.main",fontWeight:700}}>QR recognized</Typography><Typography variant="h6">{item.name}</Typography></Box>}<Alert severity="info" sx={{py:camera ? .25 : undefined}}>{!camera&&item.name+": "}{balance.loaded} loaded, {balance.packed} packed, {balance.checked} checked in. {stock(state,item)} warehouse units; {otherReservations(state,item.id,eventId)} reserved elsewhere.</Alert>{item.labelDamaged&&<Alert severity="warning">QR label needs replacement.</Alert>}<Stack direction="row" sx={{alignItems:"center"}} spacing={1}>{camera&&item.quantity>1&&!conditionActions.includes(action)&&<Button aria-label="Decrease quantity" variant="outlined" disabled={Number(qty)<=1||busy||!!pending} onClick={()=>{setQty(String(Math.max(1,Number(qty)-1)));setConfirm(false)}} sx={{minWidth:48,minHeight:52}}><FiMinus/></Button>}<TextField fullWidth label="Quantity" type="number" value={qty} disabled={busy||!!pending} slotProps={{htmlInput:{min:1,max:item.quantity,step:1,inputMode:'numeric',readOnly:camera&&(item.quantity===1||conditionActions.includes(action))}}} onChange={e=>{setQty(e.target.value);setConfirm(false)}}/>{camera&&item.quantity>1&&!conditionActions.includes(action)&&<Button aria-label="Increase quantity" variant="outlined" disabled={Number(qty)>=item.quantity||busy||!!pending} onClick={()=>{setQty(String(Math.min(item.quantity,Number(qty)+1)));setConfirm(false)}} sx={{minWidth:48,minHeight:52}}><FiPlus/></Button>}</Stack><TextField label={backfill&&archived?'Reason for backfill (required)':method==='manual'?'Reason for manual entry (required)':'Notes / condition details'} value={reason} onChange={e=>setReason(e.target.value)} multiline minRows={camera?1:2} disabled={busy||!!pending}/>{repetitive&&<FormControlLabel control={<Checkbox checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>} label="I confirm this is an additional movement, not an accidental duplicate."/>}<Button variant="contained" color="secondary" size="large" disabled={busy||!!pending||(transportActions.includes(action)&&!eventAllowed)} onClick={addMovement}>Confirm {actions[action].toLowerCase()}</Button>{camera&&<Button startIcon={<FiX/>} disabled={busy||!!pending} onClick={()=>{clearSelection();setError('');setNotice('')}}>Skip item</Button>}{canManage&&!camera&&!focused&&<><Divider/><Typography sx={{fontWeight:700}}>Planned quantity</Typography><Stack direction="row" spacing={1}><TextField fullWidth label="Reserve units (0 to release)" type="number" value={planQty} onChange={e=>setPlanQty(e.target.value)}/><Button variant="outlined" disabled={busy||!!pending} onClick={()=>attempt(async()=>{const payload={eventId,itemId,quantity:Number(planQty)};await apply({id:crypto.randomUUID(),type:'reserve',payload},()=>reserve(state,payload));setNotice('Reservation updated.')})}>Reserve</Button></Stack></>}</>}</Stack></Card>
 if(focused)return <ThemeProvider theme={theme}><CssBaseline/><Box sx={{minHeight:'100dvh',bgcolor:'background.default',pb:4}}>
  <Box component="header" sx={{position:'sticky',top:0,zIndex:20,bgcolor:'background.paper',borderBottom:'1px solid',borderColor:'divider',px:{xs:1.5,md:3},py:1.25}}>
   <Stack direction="row" sx={{maxWidth:1120,mx:'auto',alignItems:'center',justifyContent:'space-between',gap:1}}>
    <Button startIcon={<FiArrowLeft/>} onClick={leaveScanner} disabled={busy} sx={{minHeight:44}}>Inventory</Button>
    <Typography component="h1" sx={{fontSize:{xs:18,md:22},fontWeight:800,letterSpacing:'-.035em'}}>Equipment scanner</Typography>
    <Box component="img" src="/legato-logo.png" alt="Legato" sx={{display:{xs:'none',sm:'block'},width:110,filter:appearance==='light'?'invert(1)':'none'}}/>
   </Stack>
  </Box>
  <Stack spacing={2} sx={{maxWidth:1120,mx:'auto',px:{xs:1.5,md:3},pt:2}}>
   {liveOnly&&!connection?<Card sx={{p:2.5}}>{busy?<Stack spacing={2} aria-label="Preparing inventory"><Skeleton width="55%" height={32}/><Skeleton variant="rounded" height={58}/><Skeleton variant="rounded" height={120}/></Stack>:<><Alert severity="error">{error||'Inventory is disconnected.'}</Alert><Button onClick={connect} sx={{mt:1}}>Retry connection</Button></>}</Card>:<>
    {pending&&!camera&&<Alert severity="warning" action={<Button disabled={busy} onClick={retry}>Retry</Button>}>A movement is awaiting delivery. Retry uses the same ID to prevent duplicate stock changes.</Alert>}
    {error&&!camera&&<Alert severity="error" onClose={()=>setError('')}>{error}</Alert>}
    {notice&&<Alert severity="success" onClose={()=>setNotice('')}>{notice}</Alert>}
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',md:'minmax(0,1.12fr) minmax(0,.88fr)'},gap:2,alignItems:'start'}}>
     <Stack spacing={2}>{contextPanel}{capturePanel}</Stack>
     <ScanChecklist state={state} eventId={eventId} action={action} vehicle={vehicle}/>
    </Box>
   </>}
  </Stack>
  <Dialog open={busy&&!!connection} aria-labelledby="scan-saving-title" maxWidth="xs" fullWidth slotProps={{paper:{sx:{borderRadius:3,p:3}},backdrop:{sx:{backdropFilter:'blur(5px)',bgcolor:'rgba(4,12,20,.72)'}}}}>
   <Stack spacing={2} role="status" aria-live="polite">
    <Typography id="scan-saving-title" variant="h6">Saving movement</Typography>
    <Typography variant="body2" color="text.secondary">Wait for the confirmation before scanning the next item.</Typography>
    <Skeleton variant="rounded" height={50} animation="wave"/><Skeleton width="75%" animation="wave"/>
   </Stack>
  </Dialog>
 </Box></ThemeProvider>
 return <ThemeProvider theme={theme}><CssBaseline/><Box sx={{minHeight:'100dvh',bgcolor:'background.default',pb:5}}>
  {standalone&&<Box sx={{bgcolor:'background.paper',borderBottom:'1px solid',borderColor:'divider',px:2,py:1.4}}><Typography sx={{fontWeight:700}}>Legato Business Tools</Typography></Box>}
  <Stack spacing={2.5} sx={{maxWidth:1120,mx:'auto',px:{xs:2,md:4},pt:{xs:2.5,md:4}}}>
   <Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center",gap:1.5,flexWrap:"wrap"}}><Box><Typography variant="h4">Inventory</Typography><Typography color="text.secondary" sx={{mt:.5}}>Equipment, reservations and event movements.</Typography></Box>{(!liveOnly||connection)&&<Button startIcon={<FiCamera/>} variant="contained" onClick={openScanner}>Scan equipment</Button>}</Stack>
   <Card sx={{p:2}}><Stack spacing={1.5}><Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',gap:1}}><Box><Typography sx={{fontWeight:700}}>{connection ? (connection.mode==='preview'?'Shared preview':'Live inventory'):liveOnly?'Live inventory':'Local demo'}</Typography><Typography variant="body2" color="text.secondary">{connection ? (connection.mode==='preview'?'Sample data shared by devices using the same session code.':'Connected to the live inventory API.'):liveOnly?'Connect to the shared Legato equipment database. No data is stored as a local demo.':'Sample records on this device only. Connect a shared preview to test two devices.'}</Typography></Box><Chip size="small" color={connection?'success':'default'} label={connection?'Connected':liveOnly?'Disconnected':'Local'}/></Stack><Stack direction="row" spacing={1} sx={{flexWrap:'wrap'}}>{connection?<>{!liveOnly&&<Button disabled={busy||!!pending} variant="outlined" onClick={disconnect}>Disconnect</Button>}<Button disabled={busy} onClick={()=>attempt(async()=>{accept(await requestInventory(connection));setNotice('Inventory refreshed.')})}>Refresh</Button>{connection.mode==='preview'&&<Button onClick={()=>navigator.clipboard.writeText(connection.session).then(()=>setNotice('Preview session code copied.')).catch(()=>setError('Unable to copy session code.'))}>Copy session code</Button>}</>:<Button variant="outlined" onClick={()=>{setError('');if(liveOnly)void connect();else setConnectionOpen(true)}}>{liveOnly?'Retry connection':'Connect shared preview'}</Button>}</Stack>{busy&&<Skeleton animation='wave' variant='rounded' height={32} aria-label='Synchronising inventory'/>}{pending&&!camera&&<Alert severity="warning" action={<Button disabled={busy} onClick={retry}>Retry</Button>}>A request is awaiting delivery. Retry uses the same ID to prevent duplicate stock changes.</Alert>}</Stack></Card>
   {(!liveOnly||connection)&&<>
   <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(4,minmax(0,1fr))'},gap:1.5}}>
    {[['Catalogue',state.items.length,FiBox],['Available units',active.reduce((n,i)=>n+stock(state,i),0),FiCheckCircle],['Needs attention',issues.length,FiClipboard],['Event outstanding',missing,FiTruck]].map(([name,value,Icon])=><Card key={String(name)} sx={{p:2}}><Box sx={{color:'primary.main',mb:.5}}>{typeof Icon==='function'&&<Icon size={19}/>}</Box><Typography color="text.secondary" variant="body2">{String(name)}</Typography><Typography variant="h5" sx={{fontWeight:750}}>{String(value)}</Typography></Card>)}
   </Box>
   <Tabs value={tab} onChange={(_,v:string)=>{setTab(v);closeCamera();setError('');setNotice('')}} variant="scrollable" scrollButtons="auto" sx={{borderBottom:'1px solid',borderColor:'divider'}}><Tab value="catalog" label="Equipment"/><Tab value="operations" label="Event operations"/><Tab value="history" label="Activity"/></Tabs>
   {error&&!camera&&<Alert severity="error" onClose={()=>setError('')}>{error}</Alert>}{notice&&<Alert severity="success" onClose={()=>setNotice('')}>{notice}</Alert>}
   {tab==='catalog'&&<>
    <Stack direction={{xs:'column',sm:'row'}} spacing={1.2}><TextField fullWidth size="small" label="Search equipment" value={search} onChange={e=>setSearch(e.target.value)} slotProps={{input:{startAdornment:<FiSearch style={{marginRight:8}}/>}}}/><TextField select size="small" label="Category" value={category} onChange={e=>setCategory(e.target.value)} sx={{minWidth:150}}>{['All',...categories].map(c=><MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField><TextField select size="small" label="Ownership" value={owned} onChange={e=>setOwned(e.target.value)} sx={{minWidth:140}}>{['All','owned','rented'].map(c=><MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>{canManage&&<Button variant="contained" startIcon={<FiPlus/>} onClick={()=>{setDraft(freshItem());setAdd(true)}} sx={{whiteSpace:'nowrap'}}>Add equipment</Button>}</Stack>
    <Stack spacing={1.2}>{filtered.length===0&&<Typography color="text.secondary">{liveOnly&&state.items.length===0?'No equipment registered yet. Add your first asset.':'No matching equipment.'}</Typography>}{filtered.map(i=><Card component="article" aria-label={i.name} key={i.id} sx={{p:2}}><Stack spacing={1.1}><Stack direction="row" sx={{justifyContent:"space-between",alignItems:"flex-start",gap:1}}><Box sx={{minWidth:0}}><Typography variant="subtitle1" sx={{fontWeight:700}}>{i.name}</Typography><Typography variant="caption" color="text.secondary">{i.code} · {i.category} · {i.kind}</Typography>{i.supplier&&<Typography variant="body2" color="text.secondary">Rental: {i.supplier}</Typography>}</Box><Box sx={{textAlign:'right',flexShrink:0}}><Typography variant="h6">{i.condition==='good'?stock(state,i):0}/{i.quantity}</Typography><Typography variant="caption" color="text.secondary">available</Typography></Box></Stack><Stack direction="row" useFlexGap sx={{flexWrap:"wrap",gap:.6}}><Chip size="small" label={i.ownership} variant="outlined"/><Chip size="small" color={i.condition==='good'?'success':'warning'} label={i.condition}/>{i.labelDamaged&&<Chip size="small" color="warning" label="Replace QR label"/>}</Stack><Divider/><Stack direction="row" spacing={1} sx={{flexWrap:"wrap"}}><Button size="small" onClick={()=>setLabel(i)}>QR label</Button><Button size="small" onClick={()=>{selectItem(i.id);setTab('operations')}}>Manage equipment</Button></Stack></Stack></Card>)}</Stack>
   </>}
   {tab==='operations'&&<>
    {contextPanel}
    {capturePanel}
    <Card sx={{p:2.5}}><Typography variant="h6" sx={{mb:2}}>Event checklist</Typography><Stack spacing={1.5}>{state.items.filter(i=>state.reservations.some(r=>r.itemId===i.id&&r.eventId===eventId)||state.movements.some(m=>m.itemId===i.id&&m.eventId===eventId)).map(i=>{const b=eventBalance(state,i.id,eventId),p=state.reservations.find(r=>r.itemId===i.id&&r.eventId===eventId)?.quantity||0;return <Box key={i.id}><Typography sx={{fontWeight:700}}>{i.name}</Typography><Typography variant="body2" color="text.secondary">Planned {p} · Loaded {b.loaded} · Packed {b.packed} · Checked in {b.checked}</Typography><Stack direction="row" sx={{flexWrap:"wrap",gap:.5,mt:.5}}>{b.loaded!==p&&<Chip size="small" label={b.loaded>p?'Extra loaded':'Below plan'}/>}{i.kind!=='consumable'&&b.missing>0&&<Chip size="small" color="warning" label={b.missing+' not packed'}/>}{b.inReturnTransit>0&&<Chip size="small" color="info" label={b.inReturnTransit+' in return transit'}/>}{i.ownership==='rented'&&b.notReturnedToSupplier>0&&<Chip size="small" label={b.notReturnedToSupplier+' supplier return due'}/>}</Stack>{vehicles.map(v=>{const n=count(state,i.id,eventId,'pack',v)-count(state,i.id,eventId,'checkin',v);return n>0?<Typography key={v} variant="caption" sx={{display:"block"}}>{v}: {n} returning</Typography>:null})}<Divider sx={{mt:1.2}}/></Box>})}</Stack></Card>
   </>}
   {tab==='history'&&<Card sx={{p:2.5}}><Typography variant="h6" sx={{mb:2}}>Movement ledger</Typography>{state.movements.length===0&&<Typography color="text.secondary">No movements recorded yet.</Typography>}<Stack spacing={1.4}>{[...state.movements].reverse().map(m=><Box key={m.id}><Stack direction="row" sx={{justifyContent:"space-between",gap:1}}><Typography sx={{fontWeight:700}}>{actions[m.action]} · {m.quantity} × {state.items.find(i=>i.id===m.itemId)?.name}</Typography><Chip size="small" label={m.method}/></Stack><Typography color="text.secondary" variant="body2">{m.actor} · {m.vehicle} · {formatTime(m.timestamp)}</Typography>{m.reason&&<Typography variant="body2">{m.reason}</Typography>}<Divider sx={{mt:1}}/></Box>)}</Stack></Card>}
   </>}
   {liveOnly&&!connection&&error&&<Alert severity="error">{error}</Alert>}
  </Stack>
  <Dialog open={connectionOpen&&!liveOnly} onClose={()=>{if(!busy)setConnectionOpen(false)}} fullWidth maxWidth="xs"><DialogTitle>Connect inventory</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}>{error&&<Alert severity="error">{error}</Alert>}{liveOnly&&<Alert severity="info">Enter your inventory access key to connect securely to the shared database.</Alert>}{connectionMode==='preview'&&<><Alert severity="info">Use the same session code on two devices to test shared loading and returns. No real event or inventory records are changed.</Alert><TextField label="Preview session code" value={sessionCode} onChange={e=>setSessionCode(e.target.value)} multiline/><Button onClick={()=>setSessionCode(crypto.randomUUID())}>Generate new session</Button></>}<TextField type="password" label={connectionMode==='preview'?'Preview token (if configured)':'Inventory access token'} autoComplete="off" value={accessToken} onChange={e=>setAccessToken(e.target.value)}/></Stack></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setConnectionOpen(false)}>Cancel</Button><Button disabled={busy} variant="contained" onClick={connect} aria-label="Connect" aria-busy={busy}>{busy?<Skeleton animation="wave" width={64}/>: "Connect"}</Button></DialogActions></Dialog>
  <Dialog open={add} onClose={()=>setAdd(false)} fullWidth maxWidth="xs"><DialogTitle>Add equipment</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}>{error&&<Alert severity="error">{error}</Alert>}<TextField label="Name" value={draft.name} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/><TextField select label="Category" value={draft.category} onChange={e=>setDraft(d=>({...d,category:e.target.value}))}>{categories.map(c=><MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField><TextField select label="Tracking type" value={draft.kind} onChange={e=>setDraft(d=>({...d,kind:e.target.value as Kind,quantity:e.target.value==='individual'?1:d.quantity}))}>{['individual','quantity','kit','consumable'].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}</TextField><TextField label="Quantity" type="number" disabled={draft.kind==='individual'} value={draft.quantity} onChange={e=>setDraft(d=>({...d,quantity:Number(e.target.value)}))}/><TextField select label="Ownership" value={draft.ownership} onChange={e=>setDraft(d=>({...d,ownership:e.target.value as Item['ownership']}))}><MenuItem value="owned">Owned</MenuItem><MenuItem value="rented">External rental</MenuItem></TextField>{draft.ownership==='rented'&&<><TextField label="Supplier" value={draft.supplier||''} onChange={e=>setDraft(d=>({...d,supplier:e.target.value}))}/><TextField select label="Rental event" value={draft.eventId||''} onChange={e=>setDraft(d=>({...d,eventId:e.target.value}))}>{state.events.filter(e=>!e.completed&&!e.cancelled).map(e=><MenuItem key={e.id} value={e.id}>{e.name}</MenuItem>)}</TextField></>}</Stack></DialogContent><DialogActions><Button onClick={()=>setAdd(false)}>Cancel</Button><Button variant="contained" disabled={busy||!!pending} onClick={createItem} aria-label="Register" aria-busy={busy}>{busy?<Skeleton animation="wave" width={70}/>:"Register"}</Button></DialogActions></Dialog>
  <Dialog open={!!label} onClose={()=>setLabel(null)} fullWidth maxWidth="xs"><DialogTitle>Equipment QR label</DialogTitle><DialogContent><Stack sx={{alignItems:"center"}} spacing={1}>{qrError?<Alert severity='error'>Unable to generate QR label.</Alert>:!qr?<Skeleton variant='rounded' animation='wave' width='min(100%,300px)' height={250} aria-label='Generating QR label'/>:null}{qr&&<Box component="img" src={qr} alt={'QR for '+label?.code} sx={{width:'min(100%,300px)'}}/>}<Typography variant="h6">{label?.name}</Typography><Typography>{label?.code}</Typography><Typography variant="body2" color="text.secondary">Replacement uses the same equipment ID and code.</Typography></Stack></DialogContent><DialogActions>{qr&&<Button component="a" href={qr} download={label?.code+'.png'}>Save QR image</Button>}<Button onClick={()=>setLabel(null)}>Close</Button></DialogActions></Dialog>
 </Box></ThemeProvider>
}
