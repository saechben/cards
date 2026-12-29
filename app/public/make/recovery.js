// Only send a fixed event name. A broken connection must not start a retry loop.
const reported=new Set()
const events=['runtime','promise','storage','photo','voice','dictation','chat','generate','edit','reader','network']
export function report(event){
 if(!events.includes(event)||reported.has(event)||reported.size>=6)return
 reported.add(event)
 try{
  fetch('/api/diagnostic',{method:'POST',headers:{'X-Dearly-Issue':event},redirect:'error',keepalive:true}).catch(()=>{})
 }catch{}
}

export async function readReply(response,action){
 const {status}=response
 const id=response.headers?.get('X-Dearly-Ref')
 const ref=/^[a-f0-9]{12}$/.test(id)?id:undefined
 const info=await response.json().catch(()=>null)
 const object=info&&typeof info==='object'&&!Array.isArray(info)
 if(response.ok&&object){
  if(action==='realtime')info.ref=ref
  if(action==='studio'){
   if(info.waiting===true||typeof info.question==='string'&&info.question.trim())return info
   if(Array.isArray(info.pages)&&info.pages.length>=2&&typeof info.name==='string'&&
     info.pages.every(p=>typeof p?.title==='string'&&typeof p.text==='string'&&Array.isArray(p.pics)))return info
  }else if(action!=='config'||typeof info.ai==='boolean')return info
 }
 const code=info?.code
 const upstream=['provider_rate_limit','provider_quota','provider_timeout','provider_unavailable'].includes(code)
 let message='The studio is temporarily unavailable. Please try again in a moment.'
 if(status===401)message='Your session has ended. Sign in again to continue.'
 else if(status===413)message='That was too large to send. Try a smaller file or a shorter message.'
 else if((upstream||status>=400&&status<500)&&typeof info?.error==='string')message=info.error
 else if(status===429)message='Please wait a minute before trying again.'
 else if(status===504)message='That took too long. Please try again.'
 throw Object.assign(Error(message),{status:response.ok?502:status,code,ref,usage:info?.usage})
}
