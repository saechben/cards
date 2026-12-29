import {providerFetch} from './provider-fetch.js'
import {engine} from './engine.js'

// Keep the only persisted diagnostic small. Never return credentials, provider
// response bodies, customer data or the project's full model catalogue.
export async function inspectModels(env){
 const active=engine.provider(env)
 if(active?.name!=='OpenAI')return {configured:false}
 let stage='request'
 try{
  const r=await providerFetch('https://api.openai.com/v1/models',{
   headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},signal:AbortSignal.timeout(10000)
  })
  if(!r.ok)return {configured:true,status:r.status}
  stage='decode'
  const ids=new Set((await r.json()).data.map(model=>model.id))
  return {configured:true,status:r.status,chat:ids.has(active.model),
   writer:ids.has(env.DEARLY_CREATIVE_MODEL||'gpt-6.3-astra'),voice:ids.has('gpt-realtime-1.5'),
   transcription:ids.has('gpt-transcribe')}
 }catch(error){
  const reason=stage==='decode'?'invalid-response':
   ['AbortError','TimeoutError'].includes(error?.name)?'timeout':
   error instanceof TypeError?'request-type':'transport'
  return {configured:true,status:503,reason}
 }
}
