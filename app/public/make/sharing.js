import {de} from './locale.js?v=1'
import {sealCard,validLink} from './shared.js?v=4'

const t=(en,german)=>de?german:en
export const activeLink=link=>validLink(link)&&Number.isSafeInteger(link.expires)&&link.expires>Date.now()
const urlFor=link=>location.origin+'/card#'+link.id+'.'+link.key
const button=(act,label,style='link')=>'<button type="button" class="'+style+'" data-act="share:'+act+'">'+label+'</button>'
export function sharePanel(link){
 let content
 if(activeLink(link)){
  const url=urlFor(link)
  const expiry=new Date(link.expires).toLocaleDateString(de?'de-CH':'en-GB',{day:'numeric',month:'short',year:'numeric'})
  content=(link.changed?'<strong>'+t('This link shows an earlier version. Disable it to share your edits.','Dieser Link zeigt die vorige Version. Deaktiviere ihn, um deine Änderungen zu teilen.')+'</strong>':'')+
   '<div class="shareActions">'+button('copy',t('Copy link','Link kopieren'),'pill')+
   (navigator.share?button('send',t('Share…','Teilen …'),'minor'):'')+
   '<a class="link" href="'+url+'" target="_blank" rel="noopener noreferrer">'+t('Open card','Karte öffnen')+' ↗</a></div>'+
   '<input type="text" aria-label="'+t('Card link','Kartenlink')+'" readonly value="'+url+'">'+
   '<div class="shareMeta"><small>'+t('Anyone with the link · Until ','Alle mit Link · Bis ')+expiry+'</small>'+
   button('disable',t('Disable link','Link deaktivieren'))+'</div>'
 }else content=button('create',t('Create a share link','Link zum Teilen erstellen'),'pill')+
  '<small>'+t('Upload an encrypted copy of this card and its photos. Anyone with the link can open it for 30 days. You can disable it here.',
   'Eine verschlüsselte Kopie der Karte mit Fotos wird hochgeladen. Alle mit Link können sie 30 Tage lang öffnen. Hier kannst du den Link deaktivieren.')+'</small>'
 return '<section class="shareCard" aria-label="'+t('Share card','Karte teilen')+'">'+content+'<small role="status"></small></section>'
}

function error(status){
 const message={
  401:t('Sign in again to manage your link.','Melde dich erneut an, um den Link zu verwalten.'),
  409:t('Use the account that created this card in the last 30 days.','Verwende das Konto, mit dem du diese Karte in den letzten 30 Tagen erstellt hast.'),
  413:t('This card is too large to share.','Diese Karte ist zu groß zum Teilen.'),
  429:t('Link limit reached. Try later or use an existing link.','Linklimit erreicht. Versuch es später oder nutze einen bestehenden Link.'),
  422:t('This draft could not be prepared for sharing. Your card is unchanged.','Dieser Entwurf konnte nicht zum Teilen vorbereitet werden. Deine Karte bleibt unverändert.')
 }[status]||t('Couldn’t update your link. Check your connection and try again.','Der Link konnte nicht aktualisiert werden. Prüfe deine Verbindung und versuch es noch einmal.')
 return Object.assign(Error(message),{status})
}
async function post(action,account,body,draft){
 const headers={'X-Dearly-Account':account}
 if(draft)Object.assign(headers,{'Content-Type':'application/octet-stream','X-Dearly-Draft':draft})
 try{
  const result=await fetch('/api/'+action,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(60000)})
  if(!result.ok)throw error(result.status)
  return await result.json()
 }catch(e){throw error(e.status||503)}
}
export async function share(action,draft,card,account,save){
 const panel=document.querySelector('.shareCard')
 if(!panel||!account)return
 const status=message=>{panel.querySelector('[role=status]').textContent=message}
 const link=draft.shared
 if(action==='create'&&!activeLink(link)){
  if(!await save())return
  status(t('Preparing your link…','Dein Link wird erstellt …'))
  const {body,key}=await sealCard(card()).catch(e=>{throw error(e.status||422)})
  const {id,expires}=await post('share',account,body,draft.writerDraft||draft.id)
  if(!activeLink({id,expires,key}))throw error(503)
  draft.shared={id,expires,key}
  if(!await save()){
   await post('revoke',account,id)
   delete draft.shared
   return
  }
 }else if(activeLink(link)){
  const url=urlFor(link)
  if(action==='send'){
   try{await navigator.share({title:'Dear Memori',url});return}
   catch(e){if(e.name==='AbortError')return}
  }
  if(action==='copy'||action==='send'){
   try{
    await navigator.clipboard.writeText(url)
    status(t('Link copied','Link kopiert'))
   }catch{
    const input=panel.querySelector('input')
    input.focus();input.select()
    status(t('Copy the selected link to share your card.','Kopiere den ausgewählten Link, um deine Karte zu teilen.'))
   }
   return
  }
  if(action!=='disable')return
  if(!confirm(t('Disable this link for everyone? Saved copies will still work.','Diesen Link für alle deaktivieren? Gespeicherte Kopien bleiben erhalten.')))return
  status(t('Disabling link…','Link wird deaktiviert …'))
  await post('revoke',account,link.id)
  delete draft.shared
  await save()
 }
}
