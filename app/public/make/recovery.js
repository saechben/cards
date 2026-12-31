import {de} from './locale.js?v=1'

// Only fixed categories and bounded timing values. Never retry a report.
export function reportStartup(ms){
 if(!Number.isFinite(ms)||ms<0||ms>60000)return
 try{
  fetch('/api/diagnostic',{method:'POST',headers:{'X-Dearly-Issue':'voice_startup','X-Dearly-Ms':String(Math.round(ms/100)*100)},redirect:'error'}).catch(()=>{})
 }catch{}
}
const reported=new Set()
const events=['runtime','promise','storage','photo','voice','dictation','chat','generate','edit','reader','network']
export function report(event){
 if(!events.includes(event)||reported.has(event)||reported.size>=6)return
 reported.add(event)
 try{
  fetch('/api/diagnostic',{method:'POST',headers:{'X-Dearly-Issue':event},redirect:'error',keepalive:true}).catch(()=>{})
 }catch{}
}

export async function readReply(response,action,deferPhotos=false){
 const {status}=response
 const id=response.headers?.get('X-Dearly-Ref')
 const ref=/^[a-f0-9]{12}$/.test(id)?id:undefined
 const info=await response.json().catch(()=>null)
 const object=info&&typeof info==='object'&&!Array.isArray(info)
 if(response.ok&&object){
  if(action==='realtime')info.ref=ref
  if(action==='studio'){
   if(status===202&&info.pending===true)return info
   if(deferPhotos&&info.readyToWrite===true)return info
   if(info.waiting===true||typeof info.question==='string'&&info.question.trim())return info
   if(Array.isArray(info.pages)&&info.pages.length>=2&&typeof info.name==='string'&&
     info.pages.every(p=>typeof p?.title==='string'&&typeof p.text==='string'&&Array.isArray(p.pics)))return info
  }else if(action!=='config'||typeof info.ai==='boolean')return info
 }
 const code=info?.code
 const upstream=['provider_rate_limit','provider_quota','provider_timeout','provider_unavailable'].includes(code)
 let message='The studio is temporarily unavailable. Please try again in a moment.'
 if(code==='job_missing')message='We couldn’t retrieve the result. Trying again starts a new request.'
 else if(status===401)message='Your session has ended. Sign in again to continue.'
 else if(status===413)message='That was too large to send. Try a smaller file or a shorter message.'
 else if((upstream||status>=400&&status<500)&&typeof info?.error==='string')message=info.error
 else if(status===429)message='Please wait a minute before trying again.'
 else if(status===504)message='That took too long. Please try again.'
 if(de)message=germanFailure(code,status,message,action)
 throw Object.assign(Error(message),{status:response.ok?502:status,code,ref,usage:info?.usage,chatLimit:status===429&&code==='local_limit'&&info.chatLimit===true})
}

function germanFailure(code,status,message,action){
 if(code==='job_missing')return 'Wir konnten das Ergebnis nicht abrufen. Ein erneuter Versuch startet eine neue Anfrage.'
 if(status===401)return 'Deine Sitzung ist abgelaufen. Melde dich erneut an.'
 if(status===413)return 'Die Datei oder Nachricht ist zu groß. Versuche es mit einer kleineren Datei oder kürzerem Text.'
 if(code==='provider_quota')return 'Das KI-Budget ist aufgebraucht. Bitte schau später wieder vorbei.'
 if(status===504||code==='provider_timeout')return 'Das hat zu lange gedauert. Versuch es erneut.'
 if(code==='local_limit'){
  if(message.includes('new cards'))return 'Du hast heute alle neuen Karten erstellt. Du kannst noch bestehende Karten bearbeiten.'
  if(message.includes('voice interviews'))return 'Du hast heute alle Sprachinterviews genutzt. Schreib im Chat weiter.'
  if(message.includes('this card'))return 'Du hast das Limit für diese Karte erreicht.'
  if(message.includes('chat limit'))return 'Du hast heute alle Chatnachrichten genutzt. Du kannst das Interview jetzt abschließen.'
  if(message.includes('minute'))return 'Warte bitte eine Minute und versuche es erneut.'
  return 'Das Tageslimit ist erreicht. Dein Entwurf bleibt hier.'
 }
 if(status===429)return 'Gerade ist viel los. Warte einen Moment und versuche es erneut.'
 if(status===422)return message.includes('shorten')?'Kürze deine Antwort und versuche es erneut.':'Die Karte konnte nicht fertiggestellt werden. Prüfe deinen Text und die Fotos.'
 if(action==='open'&&status===404)return 'Diese Karte ist nicht mehr verfügbar oder der Link ist abgelaufen.'
 if(status===409)return 'Prüfe, ob du mit dem richtigen Konto angemeldet bist, und öffne die Karte erneut.'
 return 'Das Studio ist gerade nicht erreichbar. Bitte versuche es später erneut.'
}
