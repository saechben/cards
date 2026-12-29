import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'

const origin='https://cards.example'
async function setup(mode){
 const calls=[]
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:mode,GOOGLE_CLIENT_ID:'example',GOOGLE_CLIENT_SECRET:'fixture',
  STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',
  AUTH_LIMITER:{async limit(input){calls.push(input);return {success:false}}}
 })
 await env.setup()
 const request=(path,options={})=>worker.fetch(new Request(origin+path,options),env,{})
 return {env,calls,request}
}

for(const mode of ['public','walkthrough']){
 test(mode+' limits sign-in and callback before touching D1, sharing only the edge IP',async t=>{
  const {env,calls,request}=await setup(mode)
  const db=t.mock.method(env.DB,'prepare')
  const headers={'CF-Connecting-IP':'192.0.2.3','X-Forwarded-For':'198.51.100.1',cookie:'__Host-dearly-login='+'a'.repeat(43)}
  for(const path of ['/auth/login','/auth/callback?code=private-code&state='+'b'.repeat(43)]){
   const response=await request(path,{headers})
   assert.equal(response.status,429)
   assert.equal(response.headers.get('retry-after'),'60')
   assert.match(response.headers.get('cache-control'),/no-store/)
   assert.equal(response.headers.get('referrer-policy'),'no-referrer')
   if(mode==='walkthrough')assert.match(response.headers.get('x-robots-tag'),/noindex/)
   assert.doesNotMatch(await response.text(),/private-code|192\.0\.2\.3/)
  }
  assert.equal(db.mock.callCount(),0)
  assert.deepEqual(calls,[{key:'192.0.2.3'},{key:'192.0.2.3'}])
 })
 test(mode+' uses one fallback when the edge IP is absent and permits unbound local previews',async()=>{
  const {env,calls,request}=await setup(mode)
  await request('/auth/login',{headers:{'X-Forwarded-For':'192.0.2.2'}})
  await request('/auth/callback',{headers:{'X-Real-IP':'192.0.2.3'}})
  assert.deepEqual(calls,[{key:'unknown'},{key:'unknown'}])
  env.AUTH_LIMITER.limit=async()=>({success:true})
  assert.equal((await request('/auth/login')).status,303)
  delete env.AUTH_LIMITER
  assert.equal((await request('/auth/login')).status,303)
 })
 test(mode+' leaves logout and delivery routes on their existing access checks',async()=>{
  const {calls,request,env}=await setup(mode)
  const headers={Origin:origin,'Content-Type':'application/json'}
  assert.equal((await request('/auth/logout',{method:'POST',headers})).status,200)
  const body=JSON.stringify({type:'checkout.session.completed',livemode:false,data:{object:{}}})
  const ts=Math.floor(Date.now()/1000)
  const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(ts+'.'+body).digest('hex')
  const hook=await request('/api/stripe-hook',{method:'POST',headers:{...headers,'Stripe-Signature':'t='+ts+',v1='+mac},body})
  assert.equal(hook.status,mode==='public'?200:401)
  const open=await request('/api/open',{method:'POST',headers,body:JSON.stringify({token:crypto.randomUUID()})})
  assert.equal(open.status,mode==='public'?404:401)
  assert.deepEqual(calls,[])
 })
}
