import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './engine.js'

const usage={input_tokens:1120,input_tokens_details:{cached_tokens:1024},
 output_tokens:182,output_tokens_details:{reasoning_tokens:120},private:'never log this'}
const reply={model:'private provider label',id:'private response id',usage,
 output:[{content:[{type:'output_text',text:'{"answer":"private card"}'}]}]}
const event={message:'dearmemori',code:'ai_usage',mode:'public',stage:'composition',
 model:'gpt-6.3-astra',inputTokens:1120,cachedInputTokens:1024,outputTokens:182,reasoningTokens:120}
const call=(overrides={},creative=true)=>engine.complete({
 DEARLY_MODE:'public',OPENAI_API_KEY:'private fixture',...overrides
},'private instructions',{name:'private sender'},{},18000,{creative})

test('one bounded usage event per hosted OpenAI call, including incomplete and malformed card output',async t=>{
 const logs=t.mock.method(console,'log',()=>{})
 const replies=[reply,reply,{...reply,status:'incomplete',output:[]},
  {...reply,output:[{content:[{type:'output_text',text:'private invalid JSON'}]}]}]
 const requests=t.mock.method(globalThis,'fetch',async()=>Response.json(replies.shift()))
 const result=await call()
 assert.deepEqual(result.usage,{model:event.model,input:1120,output:182})
 await call({DEARLY_MODE:'walkthrough'},false)
 await assert.rejects(call(),{code:'provider_unavailable'})
 await assert.rejects(call(),{code:'provider_unavailable'})
 assert.equal(requests.mock.callCount(),4)
 assert.deepEqual(logs.mock.calls.map(c=>c.arguments),[
  [event],[{...event,mode:'walkthrough',stage:'conversation',model:'gpt-6-luna'}],[event],[event]
 ])
})

test('unknown models and malformed counts cannot introduce arbitrary log fields or inflate subsets',async t=>{
 const logs=t.mock.method(console,'log',()=>{})
 t.mock.method(globalThis,'fetch',async()=>Response.json({...reply,usage:{
  ...usage,input_tokens:'private data',output_tokens:10,input_tokens_details:{cached_tokens:-1}
 }}))
 await call({DEARLY_CREATIVE_MODEL:'private model'})
 assert.deepEqual(logs.mock.calls.map(c=>c.arguments),[
  [{...event,model:'other',inputTokens:0,cachedInputTokens:0,outputTokens:10,reasoningTokens:10}]
 ])
})

test('skip private previews, other providers and missing usage, and isolate logger failures',async t=>{
 const logs=t.mock.method(console,'log',()=>{throw Error('offline')})
 const replies=[reply,reply,{usage,content:[{type:'text',text:'{}'}]},{...reply,usage:null},reply]
 const requests=t.mock.method(globalThis,'fetch',async()=>Response.json(replies.shift()))
 await call({DEARLY_MODE:'private'})
 await call({DEARLY_MODE:undefined})
 await call({DEARLY_PROVIDER:'anthropic',ANTHROPIC_API_KEY:'fixture'})
 await call()
 assert.equal(logs.mock.callCount(),0)
 assert.equal((await call()).raw,reply.output[0].content[0].text)
 assert.equal(logs.mock.callCount(),1)
 assert.equal(requests.mock.callCount(),5)
})

test('revision telemetry includes only the selected mode and effort from fixed lists',async t=>{
 const logs=t.mock.method(console,'log',()=>{})
 t.mock.method(globalThis,'fetch',async()=>Response.json(reply))
 for(const editMode of ['patch','private request']){
  await engine.complete({DEARLY_MODE:'public',OPENAI_API_KEY:'fixture'},'private rules',{revisionRequest:'private'}, {},18000,
   {creative:true,editMode,effort:'low'})
 }
 assert.deepEqual(logs.mock.calls.map(c=>c.arguments),[[{...event,editMode:'patch',effort:'low'}],[event]])
})
