import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/inventory-proxy.js'
const request=async(mode,env={})=>{
 const prior={...process.env}, original=globalThis.fetch
 const requests=[]
 let status,body
 try {
   for(const key of ['VERCEL_ENV','INVENTORY_BACKEND_URL','INVENTORY_LIVE_BACKEND_URL','INVENTORY_VERCEL_BYPASS_SECRET'])delete process.env[key]
   Object.assign(process.env,env)
   globalThis.fetch=async (url,options)=>{requests.push({url:String(url),options});return new Response(JSON.stringify({state:{},version:0}),{status:200,headers:{'Content-Type':'application/json'}})}
   await handler({method:'GET',headers:{'x-inventory-mode':mode,cookie:'legato_session=test-only',origin:'https://legato-invoice-maker.vercel.app'}},{setHeader(){},status(value){status=value;return this},json(value){body=value;return this}})
   return {requests,status,body}
 } finally {
   for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key]
   Object.assign(process.env,prior)
   globalThis.fetch=original
 }
}
test('live inventory targets production, without preview bypass secret',async()=>{
 const r=await request('live',{VERCEL_ENV:'production',INVENTORY_BACKEND_URL:'https://example.invalid',INVENTORY_VERCEL_BYPASS_SECRET:'test-only'})
 assert.equal(r.status,200)
 assert.equal(r.requests[0].url,'https://legato-business-tools-backend.vercel.app/api/inventory')
 assert.equal(r.requests[0].options.headers.cookie,'legato_session=test-only')
 assert.equal(r.requests[0].options.headers['x-vercel-protection-bypass'],undefined)
})
test('preview deployments cannot forward live requests',async()=>{
 const r=await request('live',{VERCEL_ENV:'preview'})
 assert.equal(r.status,403)
 assert.equal(r.requests.length,0)
})
