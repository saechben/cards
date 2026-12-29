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
