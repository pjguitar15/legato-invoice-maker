const productionOrigin = 'https://legato-business-tools-backend.vercel.app'
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store')
  const preview = process.env.VERCEL_ENV === 'preview'
  const configured = process.env.LEGATO_BACKEND_URL || (!preview ? productionOrigin : '')
  const parts = Array.isArray(req.query.path) ? req.query.path : String(req.query.path || '').split('/')
  if (!['auth','events','schedule','health'].includes(parts[0]) || parts.some(p=>!p || p==='.' || p==='..' || p.includes('/') || p.includes('\\'))) return res.status(404).json({error:'Not found'})
  if (!['GET','POST','PUT','DELETE','PATCH'].includes(req.method)) return res.status(405).json({error:'Method not allowed'})
  try {
    const origin = new URL(configured)
    if (origin.protocol !== 'https:' || origin.username || origin.password || (preview && origin.origin === productionOrigin)) throw Error('Invalid backend')
    const target = new URL('/api/'+parts.map(encodeURIComponent).join('/'),origin.origin)
    for(const [key,value] of Object.entries(req.query))if(key!=='path')for(const v of Array.isArray(value)?value:[value])if(typeof v==='string')target.searchParams.append(key,v)
    const headers={}
    for(const key of ['cookie','origin','content-type'])if(typeof req.headers[key]==='string')headers[key]=req.headers[key]
    if(preview && process.env.LEGATO_VERCEL_BYPASS_SECRET)headers['x-vercel-protection-bypass']=process.env.LEGATO_VERCEL_BYPASS_SECRET
    const response = await fetch(target,{method:req.method,headers,body:req.method==='GET'||req.body==null?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body),redirect:'manual',signal:AbortSignal.timeout(30000)})
    if(response.status>=300&&response.status<400)return res.status(502).json({error:'Backend deployment authorization required.'})
    const cookies=response.headers.getSetCookie()
    if(cookies.length)res.setHeader('Set-Cookie',cookies)
    if(response.status===204)return res.status(204).end()
    const body=await response.json().catch(()=>null)
    if(body===null)return res.status(502).json({error:'Backend returned an invalid response.'})
    return res.status(response.status).json(body)
  }catch{return res.status(503).json({error:'Backend connection unavailable. Check deployment configuration.'})}
}
