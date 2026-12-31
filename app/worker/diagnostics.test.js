import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import worker from './cloudflare.js'
import {services} from '../dev.mjs'

const origin='https://postcard.example'
async function setup(t){
 const logs=[],limits=[]
 const provider=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 for(const level of ['log','warn','error'])t.mock.method(console,level,(...args)=>logs.push({level,args}))
 const password=randomBytes(32).toString('base64url')
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',OPENAI_API_KEY:'private-key',
  PREVIEW_PASSWORD_HASH:createHash('sha256').update(password).digest('hex'),
  AUTH_LIMITER:{limit:async()=>({success:true})},
  CREATOR_LIMITER:{limit:async({key})=>{limits.push(key);return {success:true}}}
 })
 await env.setup()
 const request=(path,init)=>worker.fetch(new Request(origin+path,init),env,{})
 const post=(path,headers,body)=>request(path+'?token=private-query',{
  method:'POST',headers:{Origin:origin,'CF-Connecting-IP':'192.0.2.5','X-Dearly-Ref':'private-ref',...headers},body
 })
 const login=(value=password)=>post('/auth/preview',{},new URLSearchParams({password:value}))
 async function signIn(){
  const response=await login()
  assert.equal(response.status,303)
  const cookie=response.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')
  const config=await request('/api/config',{headers:{cookie}})
  assert.equal(config.status,200)
  const {account}=await config.json()
  assert.deepEqual(logs.map(entry=>entry.args[0].code),['ok'])
  logs.length=0
  return {cookie,scope:account.scope}
 }
 function verify(response,route,code,stage,extra={}){
  const ref=response.headers.get('X-Dearly-Ref')
  assert.match(ref,/^[a-f0-9]{12}$/)
  assert.equal(logs.length,1)
  const {ms}=logs[0].args[0]
  assert.ok(Number.isFinite(ms)&&ms>=0)
  assert.deepEqual(logs.pop(),{level:'warn',args:[{message:'dearmemori',ref,route,status:response.status,code,stage,ms,...extra}]})
  return ref
 }
 return {env,post,login,signIn,provider,limits,verify,logs}
}

test('voice startup records bounded timing without a transcript or account identifier',async t=>{
 const {post,signIn,logs}=await setup(t)
 const {cookie}=await signIn()
 const timing=value=>post('/api/diagnostic',{cookie,'X-Dearly-Issue':'voice_startup','X-Dearly-Ms':value})
 assert.equal((await timing('800')).status,204)
 const [{level,args:[event]}]=logs
 assert.equal(level,'log')
 assert.equal(event.stage,'voice_startup')
 assert.equal(event.startupMs,800)
 for(const value of ['60001','1.8','private-text'])assert.equal((await timing(value)).status,400)
 assert.doesNotMatch(JSON.stringify(logs),/private-|guest:|192\.0\.2\.5/)
})

test('wrong preview password gets a reference and a fixed denial log without password, IP or query',async t=>{
 const {env,login,verify}=await setup(t)
 const denied=await login('private-wrong-password')
 assert.equal(denied.status,303)
 assert.equal(denied.headers.get('Location'),origin+'/#password-error')
 assert.equal(denied.headers.get('Set-Cookie'),null)
 const first=verify(denied,'/auth/preview','login_denied')
 env.AUTH_LIMITER.limit=async()=>{throw Error('private upstream detail')}
 const outage=await login()
 assert.equal(outage.status,503)
 assert.notEqual(verify(outage,'/auth/preview','service_error'),first)
 assert.doesNotMatch(await outage.text(),/private upstream detail|192\.0\.2\.5|private-query/)
})

test('an authenticated, bodyless, allowlisted browser report is logged once under a separate limit',async t=>{
 const {env,post,signIn,limits,verify}=await setup(t)
 const {cookie,scope}=await signIn()
 const report=()=>post('/api/diagnostic',{cookie,'X-Dearly-Issue':'storage'})
 const accepted=await report()
 assert.equal(accepted.status,204)
 assert.equal(await accepted.text(),'')
 verify(accepted,'/api/diagnostic','browser_error','storage')
 assert.deepEqual(limits,['issues:'+scope])
 const empty=await post('/api/diagnostic',{cookie,'X-Dearly-Issue':'storage','Content-Length':'0'},'')
 assert.equal(empty.status,204)
 verify(empty,'/api/diagnostic','browser_error','storage')
 env.CREATOR_LIMITER.limit=async()=>({success:false})
 const limited=await report()
 assert.equal(limited.status,429)
 verify(limited,'/api/diagnostic','throttled')
})

test('voice failures accept only known categories without diagnostic text',async t=>{
 const {post,signIn,verify}=await setup(t)
 const {cookie}=await signIn()
 for(const event of ['voice_transport','voice_review_timeout','voice_transcript','voice_provider']){
  verify(await post('/api/diagnostic',{cookie,'X-Dearly-Issue':event}),'/api/diagnostic','browser_error',event)
 }
 verify(await post('/api/diagnostic',{cookie,'X-Dearly-Issue':'voice_private_details'}),'/api/diagnostic','request_rejected')
})

test('untrusted issue labels, request bodies and unauthenticated reports cannot insert browser events',async t=>{
 const {post,signIn,limits,verify}=await setup(t)
 const {cookie}=await signIn()
 const report=(event,headers={},body)=>post('/api/diagnostic',{cookie,'X-Dearly-Issue':event,...headers},body)
 for(const [reply,status,code] of [
  [()=>report('private-message-at-example.test'),400,'request_rejected'],
  [()=>report('provider_quota'),400,'request_rejected'],
  [()=>report('runtime',{},'private stack trace'),400,'request_rejected'],
  [()=>report('runtime',{Origin:'https://other.example'}),403,'request_rejected'],
  [()=>report('runtime',{cookie:''}),401,'signed_out']
 ]){
  const rejected=await reply()
  assert.equal(rejected.status,status)
  verify(rejected,'/api/diagnostic',code)
 }
 assert.deepEqual(limits,[])
})

test('only logs distinguish a local studio deadline from upstream HTTP timeouts',async t=>{
 const {post,signIn,verify,provider}=await setup(t)
 const {cookie,scope}=await signIn()
 const draft=crypto.randomUUID()
 const send=()=>post('/api/studio',{cookie,'Content-Type':'application/json','X-Dearly-Account':scope},
  JSON.stringify({draft,finish:true,ratios:[],messages:['private text']}))
 for(const status of [408,504,null]){
  if(status)provider.mock.mockImplementationOnce(async()=>Response.json({error:{message:'private',timeoutSource:'private'}},{status}))
  else{
   t.mock.method(AbortSignal,'timeout',()=>AbortSignal.abort(new DOMException('private','TimeoutError')))
   provider.mock.mockImplementationOnce(async(_url,{signal})=>signal.throwIfAborted())
  }
  const response=await send()
  assert.equal(response.status,504)
  const body=await response.json()
  assert.equal(body.code,'provider_timeout')
  assert.doesNotMatch(JSON.stringify(body),/private|timeoutSource|deadline|upstream/)
  verify(response,'/api/studio',body.code,'composition',{timeoutSource:status?'upstream':'deadline'})
 }
 assert.equal(provider.mock.callCount(),3)
})

test('a provider spending error has the same safe code and reference at the studio edge and in logs',async t=>{
 const {post,signIn,verify,provider}=await setup(t)
 const {cookie,scope}=await signIn()
 provider.mock.mockImplementation(async()=>Response.json({
  error:{code:'insufficient_quota',message:'private billing and provider details'}
 },{status:429,headers:{'X-Request-ID':'private-provider-id'}}))
 const draft=crypto.randomUUID()
 const response=await post('/api/studio',{cookie,'Content-Type':'application/json','X-Dearly-Account':scope},
  JSON.stringify({draft,finish:true,ratios:[],messages:['private interview text']}))
 assert.equal(response.status,503)
 assert.equal(provider.mock.callCount(),1)
 assert.equal(response.headers.get('X-Request-ID'),null)
 const data=await response.json()
 assert.equal(data.code,'provider_quota')
 assert.equal(data.usage.cards.remaining,5)
 assert.doesNotMatch(JSON.stringify(data),/private|insufficient_quota|guest:|Bearer/)
 verify(response,'/api/studio',data.code,'composition')
})
