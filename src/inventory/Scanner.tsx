import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material'
export default function Scanner({onResult,onClose}:{onResult:(code:string)=>void;onClose:()=>void}){
 const video=useRef<HTMLVideoElement>(null)
 const latest=useRef(onResult)
 useEffect(()=>{latest.current=onResult},[onResult])
 const [error,setError]=useState(()=>typeof navigator.mediaDevices?.getUserMedia==='function'?'':'Camera requires HTTPS and browser permission.')
 const [ready,setReady]=useState(false)
 useEffect(()=>{
  let active=true, stream:MediaStream|undefined, frame=0
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true})
  const scan=()=>{
   if(!active)return
   const el=video.current
   if(el&&ctx&&el.readyState>=2&&el.videoWidth){
    canvas.width=Math.min(el.videoWidth,720);canvas.height=Math.round(el.videoHeight*canvas.width/el.videoWidth)
    ctx.drawImage(el,0,0,canvas.width,canvas.height)
    const im=ctx.getImageData(0,0,canvas.width,canvas.height)
    const qr=jsQR(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'})
    if(qr){active=false;stream?.getTracks().forEach(t=>t.stop());latest.current(qr.data);return}
   }
   frame=requestAnimationFrame(scan)
  }
  navigator.mediaDevices?.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false}).then(async s=>{
   if(!active){s.getTracks().forEach(t=>t.stop());return}
   stream=s;if(!video.current)return
   video.current.srcObject=s;await video.current.play();if(active){setReady(true);scan()}
  }).catch(()=>{if(active)setError('Camera unavailable. Use the equipment code instead.')})
  return()=>{active=false;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop())}
 },[])
 return <Stack spacing={2}>{error&&<Alert severity="warning">{error}</Alert>}{!ready&&!error&&<Skeleton animation="wave" variant="rounded" height={200} aria-label="Starting camera"/>}<Box component="video" ref={video} muted playsInline sx={{display:ready?'block':'none',width:'100%',maxHeight:320,background:'#111827',borderRadius:2,objectFit:'cover'}}/><Button onClick={onClose}>Close camera</Button></Stack>
}
