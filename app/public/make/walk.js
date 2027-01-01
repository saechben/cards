import {prepay,firstCreation,planPrice,planTerms,planAction,finishPanel,validPurchase} from './purchase.js?v=1'
import {initAccount,renderAccount,accountControls,signInOptions,sessionSignIn,imprintLink,isWalkthrough,firstFree,accountUsage,updateUsage,resetLabel} from './account.js?v=29'
import {agreement,amount,gate,orderConfirmation,orderHelp,shopHome,policy} from './shop.js?v=38'
import {readReply,report,reportStartup} from './recovery.js?v=6'
import {collectJob,studioWaitMs} from './collect-job.js?v=3'
import {de} from './locale.js?v=1'
import {cropPhoto} from './framing.js?v=16'
import {liveInterview} from './realtime.js?v=23'
import {building,progressBar,waitEstimate} from './building.js?v=7'
import {dictation} from './voice.js?v=18'
import {mountKeepsake,standalone} from './card.js?v=24'
import {templatePicker,templateAt,loadTemplates,designTray} from './templates.js?v=2'
import {memes} from './memes.js?v=1'
import {normalizeChoreography} from './choreography.js'
import {normalizeScene} from './scene.js'
import {validateDirect} from './direct.js'
import {validStampPhoto} from './shared.js?v=5'
import {activeLink,sharePanel,share} from './sharing.js?v=6'
import {feedbackPanel,sendFeedback} from './feedback.js?v=2'
import {planFrom,planLength} from './plan.js'
;(()=>{
const t=(english,german)=>de?german:english
const language=de?'de':'en'
const $=q=>document.querySelector(q),host=$('#maker')
const h=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const newId=()=>crypto.randomUUID()
const empty=()=>({id:newId(),studio:true,photos:[],ratios:[],motion:'auto',language:'',style:'pine',pages:[],name:'',sign:'',channel:'write',turns:[],question:'',lettering:'hand',prompt:'',change:'',gift:'',secret:'',remaining:3,step:'photos'})
let data=empty(),db,config,busy=false,epoch=0
let sharing,writing,creating=false,trayOpen,importing,feedbackRequest,storageFailed=false,storageConflict=false
function issue(stage){if(config?.public&&config.account)report(stage)}
addEventListener('error',()=>issue('runtime'))
addEventListener('unhandledrejection',()=>issue('promise'))
const btn=(a,t,cls='pill',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+a+'" '+(disabled?'disabled':'')+'>'+t+'</button>'
const intro=(title,desc='')=>'<h1>'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')
const flow=()=>['photos','chat','preview']
const stepTitles={photos:t('Photos','Fotos'),chat:'Interview',preview:t('Preview','Vorschau')}
const pageCard=()=>({direct:data.direct,stampPhoto:data.stampPhoto,design:data.design,artwork:data.artwork,scene:data.scene,choreography:data.choreography,stationery:'postcard-v1',signOnLetter:!data.legacy,name:data.name.trim(),sign:data.sign.trim(),theme:data.style,lettering:data.lettering,motion:data.motion||'auto',language:data.language||'en',title:data.pages[0]?.title||'',photos:data.photos.map((src,i)=>data.crops?.[i]||src),pages:data.pages})
const valid=()=>data.name.trim()&&data.pages.length>=2&&data.pages[0].title.trim()&&(data.pages.at(-1).text.trim()||data.pages.at(-1).pics.length)
function restore(saved){
 const draft={...empty(),...saved}
 // Existing summaries from before versioned saves have no revision field.
 if(savedCards.has(draft.id))draft.revision??='legacy'
 if(!saved.studio){
  draft.step=({start:'photos',design:'chat',interview:'chat',write:'preview'})[saved.step]||saved.step
  draft.prompt=[saved.name?'For '+saved.name+'.':'',saved.brief,saved.answers?.[0],saved.answers?.[1],saved.answers?.[3]].filter(Boolean).join(' ').slice(0,2200)
  draft.legacy=true
  draft.motion=saved.motion==='still'?'still':'auto'
  if(saved.stationery!=='postcard-v1'){
   draft.order=''
   for(const [i,p] of draft.pages.entries()){
    if(!p.html){
     p.html=(p.title?'{{title}}':'')+(p.text?'{{text}}':'')+p.pics.map((_,j)=>'<div style="margin:3cqw auto;width:'+(i?58:36)+'cqw">{{'+(j+1)+'}}</div>').join('')
     p.effect='none';p.action=''
     if(!p.html)p.html='<div></div>'
    }
    p.turn=i?'slide':'flip'
   }
  }
 }
 if(saved.messages?.length===2&&!saved.turns){
  draft.turns=[opening,saved.messages[0]];draft.question=saved.messages[1]
 }
 // Refresh an older offline follow-up that addressed the subject of
 // "the ... is for" instead of the recipient. Keep the actual reply intact.
 if(draft.turns.length===2&&/^what would you love to say to the .{1,32}\?/i.test(draft.question)
    &&/^the .{1,32} is for /i.test(draft.turns[1])){
  draft.question=t('What would you love to say to them? Maybe there’s a moment you still smile about.','Was möchtest du der Person sagen? Vielleicht gibt es einen Moment, der dich heute noch zum Lächeln bringt.')
 }
 // Previous local proofs put the answer on the reverse. Mask those drafts
 // in the reader, without mutating their pages, photos or saved interview.
 if(!saved.direct&&saved.layoutOnly===undefined&&saved.studio&&saved.turns?.length&&saved.pages?.length>=2&&!saved.order){
  const reverse=saved.pages[1]
  const copied=saved.turns.some((v,i)=>i%2&&reverse.text&&v.includes(reverse.text))
  const localTitle=['Happy birthday!','Alles Gute zum Geburtstag!','For '+saved.name,'Für '+saved.name].includes(saved.pages[0].title)
  const oldProof=localTitle&&!saved.sign&&!reverse.title&&saved.pages.slice(2).every(p=>!p.title&&!p.text&&!p.captions?.some(Boolean))
  draft.layoutOnly=!!(copied||oldProof)
 }
 if(!validStampPhoto(draft.stampPhoto)){delete draft.stampPhoto;delete draft.stampReaction}
 if(draft.choreography)draft.choreography=normalizeChoreography(draft.choreography,draft.pages.length)
 if(draft.scene)draft.scene=normalizeScene(draft.scene)
 if(draft.direct!==undefined){
  // If an older document no longer validates, the plain reading copy
  // can still open and the draft stays available for recovery.
  try{draft.direct=validateDirect(draft.direct,draft.photos.length)}
  catch{delete draft.direct}
 }
 delete draft.messages
 delete draft.sharePreviews
 return draft
}
async function request(action,value,signal){
 let res
 try{
  signal??=AbortSignal.timeout(action==='studio'?(value?.job?(value.accountSave?90000:30000):studioWaitMs):action==='config'?10000:60000)
  const query=action==='config'&&new URLSearchParams(location.search).get('stripe')==='test'?'?stripe=test':''
  res=await fetch('/api/'+action+query,value?{method:'POST',headers:{'Content-Type':'application/json',...(config?.account&&action!=='open'?{'X-Dearly-Account':config.account.scope}:{})},body:JSON.stringify(value),signal}:{cache:'no-store',signal})
 }catch{
  issue('network')
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  throw Object.assign(Error(local?t('Can’t reach the local preview. Start the Dear Memori server and try again.','Starte den lokalen Dear Memori-Server und versuche es noch einmal.'):t('Connection lost. Check your network and try again.','Die Verbindung wurde unterbrochen. Prüfe dein Netzwerk und versuche es erneut.')),{status:503,disconnected:true})
 }
 try{
  const info=await readReply(res,action==='studio-job'&&!value.ack?'studio':action,value?.deferPhotos===true)
  updateUsage(info.usageLimits)
  if((action==='studio'||action==='studio-job')&&info.direct!==undefined){
   // A stale client can reject a newer format. Keep the reading copy instead
   // of trapping a finished generation in the polling screen on every reload.
   try{info.direct=validateDirect(info.direct,value.ratios?.length??data.photos.length)}
   catch{delete info.direct;issue('reader')}
  }
  return info
 }catch(error){
  // The result may be complete on the server while its response body was
  // interrupted on the way here. Retry only the read, never the submission.
  if(action==='studio-job'&&!value.ack&&res.ok&&error.status===502)error.disconnected=true
  else if((action==='studio-job'||value?.job)&&res.headers.get('X-Dearly-Job')!=='complete'&&
     !error.code&&(error.status>=500||action==='studio-job'&&error.status===429))error.disconnected=true
  const usage=updateUsage(error.usage)
  const retry=res.headers?.get('Retry-After')
  if(error.code==='local_limit'&&usage&&retry&&Math.abs(Date.now()+Number(retry)*1000-usage.resetAt)<10000)
   error.message+=' '+resetLabel(usage)
  throw error
 }
}
const savedCards=new Map()
const meaningful=d=>d.creation||d.pendingJob||d.template||d.photos.length||d.turns.length||d.pages.length||d.prompt||d.secret||d.stampPhoto||d.gift
const readDraft=key=>new Promise((resolve,reject)=>{
 const req=db.transaction('local').objectStore('local').get(key)
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
async function storage(){
 let blocked=false
 try{
  db=await new Promise((resolve,reject)=>{
   const conn=indexedDB.open('dearly-studio'+(config.public?':'+config.account.scope:''),1)
   conn.onupgradeneeded=()=>conn.result.createObjectStore('local')
   conn.onblocked=()=>{blocked=true;reject()}
   conn.onerror=()=>reject(conn.error)
   // A blocked request can still finish after the sender has pressed Retry.
   conn.onsuccess=()=>blocked?conn.result.close():resolve(conn.result)
  })
  const summaries=await new Promise((resolve,reject)=>{
   const req=db.transaction('local').objectStore('local').getAll(IDBKeyRange.bound('summary:','summary:~'))
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
  summaries.forEach(item=>savedCards.set(item.id,item))
  // Older versions kept the entire current card in studio.
  const active=await readDraft('studio')
  const saved=typeof active==='string'?await readDraft('card:'+active):active
  if(saved){
   data=restore(saved)
   // An empty studio record has no card or summary. Each tab owns its
   // own fresh ID until it saves actual content.
   if(typeof active!=='string'&&!meaningful(data))data.id=newId()
  }
  else if(!active&&location.hash==='#create/preview'){
   const prior=await readDraft('draft')
   if(prior)data=restore(prior)
  }
  storageState(true)
 }catch{
  db?.close?.();db=null;storageState(false)
  if(blocked)throw Object.assign(Error(t('Close other Dear Memori tabs, then try again to open your draft.','Schließe andere Dear Memori-Tabs und versuche dann erneut, deinen Entwurf zu öffnen.')),{status:503})
 }
}
let opened,configuring
async function loadConfig(){
 const next=await request('config')
 if(config?.public&&config.account?.scope!==next.account?.scope){location.reload();return}
 config=next
 initAccount(config)
 shopHome(config)
}
// The home page and editor share the first request. A failed startup leaves
// the retry decision with the sender instead of waiting for two timeouts.
function configure(){
 return configuring??=loadConfig().finally(()=>{configuring=undefined})
}
// Keep the account entry useful if the initial settings request times out.
function retryAccount(){
 const button=$('#account [data-account-retry]')
 if(!button)return
 button.disabled=false
 button.title=t('Retry opening your account','Konto erneut öffnen')
 button.onclick=async()=>{
  button.disabled=true
  try{
   await configure()
   if(location.hash!=='#account')$('#account .accountButton')?.click?.()
  }catch{retryAccount()}
 }
}
configure().catch(retryAccount)
let saveTimer
function storageWarning(){
 if(storageConflict)return t('This draft changed or was deleted in another tab. Your changes here are unsaved.','Dieser Entwurf wurde in einem anderen Tab geändert oder gelöscht. Deine Änderungen hier sind nicht gespeichert.')+' '+btn('reloadDraft',t('Load saved version','Gespeicherte Version laden'),'link')
 return t('This browser couldn’t save your draft. Keep this tab open and check your storage settings.','Dein Browser konnte den Entwurf nicht speichern. Lass diesen Tab offen und prüfe deine Speichereinstellungen.')
}
function storageState(saved,conflict=false){
 storageFailed=!saved;storageConflict=conflict
 if(!saved&&!conflict)issue('storage')
 const warning=$('#mkStorage')
 if(warning){
  warning.hidden=saved
  if(!saved)warning.innerHTML=storageWarning()
 }
 return saved
}
// Check the small summary and change all three keys in one serialized
// transaction. A delayed autosave must never recreate a deleted draft.
function commitDraft(draft,forget=false){
 return new Promise(resolve=>{
  try{
   const {id}=draft
   const tx=db.transaction('local','readwrite'),store=tx.objectStore('local')
   const read=store.get('summary:'+id)
   let item,conflict=false
   read.onsuccess=()=>{
    const current=read.result
    const expected=draft.revision??(forget?'legacy':null)
    if((current?(current.revision??'legacy'):null)!==expected){
     conflict=true;item=current;return
    }
    const keep=!forget&&meaningful(draft)
    if(!forget)store.put(keep?id:{id,studio:true,channel:draft.channel},'studio')
    if(keep){
     const revision=newId()
     item={id,revision,name:draft.name,count:draft.photos.length,step:draft.step,time:Date.now(),
      order:draft.order,pending:!!draft.pendingJob,writerDraft:draft.writerDraft,creationId:draft.creation?.id,
      cloudJob:draft.pendingJob?.id||draft.cloudJob}
     store.put({...draft,revision},'card:'+id);store.put(item,'summary:'+id)
    }else{
     store.delete('card:'+id);store.delete('summary:'+id)
    }
   }
   tx.oncomplete=()=>{
    if(item)savedCards.set(id,item)
    else savedCards.delete(id)
    if(!conflict&&!forget)draft.revision=item?.revision??null
    resolve(conflict?'conflict':'saved')
   }
   tx.onabort=()=>resolve('failed')
  }catch{resolve('failed')}
 })
}
async function save(){
 clearTimeout(saveTimer);saveTimer=undefined
 if(!db)return storageState(false)
 const result=await commitDraft(data)
 return storageState(result==='saved',result==='conflict')
}
// Clearing the last piece of content is also an edit. Flush it before a
// navigation can cancel a pending write or reopen the old record.
const needsSave=()=>storageConflict||meaningful(data)||saveTimer!==undefined||savedCards.has(data.id)
async function switchCard(id){
 const seq=epoch
 if(feedbackRequest)await feedbackRequest.task
 if(importing)await importing
 if(seq!==epoch)return false
 if(needsSave()&&!await save())throw Error(t('Couldn’t save your current card. Keep this tab open and check browser storage.','Deine Karte konnte nicht gespeichert werden. Lass diesen Tab offen und prüfe deinen Browserspeicher.'))
 if(seq!==epoch)return false
 const draft=id?await readDraft('card:'+id):null
 if(seq!==epoch)return false
 if(id&&!draft)throw Object.assign(Error(t('This draft is no longer available on this device.','Dieser Entwurf ist auf diesem Gerät nicht mehr verfügbar.')),{status:404})
 data=draft?restore(draft):empty()
 trayOpen=undefined
 await save()
 return seq===epoch
}
function savedList(){
 const items=[...savedCards.values()].filter(item=>item.id!==data.id).sort((a,b)=>b.time-a.time)
 if(!items.length)return ''
 return '<details class="savedList"><summary>'+t('Saved cards on this device (','Gespeicherte Karten auf diesem Gerät (')+items.length+')</summary>'+
 items.map(({id,name,count,step,time})=>'<div>'+btn('load:'+h(id),t('Resume ','Weiter mit ')+h(name||stepTitles[step]||'card')+' · '+count+t(' photo',' Foto')+(count===1?'':'s')+' · '+h(new Date(time).toLocaleString(de?'de-CH':'en-GB')),'link')+btn('forget:'+h(id),t('Delete','Löschen'),'quiet')+'</div>').join('')+'</details>'
}
function changed(){data.order='';clearTimeout(saveTimer);saveTimer=setTimeout(save,300)}
addEventListener('pagehide',()=>{if(saveTimer)save()})
addEventListener('beforeunload',event=>{
 if(saveTimer)save()
 if(((creating||writing&&data.step==='preview')&&(!savedJob||data.pendingJob?.uploading))||importing||storageFailed&&needsSave()){event.preventDefault();event.returnValue=true}
})
function note(message){
 const n=$('#mkStatus')
 if(n){n.textContent=message;n.hidden=!message}
}
function reference(error){return error.ref?'<small>'+t('Support code ','Support-Code ')+h(error.ref)+'</small>':''}
function showFailure(error,stage){
 if(stage&&(!error.ref||stage==='voice'))issue(stage==='voice'?error.voiceStage||'voice':stage)
 const n=$('#mkStatus')
 if(!n)return
 const expired=error.status===401&&config?.public
 const keep=meaningful(data)&&error.status>=400?(data.pages.length?t(' Your previous card is unchanged.',' Deine bisherige Karte bleibt unverändert.'):t(' Your draft is still here.',' Dein Entwurf ist noch da.')):''
 const retry=error.retry&&(error.status>=500||error.code==='job_missing'||error.code==='job_expired')&&error.code!=='provider_quota'
 const review=stage==='voice'&&data.turns.length&&!data.plan&&error.code!=='provider_quota'
 n.innerHTML=h(error.message==='Failed to fetch'?t('Connection lost. Check your network and try again.','Die Verbindung wurde unterbrochen. Prüfe dein Netzwerk und versuche es erneut.'):error.message)+h(keep)+
  (expired?' '+sessionSignIn(config):review?' '+btn('finish',t('Review story and design','Geschichte und Gestaltung prüfen'),'link'):
   retry?' '+btn(error.retry,t('Try again','Erneut versuchen'),'link'):'')+reference(error)
 n.hidden=false
 n.scrollIntoView({block:'nearest'})
}
function move(step){
 data.step=step;save()
 const url='#create/'+step
 if(location.hash===url)draw()
 else location.hash=url
}
function languageSwitch(){
 const button=(lang,name)=>'<button type="button" lang="'+lang+'" aria-label="'+name+'" '+
  (language===lang?'aria-current="true" disabled':'data-act="language:'+lang+'"')+'>'+lang.toUpperCase()+'</button>'
 return '<span class="languages" role="group" aria-label="'+t('Language','Sprache')+'">'+
  button('en','English')+'<span aria-hidden="true">/</span>'+button('de','Deutsch')+'</span>'
}
function header(active,building=false){
 const steps=flow(),current=steps.indexOf(active)
 return '<div class="makerBar"><a class="logo" href="#story" aria-label="'+t('Dear Memori home','Dear Memori Startseite')+'"><svg aria-hidden="true"><use href="#heart"/></svg><span>Dear <span>Memori</span></span></a>'+
 (current>=0?'<nav class="stepNav" aria-label="'+t('Create a card','Karte gestalten')+'">'+steps.map((s,i)=>'<button data-act="step:'+s+'" '+(i===current?'aria-current="step"':'')+(building||i===current||s==='preview'||active==='preview'?' disabled':'')+'>'+stepTitles[s]+'</button>').join('')+'</nav><a href="#story" class="exit">'+t('Save &amp; exit','Speichern &amp; schließen')+'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M5 15L15 5"/></svg></a>':'')+(building||interviewActive?'':languageSwitch()+accountControls())+'</div>'
}
function lastOrder(){
 if(config.public||config.service==='demo'&&!data.order)return ''
 try{const id=localStorage.getItem('dearly-order');return /^[0-9a-f-]{36}$/.test(id)?id:''}catch{return ''}
}
const arrow='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12h19m-8-8 8 8-8 8"/></svg>'
const mic='<svg width="19" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></svg>'
function limitNotice(){
 const usage=accountUsage()
 let hint
 if(usage?.cards.remaining===0){
  const time=new Date(usage.resetAt).toLocaleTimeString(de?'de-CH':undefined,{hour:'numeric',minute:'2-digit'})
  return '<small class="draftNotice">'+t('You can create your next card at '+time+'. You can still work on saved cards.','Ab '+time+' Uhr kannst du die nächste Karte erstellen. Gespeicherte Karten kannst du weiter bearbeiten.')+'</small>'
 }
 else if(data.step==='chat'&&config.realtime&&usage?.voice.remaining===0)hint=t('No voice sessions left today. You can still chat by text.','Du hast heute alle Sprachinterviews genutzt. Du kannst im Chat weiterschreiben.')
 return hint?'<small class="draftNotice">'+hint+'<br>'+resetLabel(usage)+'</small>':''
}
// A pair of holiday snapshots. Only the user's own photos enter the draft.
const photoPrints=`<svg class="addPrint" viewBox="0 0 196 112" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <g transform="rotate(-13 72 56)">
  <rect x="34" y="12" width="77" height="89" rx="3" fill="#fffdf5"/>
  <path d="M41 19h63v62H41Z" fill="#ffb28e"/>
  <circle cx="60" cy="35" r="9" stroke="none" fill="#ffed90"/>
  <path d="M41 64 60 49 69 56 85 34 104 56V81H41Z" fill="#8caeac"/>
  <path d="m75 48 10-14 12 14-9-2-2 5-5-5Z" fill="#fffdf5" stroke-width="1.75"/>
  <path d="M41 67Q63 56 104 73V81H41Z" fill="#296857"/>
 </g>
 <g transform="rotate(10 121 60)">
  <rect x="83" y="14" width="77" height="90" rx="3" fill="#fffdf5"/>
  <path d="M90 21h63v62H90Z" fill="#65c8ef"/>
  <circle cx="137" cy="39" r="10" stroke="none" fill="#ffda50"/>
  <path d="M90 61Q97 55 111 60T136 61Q143 58 153 59V83H90Z" fill="#2f86bf"/>
  <path d="M114 35V61H98Z" fill="#fff8d9"/>
  <path d="M119 44V61H130Z" fill="#ef3a3f"/>
  <path d="M98 65h33l-7 7h-19Z" fill="#ffe67d"/>
  <path d="M94 75h10m20 3h7m8-11h7" stroke-width="2" stroke="#fdf9dd"/>
  <path d="M121 98c-5-4-10-8-7-11 2-2 5-1 7 2 2-4 6-4 7-1 1 4-4 7-7 10Z" fill="var(--red)" stroke="none"/>
 </g>
 <path d="m16 53 7 1m-13-17 11 7m-1-20 8 12M169 25l5-12m3 20 11-7"/>
</svg>`
function photos(){
 const has=data.photos.length,old=!!data.pages.length,returning=reviewDraft===data.id
 return '<section class="upload">'+intro(t('Start with <em>your photos.</em>','Zuerst <em>deine Fotos.</em>'),t('Pick up to 12 favourites. We’ll turn them into a card together.','Wähle bis zu 12 Lieblingsfotos aus. Gemeinsam machen wir daraus eine Karte.'))+
 '<input id="mkFiles" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden>'+
 (data.creation?.state==='funded'?'<p class="planQuote">'+planPrice(config,data.creation)+'</p>':'')+
 (has?'<div class="contactSheet">'+data.photos.map((v,i)=>'<div><img src="'+v+'" alt="'+t('Photo ','Foto ')+(i+1)+'">'+(has>1?'<span class="photoIndex" aria-hidden="true">'+(i+1)+'</span>':'')+'<button class="cross" aria-label="'+t('Remove photo ','Foto entfernen · ')+(i+1)+'" data-act="removePhoto:'+i+'">×</button></div>').join('')+
 (has<12?btn('files',t('+ Add photos','+ Fotos hinzufügen'),'morePhotos'):'')+'</div>':
 '<button class="drop" data-act="files">'+photoPrints+'<span class="pill">'+t('Choose photos ','Fotos auswählen ')+arrow+'</span><span>'+t('or drop them here','oder hier ablegen')+'</span></button>')+
 (has?'<small class="photoCount">'+has+t(' / 12 photos',' / 12 Fotos')+'</small>':'')+
 templatePicker(data.template)+
 '<div class="startActions">'+btn('story',(returning?t('Back to interview ','Zurück zum Interview '):has?t('Tell me your story ','Erzähl mir davon '):t('Continue without photos ','Ohne Fotos weiter '))+arrow,has||returning?'pill':'link')+'</div>'+
 limitNotice()+'<div class="draftTools">'+(old?btn('resume',t('Return to preview','Zurück zur Vorschau'),'link'):'')+(old||has||data.prompt||data.turns.length?btn('reset',t('Start over','Neu anfangen'),'quiet'):'')+(lastOrder()?'<a class="quiet" href="#order/'+lastOrder()+'">'+t('Last order','Letzte Bestellung')+'</a>':'')+'</div>'+savedList()+
 (config.public?'<a class="quiet dataUse" href="#privacy" target="_blank" rel="noopener">'+t('How we use your photos and interview','So verwenden wir Fotos und Interview')+'</a>':'')+'</section>'
}
const pen='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M13 21h8"/></svg>'
const wave='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/></svg>'
const opening=t('Who’s the card for, and what’s the occasion?','Für wen ist die Karte und was ist der Anlass?')
const ask=()=>data.question||opening
const editHint=()=>(config.speech==='hosted'?t('OpenAI transcribes your voice.','OpenAI schreibt deine Sprachnachricht mit.'):t('Voice uses your browser’s speech service.','Die Spracherkennung läuft über deinen Browser.'))+
 t(' Review before sending.',' Vor dem Senden bitte prüfen.')
function composer(){
 return '<div class="composer"><textarea aria-label="'+t('What would you like to change?','Was möchtest du ändern?')+'" rows="2" maxlength="2200" data-field="change" placeholder="'+t('Make the ending funnier and put the beach photo first…','Mach den Schluss witziger und zeig das Strandfoto zuerst …')+'">'+h(data.change)+'</textarea>'+
 '<div class="composeBar"><button class="record" type="button" data-act="talk">'+mic+t(' Talk',' Sprechen')+'</button>'+
 btn('send',t('Apply change','Änderung übernehmen')+arrow,'pill',!data.change.trim())+'</div></div>'+
 '<small id="voiceInfo" role="status">'+editHint()+'</small>'
}
// Load only when the optional panel opens. Reuse the same image elements
// across redraws. An unavailable template never blocks a personal upload.
const reactionImages=new Map()
function loadReactions(retry=true){
 if(!isWalkthrough(config))return
 for(const [file] of memes){
  const button=$('[data-act="reaction:'+file+'"]')
  if(!button)continue
  let image=reactionImages.get(file)
  if(!image){
   if(!retry){button.hidden=true;continue}
   image=new Image()
   image.alt=''
   image.onload=()=>{image.parentElement.disabled=false}
   image.onerror=()=>{
    reactionImages.delete(file)
    image.parentElement.hidden=true
   }
   reactionImages.set(file,image)
   button.hidden=false
   button.append(image)
   image.src='/reactions/'+file
  }else{
   button.append(image)
   button.disabled=!image.naturalWidth
  }
 }
}
function reactionImage(file){
 const image=reactionImages.get(file)
 if(!image?.naturalWidth)throw Error(t('Choose another image.','Wähle ein anderes Bild.'))
 return encodePhoto(image,image.naturalWidth,image.naturalHeight,720,400000)?.src
}
function stampFields(){
 const photo=data.stampPhoto
 const caption=data.step==='preview'?data.pages[1]?.egg||'':data.secret
 const selected=photo?data.stampReaction:undefined
 const gallery=isWalkthrough(config)
 const choices=gallery?memes.map(([file,label])=>'<button type="button" class="reaction" data-act="reaction:'+file+
  '" aria-pressed="'+(selected===file)+'" aria-label="'+h(label)+'" title="'+h(label)+'" disabled></button>').join(''):''
 const upload=t('Upload your own image','Eigenes Bild hochladen')
 return '<div class="stampFields">'+
  '<div class="stampHead"><label for="stampLine">'+t('Under the stamp','Unter der Briefmarke')+'</label>'+
  (photo?btn('stampRemove',t('Remove image','Bild entfernen'),'link'):'')+'</div>'+
  '<div id="stampChoices" class="stampChoices'+(gallery?' gallery':'')+'" role="group" aria-label="'+t('Hide a picture','Bild verstecken')+'">'+choices+
  '<button type="button" class="stampUpload" data-act="stampPick" aria-label="'+upload+'"><span aria-hidden="true">+</span>'+(gallery?t('Upload','Eigenes'):upload)+'</button></div>'+
  (gallery?'<a class="stampSource" href="https://imgflip.com/" target="_blank" rel="noopener noreferrer">'+t('Memes via Imgflip','Memes von Imgflip')+'</a>':'')+
  '<input type="file" id="stampFile" accept="image/jpeg,image/png,image/webp,image/avif" hidden>'+
  '<div class="stampLine">'+(photo?'<img alt="'+t('Hidden picture','Verstecktes Bild')+'" src="'+h(photo)+'">':'')+
  '<input id="stampLine" data-field="secret" maxlength="190" value="'+h(caption)+'" placeholder="'+
  (photo?t('Punchline (optional)','Dein Spruch (optional)'):t('A little P.S.','Ein kleines PS'))+'"></div>'+
  (data.step==='preview'?'<div class="stampActions">'+btn('stampTry',t('Try it','Ausprobieren'),'link',!photo&&!caption.trim())+'</div>':'')+'</div>'
}
const voiceAvailable=()=>config.realtime&&accountUsage()?.voice.remaining!==0
const briefHint=()=>t('Usually 2–4 questions. You can finish anytime.','Meist 2–4 Fragen. Du kannst jederzeit aufhören.')
function interviewEntry(){
 if(!voiceAvailable()||data.prompt.trim())data.channel='write'
 if(!config.ai){
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  return '<section class="chatDesk welcome">'+intro(t('The interview is <em>offline.</em>','Das Interview ist <em>offline.</em>'),local?
   t('Connect the OpenAI API to talk or type. Your photos and any saved answers will stay here while you connect.','Verbinde die OpenAI-API, um zu sprechen oder zu schreiben. Fotos und Antworten bleiben hier gespeichert.'):
   t('The interview service isn’t connected. Your draft is saved on this device.','Das Interview ist gerade nicht erreichbar. Dein Entwurf bleibt auf diesem Gerät gespeichert.'))+
   (local?'<p>'+t('Open <strong>Connect-OpenAI.command</strong> in the app folder, then check the connection here.','Öffne <strong>Connect-OpenAI.command</strong> im App-Ordner und prüfe dann die Verbindung.')+'</p>':'')+
   btn('reconnect',t('Check connection','Verbindung prüfen')+arrow)+
   (data.photos.length||data.turns.length?btn('layout',t('Preview layout only','Nur das Layout ansehen'),'quiet'):'')+btn('step:photos',t('Back to photos','Zurück zu den Fotos'),'link')+'</section>'
 }
 const usage=accountUsage()
 if(usage?.cards.remaining===0)return '<section class="chatDesk welcome">'+
  intro(t('Your <em>next card.</em>','Deine <em>nächste Karte.</em>'))+limitNotice()+
  '<div class="limitActions">'+btn('step:photos',t('Back to photos and saved cards','Zu Fotos und gespeicherten Karten'))+
  btn('reconnect',t('Check availability','Verfügbarkeit prüfen'),'quiet')+'</div></section>'
 const talk=t('Live conversation','Live-Gespräch')
 const mode=(key,icon,title,sub)=>'<button data-act="choose:'+key+'" class="method" '+(key==='talk'&&!voiceAvailable()?'disabled ':'')+'aria-pressed="'+(data.channel===key)+'"><span class="methodIcon">'+icon+'</span><span><b>'+title+'</b><small>'+sub+'</small></span><i></i></button>'
 return '<section class="chatDesk welcome">'+
 (data.photos.length?'<button class="miniRoll" data-act="step:photos" aria-label="'+t('Review photos','Fotos ansehen')+'">'+data.photos.slice(0,5).map(v=>'<img src="'+v+'" alt="">').join('')+(data.photos.length>5?'<span>+'+(data.photos.length-5)+'</span>':'')+'</button>':'')+
 '<h1>'+t('How shall we <em>chat?</em>','Wie möchtest du <em>erzählen?</em>')+'</h1><p>'+briefHint()+'</p>'+
 (prepay(config)?'<small class="interviewPrice">'+planPrice(config,data.creation)+'</small>':'')+
 limitNotice()+'<div class="methods" role="group" aria-label="'+t('Interview mode','Art des Interviews')+'">'+(config.realtime?mode('talk',wave,t('Talk','Sprechen'),talk):'')+mode('write',pen,t('Write','Schreiben'),t('Chat by text','Im Chat'))+'</div>'+
 btn('begin',(data.turns.length?t('Resume interview','Interview fortsetzen'):t('Start interview','Interview starten'))+arrow,'pill begin')+
 '<details id="stampExtras" class="extras" '+(data.secret||data.gift||data.stampPhoto?'open':'')+'><summary>'+t('Hide an image, note or gift','Bild, Nachricht oder Geschenk verstecken')+'</summary>'+
 stampFields()+
 '<label>'+t('Gift to unwrap','Geschenk zum Auspacken')+'<input data-field="gift" maxlength="190" value="'+h(data.gift)+'" placeholder="'+t('Dinner for two','Abendessen zu zweit')+'"></label></details></section>'
}
function interviewBar(talk){
 return '<div class="interviewBar">'+(talk||voiceAvailable()?btn('switch',talk?pen+t(' Switch to writing',' Zum Chat'):wave+t(' Switch to voice',' Zum Gespräch'),'switchMode'):'')+
 btn('finish',t('End interview','Interview beenden'),'endInterview')+'</div>'
}
function latestQuestion(){
 const log=$('.dialogue')
 if(log){log.scrollTop=log.scrollHeight}
}
addEventListener('resize',()=>{if(interviewActive)latestQuestion()})
function showBuilding(){
 creating=true
 document.title=t('Making your card · Dear Memori','Deine Karte entsteht · Dear Memori')
 host.removeAttribute('aria-busy')
 host.innerHTML=header('chat',true)+'<main class="workshop">'+building(!!data.pendingJob,data.pendingJob?.edit,data.pendingJob?.startedAt,data.pendingJob?.accepted)+'</main>'
 scrollTo(0,0)
}
function discardPlan(draft){
 delete draft.plan;delete draft.editingPlan;delete draft.planNote;delete draft.localReview
 delete draft.planVoice;delete draft.revisionPlan
}
const canKeepPreview=()=>config?.accountPreviews===true&&config.public&&config.account?.scope&&config.resumable&&['live','test'].includes(config.service)
function previewChoice(edit=false){
 if(!canKeepPreview())return ''
 // Existing device-only cards stay on this device unless the sender opts in.
 const checked=data.keepPreview??!edit
 return '<label class="savePreview"><input type="checkbox" id="keepPreview" '+(checked?'checked':'')+'><span>'+
  (edit?t('Save my next edit in My cards','Nächste Änderung in „Meine Karten“ speichern'):
   t('Save privately in My cards','Privat in „Meine Karten“ speichern'))+
  '<small>'+t('Includes resized photos and hidden surprises for 7 days.','Mit verkleinerten Fotos und versteckten Überraschungen für 7 Tage.')+'</small></span></label>'
}
const needsTerms=()=>prepay(config)&&data.creation?.state!=='funded'
function planCheck(spoken=false){
 const editing=data.editingPlan
 const field=(key,label)=>'<label><span>'+label+'</span>'+
  (editing?'<textarea rows="3" maxlength="'+planLength+'" data-plan="'+key+'">'+h(data.plan[key])+'</textarea>':
   '<span class="planLine">'+h(data.plan[key])+'</span>')+'</label>'
 return '<section class="planCheck" aria-labelledby="planTitle">'+
  '<h1 id="planTitle" tabindex="-1">'+(editing?t('What should I <em>change?</em>','Was soll ich <em>ändern?</em>'):t('Does this <em>feel right?</em>','Passt das <em>für dich?</em>'))+'</h1>'+
  (data.localReview?'<details class="planAnswers" open><summary>'+t('Chat limit reached. Check your answers before creating.','Chatlimit erreicht. Prüfe deine Antworten vor dem Erstellen.')+'</summary>'+
    data.turns.filter((_,i)=>i%2).concat(data.prompt.trim()).filter(Boolean).map(line=>'<p>'+h(line)+'</p>').join('')+'</details>':'')+
  (data.planNote&&!spoken?'<p class="planNote">'+t('I heard “','Ich habe „')+h(data.planNote)+t('” before we stopped. Check the details below and edit them if needed.','“ gehört. Prüfe die Angaben unten und ändere sie bei Bedarf.')+'</p>':'')+
  '<div class="planSheet">'+field('story',t('Story','Geschichte'))+field('design',t('Design','Gestaltung'))+'</div>'+
  previewChoice()+planTerms(config,data.creation)+
  '<div class="planActions">'+btn('approvePlan',planAction(config,data.creation)+arrow,'pill',!planFrom(data.plan)||needsTerms())+
   (!editing&&data.planVoice?btn('revisePlan',t('I want to change something','Ich möchte etwas ändern'),'quiet'):'')+
   (editing?btn('cancelPlanEdits',t('Cancel edits','Änderungen verwerfen'),'quiet'):btn('editPlan',t('Edit details','Details ändern'),data.planVoice?'link':'quiet'))+
  '</div></section>'
}
function conversation(){
 if(!interviewActive)return interviewEntry()
 if(data.plan)return planCheck()
 const examples=designTray(data.template,trayOpen??(data.showDesigns===true&&!data.waiting))
 if(data.channel==='talk')return '<section class="voiceRoom" data-phase="idle">'+
 '<button class="aura" aria-label="'+t('Speak','Sprechen')+'" data-act="orb"><span class="halo"><span class="planet"><i></i><i></i><i></i><svg aria-hidden="true"><use href="#heart"/></svg></span></span></button>'+
 '<div id="phase" role="status">'+t('Tap to speak','Zum Sprechen tippen')+'</div><div id="voicePlan"></div><div class="voiceDialogue"><h1>'+h(data.question)+'</h1>'+
 '<p id="heard">'+h(data.prompt)+'</p>'+examples+
 '<div id="voiceHint">'+t('You can interrupt or say “that’s all” to finish.','Du kannst mich unterbrechen oder mit „Das war’s“ aufhören.')+'</div>'+interviewBar(true)+'</div></section>'
 const bubble=(s,i)=>'<div class="bubble '+(i%2?'reply':'question')+'">'+(i%2?'':'<svg aria-hidden="true"><use href="#heart"/></svg>')+'<span>'+h(s)+'</span></div>'
 return '<section class="thread"><div class="dialogue" role="log" aria-label="'+t('Your interview','Dein Interview')+'">'+[...data.turns,...(data.waiting?[]:[ask()])].map((line,i,lines)=>i>0&&i%2===0&&line===lines[i-2]?'':bubble(line,i)).join('')+'</div>'+
 examples+'<div class="messageLine"><textarea rows="1" maxlength="2200" data-field="prompt" aria-label="'+t('Your reply','Deine Antwort')+'" placeholder="'+(data.waiting?t('Take your time…','Lass dir Zeit …'):t('Write a reply…','Schreib eine Antwort …'))+'">'+h(data.prompt)+'</textarea>'+
 '<button aria-label="'+t('Send reply','Antwort senden')+'" class="sendReply" data-act="send" '+(data.prompt.trim()?'':'disabled')+'>'+arrow+'</button></div>'+
 interviewBar(false)+'<small class="chatTip" role="status">'+(data.waiting?t('Take your time. Continue whenever you’re ready.','Lass dir Zeit. Schreib weiter, wenn du so weit bist.'):briefHint())+'</small></section>'
}
function layoutCard(){
 const card=pageCard(),de=card.language==='de'
 const title=de?'Für dich':'For you'
 return {...card,direct:undefined,scene:undefined,name:de?'dich':'you',sign:'',title,pages:card.pages.map((p,i)=>({
  ...p,title:i===0?title:'',text:i===1?(de?'Hier wird deine persönliche Nachricht stehen.':'Your personal message will appear here.'):'',
  captions:p.captions?.map(()=>'')
 }))}
}
function layoutPreview(){
 if(!data.turns.length)return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+intro(t('Layout <em>only.</em>','Nur das <em>Layout.</em>'),t('Explore your photos and page turns. Connect the API to start the interview.','Blättere durch deine Fotos. Verbinde die API, um das Interview zu starten.'))+btn('backToChat',t('Back to interview','Zurück zum Interview'))+btn('reset',t('Start a new card','Neue Karte gestalten'),'quiet')+'</section></div>'
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro(t('Your <em>layout.</em>','Dein <em>Layout.</em>'),config.ai?t('Your interview is saved. Check the story and design before we make your card.','Dein Interview ist gespeichert. Prüfe die Geschichte und die Gestaltung, bevor wir deine Karte erstellen.'):t('Your interview is saved. You can explore the photos and page turns while you’re offline.','Dein Interview ist gespeichert. Du kannst auch offline durch die Fotos blättern.'))+
 (config.ai?btn('reviewLayout',t('Review my plan','Plan prüfen')+arrow)+'<small>'+t('All three edits stay available.','Du kannst die Karte danach noch dreimal ändern.')+'</small>':
 btn('reconnect',t('Check connection','Verbindung prüfen')+arrow)+'<small>'+t('Your answers stay on this device.','Deine Antworten bleiben auf diesem Gerät.')+'</small>')+
 btn('reset',t('Start a new card','Neue Karte gestalten'),'quiet')+'</section></div>'
}
function preview(){
 if(data.layoutOnly)return layoutPreview()
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro(t('One last <em>look.</em>','Ein letzter <em>Blick.</em>'),data.direct?
  t('Try your card before sharing it.','Probier deine Karte aus, bevor du sie teilst.'):
  t('Open the envelope and turn the card over.','Öffne den Umschlag und dreh die Karte um.'))+
 (data.crops?.some(Boolean)?'<div class="draftTools">'+data.crops.map((src,i)=>src?btn('uncrop:'+i,t('Restore full photo ','Ganzes Foto zeigen · ')+(i+1),'link'):'').join('')+'</div>':'')+
 '<div class="changes"><b>'+(de?'Noch '+data.remaining+' '+(data.remaining===1?'Änderung':'Änderungen'):data.remaining+' '+(data.remaining===1?'change':'changes')+' left')+'</b>'+
 (data.remaining?(config.ai?composer()+previewChoice(true):'<div class="demoEdits">'+t('Connect the writer to request changes.','Stell die Verbindung wieder her, um etwas zu ändern.')+'</div>'):'<p>'+t('All three changes have been used.','Alle drei Änderungen sind aufgebraucht.')+'</p>')+'</div>'+
 (data.previewSaveFailed?'<p role="status">'+t('This version is saved in this browser only. We couldn’t save it to My cards.','Diese Version ist nur in diesem Browser gespeichert. Sie konnte nicht in „Meine Karten“ gespeichert werden.')+'</p>':'')+
 '<details id="stampExtras" class="extras stampEditor"><summary>'+t('Stamp surprise','Überraschung unter der Briefmarke')+'</summary>'+stampFields()+'</details>'+
 (previousLink()?sharePanel(data.shared):'')+checkoutPanel()+feedbackPanel(data.feedbackSent,data)+btn('reset',t('Start a new card','Neue Karte gestalten'),'quiet')+'</section></div>'
}
const previousLink=()=>config.public&&!isWalkthrough(config)&&!config.privateSandbox&&activeLink(data.shared)
function checkoutPanel(){
 if(isWalkthrough(config))return sharePanel(data.shared)
 if(data.creation)return finishPanel(data.creation)
 const test=config.service==='demo',available=config.service==='test'||config.service==='live'
 if(config.public&&available&&data.order&&data.order===data.freeDelivery)
  return btn('openFree',t('View my free card','Meine Gratiskarte ansehen'))
 if(firstFree(config))return '<div class="bill"><b>'+t('Your first card','Deine erste Karte')+'</b><b>'+t('Free','Gratis')+'</b></div>'+
  agreement(config)+btn('checkout',t('Get my free card','Gratiskarte erhalten'),'pill',true)+
  '<small>'+t('No payment details needed. Additional cards cost '+amount(config)+' each.','Keine Zahlungsdaten nötig. Jede weitere Karte kostet '+amount(config)+'.')+'</small>'
 const original=config.public&&available&&data.freeDelivery?
  '<small class="terms">'+t('Your free card is unchanged. This version is a separate purchase.','Deine Gratiskarte bleibt unverändert. Diese Version kostet extra.')+
  ' <a href="#order/'+h(data.freeDelivery)+'">'+t('View original','Original ansehen')+'</a></small>':''
 const bill=original+'<div class="bill"><b>'+t('One digital card · Total','Eine digitale Karte · Gesamt')+'</b><b>'+amount(config)+'</b></div>'
 return bill+
 (config.public&&available?agreement(config):'')+
 btn('checkout',test?t('Try demo checkout','Bezahlung ausprobieren'):!available?t('Checkout unavailable','Bezahlung nicht verfügbar'):config.service==='test'?t('Test Stripe checkout','Stripe-Zahlung testen'):t('Pay ','')+amount(config,true)+t(' with Stripe',' mit Stripe bezahlen'),'pill',config.service==='disabled'||config.public)+
 (config.public?(config.service==='test'?'<small>'+t('Test payment only. No real charge.','Testzahlung. Es wird nichts abgebucht.')+'</small>':''):
 '<small class="terms">'+(test?t('Demo only. No charge. ','Demo ohne Zahlung. '):t('Stripe test mode. ','Stripe-Testmodus. '))+t('Your 30-day link is private to this preview. You can share the HTML download.','Dein 30-Tage-Link gilt nur für diese Vorschau. Die HTML-Datei kannst du teilen.')+'</small>')
}
function draw(scroll=true,openAt){
 stopVoice()
 const s=data.step
 host.hidden=false;document.body.classList.add('creating')
 document.title='Dear Memori · '+stepTitles[s]
 host.innerHTML=header(s)+'<main class="workshop '+s+'"><div id="mkStorage" role="alert" '+(storageFailed?'':'hidden')+'>'+storageWarning()+'</div><div id="mkStatus" role="status" hidden></div>'+({photos,chat:conversation,preview}[s])()+'</main>'
 if(s==='preview'&&feedbackRequest)$('.cardFeedback')?.replaceWith?.(feedbackRequest.form)
 if(s==='preview')mountKeepsake($('#mock'),data.layoutOnly?layoutCard():pageCard(),openAt||0,false,openAt!==undefined)
 const log=$('.dialogue')
 if(log){resizeReply($('.messageLine textarea'));latestQuestion()}
 if(scroll)scrollTo(0,0)
}
async function decodePhoto(file,{limit=1200,maxLength=Infinity}={}){
 if(!file.type.startsWith('image/')||file.type==='image/svg+xml')return null
 const img=await createImageBitmap(file)
 try{return encodePhoto(img,img.width,img.height,limit,maxLength)}finally{img.close()}
}
function encodePhoto(img,width,height,limit,maxLength){
 const scale=Math.min(1,limit/Math.max(width,height)),canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
 let src=canvas.toDataURL('image/jpeg',.82)
 if(src.length>maxLength)src=canvas.toDataURL('image/jpeg',.62)
 if(!src.startsWith('data:image/jpeg;base64,'))return null
 return {src,ratio:Number((canvas.width/canvas.height).toFixed(3))}
}
// The stamp is separate from the album and never goes to the writer.
function updateStamp(){
 data.order=''
 if(data.step!=='preview'||!data.pages[1])return
 // Stamp edits update in place. Replace the old action once, leaving the
 // active caption input and selection intact during subsequent keystrokes.
 const free=$('[data-act=openFree]')
 if(free)free.outerHTML=checkoutPanel()
 if(data.shared&&!data.shared.changed){
  data.shared.changed=true
  const panel=$('.shareCard')
  if(panel)panel.outerHTML=sharePanel(data.shared)
 }
 const test=$('[data-act=stampTry]')
 if(test)test.disabled=!data.stampPhoto&&!data.pages[1].egg
 const mock=$('#mock')
 if(mock)mountKeepsake(mock,pageCard(),1,false,true)
}
async function setStampPhoto(file,reaction){
 const draft=data,seq=epoch
 if(file||reaction!==undefined){
  const src=file?(await decodePhoto(file,{limit:720,maxLength:400000}).catch(()=>null))?.src:reactionImage(reaction)
  if(!validStampPhoto(src))throw Error(t('Choose a smaller JPEG, PNG, WebP or AVIF image.','Wähle ein kleineres Bild als JPEG, PNG, WebP oder AVIF.'))
  draft.stampPhoto=src
 }else delete draft.stampPhoto
 if(reaction===undefined)delete draft.stampReaction
 else draft.stampReaction=reaction
 if(data!==draft)return
 updateStamp()
 if(seq===epoch){
  const panel=$('.stampFields')
  if(panel){panel.outerHTML=stampFields();loadReactions(false)}
  $(reaction===undefined?'[data-act=stampPick]':'.reaction[aria-pressed=true]')?.focus({preventScroll:true})
 }
 await save()
}
async function addPhotos(files){
 importing=importBatch(files)
 try{await importing}finally{importing=null}
}
async function importBatch(files){
 const list=Array.from(files),draft=data
 const initial=draft.photos.length
 let size=draft.photos.reduce((a,x)=>a+x.length,0)
 const reasons=new Set()
 for(const file of list){
  if(draft.photos.length>=12){
   reasons.add(t('A card can hold up to 12 photos.','Auf eine Karte passen bis zu 12 Fotos.'));break
  }
  const image=await decodePhoto(file).catch(()=>null)
  if(data!==draft)return
  if(!image){
   reasons.add(t('Some files couldn’t be opened. Try JPEG, PNG, AVIF or WebP.','Einige Dateien lassen sich nicht öffnen. Versuch es mit JPEG, PNG, AVIF oder WebP.'));continue
  }
  if(image.ratio>100){
   reasons.add(t('One photo was too wide. Crop it and try again.','Ein Foto war zu breit. Schneide es zu und versuche es erneut.'));continue
  }
  if(image.src.length>1500000||size+image.src.length>11600000){
   reasons.add(t('Some photos were too large. Try smaller files.','Einige Fotos waren zu groß. Versuche es mit kleineren Dateien.'));continue
  }
  size+=image.src.length
  discardPlan(draft)
  draft.ratios[draft.photos.length]=image.ratio
  draft.photos.push(image.src);changed()
 }
 const added=draft.photos.length-initial
 if(added)await save()
 if(data!==draft||draft.step!=='photos'||host.hidden||location.hash!=='#create/photos')return
 draw(false)
 if(reasons.size){
  const summary=t('Added '+added+' of '+list.length+' files. ',added+' von '+list.length+' Dateien hinzugefügt. ')
  note(summary+[...reasons].join(' '))
  $('#mkStatus').scrollIntoView({block:'nearest'})
  if(added<Math.min(12-initial,list.length))issue('photo')
 }
}
function approvedCard(){
 const c=pageCard()
 // Direct HTML references the original one-based photo numbers.
 const used=c.direct?c.photos.map((_,i)=>i):[...new Set(c.pages.flatMap(p=>p.pics))]
 return {...c,photos:used.map(i=>c.photos[i]),pages:c.pages.map(p=>({surprise:'',...p,pics:p.pics.map(i=>used.indexOf(i))}))}
}
const creationDraft=()=>data.writerDraft||data.id
const purchaseError=()=>Error(t('Check My cards before trying again.','Schau vor einem neuen Versuch unter „Meine Karten“ nach.'))
async function storePurchase(){
 if(!await save())throw Error(t('We couldn’t save this draft. Check your browser storage before continuing.','Der Entwurf konnte nicht gespeichert werden. Prüfe deinen Browserspeicher, bevor du fortfährst.'))
}
async function approveCreation(){
 if(data.creation?.state==='funded')return send({finish:true})
 // A spoken yes approves the story. Terms and the price still require a click.
 if(!$('#creationTerms')?.checked){
  await save();draw(false)
  $('#creationTerms')?.focus()
  return
 }
 const seq=epoch,draft=creationDraft(),free=!!firstCreation(config,data.creation)
 data.creation??={id:newId(),state:'starting',free}
 const {id}=data.creation
 const current=()=>epoch===seq&&creationDraft()===draft&&data.creation?.id===id
 await storePurchase()
 if(!current())return
 let ticket
 try{
  ticket=await request('begin-creation',{id,draft,firstFree:free,language,
   expected:config.service,expectedAmount:free?0:config.price,acceptTerms:true})
 }catch(error){
  if(current()&&[409,410].includes(error.status)){
   // A stale free quote can never authorize a paid checkout.
   if(data.creation.state==='starting'||error.status===410)delete data.creation
   await save()
   await configure()
   if(seq===epoch)draw(false)
   error.message=t('Check My cards and review the current price before continuing.','Schau unter „Meine Karten“ nach und prüfe vor dem Fortfahren den aktuellen Preis.')
  }
  throw error
 }
 if(!current())return
 if(!validPurchase(ticket)||ticket.draft!==draft||free&&ticket.state==='pending')throw purchaseError()
 const {state}=ticket
 data.creation={id:ticket.id,state,autoStart:state==='pending'}
 await storePurchase()
 if(seq!==epoch||draft!==creationDraft())return
 if(state==='pending'){
  if(ticket.url)location.assign(ticket.url)
  else location.hash='purchase/'+ticket.id
  return
 }
 if(['paid','free'].includes(state)){location.hash='order/'+ticket.id;return}
 if(ticket.createdCard){location.hash='purchase/'+ticket.id;return}
 return send({finish:true})
}
async function deliverCreation(){
 const {id,state}=data.creation,draft=creationDraft(),seq=epoch
 if(['paid','free'].includes(state)){location.hash='order/'+id;return}
 if(!valid()||data.layoutOnly||data.pendingJob)throw purchaseError()
 let result
 try{
  result=await request('finish-creation',{id,draft,acceptTerms:true,card:approvedCard(),
   preview:canKeepPreview()&&data.cloudJob?{draft,job:data.cloudJob}:undefined})
 }catch(error){
  if(error.status===409)error.message=purchaseError().message
  throw error
 }
 if(seq!==epoch||draft!==creationDraft())return
 if(result.id!==id||result.url)throw purchaseError()
 data.order=id
 data.creation.state=state==='free_ready'?'free':'paid'
 await save()
 if(seq===epoch)location.hash='order/'+id
}
async function checkout(){
 if(isWalkthrough(config))return
 if(data.layoutOnly)throw Error(t('Write the card before checkout.','Schreib die Karte vor dem Bezahlen fertig.'))
 if(!valid())throw Error(t('Your draft is incomplete. Start a new card to continue.','Dein Entwurf ist unvollständig. Beginne mit einer neuen Karte.'))
 if(config.public&&!$('#acceptTerms')?.checked)throw Error(t('Please review the terms first.','Bitte lies zuerst die Bedingungen.'))
 const free=firstFree(config)
 if(!data.order)data.order=newId()
 if(!await save())throw Error(t('Please enable browser storage to continue.','Aktiviere den Browserspeicher, um fortzufahren.'))
 let result
 try{result=await request('checkout',{id:data.order,language,expected:config.service,expectedAmount:free?0:config.price,firstFree:free,
  preview:canKeepPreview()&&data.cloudJob?{draft:data.writerDraft||data.id,job:data.cloudJob}:undefined,
  acceptTerms:!!$('#acceptTerms')?.checked,card:approvedCard()})}
 catch(e){
  if([409,410].includes(e.status)){
   data.order='';await save()
   // A previous tab may have claimed the offer or seen a different price.
   // Always show a fresh, unchecked quote. Never retry checkout automatically.
   await configure()
   if(location.hash==='#create/preview')draw(false)
   if(free&&!firstFree(config))e.message=t('Your free card is no longer available. Check My cards. You haven’t been charged.','Deine Gratiskarte ist nicht mehr verfügbar. Schau unter „Meine Karten“ nach. Es wurde nichts abgebucht.')
   else e.message=t('Checkout changed. Check My cards for an existing order and review the price before trying again.','Der Kaufvorgang hat sich geändert. Prüfe „Meine Karten“ und den aktuellen Preis, bevor du es erneut versuchst.')
  }
  throw e
 }
 if(free){
  if(result.url||result.id!==data.order)throw Error(t('Check My cards before trying again.','Schau vor einem neuen Versuch unter „Meine Karten“ nach.'))
  config.firstFree=false;shopHome(config)
  data.freeDelivery=result.id
  await save()
 }
 if(!config.public)try{localStorage.setItem('dearly-order',data.order)}catch{}
 if(result.url){location.assign(result.url);return}
 location.hash='order/'+result.id
}
function asPage(content){
 document.body.classList.add('creating');host.hidden=false
 host.innerHTML=header('done')+'<main class="workshop receipt"><div id="mkStatus" role="status" hidden></div>'+content+'</main>'
 scrollTo(0,0)
}
let delivery,link
async function order(id,checks=0){
 const status=await request('order',{id})
 if(location.hash!=='#order/'+id)return
 if(status.state==='pending'){
  document.title=t('Dear Memori · Payment pending','Dear Memori · Zahlung ausstehend')
  const resume=status.url?'<a class="pill" href="'+h(status.url)+'">'+t('Resume checkout','Weiter zur Zahlung')+'</a>':''
  const outdated=Number.isSafeInteger(status.amount)&&status.amount!==config.price
  const reason=outdated?t('This checkout has an earlier price. If you already paid, check the status or contact us before paying again.','Für diese Bestellung galt ein früherer Preis. Wenn du bereits bezahlt hast, prüfe den Status oder kontaktiere uns, bevor du erneut bezahlst.'):
   config.service==='disabled'?t('New payments are paused. You can still check an existing payment.','Neue Zahlungen sind pausiert. Den Status deiner Zahlung kannst du weiterhin prüfen.'):''
  asPage(intro(t('Payment <em>pending.</em>','Zahlung <em>ausstehend.</em>'),reason||(status.url?t('This checkout is still open. If you already paid, check the status before trying again.','Die Zahlung ist noch offen. Falls du schon bezahlt hast, prüfe zuerst den Status.'):t('Waiting for Stripe to confirm your payment. You can safely check again.','Wir warten auf die Zahlungsbestätigung von Stripe. Du kannst den Status erneut prüfen.')))+
   resume+' '+btn('refresh',t('Check status','Status prüfen'),'link')+(data.order===id?' '+btn('resume',t('Back to preview','Zurück zur Vorschau'),'link'):'')+orderHelp(id,config))
  if(!status.url&&!reason&&checks<6){
   const seq=epoch
   setTimeout(()=>{if(seq===epoch&&location.hash==='#order/'+id)locked(()=>order(id,checks+1))},5000)
  }
  return
 }
 const card=await request('open',{token:status.token})
 if(location.hash!=='#order/'+id)return
 delivery=card
 link=location.origin+(config.privateSandbox?'/?stripe=test':'/')+'#card/'+status.token
 document.title=t('Dear Memori · Your card','Dear Memori · Deine Karte')
 asPage('<div class="proof"><div>'+intro(config.privateSandbox?t('Your test <em>card.</em>','Deine <em>Testkarte.</em>'):t('Yours to <em>share.</em>','Bereit zum <em>Teilen.</em>'))+
 '<p>'+orderConfirmation(status)+'</p>'+
 '<div class="demoNotice">'+(config.public&&!config.privateSandbox?t('Anyone with this link can open the card without signing in until ','Alle mit diesem Link können die Karte ohne Anmeldung öffnen. Gültig bis '):t('This preview link works for the owner until ','Dieser Vorschau-Link gilt für dich bis '))+new Date(status.expires).toLocaleString(de?'de-CH':'en-GB',{dateStyle:'long',timeStyle:'short'})+t(' local time. Download a copy to keep it.',' Uhr Ortszeit. Lade eine Kopie zum Aufbewahren herunter.')+'</div>'+
 orderHelp(id,config)+
 '<label class="mkField">'+t('Card link','Kartenlink')+'<input readonly id="cardLink" value="'+h(link)+'"></label>'+
 '<div class="proofActions">'+btn('copy',t('Copy link','Link kopieren'))+'<a class="link" href="'+h(link)+'" target="_blank" rel="noopener">'+t('Open card','Karte öffnen')+'</a></div>'+
 btn('download',t('Download interactive card','Interaktive Karte herunterladen'),'minor download')+'<small>'+t('One HTML file with the pictures included. Open it in a browser, even offline.','Eine HTML-Datei mit allen Bildern. Du kannst sie im Browser öffnen, auch offline.')+'</small>'+
 '<div class="proofActions">'+btn('another',t('Make another','Noch eine gestalten'),'link')+btn('delete',t('Delete hosted card','Karte online löschen'),'quiet')+'</div></div><div id="mock"></div></div>')
 mountKeepsake($('#mock'),card)
}
async function download(){
 const fetchBlob=async name=>{
  const resp=await fetch('media/'+name+'.woff2')
  if(!resp.ok)throw Error(t('Could not load the fonts. Please try again.','Die Schriften konnten nicht geladen werden. Versuch es erneut.'))
  const blob=await resp.blob()
  return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)})
 }
 const faces=[['Instrument','instrument-serif-400-normal'],['Instrument','instrument-serif-400-italic'],
  ['DM','dm-sans-400-normal'],['DM','dm-sans-700-normal',700],['Hand','caveat-600-normal',delivery.direct?600:400]]
 const licenses=['instrument-serif','dm-sans','caveat']
 if(delivery.direct){
  faces.push(['Fraunces','fraunces-800-normal',800])
  licenses.push('fraunces')
 }
 const fonts=await Promise.all(faces.map(async([name,file,weight=400])=>'@font-face{font-family:'+name+';font-weight:'+weight+';font-style:'+(file.endsWith('italic')?'italic':'normal')+';src:url('+await fetchBlob(file)+')}'))
 const resource=async path=>{const r=await fetch(path);if(!r.ok)throw Error(t('Could not package this card. Try again.','Die Karte konnte nicht erstellt werden. Versuch es erneut.'));return r.text()}
 const css=await resource('make/card.css?v=21')
 const notices=(await Promise.all(licenses.map(name=>resource('media/'+name+'-license.txt')))).join('\n').replaceAll('--','—')
 const html=standalone(delivery,fonts,css,notices)
 const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='dearmemori-card.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
// A cloud preview carries the finished design and resized photos. The original
// interview, unsent edits and local drafts stay in their own browser.
const libraryId=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
async function openLibraryCard(kind,draft,job,seq){
 const unavailable=()=>Object.assign(Error(t('This preview is no longer available.','Diese Vorschau ist nicht mehr verfügbar.')),{status:404})
 if(!libraryId(draft))throw unavailable()
 if(kind==='saved'){
  if(!db)throw unavailable()
  return switchCard(draft)
 }
 if(!canKeepPreview()||!libraryId(job))throw unavailable()
 // Prefer this browser's original notes, last manual adjustments and edit
 // history. A new device (or a missing record) can use the account copy.
 const match=[...savedCards.values()].find(item=>(item.writerDraft||item.id)===draft&&item.cloudJob===job)
 if(db&&match){
  try{return await switchCard(match.id)}
  catch(error){if(error.status!==404)throw error}
 }
 if(seq!==epoch)return false
 asPage(intro(t('Opening your <em>card.</em>','Deine Karte <em>wird geöffnet.</em>')))
 const copy=await request('preview',{draft,job})
 if(seq!==epoch)return false
 const {photos,ratios,result,stampPhoto,secret='',gift=''}=copy
 if(copy.draft!==draft||copy.job!==job||!Array.isArray(photos)||!Array.isArray(ratios)||photos.length!==ratios.length||
    !Array.isArray(result?.pages)||result.pages.length<2||typeof result.name!=='string')throw unavailable()
 if(result.direct!==undefined){
  try{result.direct=validateDirect(result.direct,photos.length)}
  catch{delete result.direct;issue('reader')}
 }
 // Give an imported copy a new local ID. An earlier unsent version in another
 // tab or on this device must never be overwritten by a cloud snapshot.
 const crops=await frameImages(photos,result.frames)
 if(seq!==epoch||!await switchCard()||seq!==epoch)return false
 Object.assign(data,{photos,ratios,stampPhoto,secret,gift,writerDraft:draft,cloudJob:job,keepPreview:true})
 if(copy.creation)data.creation=copy.creation
 await applyCard(result,[],false,data.id,crops)
 return seq===epoch
}
async function resumePurchase(id,cancel,seq){
 if(!config.prepay||!libraryId(id))throw Object.assign(purchaseError(),{status:404})
 const profile='<a class="quiet" href="#profile">'+t('My cards','Meine Karten')+'</a>'
 asPage(intro(t('Checking your <em>card.</em>','Wir prüfen deine <em>Karte.</em>')))
 const ticket=await request('creation',{id})
 if(seq!==epoch)return
 if(!validPurchase(ticket)||ticket.id!==id)throw purchaseError()
 const {draft,state,createdCard}=ticket
 if(['paid','free'].includes(state)){location.replace('#order/'+id);return}
 // Trust the server for payment. Match the exact local interview even when
 // a different draft was open in the meantime.
 const copies=[...savedCards.values()].filter(item=>(item.writerDraft||item.id)===draft)
 const local=copies.find(item=>item.pending)||copies.find(item=>item.step==='preview')||copies.find(item=>item.creationId===id)||copies[0]
 if(state==='pending'&&!local){
  return asPage(intro(t('Open your original draft','Öffne deinen ursprünglichen Entwurf'),
   t('Your interview and photos are in the browser you started with. Continue checkout there.','Dein Interview und deine Fotos sind im ursprünglichen Browser. Schließe dort die Zahlung ab.'))+
   btn('refresh',t('Check payment','Zahlung prüfen'),'quiet')+profile)
 }
 if(state==='pending'&&!cancel){
  const resume=ticket.url?'<a class="pill" href="'+h(ticket.url)+'">'+t('Resume Stripe checkout','Weiter zu Stripe')+'</a>':''
  return asPage(intro(t('Payment pending','Zahlung ausstehend'),
   t('Your card hasn’t started yet. You can return from My cards.','Die Karte wurde noch nicht erstellt. Du kannst unter „Meine Karten“ weitermachen.'))+
   resume+btn('refresh',t('Check payment','Zahlung prüfen'),'quiet')+profile)
 }
 if(createdCard&&!local?.pending&&local?.step!=='preview'){
  if(canKeepPreview()){
   const {previews}=await request('previews',{})
   if(seq!==epoch)return
   const other=previews?.find(item=>item.draft===draft&&item.state==='ready'&&libraryId(item.job))
   if(other){location.replace('#create/cloud/'+draft+'/'+other.job);return}
  }
  return asPage(intro(t('Check your original device','Öffne dein ursprüngliches Gerät'),
   t('This card was already created. Look for the draft in the browser you used to make it.','Diese Karte wurde bereits erstellt. Schau im ursprünglichen Browser nach dem Entwurf.'))+profile+orderHelp(id,config))
 }
 if(!local&&state!=='funded'){
  return asPage(intro(t('Check your original device','Öffne dein ursprüngliches Gerät'),
   t('You can finish your free card in the browser you started with.','Du kannst die Gratiskarte im ursprünglichen Browser fertigstellen.'))+profile)
 }
 if(!await switchCard(local?.id)||seq!==epoch)return
 if(!local)data.writerDraft=draft
 if(creationDraft()!==draft)throw purchaseError()
 const start=state==='funded'&&!cancel&&!createdCard&&data.creation?.id===id&&data.creation.autoStart&&
  !data.pendingJob&&!valid()&&planFrom(data.plan)&&(data.turns.length||data.prompt.trim())
 data.creation={id,state,createdCard}
 if(start)data.step='chat'
 await storePurchase()
 if(seq!==epoch)return
 history.replaceState(null,'','#create/'+data.step)
 if(!start)return route()
 interviewActive=true
 return locked(()=>send({finish:true}))
}
async function route(){
 // Remember a detour to Photos even before the first interview reply.
 if(location.hash==='#create/photos'&&interviewActive&&!creating)reviewDraft=data.id
 else if(location.hash!=='#create/photos'&&location.hash!=='#create/chat')reviewDraft=undefined
 stopVoice();interviewActive=false
 const seq=++epoch
 const [root,arg,libraryDraft,libraryJob]=location.hash.slice(1).split('/')
 const library=root==='create'&&['cloud','saved'].includes(arg)
 const accountView=['account','login','profile','login-error'].includes(root)
 const purchase=['purchase','cancel'].includes(root)
 let writeError
 if(!accountView&&!purchase&&!['create','order','card','terms','privacy'].includes(root)){host.hidden=true;host.replaceChildren();document.body.classList.remove('creating');return}
 document.body.classList.add('creating');host.hidden=false
 try{
  if(root==='card'){
   document.title=t('A card for you · Dear Memori','Eine Karte für dich · Dear Memori')
   host.innerHTML='<div class="recipientBook"></div>'
   const card=await request('open',{token:arg})
   if(seq===epoch)mountKeepsake($('.recipientBook'),card)
   scrollTo(0,0);return
  }
  if(!config||!opened&&!accountView)asPage('<h1 role="status">'+(accountView?t('Opening your account…','Konto wird geöffnet …'):t('Opening the studio…','Das Studio wird geöffnet …'))+'</h1>')
  if(!config||(!config.ai&&arg==='chat'))await configure()
  if(seq!==epoch)return
  if(accountView)return renderAccount(host,config)
  if(root==='order'&&isWalkthrough(config)){location.replace('#story');return}
  if(root==='terms'||root==='privacy'){
   const terms=arg==='contact'&&imprintLink(config)?t('Seller & contact','Impressum'):
    isWalkthrough(config)?t('Preview terms','Vorschaubedingungen'):t('Terms of sale','Verkaufsbedingungen')
   document.title='Dear Memori · '+(root==='terms'?terms:t('Privacy','Datenschutz'))
   return asPage(policy(root,config))
  }
  if(config.public&&(!config.account||root==='create'&&config.service==='disabled')){
   if(!config.account&&!isWalkthrough(config))return renderAccount(host,config,true)
   document.title=t('Dear Memori · Sign in','Dear Memori · Anmelden')
   return asPage(root==='order'?intro(t('Your <em>order.</em>','Deine <em>Bestellung.</em>'),t('Sign in with the account you used at checkout.','Melde dich mit dem Konto an, das du beim Bezahlen benutzt hast.'))+signInOptions(config):gate(config))
  }
  // Stripe returns and account purchases work even if local drafts are blocked.
  if(root==='order')return await order(arg)
  opened??=storage().catch(error=>{opened=undefined;throw error})
  try{await opened}
  catch(error){
   // Private previews remain readable even when this device blocks IndexedDB.
   if(!library||arg!=='cloud')throw error
  }
  if(seq!==epoch)return
  if(root==='create'||purchase){
   if(sharing)await sharing.catch(()=>{})
   if((!arg||arg==='new')&&feedbackRequest)asPage(intro(t('Saving your feedback…','Dein Feedback wird gespeichert …')))
   if(writing){
    if(creating||data.pendingJob?.edit)showBuilding()
    else asPage(intro(t('Finishing your <em>draft.</em>','Gleich <em>fertig.</em>'),t('Keep this tab open while we finish your last request.','Lass diesen Tab offen, bis deine Anfrage abgeschlossen ist.')))
    await writing.catch(error=>{writeError=error})
   }
  }
  if(seq!==epoch)return
  if(purchase)return await resumePurchase(arg,root==='cancel',seq)
  if(library){
   if(!await openLibraryCard(arg,libraryDraft,libraryJob,seq)||seq!==epoch)return
   history.replaceState(null,'','#create/'+data.step)
  }else if(!arg||arg==='new'){
   await switchCard()
   if(seq!==epoch)return
   history.replaceState(null,'','#create/photos')
  }
  if(data.pendingJob){
   if(writeError)return reconnectPage(writeError)
   showBuilding()
   const task=resumeBuild()
   writing=task
   try{await task}catch(error){writeError=error}
   finally{if(writing===task){writing=null;creating=false}}
   if(seq!==epoch)return
   if(data.pendingJob)return reconnectPage(writeError)
   if(data.step==='preview'&&location.hash!=='#create/preview')history.replaceState(null,'','#create/preview')
  }
  if(data.creation&&['paid','free'].includes(data.creation.state)&&data.order===data.creation.id){
   location.replace('#order/'+data.order);return
  }
  let step=library?data.step:arg||data.step
  if(!flow().includes(step))step='photos'
  if(data.pages.length&&valid())step='preview'
  else if(step==='preview')step='chat'
  const resumeChat=data.step==='chat'&&(data.turns.length||data.prompt||data.question||data.plan)
  data.step=step
  if(step==='chat'&&(reviewDraft===data.id||resumeChat)){
   reviewDraft=undefined
   const usage=accountUsage()
   if(data.plan||!voiceAvailable()||data.prompt.trim())data.channel='write'
   interviewActive=config.ai&&usage?.cards.remaining!==0
  }
  draw()
  if(interviewActive){
   if(data.channel==='talk')phase('idle',t('Paused · Tap to resume','Pausiert · Zum Fortsetzen tippen'))
   else $('.messageLine textarea')?.focus({preventScroll:true})
  }
  if(writeError)showFailure(writeError)
 }catch(e){
  if(seq!==epoch)return
  if(storageConflict&&root==='create'){
   history.replaceState(null,'','#create/'+data.step)
   return draw()
  }
  const expired=e.status===401
  if((library||purchase)&&[404,410].includes(e.status)){
   return asPage(intro(t('Card unavailable','Karte nicht verfügbar'),t('This copy may have expired or been removed. Check My cards for other versions.','Diese Kopie ist möglicherweise abgelaufen oder wurde entfernt. Schau unter „Meine Karten“ nach weiteren Versionen.'))+
    '<a class="pill" href="#account">'+t('My cards','Meine Karten')+'</a>')
  }
  if((root==='order'||root==='card')&&[404,410].includes(e.status)){
   const buyer=root==='order'
   return asPage(intro(buyer?t('Order unavailable','Bestellung nicht verfügbar'):t('This link is no longer available','Dieser Link ist nicht mehr verfügbar'),
    buyer?t('Check My cards using the account you paid with. If you have a receipt, contact us before paying again.','Öffne „Meine Karten“ mit dem Konto, mit dem du bezahlt hast. Falls du einen Beleg hast, kontaktiere uns, bevor du erneut bezahlst.'):
    t('The link may have expired or been removed. Ask the sender for a new copy.','Der Link ist eventuell abgelaufen oder wurde gelöscht. Bitte die Person, die dir die Karte geschickt hat, um eine neue Kopie.'))+
    (buyer?'<a class="pill" href="#account">'+t('My cards','Meine Karten')+'</a>'+orderHelp(arg,config):'')+reference(e))
  }
  if(!e.status)issue('reader')
  const action=expired?(config?.account?sessionSignIn(config):'<a class="pill" href="/">'+t('Return to sign in','Zur Anmeldung')+'</a>'):btn('refresh',t('Try again','Erneut versuchen'))
  asPage(intro(expired?t('Sign in <em>again.</em>','Erneut <em>anmelden.</em>'):t('A little <em>delay.</em>','Einen <em>Moment.</em>'),h(e.status?e.message:t('We couldn’t open this page. Please try again.','Diese Seite konnte nicht geöffnet werden. Versuch es erneut.')))+action+reference(e))
 }
}
async function locked(fn){
 if(busy)return
 busy=true;host.setAttribute('aria-busy','true');note('')
 const start=epoch
 try{await fn()}catch(err){
  if(epoch===start){
   if(data.step==='photos'&&location.hash.startsWith('#create'))draw(false)
   showFailure(err,err.stage||(!err.status&&data.step==='photos'?'photo':undefined))
  }
 }finally{busy=false;host.removeAttribute('aria-busy')}
}
let live,voice,afterVoice,reviewDraft,recording=false,interviewActive=false,ending=false,pending=false
function stopVoice(){
 live?.close();live=null;afterVoice=undefined
 voice?.cancel();voice=null;recording=false;ending=false
}
function phase(state,label){
 const room=$('.voiceRoom')
 if(!room)return
 room.dataset.phase=state
 $('#phase').textContent=label
 const orb=$('.aura')
 orb.style.setProperty('--level',0)
 if(live){
  orb.disabled=state!=='speaking'
  orb.setAttribute('aria-label',state==='speaking'?t('Interrupt the speaker','Unterbrechen'):label)
  return
 }
 orb.disabled=['waiting','thinking'].includes(state)
 orb.setAttribute('aria-label',({speaking:t('Skip question and listen','Frage überspringen und zuhören'),listening:t('Send answer','Antwort senden')})[state]||label)
}
function canSwitchToVoice(){
 if(!voiceAvailable())return false
 if(!data.prompt.trim())return true
 note(t('Send or clear your reply before switching to voice.','Sende oder lösche deine Antwort, bevor du zum Gespräch wechselst.'))
 $('.messageLine textarea')?.focus()
 return false
}
function startLive(){
 if(!canSwitchToVoice())return
 note('')
 // Never show a guessed opening or a previous question while connecting.
 $('.voiceRoom h1').textContent=''
 live=liveInterview({draft:data.id,lang:language,styleHint:data.template,revisionPlan:data.revisionPlan,onStartup:ms=>{if(config.public&&config.account)reportStartup(ms)},waiting:data.waiting,question:ask(),turns:data.turns,photos:data.photos.length,request,phase,
  onReview:value=>{
   const plan=planFrom(value)
   if(!plan)return
   data.plan=plan
   data.planVoice=true
   data.waiting=false
   delete data.planNote;delete data.revisionPlan
   phase('review',t('Microphone off · Reading your plan','Mikrofon aus · Ich lese deinen Vorschlag vor'))
   $('#voicePlan').innerHTML=planCheck(true)
   $('.voiceDialogue').hidden=true
   save()
   scrollTo(0,0)
  },
  onWait:()=>{data.waiting=true;save()},
  onQuestion:q=>{
   if(trayOpen===undefined&&data.turns.length&&$('#designTray'))$('#designTray').open=true
   data.waiting=false;data.question=q;$('.voiceRoom h1').textContent=q;$('#heard').textContent='';save()
  },
  onTurns:turns=>{
   if(trayOpen===undefined&&data.question&&$('#designTray'))$('#designTray').open=true
   data.turns=turns;data.prompt='';$('#heard').textContent=turns.at(-1);save()
  },
  onFinish:()=>{
   const next=afterVoice
   live=null;afterVoice=undefined
   if(next?.exit)return saveAndLeave(next.exit)
   if(next==='photos')return move('photos')
   if(next==='write'){data.channel='write';save();draw(false);startQuestion();return}
   if(data.plan){
    // Leave the actual controls mounted. Closing the output stream must
    // preserve a checked consent box, keyboard focus and the scroll position.
    phase('review',t('Microphone off','Mikrofon aus'))
    $('.aura').disabled=true
    return
   }
   if(next==='pause'){
    if(voiceAvailable())return phase('idle',t('Paused · Tap to speak','Pausiert · Zum Sprechen tippen'))
    data.channel='write';save();draw(false)
    return note(t('No voice sessions left today. Continue in writing.','Für heute sind alle Sprachinterviews aufgebraucht. Schreib einfach weiter.'))
   }
   locked(endInterview)
  },
  onError:(message,error)=>{
   live=null;afterVoice=undefined;data.channel='write';save();draw(false);showFailure(error||Error(message),'voice')
  }
 })
 live.start()
}
function startQuestion(){
 if(data.channel!=='talk'){
  $('.messageLine textarea')?.focus()
  return
 }
 if(!document.hidden&&config.realtime)return startLive()
}
function endInterview(){
 if(live)return live.review()
 stopVoice()
 if(data.turns.length||data.prompt.trim()){
  data.channel='write'
  if(!$('.dialogue'))draw(false)
  return send({reviewNow:true})
 }
 interviewActive=false;draw()
}
function approvePlan(){
 if(!planFrom(data.plan)||!interviewActive||data.step!=='chat')return
 stopVoice()
 data.channel='write'
 if(canKeepPreview())data.keepPreview??=true
 data.plan=planFrom(data.plan)
 delete data.editingPlan;delete data.planNote;delete data.localReview
 if(prepay(config))return approveCreation()
 return send({finish:true})
}
function addLine(text,cls){
 const row=document.createElement('div')
 row.className='bubble '+cls
 const span=document.createElement('span')
 span.textContent=text;row.append(span)
 const log=$('.dialogue')
 log.append(row);log.scrollTop=log.scrollHeight
}
function talk(){
 if(voice)return voice.stop()
 const field=$('.composer textarea'),button=$('.record'),info=$('#voiceInfo')
 const idle=info.textContent
 const active=document.querySelector('[data-act=send]')
 voice=dictation({service:config.speech,draft:data.id,scope:config.account?.scope,
  onState:(status,listening)=>{
   recording=!!status
   info.textContent=status||idle
   button.innerHTML=status?t('◼ Stop','◼ Stopp'):mic+t(' Talk',' Sprechen')
   button.classList.toggle('listening',recording)
   button.disabled=recording&&!listening
   active.disabled=recording||!field.value.trim()
   if(!status)voice=null
  },
  onText:text=>{
   const combined=[field.value.trim(),text].filter(Boolean).join(' ')
   if(combined.length>field.maxLength)return note(t('That recording is too long. Record a shorter message.','Die Aufnahme ist zu lang. Nimm eine kürzere Nachricht auf.'))
   field.value=combined;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus()
  },
  onError:(message,error)=>showFailure(error||Error(message),'dictation')
 })
 return voice.start()
}
async function thumbnail(src){
 const img=new Image()
 img.src=src;await img.decode()
 const scale=Math.min(1,320/Math.max(img.naturalWidth,img.naturalHeight))
 const canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
 canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
 for(const quality of [.65,.45,.3]){
  const jpeg=canvas.toDataURL('image/jpeg',quality)
  if(jpeg.length<=110000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(jpeg))return jpeg
 }
 throw Error('Preview unavailable')
}
async function photoPreviews(){
 // Keep photo numbers aligned. If a browser cannot produce a complete set
 // of thumbnails, use the existing dimensions and preserve the full photos.
 try{return await Promise.all(data.photos.map(thumbnail))}
 catch{issue('photo');return undefined}
}
let savedJob=false,reconnectEpoch
function reconnectPage(error){
 const expired=error?.status===401
 reconnectEpoch=error?.disconnected&&!expired?epoch:undefined
 const action=expired?sessionSignIn(config):btn('refresh',t('Reconnect','Erneut verbinden'))
 asPage(intro(t('Your draft is saved.','Dein Entwurf ist gespeichert.'),
  expired?t('Sign in again to check your card.','Melde dich erneut an, um nach deiner Karte zu sehen.'):
  reconnectEpoch!==undefined&&navigator.onLine===false?
   t('We’ll check for your preview when you’re back online. You don’t need to send your request again.',
    'Sobald du wieder online bist, rufen wir deine Vorschau ab. Du musst deine Anfrage nicht noch einmal senden.'):
  t('Reconnect to check on your card without starting over.','Verbinde dich erneut, um nach deiner Karte zu sehen.'))+action+reference(error||{}))
}
// After the short network retries run out, only resume an existing pickup
// on its own reconnect screen. Never submit the interview or an edit here.
function resumePickup(){
 if(reconnectEpoch!==epoch||!data.pendingJob||writing||busy||navigator.onLine===false||document.hidden)return
 if(!/^#create\/(chat|photos|preview)$/.test(location.hash))return
 reconnectEpoch=undefined
 return locked(route)
}
addEventListener('online',resumePickup)
async function jobFailed(error,job){
 error.retry=job.compose?'reviewLayout':job.edit?'send':data.plan?'approvePlan':'finish'
 if(error.disconnected||error.status===401)return
 // An expired first result still occupies its server creation slot. Keep
 // this browser draft and its photos in place. Only a deliberate retry
 // may use the replacement ID. Edits always belong to the existing card.
 if(error.status===410&&error.code==='job_expired'){
  if(!job.edit&&!data.creation&&(!data.pages.length||data.layoutOnly))data.writerDraft=newId()
  error.message=job.edit?
   t('The result expired. Trying again uses another edit.','Das Ergebnis ist abgelaufen. Ein erneuter Versuch verbraucht eine weitere Änderung.'):
   data.creation?t('This result expired. Check My cards for your saved preview before trying again.','Das Ergebnis ist abgelaufen. Schau zuerst unter „Meine Karten“ nach deiner Vorschau.'):
   t('The result expired. Trying again uses another card from today’s allowance.','Das Ergebnis ist abgelaufen. Ein erneuter Versuch zählt als weitere Karte für heute.')
 }
 delete data.pendingJob
 savedJob=false
 if(!job.edit)data.channel='write'
 await save()
}
async function resumeBuild(){
 const job=data.pendingJob,draft=data.id
 savedJob=true
 const turns=job.question?[...data.turns,job.question,data.prompt.trim()]:data.turns
 let result
 try{result=await collectJob(request,data.writerDraft||draft,job.id,job)}
 catch(error){await jobFailed(error,job);throw error}
 await applyCard(result,turns,job.edit,draft)
}
async function send(options){
 if(data.pendingJob)return route()
 // A route change may hide the editor while the Worker is still writing.
 // Finish saving this draft before another editor can replace it.
 const task=sendDraft(options)
 writing=task
 try{return await task}finally{if(writing===task){writing=null;creating=false}}
}
async function sendDraft({finish=false,reviewNow=false}={}){
 const edit=data.step==='preview'
 const message=(edit?data.change:data.prompt).trim()
 if(recording||(!message&&(edit||(!finish&&!reviewNow)||!data.turns.length)))return
 if(message.length>2200)return note(t('Please shorten your answer before sending.','Kürze deine Antwort vor dem Senden.'))
 const seq=epoch,draft=data.id
 const focus=Number($('#mock .keepsake')?.dataset.page||1)
 const turns=!edit&&message?[...data.turns,ask(),message]:data.turns
 if(turns.length>120||JSON.stringify(edit?[[message],turns]:[turns,null]).length>24000)
  return note(edit?t('Try a shorter edit. Your card is saved.','Versuche eine kürzere Änderung. Deine Karte ist gespeichert.'):
   t('Your interview is full. Shorten this reply or clear it and finish.','Das Interview ist voll. Kürze die Antwort oder lösche sie und beende das Interview.'))
 const payload={draft:data.writerDraft||draft,format:!edit||data.direct?'html-v1':undefined,language,template:edit?undefined:data.template,messages:edit?[message]:turns,interview:!edit,finish,ratios:data.photos.map((_,i)=>data.ratios[i]||1)}
 if((finish||edit)&&planFrom(data.plan))payload.confirmedPlan=planFrom(data.plan)
 if((finish||edit)&&data.creation)payload.creationId=data.creation.id
 if(edit){
  const c=pageCard()
  payload.current={direct:c.direct,design:c.design,artwork:c.artwork,scene:c.scene,choreography:c.choreography,letterArt:data.letterArt,name:c.name,sign:c.sign,language:c.language,theme:c.theme,lettering:c.lettering,motion:c.motion,
   frames:data.frames,pages:c.pages.map(({title,text,pics,captions})=>({title,text,pics,captions}))}
  payload.focus=focus
  payload.context=data.turns
 }
 const startedAt=Date.now()
 const saving=save()
 const field=$('[data-act=send]')
 if(field)field.disabled=true
 if(finish&&!edit)showBuilding()
 else if(edit){
  $('.composer textarea').readOnly=true;$('.record').disabled=true;field.textContent=t('Making changes…','Änderungen werden übernommen …')
  // Keep the editor locked, but let assistive technology announce the estimate.
  host.setAttribute('aria-busy','false')
  $('#voiceInfo').innerHTML='<span aria-live="off">'+progressBar(true,startedAt)+'</span>'+waitEstimate(true,startedAt)
 }else{
  pending=true
  for(const button of document.querySelectorAll('#designTray button'))button.disabled=true
  if($('.switchMode'))$('.switchMode').disabled=true
  $('.endInterview').disabled=reviewNow
  if($('.dialogue')){
   const editor=$('.messageLine textarea');editor.value='';editor.readOnly=true
   if(message)addLine(message,'reply')
   addLine(reviewNow?t('Putting your story and design together…','Ich fasse deine Idee zusammen …'):t('Thinking…','Ich überlege …'),'question working')
  }else{
   if(message)$('#heard').textContent=message
   phase('thinking',t('Thinking…','Ich überlege …'))
  }
 }
 let result
 try{
  if(!await saving&&storageConflict){
   if(seq===epoch){
    if(!edit)draw(false)
    $('#mkStorage')?.scrollIntoView({block:'nearest'})
   }
   return
  }
  const framePhotos=config.writer?.name==='OpenAI'&&data.photos.length>0
  if(!edit&&!finish){
   // The last interview reply contains a proposed plan, never authorization
   // to start a writing job. Keep photos local until the sender agrees.
   result=await request('studio',{...payload,deferPhotos:true,review:reviewNow?'now':'auto',revisionPlan:data.revisionPlan})
   if(result.readyToWrite){
    const plan=planFrom(result.plan)
    if(!plan)throw Object.assign(Error(t('I couldn’t summarize that. Please try again.','Ich konnte das nicht zusammenfassen. Versuch es noch einmal.')),{status:502})
    if(data.id!==draft)return
    data.plan=plan;data.waiting=false;data.channel='write'
    delete data.revisionPlan
    await save()
    if(seq===epoch){
     draw()
     $('#planTitle')?.focus({preventScroll:true})
    }
    return
   }
  }
  if(!result){
   if(framePhotos)payload.previews=await photoPreviews()
   if(data.id!==draft)return
   if(config.resumable){
    const job={id:newId(),startedAt,edit,question:!edit&&message?turns.at(-2):''}
    // Keep the storage envelope separate from the interview and from the
    // low-resolution thumbnails that are allowed into the model request.
    if(canKeepPreview()&&data.keepPreview===true){
     payload.accountSave={photos:data.photos,stampPhoto:data.stampPhoto,
      secret:edit?data.pages[1]?.egg||'':data.secret,gift:edit?data.pages.at(-1)?.surprise||'':data.gift}
     job.uploading=true
    }
    data.pendingJob=job
    // Persist the job ID and the final reply together before any paid call.
    // Never duplicate thumbnail data, the full card or the conversation.
    savedJob=await save()
    if(!savedJob){
     delete data.pendingJob
     if(seq===epoch&&!edit)draw(false)
     return
    }
    try{result=await request('studio',{...payload,job:job.id,pickupMinutes:30})}
    catch(error){
     if(!error.disconnected)throw error
     result={pending:true,unconfirmed:true}
    }
    if(result.pending&&result.accountSaved===true&&job.uploading){
     delete job.uploading
     job.accepted=true
     await save()
     if(seq===epoch){
      if(edit&&$('#voiceInfo'))$('#voiceInfo').innerHTML+=t(' You can close this tab and return to My cards.',' Du kannst diesen Tab schließen und später „Meine Karten“ öffnen.')
      else showBuilding()
     }
    }
    if(result.pending)result=await collectJob(request,payload.draft,job.id,result.unconfirmed?job:undefined)
   }else result=await request('studio',payload)
  }
 }catch(error){
  if(!edit&&!finish&&error.chatLimit&&data.id===draft){
   // A per-draft conversation limit can never reset. Confirm the original
   // answers locally instead of spending more calls trying to summarize them.
   data.localReview=true
   data.plan=data.revisionPlan||{
    story:t('Use my answers above to tell the story.','Erzähle die Geschichte anhand meiner Antworten oben.'),
    design:t('Follow my design wishes and choose the remaining details.','Beachte meine Gestaltungswünsche und wähle die restlichen Details.')
   }
   delete data.revisionPlan
   data.waiting=false;data.channel='write'
   await save()
   if(seq===epoch)draw()
   return
  }
  error.stage=edit?'edit':finish?'generate':'chat'
  error.retry=finish?'approvePlan':reviewNow?'finish':'send'
  if(data.pendingJob){
   await jobFailed(error,data.pendingJob)
   if(data.pendingJob){
    if(seq===epoch)reconnectPage(error)
    return
   }
  }
  if(seq===epoch&&!edit){
   data.channel='write'
   if(!config.resumable||!finish)save()
   draw(false)
  }
  throw error
 }finally{
  pending=false
  if(edit&&seq===epoch&&$('.composer textarea')){
   $('.composer textarea').readOnly=false;$('.record').disabled=false
   $('#voiceInfo').textContent=editHint()
   field.disabled=false;field.innerHTML=t('Apply change','Änderung übernehmen')+arrow
  }
 }
 if(data.id!==draft)return
 if(result.waiting){
  data.turns=turns;data.waiting=true;data.prompt='';save()
  if(seq!==epoch)return
  if(ending){ending=false;return sendDraft({reviewNow:true})}
  draw(false)
  startQuestion()
  return
 }
 data.waiting=false
 if(result.question){
  data.showDesigns=result.showDesigns===true
  data.turns=turns;data.question=result.question;data.prompt='';save()
  if(seq!==epoch)return
  if(ending){ending=false;return sendDraft({reviewNow:true})}
  draw(false);startQuestion();return
 }
 await applyCard(result,turns,edit,draft)
 if(seq!==epoch||data.id!==draft)return
 if(edit){
  const at=Math.min(focus,data.pages.length)-1
  draw(false,at)
  $('#mock').scrollIntoView({block:'nearest'})
 }else if(location.hash==='#create/preview')draw()
 else location.hash='#create/preview'
}
const frameImages=(photos,frames=[])=>Promise.all(photos.map((src,i)=>cropPhoto(src,frames?.[i]).catch(()=>null)))
async function applyCard(result,turns,edit,draft,preparedCrops){
 const frames=result.frames||[]
 const crops=preparedCrops??await frameImages(data.photos,frames)
 if(data.id!==draft)return
 data.crops=crops
 data.frames=frames.map((box,i)=>crops[i]?box:null)
 if(!edit){data.turns=turns;data.question='';data.prompt=''}
 data.layoutOnly=!!result.layoutOnly
 const hidden=edit?data.pages.map(p=>({egg:p.egg,surprise:p.surprise})):[]
 data.pages=result.pages
 if(data.shared)data.shared.changed=true
 if(edit){
  hidden.forEach(({egg,surprise},i)=>{
   const target=data.pages[Math.min(i,data.pages.length-1)]
   if(egg)target.egg=egg
   if(surprise)data.pages.at(-1).surprise=surprise
  })
 }else{
  if(data.secret.trim())data.pages[1].egg=data.secret.trim()
  if(data.gift.trim())data.pages.at(-1).surprise=data.gift.trim()
 }
 data.choreography=normalizeChoreography(result.choreography,data.pages.length)
 data.scene=normalizeScene(result.scene)
 data.direct=result.direct
 data.design=result.design;data.artwork=result.artwork;data.letterArt=result.letterArt
 data.lettering=result.lettering||'hand';data.motion=result.motion||'auto'
 data.style=result.theme;data.language=result.language;data.name=result.name;data.sign=result.sign
 if(data.creation){
  data.creation.createdCard=true
  config.firstFree=false;shopHome(config)
 }
 data.order='';data.change='';data.remaining=result.remaining;data.legacy=false
 data.waiting=false
 data.step='preview'
 const job=data.pendingJob?.id
 if(job){
  data.previewSaveFailed=result.accountSaved===false
  data.cloudJob=result.accountSaved===true?job:undefined
 }
 delete data.pendingJob
 const committed=await save()
 savedJob=false
 if(committed&&job)request('studio-job',{draft:data.writerDraft||draft,job,ack:true}).catch(()=>{})
}
async function act(action){
 const [a,k]=action.split(':'),i=Number(k)
 if(a==='language'&&['de','en'].includes(k)){
  if(recording||interviewActive||writing)return
  const seq=epoch
  if(location.hash.startsWith('#create/')&&(needsSave()||data.channel==='talk')&&!await save())return
  if(seq===epoch)location.replace('?lang='+k+location.hash)
  return
 }
 if(a==='template'&&data.step==='chat'&&interviewActive){
  const picker=$('#designTray')
  if(!picker)return
  data.template=templateAt(k)
  live?.setStyle(data.template)
  trayOpen=true
  picker.outerHTML=designTray(data.template,true)
  const target=k==='auto'?$('#designTray summary'):$('#designTray [aria-pressed=true]')
  target?.focus({preventScroll:true})
  latestQuestion()
  save()
  return
 }
 if(a==='template'&&data.step==='photos'){
  discardPlan(data)
  data.template=templateAt(k)
  save()
  const picker=$('#templates')
  if(picker){
   picker.outerHTML=templatePicker(data.template)
   $('#templates summary')?.focus({preventScroll:true})
  }
  return
 }
 if(a==='backToChat'&&data.layoutOnly&&!data.turns.length){
  data.pages=[];data.name='';data.layoutOnly=false;return move('chat')
 }
 if(a==='layout'&&!config.ai){
  const draft=data.id,seq=epoch
  const result=await request('studio',{draft:data.writerDraft||draft,format:'html-v1',language,template:data.template,messages:data.turns.length?data.turns:['Layout preview'],interview:!!data.turns.length,ratios:data.ratios,finish:true,previewOnly:true})
  if(seq!==epoch||data.id!==draft)return
  if(!result.layoutOnly)throw Error(t('Connection changed. Please check the connection again.','Die Verbindung hat sich geändert. Bitte prüfe sie erneut.'))
  Object.assign(data,{layoutOnly:true,direct:undefined,scene:undefined,choreography:undefined,design:result.design,lettering:result.lettering,motion:result.motion,pages:result.pages,name:result.name,style:result.theme,language:result.language})
  return move('preview')
 }
 if(a==='reconnect'){
  const seq=epoch
  await configure()
  if(seq!==epoch)return
  draw(false)
  if(!config.ai)note(['localhost','127.0.0.1'].includes(location.hostname)?
   t('Run Connect-OpenAI.command in the app folder, then check again.','Starte Connect-OpenAI.command im App-Ordner und prüfe die Verbindung erneut.'):
   t('Card writing is still offline. Please try again later.','Wir können deine Karte gerade nicht schreiben. Versuche es später erneut.'))
  return
 }
 if(a==='share'&&(isWalkthrough(config)||previousLink()&&k!=='create')&&data.step==='preview'&&!data.layoutOnly){
  if(recording||writing||sharing)return
  if(k==='create'&&!valid())throw Error(t('Finish the card before creating a link.','Vervollständige die Karte, bevor du den Link erstellst.'))
  const panel=$('.shareCard')
  const caption=$('#stampLine')
  if(caption)caption.readOnly=true
  sharing=share(k,data,approvedCard,config.account?.scope,save)
  try{await sharing}finally{
   sharing=null
   if(caption)caption.readOnly=false
   if(storageFailed)$('#mkStorage')?.scrollIntoView({block:'nearest'})
   if(panel?.isConnected){
    const status=panel.querySelector('[role=status]')
    if(k==='create'||k==='disable')panel.outerHTML=isWalkthrough(config)||previousLink()?sharePanel(data.shared):''
    else if(status)status.scrollIntoView({block:'nearest'})
   }
  }
  return
 }
 if(a==='uncrop'&&data.crops?.[i]){
  if(data.shared)data.shared.changed=true
  data.crops[i]=null;data.frames[i]=null;data.order='';save()
  draw(false,data.pages.findIndex(p=>p.pics.includes(i)));return
 }
 if(a==='reviewLayout'&&data.layoutOnly&&config.ai){
  // The offline pages are placeholders. Restore the interview, including
  // any unsent last answer, before asking for the sender's approval.
  data.pages=[];data.name='';data.layoutOnly=false
  data.step='chat';data.channel='write'
  interviewActive=accountUsage()?.cards.remaining!==0
  history.replaceState(null,'','#create/chat')
  draw()
  if(!interviewActive||data.plan)return save()
  return endInterview()
 }
 if(a==='talk')return talk()
 if(recording&&data.step==='preview')return
 if(a==='choose'&&(k==='write'||k==='talk'&&canSwitchToVoice())){
  data.channel=k;save();draw(false);$('[data-act="choose:'+k+'"]').focus({preventScroll:true});return
 }
 if(a==='begin'&&config.ai&&accountUsage()?.cards.remaining!==0){
  if(!voiceAvailable()||data.prompt.trim())data.channel='write'
  trayOpen=undefined;interviewActive=true;draw()
  startQuestion();return
 }
 if(a==='switch'){
  if(live){afterVoice='write';live.finish();return}
  if(data.channel!=='talk'&&!canSwitchToVoice())return
  data.channel=data.channel==='talk'?'write':'talk';save();draw(false);startQuestion();return
 }
 if(a==='finish')return endInterview()
 if(a==='approvePlan')return approvePlan()
 if(a==='revisePlan'&&data.planVoice&&planFrom(data.plan)){
  stopVoice()
  // Keep the entire interview and draft ID. The previous proposal is
  // revision context only, never a new answer or an approved brief.
  data.revisionPlan=planFrom(data.plan)
  delete data.plan;delete data.editingPlan
  delete data.planNote;delete data.localReview
  if(data.prompt.trim()){
   data.turns=[...data.turns,ask(),data.prompt.trim()]
   data.prompt=''
  }
  data.waiting=false
  data.question=t('What would you like to change?','Was möchtest du ändern?')
  data.channel=voiceAvailable()?'talk':'write'
  save()
  draw()
  startQuestion()
  return
 }
 if(a==='editPlan'&&data.plan){
  stopVoice()
  data.channel='write'
  data.editingPlan={...data.plan}
  save();draw(false)
  $('[data-plan=story]')?.focus()
  return
 }
 if(a==='cancelPlanEdits'&&data.editingPlan){
  data.plan=data.editingPlan;delete data.editingPlan
  save();draw(false)
  return
 }
 if(a==='orb'&&config.realtime&&!data.plan)return live?live.interrupt():startLive()
 if(a==='send')return send()

 if(a==='reloadDraft'&&storageConflict){
  if(!confirm(t('Discard unsaved changes in this tab? If the draft was deleted, a new card will open.','Nicht gespeicherte Änderungen in diesem Tab verwerfen? Wenn der Entwurf gelöscht wurde, öffnet sich eine neue Karte.')))return
  const seq=epoch
  const current=await readDraft('card:'+data.id)
  if(seq!==epoch)return
  interviewActive=false
  clearTimeout(saveTimer);saveTimer=undefined
  data=current?restore(current):empty()
  storageState(true)
  if(location.hash!=='#create/'+data.step)history.replaceState(null,'','#create/'+data.step)
  if(data.pendingJob)return route()
  return draw()
 }
 if(a==='load'&&savedCards.has(k)){
  if(await switchCard(k)){
   if(data.pendingJob){
    history.replaceState(null,'','#create/'+data.step)
    return route()
   }
   move(data.step)
  }
  return
 }
 if(a==='forget'&&savedCards.has(k)&&k!==data.id){
  if(activeLink((await readDraft('card:'+k))?.shared)){
   note(t('Resume this card and disable its share link before deleting it.','Öffne diese Karte und deaktiviere vor dem Löschen den Link in der Vorschau.'))
   return
  }
  if(!confirm(t('Delete this saved draft and its photos from this device?','Diesen Entwurf und seine Fotos von diesem Gerät löschen?')))return
  const result=await commitDraft(savedCards.get(k),true)
  if(result!=='failed')draw(false)
  if(result==='conflict')note(t('This draft changed in another tab. Review the updated list before deleting.','Dieser Entwurf wurde in einem anderen Tab geändert. Prüfe die aktualisierte Liste vor dem Löschen.'))
  if(result==='failed')note(t('Could not delete the draft.','Der Entwurf konnte nicht gelöscht werden.'))
  return
 }
 if(a==='step'&&k==='photos'&&live){afterVoice='photos';live.finish();return}
 if(a==='step')return move(k)
 if(a==='story')return move('chat')
 if(a==='stampPick')return $('#stampFile').click()
 if(a==='reaction'&&isWalkthrough(config)&&data.stampReaction!==k)return setStampPhoto(null,k)
 if(a==='stampRemove')return setStampPhoto()
 if(a==='stampTry'&&data.step==='preview'){
  const mock=$('#mock')
  mountKeepsake(mock,pageCard(),1,false,true)
  mock.scrollIntoView({block:'nearest'})
  const stamp=mock.querySelector('button.imprint')
  stamp?.focus({preventScroll:true});stamp?.click()
  return
 }
 if(a==='files')return $('#mkFiles').click()
 if(a==='removePhoto'){
  discardPlan(data)
  data.photos.splice(i,1);data.ratios.splice(i,1)
  data.order=''
  draw(false)
  await save()
 }
 else if(a==='openFree'&&data.order&&data.freeDelivery===data.order)location.hash='order/'+data.order
 else if(a==='deliver'&&data.creation)await deliverCreation()
 else if(a==='checkout'&&!data.creation)await checkout()
 else if(a==='copy'){try{await navigator.clipboard.writeText(link);note(t('Private link copied.','Privater Link kopiert.'))}catch{$('#cardLink').select();note(t('Copy the selected link.','Kopiere den markierten Link.'))}}
 else if(a==='download')await download()
 else if(a==='resume')move('preview')
 else if(a==='delete'){
  if(!confirm(t('Delete this hosted card and stop the link working? Downloads will still open.','Diese Karte online löschen und den Link deaktivieren? Heruntergeladene Kopien bleiben verfügbar.')))return
  await request('delete',{id:location.hash.split('/')[1]});try{if(lastOrder()===location.hash.split('/')[1])localStorage.removeItem('dearly-order')}catch{};if(data.order===location.hash.split('/')[1]){data.order='';save()}location.hash=config.public?'account':'story'
 }else if(a==='another'||a==='reset'){
  location.hash='create/new'
 }
}
// The design library is optional. Fetch it only when opened, without delaying
// the photos or interrupting an interview if the library is unavailable.
host.addEventListener('toggle',async event=>{
 const picker=event.target
 if(picker.id==='stampExtras'&&picker.open&&picker.isConnected)return loadReactions()
 if(picker.id==='designTray'&&picker.isConnected){trayOpen=picker.open;latestQuestion();return}
 if(picker.id!=='templates'||!picker.open||picker.dataset.loaded)return
 picker.dataset.loaded='1'
 await loadTemplates()
 if(!picker.isConnected)return
 const newPicker=document.createElement('template')
 newPicker.innerHTML=templatePicker(data.template)
 const rail=picker.querySelector('.designRail')
 const known=new Set([...rail.querySelectorAll('button')].map(b=>b.dataset.act))
 for(const b of newPicker.content.querySelectorAll('.designRail button')){
  if(!known.has(b.dataset.act))rail.append(b)
 }
},true)
async function saveAndLeave(href){
 const seq=epoch
 if(importing)await importing
 if(seq!==epoch)return
 if(await save()&&seq===epoch)location.href=href
 else if(seq===epoch){
  if(!live&&$('.voiceRoom')){data.channel='write';draw(false)}
  $('#mkStorage')?.scrollIntoView({block:'nearest'})
 }
}
host.addEventListener('click',async e=>{
 const leaving=e.target.closest('a[href="#story"],#mkStatus a')
 if(leaving&&(live||importing||needsSave())&&location.hash.startsWith('#create')){
  e.preventDefault()
  if(live){afterVoice={exit:leaving.href};live.finish();return}
  return saveAndLeave(leaving.href)
 }
 const b=e.target.closest('button[data-act]')
 if(b?.dataset.act==='finish'&&busy&&pending&&!b.disabled){
  ending=true;b.disabled=true
  b.textContent=t('Summarizing…','Ich fasse zusammen …')
  return
 }
 // A refresh can discover a newly paid order. Its generation needs its
 // own editor lock, so never hold the button lock while re-entering route.
 if(b?.dataset.act==='refresh'&&!busy&&!b.disabled)return route()
 if(b&&!b.disabled)locked(()=>act(b.dataset.act))
})
function resizeReply(field){
 field.style.height='auto'
 field.style.height=field.scrollHeight+'px'
}
host.addEventListener('submit',async e=>{
 const form=e.target
 if(!form.matches('.cardFeedback'))return
 e.preventDefault()
 if(feedbackRequest||data.feedbackSent||data.layoutOnly||data.step!=='preview')return
 // Reuse the disabled form (and its retry receipt) across preview redraws.
 // Its comment never enters the saved draft.
 const draft=data
 const task=sendFeedback(form,request).then(async sent=>{
  if(sent&&data===draft){
   draft.feedbackSent=true
   await save()
  }
 })
 feedbackRequest={form,task}
 try{await task}finally{feedbackRequest=null}
})
host.addEventListener('input',e=>{
 if(e.target.form?.matches('.cardFeedback'))delete e.target.form.dataset.retryId
 const key=e.target.dataset.plan
 if(data.editingPlan&&['story','design'].includes(key)){
  data.plan[key]=e.target.value
  $('[data-act=approvePlan]').disabled=!planFrom(data.plan)||needsTerms()&&!$('#creationTerms')?.checked
  clearTimeout(saveTimer);saveTimer=setTimeout(save,250)
  return
 }
 const field=e.target.dataset.field
 if(!['change','prompt','secret','gift'].includes(field))return
 if($('#mkStatus [data-act]'))note('')
 data[field]=e.target.value
 if(field==='secret'&&data.step==='preview'&&data.pages[1]){
  const note=data.secret.trim()
  if(note)data.pages[1].egg=note
  else delete data.pages[1].egg
  updateStamp()
 }
 if(field==='prompt'){resizeReply(e.target);latestQuestion()}
 if(field==='prompt'||field==='change')$('[data-act=send]').disabled=recording||!data[field].trim()
 clearTimeout(saveTimer);saveTimer=setTimeout(save,250)
})
host.addEventListener('keydown',e=>{
 if(e.target.matches('.composer textarea,.messageLine textarea')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
  e.preventDefault();if(!recording)locked(send)
 }
})
host.addEventListener('change',e=>{
 if(e.target.id==='keepPreview'&&canKeepPreview()){
  data.keepPreview=e.target.checked
  save()
  return
 }
 if(e.target.id==='creationTerms')$('[data-act=approvePlan]').disabled=!e.target.checked||!planFrom(data.plan)
 if(e.target.id==='acceptTerms')$('[data-act=checkout]').disabled=!e.target.checked||config.service==='disabled'
 if(e.target.id==='stampFile'&&e.target.files?.length){
  const file=e.target.files[0]
  e.target.value=''
  locked(async()=>{
   importing=setStampPhoto(file)
   try{await importing}finally{importing=null}
  })
 }
 if(e.target.id==='mkFiles')locked(()=>addPhotos(e.target.files))
})
addEventListener('pagehide',stopVoice)
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)resumePickup()
 if(document.hidden&&saveTimer)save()
 if(document.hidden&&$('.voiceRoom')&&live){
  // Mute the microphone immediately and let a pending transcript arrive.
  // An explicit exit or mode switch already in progress takes precedence.
  afterVoice??='pause'
  live.finish()
 }else if(document.hidden&&voice){
  const at=Number($('#mock .keepsake')?.dataset.page||1)-1
  stopVoice();draw(false,at)
  note(t('Recording stopped when you left this tab. Try again or type your change.','Beim Verlassen des Tabs wurde die Aufnahme gestoppt. Versuch es erneut oder tippe deine Änderung ein.'))
 }
})
host.addEventListener('dragover',e=>{if($('#mkFiles'))e.preventDefault()})
host.addEventListener('drop',e=>{if($('#mkFiles')){e.preventDefault();locked(()=>addPhotos(e.dataTransfer.files))}})
// Avoid restoring a different sender's cached draft after an account switch.
window.addEventListener('pageshow',event=>{if(event.persisted&&config?.public)location.reload()})
window.addEventListener('storage',event=>{if(event.key==='dearly-auth'&&config?.public)location.reload()})
window.addEventListener('hashchange',route)
route()
})()
