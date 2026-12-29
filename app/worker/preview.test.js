import test from 'node:test'
import assert from 'node:assert/strict'
import {previewRequest} from './preview.js'
import entry from './cloudflare.js'

test('private studio binding exposes only generation and model readiness, and is off on launch',async t=>{
 const env={OPENAI_API_KEY:'fake',SUPPORT_EMAIL:'hello@example.test',SELLER_ADDRESS:'Test Street 1',SELLER_NAME:'Example'}
 const call=(path,method='GET')=>previewRequest(new Request('https://studio.invalid'+path,{method}),env,{})
 for(const path of ['/api/checkout','/api/open','/api/orders','/api/assist','/auth/login'])assert.equal((await call(path,'POST')).status,404)
 assert.equal((await entry.fetch(new Request('https://studio.invalid/ready'),env,{})).status,403)
 const config=await (await call('/api/config')).json()
 assert.equal(config.service,'disabled')
 assert.equal(config.supportEmail,env.SUPPORT_EMAIL)
 assert.equal(config.address,undefined)
 assert.equal(config.seller,undefined)
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  assert.equal(url,'https://api.openai.com/v1/models')
  assert.equal(params.headers.Authorization,'Bearer fake')
  return Response.json({data:['gpt-6-luna','gpt-6.3-astra','gpt-realtime-1.5','unrelated'].map(id=>({id}))})
 })
 assert.deepEqual(await (await call('/ready')).json(),{configured:true,status:200,chat:true,writer:true,voice:true,transcription:false})
 env.DEARLY_MODE='public'
 assert.equal((await call('/api/studio','POST')).status,403)
})

test('the deployed model check never returns provider payloads or keys',async t=>{
 const {inspectModels}=await import('./readiness.js')
 assert.deepEqual(await inspectModels({}),{configured:false})
 const env={OPENAI_API_KEY:'fake',DEARLY_MODEL:'test-chat',DEARLY_CREATIVE_MODEL:'test-writer'}
 const responses=[
  new Response('private provider details',{status:401}),
  Response.json({data:['test-chat','test-writer','gpt-realtime-1.5','gpt-transcribe','private-model'].map(id=>({id}))}),
  new Response('malformed provider response')
 ]
 t.mock.method(globalThis,'fetch',async()=>responses.shift())
 assert.deepEqual(await inspectModels(env),{configured:true,status:401})
 assert.deepEqual(await inspectModels(env),{configured:true,status:200,chat:true,writer:true,voice:true,transcription:true})
 assert.deepEqual(await inspectModels(env),{configured:true,status:503,reason:'invalid-response'})
})

test('the inventory reports only an allowlisted failure reason on transport errors',async t=>{
 const {inspectModels}=await import('./readiness.js')
 const env={OPENAI_API_KEY:'fake'}
 const errors=[new TypeError('secret'),new DOMException('secret','TimeoutError'),new Error('secret')]
 t.mock.method(globalThis,'fetch',async()=>{throw errors.shift()})
 for(const reason of ['request-type','timeout','transport']){
  assert.deepEqual(await inspectModels(env),{configured:true,status:503,reason})
 }
})

test('only explicit missing model-list permission is advisory and provider details stay private',async t=>{
 const {inspectModels}=await import('./readiness.js')
 const {reportResult}=await import('../scripts/check-cloud.mjs')
 const env={OPENAI_API_KEY:'fake'}
 const responses=[
  {message:'You have insufficient permissions for this operation. Missing scopes: api.model.read. secret'},
  {code:'unsupported_country_region_territory',message:'secret'},
  {code:'insufficient_permissions',message:'secret'},
  {message:'Insufficient permissions. Missing scopes: api.model.read.other. secret'},
  {code:'secret'}
 ]
 t.mock.method(globalThis,'fetch',async()=>Response.json({error:responses.shift()},{status:403}))
 const messages=[],out={log:s=>messages.push(s),warn:s=>messages.push(s)}
 for(const reason of ['model-read-denied','region-denied','insufficient-permissions','insufficient-permissions','forbidden']){
  const report=await inspectModels(env)
  assert.deepEqual(report,{configured:true,status:403,reason})
  assert.equal(reportResult({...report,httpStatus:403},false,out),reason==='model-read-denied')
 }
 assert.match(messages[0],/^::warning::.*api\.model\.read/)
 const ready={configured:true,httpStatus:200,chat:true,writer:true,voice:true,transcription:true}
 assert.equal(reportResult(ready,false,out),true)
 for(const flag of ['configured','chat','writer','voice','transcription'])assert.equal(reportResult({...ready,[flag]:false},false,out),false)
 assert.equal(reportResult({configured:true,httpStatus:401,reason:'model-read-denied'},false,out),false)
 assert.equal(reportResult({configured:true,httpStatus:403,reason:'secret'},false,out),false)
 assert.doesNotMatch(messages.join(' '),/secret|fake/)
})

test('generation check sends only private synthetic probes and returns boolean results',async t=>{
 const {checkGeneration}=await import('./readiness.js')
 const {reportResult}=await import('../scripts/check-cloud.mjs')
 const env={OPENAI_API_KEY:'fake',DEARLY_MODEL:'test-chat',DEARLY_CREATIVE_MODEL:'test-writer'}
 const calls=[]
 const replies=['{"result":"ok"}','{"result":"ok"}','secret','{"result":"ok","extra":"secret"}']
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  calls.push({url,...JSON.parse(params.body)})
  return Response.json({output:[{content:[{type:'output_text',text:replies.shift()}]}]})
 })
 const failure={chat:false,writer:false}
 assert.deepEqual(await checkGeneration({...env,DEARLY_MODE:'public'}),failure)
 assert.deepEqual(await checkGeneration({}),failure)
 assert.equal(calls.length,0)
 const generation=await checkGeneration(env)
 assert.deepEqual(generation,{chat:true,writer:true})
 assert.deepEqual(calls.map(c=>c.model),['test-chat','test-writer'])
 for(const call of calls){
  assert.equal(call.url,'https://api.openai.com/v1/responses')
  assert.deepEqual(JSON.parse(call.input),{task:'connectivity check'})
  assert.equal(call.store,false)
  assert.ok(call.max_output_tokens<=600)
  assert.equal(call.text.format.strict,true)
  assert.deepEqual(call.text.format.schema,{type:'object',properties:{result:{type:'string',enum:['ok']}},required:['result'],additionalProperties:false})
 }
 assert.deepEqual(await checkGeneration(env),failure)
 const out={log:()=>{}}
 assert.equal(reportResult({generation},true,out),true)
 assert.equal(reportResult({generation:{chat:true,writer:false}},true,out),false)
 assert.equal(reportResult({configured:true,chat:true,writer:true},true,out),false)
})
