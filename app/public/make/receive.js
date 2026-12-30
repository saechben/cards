import {mountKeepsake} from './card.js?v=23'
import {parseLink,unsealCard} from './shared.js?v=4'

const host=document.querySelector('main')
const t=(en,de)=>document.documentElement.lang==='de'?de:en
function unavailable(retry=false){
 const message=document.createElement('p')
 message.setAttribute('role','status')
 message.textContent=retry?t('We couldn’t load your card. Please try again in a moment.','Deine Karte konnte nicht geladen werden. Versuch es gleich noch einmal.'):
  t('This link is incomplete, disabled or expired. Ask the sender for a new link.','Dieser Link ist unvollständig, deaktiviert oder abgelaufen. Bitte den Absender um einen neuen Link.')
 host.replaceChildren(message)
 if(retry){
  const button=document.createElement('button')
  button.textContent=t('Try again','Erneut versuchen')
  button.onclick=()=>location.reload()
  host.append(button)
 }
}
async function open(){
 const link=parseLink(location.hash.slice(1))
 if(!link)return unavailable()
 let bytes
 try{
  const response=await fetch('/api/shared',{method:'POST',credentials:'omit',cache:'no-store',body:link.id,signal:AbortSignal.timeout(45000)})
  if(!response.ok)return unavailable(response.status!==404)
  bytes=await response.arrayBuffer()
 }catch{return unavailable(true)}
 try{
  const card=await unsealCard(bytes,link.key)
  document.documentElement.lang=card.language==='de'?'de':'en'
  mountKeepsake(host,card)
 }catch{unavailable()}
}
addEventListener('hashchange',()=>location.reload())
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
open()
