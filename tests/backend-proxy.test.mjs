import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import handler from '../api/backend.js'
test('API rewrite targets concrete proxy function with slash-separated path',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
 assert.equal(config.rewrites.find(rule=>rule.source==='/api/:path*').destination,'/api/backend?path=:path*')
})
test('auth proxy forwards cookie and origin and relays Set-Cookie',async()=>{
 const original=globalThis.fetch,env=process.env.VERCEL_ENV,base=process.env.LEGATO_BACKEND_URL
 delete process.env.LEGATO_BACKEND_URL;process.env.VERCEL_ENV='production'
 let result,status,headers={}
 try{
  globalThis.fetch=async(url,options)=>{
   assert.equal(String(url),'https://legato-business-tools-backend.vercel.app/api/auth/login')
   assert.equal(options.headers.cookie,'legato_session=old')
   assert.equal(options.headers.origin,'https://legato-invoice-maker.vercel.app')
   assert.equal(options.body,JSON.stringify({email:'test@example.com'}))
   return new Response(JSON.stringify({user:{id:'test'}}),{status:200,headers:{'Set-Cookie':'legato_session=new; HttpOnly; Secure; SameSite=Lax; Path=/'}})
  }
  await handler({method:'POST',query:{path:'auth/login'},headers:{cookie:'legato_session=old',origin:'https://legato-invoice-maker.vercel.app','content-type':'application/json'},body:{email:'test@example.com'}},{setHeader(k,v){headers[k]=v},status(s){status=s;return this},json(v){result=v}})
  assert.equal(status,200);assert.match(headers['Set-Cookie'][0],/HttpOnly/);assert.equal(result.user.id,'test')
 }finally{globalThis.fetch=original;if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;if(base!==undefined)process.env.LEGATO_BACKEND_URL=base}
})
