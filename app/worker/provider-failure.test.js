import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
import {engine} from './engine.js'

const origin='https://cards.example',owner='test-owner'
const draft=()=>({draft:crypto.randomUUID(),messages:['A picnic for N.'],ratios:[],finish:true})
const success=()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({
 name:'N',sign:'T',question:'',language:'en',theme:'pine',title:'Picnic',hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:0,finale:''
})}]}]})
const failure=(status,error={},delay='17')=>Response.json({error:{message:'private provider details',...error}},
 {status,headers:{'Retry-After':delay,'X-Request-ID':'private id'}})

async function setup(t,respond){
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture',
  OPENAI_API_KEY:'private-key',VOICE_CUTOFF:{create:async()=>({id:'test'})}
 })
 await env.setup()
 const requests=t.mock.method(globalThis,'fetch',respond)
 const post=(body,path='studio')=>worker.fetch(new Request(origin+'/api/'+path,{
  method:'POST',headers:{Origin:origin,'X-Dearly-Account':owner,'Content-Type':body instanceof Blob?body.type:'application/json'},
  body:body instanceof Blob?body:JSON.stringify(body)
 }),env,{},owner,{id:owner})
 return {post,requests,env}
}

async function expectFailure(response,status,code,delay=null){
 assert.equal(response.status,status)
 assert.equal(response.headers.get('Retry-After'),delay)
 assert.equal(response.headers.get('X-Request-ID'),null)
 const data=await response.json()
 assert.equal(data.code,code)
 assert.ok(data.error)
 assert.doesNotMatch(JSON.stringify(data),/private|fixture|Bearer|OpenAI|insufficient_quota|test-owner/i)
 return data.usage
}

function studioClock(t){
 let now=Date.now()
 const timeouts=[]
 t.mock.method(Date,'now',()=>now)
 t.mock.method(AbortSignal,'timeout',ms=>{
  timeouts.push(ms)
  return new AbortController().signal
 })
 return {timeouts,advance:ms=>{now+=ms}}
}

test('slow card creation uses xhigh effort, edits use high and share the remaining time with repairs',async t=>{
 const {timeouts,advance}=studioClock(t)
 const payloads=[]
 const {post}=await setup(t,async(_url,{body})=>{
  payloads.push(JSON.parse(body))
  if(payloads.length===1){
   advance(245000)
   return Response.json({output:[{content:[{type:'output_text',text:'{}'}]}]})
  }
  return success()
 })
 const card=draft()
 const created=await post(card)
 assert.equal(created.status,200)
 const edited=await post({...card,current:await created.json(),messages:['Change the sign-off']})
 assert.equal(edited.status,200)
 assert.deepEqual(timeouts,[300000,85000,300000])
 assert.ok(payloads[1].input.includes('"correction"'))
 assert.deepEqual(payloads.map(p=>p.reasoning.effort),['xhigh','xhigh','high'])
 for(const p of payloads){
  assert.equal(p.model,'gpt-6.3-astra')
  assert.equal(p.max_output_tokens,18000)
 }
})

test('a late interview handoff skips a repair with too little time left and allows a manual retry',async t=>{
 const {timeouts,advance}=studioClock(t)
 const {post,requests,env}=await setup(t,async()=>{
  if(timeouts.length>2)return success()
  advance(timeouts.length===1?40000:270000)
  const text=timeouts.length===1?'{"action":"finish","message":""}':'{}'
  return Response.json({output:[{content:[{type:'output_text',text}]}]})
 })
 const card={...draft(),interview:true,messages:['Who?','N']}
 const usage=await expectFailure(await post({...card,finish:false}),504,'provider_timeout')
 assert.equal(usage.cards.remaining,5)
 assert.deepEqual(timeouts,[45000,290000])
 assert.equal(JSON.parse(requests.mock.calls[0].arguments[1].body).reasoning,undefined)
 const retry=await post(card)
 assert.equal(retry.status,200)
 assert.equal((await retry.json()).usageLimits.cards.remaining,4)
 assert.deepEqual(timeouts,[45000,290000,300000])
 const row=await env.DB.prepare("SELECT sum(calls) AS calls FROM creator_budget WHERE owner=? AND kind='composition'").bind(owner).first()
 assert.equal(row.calls,2)
})

test('only provider-confirmed token limits get a private incomplete label, even without text',async t=>{
 const capped={status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}
 const cases=[
  [{...capped,output:[]},true],
  [{...capped,output:[{type:'reasoning'}]},true],
  [{...capped,output:[{content:[{type:'output_text',text:'{}'}]}]},true],
  [{stop_reason:'max_tokens',content:[]},true],
  [{status:'incomplete',incomplete_details:{reason:'private reason'},output:[]},false],
  [{status:'completed',output:[]},false]
 ]
 let reply
 const {env,requests,post}=await setup(t,async()=>Response.json(reply))
 for(const [result,limited] of cases){
  reply=result
  const provider=result.stop_reason?{DEARLY_PROVIDER:'anthropic',ANTHROPIC_API_KEY:'fixture'}:env
  await assert.rejects(engine.complete(provider,'Create a card',{},{},18000,{creative:true}),e=>{
   assert.equal(e.code,'provider_unavailable')
   assert.equal(e.status,502)
   assert.equal(e.logCode,limited?'provider_incomplete':undefined)
   assert.equal(e.timeoutSource,undefined)
   return true
  })
 }
 reply={...capped,output:[]}
 const response=await post(draft())
 assert.doesNotMatch(await response.clone().text(),/provider_incomplete|logCode|max_output_tokens/)
 const usage=await expectFailure(response,502,'provider_unavailable')
 assert.equal(usage.cards.remaining,5)
 assert.equal(requests.mock.callCount(),cases.length+1)
})

test('spending cap releases the first draft and an unsuccessful edit preserves all three changes',async t=>{
 const queue=[failure(429,{code:'insufficient_quota'}),success(),failure(429,{type:'rate_limit_error'}),success(),success(),success()]
 const {post,requests,env}=await setup(t,async()=>queue.shift())
 const card=draft()
 assert.equal((await expectFailure(await post(card),503,'provider_quota')).cards.remaining,5)
 assert.equal(requests.mock.callCount(),1)
 const initial=await post(card)
 assert.equal(initial.status,200)
 const current=await initial.json()
 assert.equal(current.usageLimits.cards.remaining,4)
 const edit=()=>post({...card,current,messages:['Make it warmer.']})
 assert.equal((await expectFailure(await edit(),429,'provider_rate_limit','17')).cards.remaining,4)
 assert.equal(requests.mock.callCount(),3)
 for(const remaining of [2,1,0]){
  const edited=await edit()
  assert.equal(edited.status,200)
  assert.equal((await edited.json()).remaining,remaining)
 }
 await expectFailure(await edit(),429,'local_limit')
 assert.equal(requests.mock.callCount(),6)
 const row=await env.DB.prepare("SELECT sum(calls) AS calls FROM creator_budget WHERE owner=? AND kind='composition'").bind(owner).first()
 assert.equal(row.calls,6)
})

test('key spending caps and exhausted credits pause AI without consuming a card',async t=>{
 const queue=['api_key_spend_limit_exceeded','credit_balance_exhausted','project_spend_limit_exceeded']
 const {post,requests}=await setup(t,async()=>failure(429,{code:queue.shift()}))
 for(let i=0;i<3;i++){
  const usage=await expectFailure(await post(draft()),503,'provider_quota')
  assert.equal(usage.cards.remaining,5)
 }
 assert.equal(requests.mock.callCount(),3)
})

test('service, network and malformed response errors are safe, single-attempt failures',async t=>{
 const cases=[
  [failure(400,{code:'billing_hard_limit_reached'}),503,'provider_quota'],
  [failure(429,{type:'insufficient_quota'}),503,'provider_quota'],
  [failure(429,{code:'rate_limit_exceeded'},'private'),429,'provider_rate_limit','60'],
  [failure(503),502,'provider_unavailable'],
  [failure(401),502,'provider_unavailable'],
  [new TypeError('private network failure'),502,'provider_unavailable'],
  [new DOMException('private timeout','TimeoutError'),504,'provider_timeout'],
  [failure(504),504,'provider_timeout'],
  [new Response('private malformed response'),502,'provider_unavailable'],
  [Response.json({status:'failed',error:{code:'insufficient_quota'}}),503,'provider_quota'],
  [Response.json({output:[null]}),502,'provider_unavailable'],
  [Response.json({output:[{content:[{type:'output_text',text:'{"private":'}]}]}),502,'provider_unavailable']
 ]
 let next
 const {post,requests}=await setup(t,async()=>{if(next instanceof Error)throw next;return next})
 for(const [index,[reply,status,code,retry]] of cases.entries()){
  next=reply
  const usage=await expectFailure(await post(draft()),status,code,retry)
  assert.equal(usage.cards.remaining,5)
  assert.equal(requests.mock.callCount(),index+1)
 }
})

test('voice, transcription and chat use the same safe failures while voice attempts still count',async t=>{
 const queue=[failure(429,{type:'insufficient_quota'}),...Array.from({length:9},()=>failure(429)),failure(503),failure(408)]
 const {post,requests}=await setup(t,async()=>queue.shift())
 const offer=()=>post({draft:crypto.randomUUID(),offer:'v=0\r\nm=audio 9'},'realtime')
 assert.equal((await expectFailure(await offer(),503,'provider_quota')).voice.remaining,9)
 for(let n=8;n>=0;n--)assert.equal((await expectFailure(await offer(),429,'provider_rate_limit','17')).voice.remaining,n)
 const blocked=await offer()
 assert.equal(blocked.status,429)
 assert.ok(Number(blocked.headers.get('Retry-After'))>0)
 assert.equal((await blocked.json()).code,'local_limit')
 const note=await post(new Blob(['private'],{type:'audio/webm'}),'voice?draft='+crypto.randomUUID())
 await expectFailure(note,502,'provider_unavailable')
 const chat=await post({...draft(),messages:['Who?', 'N'],interview:true,finish:false})
 await expectFailure(chat,504,'provider_timeout')
 assert.equal(requests.mock.callCount(),12)
})

test('exhausting only the conversation allowance permits review without another conversation request',async t=>{
 const {post,requests,env}=await setup(t,success)
 const body={...draft(),interview:true,messages:['Who?','N']}
 await env.DB.prepare("INSERT INTO creator_budget (owner,draft,kind,calls,touched) VALUES(?,?,'conversation',20,?)").bind(owner,body.draft,Date.now()).run()
 const blocked=await post({...body,finish:false,review:'now',deferPhotos:true})
 assert.equal(blocked.status,429)
 assert.equal((await blocked.json()).chatLimit,true)
 assert.equal(requests.mock.callCount(),0)
 const written=await post({...body,confirmedPlan:{story:'A picnic for N.',design:'A checked tablecloth.'}})
 assert.equal(written.status,200)
 assert.equal(requests.mock.callCount(),1)
})
