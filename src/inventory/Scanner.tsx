import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material'
import { FiCamera, FiCheck, FiX } from 'react-icons/fi'

type Props = { onResult:(code:string)=>void; onClose:()=>void; paused:boolean; saved?:boolean }

export default function Scanner({onResult,onClose,paused,saved=false}:Props){
 const video=useRef<HTMLVideoElement>(null)
 const latest=useRef({onResult,paused})
 useEffect(()=>{latest.current={onResult,paused}},[onResult,paused])
 const [error,setError]=useState(()=>typeof navigator.mediaDevices?.getUserMedia==='function'?'':'Camera requires HTTPS and browser permission.')
 const [ready,setReady]=useState(false)
 useEffect(()=>{
  let active=true, stream:MediaStream|undefined, frame=0, lastFrame=0
  let previousCode='', absentSince=0
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true})
  const scan=(now:number)=>{
   if(!active)return
   frame=requestAnimationFrame(scan)
   const el=video.current
   if(latest.current.paused||now-lastFrame<125||!el||!ctx||el.readyState<2||!el.videoWidth)return
   lastFrame=now
   const width=Math.min(el.videoWidth,960),height=Math.round(el.videoHeight*width/el.videoWidth)
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   ctx.drawImage(el,0,0,width,height)
   const im=ctx.getImageData(0,0,width,height)
   const qr=jsQR(im.data,width,height,{inversionAttempts:'attemptBoth'})
   if(!qr){
    if(!absentSince)absentSince=now
    if(now-absentSince>=650)previousCode=''
    return
   }
   absentSince=0
   const value=qr.data.trim()
   const normalized=value.toLowerCase()
   // Keep a visible sticker from firing repeatedly, even after confirmation.
   // A different code can be captured immediately; the same code must leave the frame.
   if(!normalized||normalized===previousCode)return
   previousCode=normalized
   latest.current.onResult(value)
  }
  navigator.mediaDevices?.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false}).then(async s=>{
   if(!active){s.getTracks().forEach(t=>t.stop());return}
   stream=s;if(!video.current){s.getTracks().forEach(t=>t.stop());return}
   video.current.srcObject=s;await video.current.play()
   if(active){setReady(true);frame=requestAnimationFrame(scan)}
  }).catch(()=>{stream?.getTracks().forEach(t=>t.stop());if(active)setError('Camera unavailable. Close the camera and enter the equipment code manually.')})
  return()=>{active=false;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop())}
 },[])
 return <Stack spacing={1.2}>
  <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",gap:1}}>
   <Typography sx={{fontSize:13,fontWeight:700,display:'flex',alignItems:'center',gap:.8,color:paused?'success.main':'text.primary'}}>
    {paused?<FiCheck/>:<FiCamera/>}{saved?'Movement saved':paused?'Scan paused':'Continuous scanner'}
   </Typography>
   <Button size="small" startIcon={<FiX/>} onClick={onClose}>Close camera</Button>
  </Stack>
  {error&&<Alert severity="warning">{error}</Alert>}
  {!ready&&!error&&<Skeleton animation="wave" variant="rounded" height={200} aria-label="Starting camera"/>}
  <Box sx={{display:ready?'block':'none',position:'relative',overflow:'hidden',borderRadius:2,bgcolor:'#101827',height:paused?{xs:120,sm:160}:{xs:220,sm:280}}}>
   <Box component="video" ref={video} muted playsInline sx={{width:'100%',height:'100%',objectFit:'contain',opacity:paused ? .55 : 1,transition:'opacity .15s'}}/>
   <Box aria-hidden="true" sx={{position:'absolute',width:paused?'min(45%, 92px)':'min(58%, 185px)',aspectRatio:'1',left:'50%',top:'50%',transform:'translate(-50%,-50%)',border:'2px solid',borderColor:paused?'#4ade80':'#fff',borderRadius:3,boxShadow:'0 0 0 1000px #0003',pointerEvents:'none'}}/>
  </Box>
  <Typography variant="caption" role="status" sx={{color:'text.secondary',textAlign:'center'}}>{saved?'Ready for the next item shortly.':paused?'Confirm or skip the selected equipment.':'Point at the QR label, then move to the next item.'}</Typography>
 </Stack>
}
