import {providerFetch} from './provider-fetch.js'
import {engine} from './engine.js'

async function forbiddenReason(response){
 const {error}=await response.json().catch(()=>null)||{}
 const message=typeof error?.message==='string'?error.message:''
 if(error?.code==='unsupported_country_region_territory'||/country,? region,? or territory not supported/i.test(message))return 'region-denied'
 if(/\bmissing scopes?:\s*api\.model\.read(?:\.(?=\s|$)|$)/i.test(message))return 'model-read-denied'
 if(error?.code==='insufficient_permissions'||/insufficient permissions/i.test(message))return 'insufficient-permissions'
 return 'forbidden'
}

// Keep persisted diagnostics small. Never return credentials, provider
// response bodies, customer data or the project's full model catalogue.
export async function inspectModels(env){
 const active=engine.provider(env)
 if(active?.name!=='OpenAI')return {configured:false}
 let stage='request'
 try{
  const r=await providerFetch('https://api.openai.com/v1/models',{
   headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},signal:AbortSignal.timeout(10000)
  })
  if(r.status===403)return {configured:true,status:r.status,reason:await forbiddenReason(r)}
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

// Only an explicit Workflow request can spend tokens. Do not persist the
// response, usage or error in the step result.
export async function checkGeneration(env){
 if((env.DEARLY_MODE??'private')!=='private'||engine.provider(env)?.name!=='OpenAI')return {chat:false,writer:false}
 const schema={type:'object',properties:{result:{type:'string',enum:['ok']}},required:['result'],additionalProperties:false}
 async function probe(creative){
  try{
   const {raw}=await engine.complete(env,'Return ok in the result field.',{task:'connectivity check'},schema,600,{creative})
   const reply=JSON.parse(raw)
   return reply?.result==='ok'&&Object.keys(reply).length===1
  }catch{return false}
 }
 const [chat,writer]=await Promise.all([probe(false),probe(true)])
 return {chat,writer}
}
