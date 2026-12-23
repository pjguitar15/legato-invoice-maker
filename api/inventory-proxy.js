// Server-only Vercel function. Never expose a deployment-protection bypass secret via VITE_ variables.
const previewOrigin = 'https://legato-business-tools-backen-git-35129d-phils-projects-a4670a62.vercel.app'
const liveOrigin='https://legato-business-tools-backend.vercel.app'
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  if(!['GET','POST'].includes(req.method)){res.status(405).json({error:'Method not allowed'});return}
  const mode=req.headers['x-inventory-mode']||'preview'
  if(mode==='live'&&process.env.VERCEL_ENV==='preview'){res.status(403).json({error:'Live inventory is disabled in feature previews.'});return}
  let target
  try{
    const base=mode==='live'?(process.env.INVENTORY_LIVE_BACKEND_URL||liveOrigin):(process.env.INVENTORY_BACKEND_URL||previewOrigin)
    const url=new URL(base)
    if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid backend URL')
    target=new URL(req.method==='POST'?'/api/inventory/commands':'/api/inventory',url.origin)
  }catch{res.status(503).json({error:'Inventory backend URL is not configured correctly.'});return}
  const headers={}
  for(const key of ['x-inventory-mode','x-inventory-session','x-inventory-preview-token','cookie','origin'])if(typeof req.headers[key]==='string')headers[key]=req.headers[key]
  if(mode==='preview'&&process.env.INVENTORY_VERCEL_BYPASS_SECRET)headers['x-vercel-protection-bypass']=process.env.INVENTORY_VERCEL_BYPASS_SECRET
  if(req.method==='POST')headers['Content-Type']='application/json'
  try{
    const response=await fetch(target,{method:req.method,headers,body:req.method==='POST'?JSON.stringify(req.body):undefined,redirect:'manual',signal:AbortSignal.timeout(10000)})
    if([301,302,303,307,308].includes(response.status)||(response.status===401&&!response.headers.get('content-type')?.includes('application/json'))){
      res.status(503).json({error:'Inventory backend requires deployment authorization; check the inventory backend configuration.'});return
    }
    const raw=await response.text()
    let body
    try{body=JSON.parse(raw)}catch{res.status(502).json({error:'Inventory backend returned a non-JSON response.'});return}
    res.status(response.status).json(body)
  }catch{res.status(502).json({error:'Inventory backend is unreachable. Retry the pending request safely.'})}
}
