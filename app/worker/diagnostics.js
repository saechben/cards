import {clientIssues} from '../public/make/client-issues.js'

// Only fixed labels and numeric measurements belong in application logs.
// In particular, do not log a Request, URL, exception or provider response.
const routes=new Set(['/', '/auth/preview','/auth/email','/auth/login','/auth/logout','/auth/callback',
 '/api/previews','/api/preview','/api/preview-delete',
 '/api/begin-creation','/api/creation','/api/creations','/api/finish-creation',
 '/api/config','/api/templates','/api/feedback','/api/studio','/api/studio-job','/api/voice','/api/realtime','/api/diagnostic',
 '/card','/api/share','/api/shared','/api/revoke','/api/open','/api/checkout','/api/orders','/api/order','/api/delete','/api/stripe-hook'])
const clientEvents=new Set([...clientIssues,'voice_startup'])
const stages=new Set(['interview','create','edit','conversation','composition','transcription','realtime'])
const codes=new Set(['provider_timeout','provider_quota','provider_rate_limit','provider_unavailable','provider_incomplete','local_limit','job_missing','job_expired'])
const details=new WeakMap()
export function track(request,stage){
 if(stages.has(stage))details.set(request,{...details.get(request),stage})
}
export function failure(request,code,timeoutSource){
 if(!codes.has(code))return
 const issue={...details.get(request),code}
 if(code==='provider_timeout'&&['deadline','upstream'].includes(timeoutSource))issue.timeoutSource=timeoutSource
 details.set(request,issue)
}
export async function browserIssue(request,env,owner){
 // No browser-provided text, bodies, stack traces or arbitrary log fields.
 const event=request.headers.get('X-Dearly-Issue')
 if(!['walkthrough','public'].includes(env.DEARLY_MODE)||!owner||request.method!=='POST'||
    request.headers.get('Origin')!==env.APP_ORIGIN||!clientEvents.has(event)||
    Number(request.headers.get('Content-Length'))>0)
  return new Response(null,{status:400})
 // Workers can represent a zero-byte POST as a stream. Reject the first
 // byte of a payload even when the sender omitted the length header.
 for await(const chunk of request.body||[])if(chunk.byteLength)return new Response(null,{status:400})
 if(!env.CREATOR_LIMITER||!(await env.CREATOR_LIMITER.limit({key:'issues:'+owner})).success)
  return new Response(null,{status:429})
 if(event==='voice_startup'){
  const ms=request.headers.get('X-Dearly-Ms')
  if(!/^\d{1,5}$/.test(ms)||Number(ms)>60000)return new Response(null,{status:400})
  details.set(request,{stage:event,code:'ok',startupMs:Number(ms)})
 }else details.set(request,{stage:event,code:'browser_error'})
 return new Response(null,{status:204})
}

export function supportRef(){
 return crypto.randomUUID().replaceAll('-','').slice(0,12)
}
// Match the delivery outcome to the original generation without a sender,
// draft or job identifier. A served response does not imply a browser save.
export function observePickup(ref,readyAt,served,saved){
 try{
  const code=saved?'preview_saved':served?'preview_unconfirmed':'preview_unclaimed'
  const event={message:'dearmemori',ref,stage:'pickup',code,ms:Math.max(0,Date.now()-readyAt)}
  if(saved)console.log(event)
  else console.warn(event)
 }catch{}
}
export function observe(request,response,started,jobRef){
 try{
  const {pathname}=new URL(request.url)
  // The job already logged its single final outcome with this support code.
  if(pathname==='/api/studio-job'&&response.headers.has('X-Dearly-Ref'))return response
  const {status}=response
  const route=routes.has(pathname)?pathname:pathname.startsWith('/gallery/')?'gallery':'other'
  const denied=status===303&&['/auth/callback','/auth/preview'].includes(route)&&
    /#(?:password|login)-error$/.test(response.headers.get('Location'))
  const issue=details.get(request)
  const failed=status>=400||denied||issue?.code==='browser_error'
  if(!failed&&!issue&&!route.startsWith('/auth/'))return response
  // Skip routine anonymous asset requests and indiscriminate internet noise.
  if(status<500&&(route==='other'||status===401&&route==='gallery'))return response
  const ref=jobRef??supportRef()
  const code=issue?.code||(denied?'login_denied':status===429?'throttled':status===401?'signed_out':
   status>=500?'service_error':status>=400?'request_rejected':'ok')
  if(failed||route==='/api/realtime')response.headers.set('X-Dearly-Ref',ref)
  const event={message:'dearmemori',ref,route,status,code,stage:issue?.stage,ms:Math.max(0,Date.now()-started)}
  if(issue?.timeoutSource)event.timeoutSource=issue.timeoutSource
  if(issue?.stage==='voice_startup')event.startupMs=issue.startupMs
  if(failed)console.warn(event)
  else console.log(event)
 }catch{
  // Telemetry must not interfere with login, generation, or delivery.
 }
 return response
}
