import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'
import {StudioJob} from './studio-job.js'

const origin='https://postcard.example'
const draft=()=>({draft:crypto.randomUUID(),job:crypto.randomUUID(),finish:true,ratios:[],messages:['private interview']})
const success=(title='Picnic')=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({
 name:'N',sign:'T',question:'',language:'en',theme:'pine',title,hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:0,finale:''
})}]}]})

// Keep the real preview session, Worker, job, studio and allowance database.
// Only the object namespace and upstream HTTP service are stand-ins.
async function setup(t,respond=()=>success()){
 const logs=[],objects=new Map(),tasks=[],alarms=[],pollStarted=Promise.withResolvers()
 const provider=t.mock.method(globalThis,'fetch',respond)
 for(const level of ['log','warn','error'])t.mock.method(console,level,event=>logs.push(event))
 const password=randomBytes(32).toString('base64url')
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',OPENAI_API_KEY:'private-key',
  PREVIEW_PASSWORD_HASH:createHash('sha256').update(password).digest('hex'),
  AUTH_LIMITER:{limit:async()=>({success:true})},
  CREATOR_LIMITER:{limit:async()=>({success:true})},
  STUDIO_JOBS:{idFromName:name=>name,get(id){
   if(!objects.has(id))objects.set(id,new StudioJob({
    waitUntil:task=>tasks.push(task),storage:{setAlarm:async when=>alarms.push(when)}
   },env))
   return {fetch(url,init){
    const reply=objects.get(id).fetch(new Request(url,init))
    if(url.endsWith('/poll'))pollStarted.resolve()
    return reply
   }}
  }}
 })
 await env.setup()
 const request=(path,init)=>worker.fetch(new Request(origin+path,init),env,{})
 async function login(){
  const res=await request('/auth/preview',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password})})
  assert.equal(res.status,303)
  const cookie=res.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')
  const config=await (await request('/api/config',{headers:{cookie}})).json()
  assert.equal(config.resumable,true)
  const scope=config.account.scope
  const post=(route,body,headers)=>request('/api/'+route,{
   method:'POST',headers:{Origin:origin,cookie,'X-Dearly-Account':scope,'Content-Type':'application/json',...headers},
   body:JSON.stringify(body)
  })
  return {scope,start:(card,headers)=>post('studio',card,headers),
   poll:({draft,job},headers)=>post('studio-job',{draft,job},headers),
   ack:({draft,job},headers)=>post('studio-job',{draft,job,ack:true},headers)}
 }
 const user=await login()
 logs.length=0
 return {...user,login,logs,objects,provider,env,tasks,alarms,pollStarted:pollStarted.promise}
}

test('job creation, polling and acknowledgement require the same session scope and origin',async t=>{
 const {start,poll,ack,login,scope,objects,provider}=await setup(t)
 const other=await login(),card=draft()
 assert.notEqual(scope,other.scope)
 for(const send of [start,poll,ack]){
  assert.equal((await send(card,{cookie:''})).status,401)
  assert.equal((await send(card,{'X-Dearly-Account':other.scope})).status,401)
  assert.equal((await send(card,{Origin:'https://elsewhere.example'})).status,403)
  assert.equal((await send({...card,job:'bad'})).status,400)
 }
 assert.equal((await start({...card,finish:false})).status,400)
 assert.equal((await start({...card,previewOnly:true})).status,400)
 assert.equal(objects.size,0)
 assert.equal(provider.mock.callCount(),0)
 assert.equal((await start(card)).status,202)
 const hidden=await other.poll(card)
 assert.equal(hidden.status,410)
 assert.equal((await hidden.json()).code,'job_missing')
 await other.ack(card)
 for(const key of ['job','draft'])assert.equal((await poll({...card,[key]:crypto.randomUUID()})).status,410)
 assert.equal((await poll(card)).status,200)
 assert.equal(provider.mock.callCount(),1)
})

test('polling uses its own limit and can recover an existing result while new generation is paused',async t=>{
 const {start,poll,scope,env,provider}=await setup(t)
 const keys=[],card=draft()
 env.CREATOR_LIMITER.limit=async({key})=>{keys.push(key);return {success:keys.length!==2}}
 assert.equal((await start(card)).status,202)
 env.PAUSE_AI='yes'
 assert.equal((await start(draft())).status,503)
 const limited=await poll(card)
 assert.equal(limited.status,429)
 assert.equal(limited.headers.has('X-Dearly-Job'),false)
 assert.equal((await poll(card)).status,200)
 assert.deepEqual(keys,[scope,'poll:'+scope,'poll:'+scope])
 assert.equal(provider.mock.callCount(),1)
})

test('a reloaded client can resume a slow job and safely repeat both reads and acknowledgements',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const upstream=Promise.withResolvers()
 const {start,poll,ack,pollStarted,provider,tasks,logs,objects,alarms}=await setup(t,()=>upstream.promise)
 const card=draft()
 const starts=await Promise.all([start(card),start(card)])
 assert.deepEqual(starts.map(r=>r.status),[202,202])
 assert.equal(tasks.length,1)
 assert.equal(alarms.length,1)
 assert.equal(typeof alarms[0],'number')
 const job=[...objects.values()][0]
 let released=false
 const guard=job.alarm().then(()=>{released=true})
 const pending=poll(card)
 await pollStarted
 t.mock.timers.tick(10000)
 const first=await pending
 assert.equal(first.status,202)
 assert.deepEqual(await first.json(),{pending:true})
 assert.equal(provider.mock.callCount(),1)
 assert.equal(released,false)
 upstream.resolve(success())
 await guard
 assert.equal(released,true)
 await job.alarm()
 await new StudioJob({},{}).alarm()
 const result=await poll(card)
 assert.equal(result.status,200)
 assert.equal(result.headers.get('X-Dearly-Job'),'complete')
 assert.match(result.headers.get('Cache-Control'),/no-store/)
 const data=await result.json()
 assert.equal(data.pages[0].title,'Picnic')
 assert.equal(data.usageLimits.cards.remaining,4)
 await start(card)
 assert.deepEqual(await (await poll(card)).json(),data)
 assert.deepEqual(logs.map(e=>[e.route,e.stage,e.code]),[['/api/studio','composition','ok']])
 assert.doesNotMatch(JSON.stringify(logs),/Picnic|guest:|private|Bearer/)
 for(let i=0;i<2;i++)assert.deepEqual(await (await ack(card)).json(),{ack:true})
 assert.equal((await poll(card)).status,410)
 await start(card)
 assert.equal((await poll(card)).status,410)
 assert.equal(tasks.length,1)
 assert.equal(provider.mock.callCount(),1)
})

test('replaying an edit after refresh spends one change and no additional card slot',async t=>{
 const {start,poll,ack,provider,logs}=await setup(t)
 const card=draft()
 await start(card)
 const current=await (await poll(card)).json()
 await ack(card)
 provider.mock.mockImplementationOnce(()=>success('Afternoon'))
 const edit={...card,job:crypto.randomUUID(),finish:false,current,messages:['Retitle it.']}
 await Promise.all([start(edit),start(edit)])
 const update=await (await poll(edit)).json()
 assert.equal(update.pages[0].title,'Afternoon')
 assert.equal(update.remaining,2)
 assert.equal(update.usageLimits.cards.remaining,4)
 assert.deepEqual(await (await poll(edit)).json(),update)
 assert.deepEqual(logs.map(e=>e.stage),['composition','pickup','edit'])
 assert.equal(logs[1].code,'preview_saved')
 assert.equal(logs[1].ref,logs[0].ref)
 assert.equal(provider.mock.callCount(),2)
})

test('a timeout keeps one support code across polls and refunds the card before an explicit retry',async t=>{
 const {start,poll,provider,logs,scope,env}=await setup(t)
 provider.mock.mockImplementationOnce(()=>Response.json({error:{message:'private upstream details'}},{status:504}))
 const card=draft()
 await start(card)
 const first=await poll(card),second=await poll(card)
 assert.equal(first.status,504)
 assert.equal(second.status,504)
 const ref=first.headers.get('X-Dearly-Ref')
 assert.match(ref,/^[a-f0-9]{12}$/)
 assert.equal(second.headers.get('X-Dearly-Ref'),ref)
 assert.equal(second.headers.get('X-Dearly-Job'),'complete')
 const error=await first.json()
 assert.equal(error.code,'provider_timeout')
 assert.equal(error.usage.cards.remaining,5)
 assert.deepEqual(await second.json(),error)
 assert.doesNotMatch(JSON.stringify(error),/private|timeoutSource|upstream/)
 assert.deepEqual(logs.map(e=>[e.ref,e.code,e.timeoutSource,e.stage]),[[ref,'provider_timeout','upstream','composition']])
 assert.equal(provider.mock.callCount(),1)
 const retry={...card,job:crypto.randomUUID()}
 await start(retry)
 assert.equal((await (await poll(retry)).json()).usageLimits.cards.remaining,4)
 assert.equal(provider.mock.callCount(),2)
 const attempts=await env.DB.prepare("SELECT sum(calls) AS calls FROM creator_budget WHERE owner=? AND kind='composition'").bind(scope).first()
 assert.equal(attempts.calls,2)
})

test('a token limit has a distinct server log label and a safe public failure',async t=>{
 const {start,poll,logs,provider}=await setup(t,()=>Response.json({
  status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[{type:'reasoning'}]
 }))
 const card=draft()
 await start(card)
 const result=await poll(card)
 assert.equal(result.status,502)
 const reply=await result.json()
 assert.equal(reply.code,'provider_unavailable')
 assert.equal(reply.usage.cards.remaining,5)
 assert.doesNotMatch(JSON.stringify(reply),/provider_incomplete|logCode|max_output_tokens/)
 assert.deepEqual(logs.map(e=>[e.ref,e.code]),[[result.headers.get('X-Dearly-Ref'),'provider_incomplete']])
 assert.equal(provider.mock.callCount(),1)
})

test('legacy previews keep their ten-minute deadline even when polled',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {start,poll,tasks,provider}=await setup(t)
 const card=draft()
 await start(card)
 await Promise.all(tasks)
 t.mock.timers.tick(599999)
 assert.equal((await poll(card)).status,200)
 t.mock.timers.tick(1)
 const expired=await poll(card)
 assert.equal(expired.status,410)
 assert.equal((await expired.json()).code,'job_expired')
 assert.equal(provider.mock.callCount(),1)
})

test('a client returning 10m13s after completion collects the original preview once and acknowledges it',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()})
 const {start,poll,ack,tasks,provider,logs,objects}=await setup(t,()=>{
  t.mock.timers.tick(189730)
  return success()
 })
 const card={...draft(),pickupMinutes:30}
 await start(card)
 await Promise.all(tasks)
 const object=[...objects.values()][0]
 t.mock.timers.tick(10*60000+13000)
 const response=await poll(card)
 assert.equal(response.status,200)
 assert.equal((await response.json()).pages[0].title,'Picnic')
 await ack(card)
 await ack(card)
 assert.equal(object.reply,null)
 t.mock.timers.tick(30*60000)
 assert.equal(provider.mock.callCount(),1)
 assert.deepEqual(logs.map(e=>e.code),['ok','preview_saved'])
 assert.equal(logs[0].ms,189730)
 assert.equal(logs[1].ref,logs[0].ref)
 assert.equal(logs[1].ms,613000)
 for(const sensitive of [card.job,card.draft,'Picnic','private interview'])assert.ok(!JSON.stringify(logs).includes(sensitive))
})

test('successful previews have a hard 30-minute cap distinct from the original generation time',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()})
 const {start,poll,provider,logs,tasks}=await setup(t,()=>{
  t.mock.timers.tick(120000)
  return success()
 })
 const card={...draft(),pickupMinutes:30}
 await start(card)
 await Promise.all(tasks)
 assert.equal((await poll(card)).status,200)
 for(const ms of [600000,600000,599999]){
  t.mock.timers.tick(ms)
  assert.equal((await poll(card)).status,200)
 }
 t.mock.timers.tick(1)
 assert.equal(logs.at(-1).code,'preview_unconfirmed')
 assert.equal(logs.at(-1).ms,1800000)
 assert.equal((await poll(card)).status,410)
 assert.equal(provider.mock.callCount(),1)
})

test('a late timer never delivers expired contents and a missing pickup is logged without identifiers',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()})
 const {start,poll,tasks,logs,objects}=await setup(t)
 const card={...draft(),pickupMinutes:30}
 await start(card)
 await Promise.all(tasks)
 t.mock.timers.setTime(Date.now()+1800001)
 assert.equal((await poll(card)).status,410)
 assert.equal([...objects.values()][0].reply,null)
 assert.equal(logs[1].code,'preview_unclaimed')
 assert.equal(logs[1].ref,logs[0].ref)
 assert.deepEqual(Object.keys(logs[1]).sort(),['code','message','ms','ref','stage'])
})
