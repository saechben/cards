import {initAccount,accountControls,googleSignIn,sessionSignIn,isWalkthrough,accountUsage,updateUsage,resetLabel} from './account.js?v=21'
import {agreement,gate,shopHome,policy} from './shop.js?v=21'
import {readReply,report} from './recovery.js?v=1'
import {cropPhoto} from './framing.js?v=16'
import {liveInterview} from './realtime.js?v=17'
import {dictation} from './voice.js?v=17'
import {mountKeepsake,standalone} from './card.js?v=18'
;(()=>{
const $=q=>document.querySelector(q),host=$('#maker')
const h=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const newId=()=>crypto.randomUUID()
const empty=()=>({id:newId(),studio:true,photos:[],ratios:[],motion:'auto',language:'',style:'pine',pages:[],name:'',sign:'',channel:'write',turns:[],question:'',lettering:'hand',prompt:'',change:'',gift:'',secret:'',remaining:3,step:'photos'})
let data=empty(),db,config,busy=false,epoch=0
let writing,storageFailed=false
function issue(stage){if(isWalkthrough(config))report(stage)}
addEventListener('error',()=>issue('runtime'))
addEventListener('unhandledrejection',()=>issue('promise'))
const btn=(a,t,cls='pill',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+a+'" '+(disabled?'disabled':'')+'>'+t+'</button>'
const intro=(title,desc='')=>'<h1>'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')
const flow=()=>['photos','chat','preview']
const stepTitles={photos:'Photos',chat:'Interview',preview:'Preview'}
const pageCard=()=>({stationery:'postcard-v1',signOnLetter:!data.legacy,name:data.name.trim(),sign:data.sign.trim(),theme:data.style,lettering:data.lettering,motion:data.motion||'auto',language:data.language||'en',title:data.pages[0]?.title||'',photos:data.photos.map((src,i)=>data.crops?.[i]||src),pages:data.pages})
const valid=()=>data.name.trim()&&data.pages.length>=2&&data.pages[0].title.trim()&&(data.pages.at(-1).text.trim()||data.pages.at(-1).pics.length)
function restore(saved){
 const draft={...empty(),...saved}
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
  draft.question='What would you love to say to them? Maybe there’s a moment you still smile about.'
 }
 // Previous local proofs put the answer on the reverse. Mask those drafts
 // in the reader, without mutating their pages, photos or saved interview.
 if(saved.layoutOnly===undefined&&saved.studio&&saved.turns?.length&&saved.pages?.length>=2&&!saved.order){
  const reverse=saved.pages[1]
  const copied=saved.turns.some((v,i)=>i%2&&reverse.text&&v.includes(reverse.text))
  const localTitle=['Happy birthday!','Alles Gute zum Geburtstag!','For '+saved.name,'Für '+saved.name].includes(saved.pages[0].title)
  const oldProof=localTitle&&!saved.sign&&!reverse.title&&saved.pages.slice(2).every(p=>!p.title&&!p.text&&!p.captions?.some(Boolean))
  draft.layoutOnly=!!(copied||oldProof)
 }
 delete draft.messages
 return draft
}
async function request(action,value,signal){
 let res
 try{
  signal??=AbortSignal.timeout(action==='studio'?235000:action==='config'?10000:60000)
  res=await fetch('/api/'+action,value?{method:'POST',headers:{'Content-Type':'application/json',...(config?.account&&action!=='open'?{'X-Dearly-Account':config.account.scope}:{})},body:JSON.stringify(value),signal}:{cache:'no-store',signal})
 }catch{
  issue('network')
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  throw Object.assign(Error(local?'Can’t reach the local preview. Start the Dear Memori server and try again.':'Connection lost. Check your network and try again.'),{status:503})
 }
 try{
  const info=await readReply(res,action)
  updateUsage(info.usageLimits)
  return info
 }catch(error){
  const usage=updateUsage(error.usage)
  const retry=res.headers?.get('Retry-After')
  if(error.code==='local_limit'&&usage&&retry&&Math.abs(Date.now()+Number(retry)*1000-usage.resetAt)<10000)
   error.message+=' '+resetLabel(usage)
  throw error
 }
}
const savedCards=new Map()
const meaningful=d=>d.photos.length||d.turns.length||d.pages.length||d.prompt||d.secret||d.gift
const readDraft=key=>new Promise((resolve,reject)=>{
 const req=db.transaction('local').objectStore('local').get(key)
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
async function storage(){
 try{
  db=await new Promise((resolve,reject)=>{
   const conn=indexedDB.open('dearly-studio'+(config.public?':'+config.account.scope:''),1)
   conn.onupgradeneeded=()=>conn.result.createObjectStore('local')
   conn.onerror=()=>reject(conn.error)
   conn.onsuccess=()=>resolve(conn.result)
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
  if(saved)data=restore(saved)
  else if(!active&&location.hash==='#create/preview'){
   const prior=await readDraft('draft')
   if(prior)data=restore(prior)
  }
 }catch{db=null;storageState(false)}
}
let opened
async function configure(){
 const next=await request('config')
 if(config?.public&&config.account?.scope!==next.account?.scope){location.reload();return}
 config=next
 initAccount(config)
 shopHome(config)
}
const configured=configure().catch(()=>{})
let saveTimer
function storageState(saved){
 storageFailed=!saved
 if(!saved)issue('storage')
 const warning=$('#mkStorage')
 if(warning)warning.hidden=saved
 return saved
}
function save(){
 clearTimeout(saveTimer);saveTimer=undefined
 if(!db)return Promise.resolve(storageState(false))
 return new Promise(resolve=>{
  try{
   const tx=db.transaction('local','readwrite'),store=tx.objectStore('local')
   const id=data.id
   const item={id,name:data.name,count:data.photos.length,step:data.step,time:Date.now()}
   store.put(id,'studio')
   if(meaningful(data)){
    store.put(data,'card:'+id);store.put(item,'summary:'+id)
    tx.oncomplete=()=>{savedCards.set(id,item);resolve(storageState(true))}
   }else{
    store.delete('card:'+id);store.delete('summary:'+id)
    tx.oncomplete=()=>{savedCards.delete(id);resolve(storageState(true))}
   }
   tx.onabort=()=>resolve(storageState(false))
  }catch{resolve(storageState(false))}
 })
}
async function switchCard(id){
 if(meaningful(data)&&!await save())throw Error('Couldn’t save your current card. Keep this tab open and check browser storage.')
 const draft=id?await readDraft('card:'+id):null
 if(id&&!draft)throw Error('This draft is no longer available on this device.')
 data=draft?restore(draft):empty()
 await save()
}
function savedList(){
 const items=[...savedCards.values()].filter(item=>item.id!==data.id).sort((a,b)=>b.time-a.time)
 if(!items.length)return ''
 return '<details class="savedList"><summary>Saved cards on this device ('+items.length+')</summary>'+
 items.map(({id,name,count,step,time})=>'<div>'+btn('load:'+h(id),'Resume '+h(name||stepTitles[step]||'card')+' · '+count+' photo'+(count===1?'':'s')+' · '+h(new Date(time).toLocaleString()),'link')+btn('forget:'+h(id),'Delete','quiet')+'</div>').join('')+'</details>'
}
function changed(){data.order='';clearTimeout(saveTimer);saveTimer=setTimeout(save,300)}
addEventListener('pagehide',()=>{if(saveTimer)save()})
addEventListener('beforeunload',event=>{
 if(writing||storageFailed&&meaningful(data)){event.preventDefault();event.returnValue=true}
})
function note(message){
 const n=$('#mkStatus')
 if(n){n.textContent=message;n.hidden=!message}
}
function reference(error){return error.ref?'<small>Support code '+h(error.ref)+'</small>':''}
function showFailure(error,stage){
 if(stage&&(!error.ref||stage==='voice'))issue(stage)
 const n=$('#mkStatus')
 if(!n)return
 const expired=error.status===401&&config?.public
 const keep=meaningful(data)&&error.status>=400?(data.pages.length?' Your previous card is unchanged.':' Your draft is still here.'):''
 const retry=error.retry&&error.status>=500&&error.code!=='provider_quota'
 n.innerHTML=h(error.message==='Failed to fetch'?'Connection lost. Check your network and try again.':error.message)+h(keep)+
  (expired?' '+sessionSignIn(config):retry?' '+btn(error.retry,'Try again','link'):'')+reference(error)
 n.hidden=false
 n.scrollIntoView({block:'nearest'})
}
function move(step){
 data.step=step;save()
 const url='#create/'+step
 if(location.hash===url)draw()
 else location.hash=url
}
function header(active){
 const steps=flow(),current=steps.indexOf(active)
 return '<div class="makerBar"><a class="logo" href="#story" aria-label="Dear Memori home"><svg aria-hidden="true"><use href="#heart"/></svg><span>Dear <span>Memori</span></span></a>'+
 (current>=0?'<nav class="stepNav" aria-label="Create a card">'+steps.map((s,i)=>'<button data-act="step:'+s+'" '+(i===current?'aria-current="step"':'')+(i>=current||active==='preview'?' disabled':'')+'>'+stepTitles[s]+'</button>').join('')+'</nav><a href="#story" class="exit">Save &amp; exit<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M5 15L15 5"/></svg></a>':'')+(interviewActive?'':accountControls())+'</div>'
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
 if(usage?.cards.remaining===0)hint='No new AI card drafts left today. You can still use any remaining edits.'
 else if(data.step==='chat'&&config.realtime&&usage?.voice.remaining===0)hint='No voice sessions left today. You can still chat by text.'
 return hint?'<small class="draftNotice">'+hint+'<br>'+resetLabel(usage)+'</small>':''
}
function photos(){
 const has=data.photos.length,old=!!data.pages.length
 return '<section class="upload">'+intro('Start with <em>your photos.</em>','Pick up to 12 favourites. We’ll turn them into a card together.')+
 limitNotice()+'<input id="mkFiles" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden>'+
 (has?'<div class="contactSheet">'+data.photos.map((v,i)=>'<div><img src="'+v+'" alt="Photo '+(i+1)+'"><button class="cross" aria-label="Remove photo '+(i+1)+'" data-act="removePhoto:'+i+'">×</button></div>').join('')+
 (has<12?btn('files','+ Add photos','morePhotos'):'')+'</div>':
 '<button class="drop" data-act="files"><svg class="addPrint" viewBox="0 0 64 58" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="9" width="46" height="41" rx="6" fill="#fffcf6"/><path d="m8 40 14-13 12 11 7-7 11 10"/><circle cx="34" cy="21" r="3"/><circle cx="52" cy="12" r="10" fill="#fff3e5"/><path d="M47 12h10M52 7v10"/></svg><span class="pill">Choose photos '+arrow+'</span><span>or drop them here</span></button>')+
 '<div class="underPhotos">'+(has?'<span>'+has+' / 12 photos</span>':typeof stories!=='undefined'&&stories.length?btn('samples','Try sample photos','link'):'')+'<small>'+(isWalkthrough(config)?'Private preview · Your originals stay on this device.':'Original photos stay here until checkout.')+'</small></div>'+
 '<div class="startActions">'+btn('story',has?'Tell me your story '+arrow:'Continue without photos '+arrow,has?'pill':'link')+'</div>'+
 '<div class="draftTools">'+(old?btn('resume','Return to preview','link'):'')+(old||has||data.prompt||data.turns.length?btn('reset','Start over','quiet'):'')+(lastOrder()?'<a class="quiet" href="#order/'+lastOrder()+'">Last order</a>':'')+'</div>'+savedList()+'</section>'
}
const pen='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M13 21h8"/></svg>'
const wave='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/></svg>'
const opening='Who’s the card for, and what’s the occasion?'
const ask=()=>data.question||opening
const speakingNotice=()=>config.speech==='hosted'?'OpenAI transcribes your voice.':'Voice uses your browser’s speech service.'
const photoConsent=()=>data.photos.length&&config.writer?.name==='OpenAI'?'<label class="photoConsent"><input type="checkbox" id="photoConsent" '+(data.sharePreviews?'checked':'')+'> Let Astra see small previews and crop photos to fit the card</label>':''
function composer(){
 return '<div class="composer"><textarea aria-label="What would you like to change?" rows="2" maxlength="2200" data-field="change" placeholder="Make the ending funnier and put the beach photo first…">'+h(data.change)+'</textarea>'+
 '<div class="composeBar"><button class="record" type="button" data-act="talk">'+mic+' Talk</button>'+
 btn('send','Apply change'+arrow,'pill',!data.change.trim())+'</div></div>'+
 '<small id="voiceInfo" role="status">'+speakingNotice()+' Review before sending.</small>'+photoConsent()
}
function interviewEntry(){
 if(!config.realtime)data.channel='write'
 if(!config.ai){
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  return '<section class="chatDesk welcome">'+intro('The interview is <em>offline.</em>',local?
   'Connect the OpenAI API to talk or type. Your photos and any saved answers will stay here while you connect.':
   'The interview service isn’t connected. Your draft is saved on this device.')+
   (local?'<p>Open <strong>Connect-OpenAI.command</strong> in the app folder, then check the connection here.</p>':'')+
   btn('reconnect','Check connection'+arrow)+
   (data.photos.length||data.turns.length?btn('layout','Preview layout only','quiet'):'')+btn('step:photos','Back to photos','link')+'</section>'
 }
 const usage=accountUsage(),left=usage?.voice.remaining
 const talk=usage?left+' session'+(left===1?'':'s')+' left today':'Live conversation'
 const notice=data.channel==='talk'?(usage?'Live AI voice · Up to 5 minutes · Audio streams to OpenAI.':'Live AI voice · Audio streams to OpenAI.'):'Your answers go to '+h(config.writer.name)+'.'
 const mode=(key,icon,title,sub)=>'<button data-act="choose:'+key+'" class="method" aria-pressed="'+(data.channel===key)+'"><span class="methodIcon">'+icon+'</span><span><b>'+title+'</b><small>'+sub+'</small></span><i></i></button>'
 return '<section class="chatDesk welcome">'+
 (data.photos.length?'<button class="miniRoll" data-act="step:photos" aria-label="Review photos">'+data.photos.slice(0,5).map(v=>'<img src="'+v+'" alt="">').join('')+(data.photos.length>5?'<span>+'+(data.photos.length-5)+'</span>':'')+'</button>':'')+
 '<h1>How shall we <em>chat?</em></h1><p>Tell me about them. I’ll use your stories to write a card in your voice.</p>'+
 limitNotice()+'<div class="methods" role="group" aria-label="Interview mode">'+(config.realtime?mode('talk',wave,'Talk',talk):'')+mode('write',pen,'Write','Chat by text')+'</div>'+
 btn('begin',(data.turns.length?'Resume interview':'Start interview')+arrow,'pill begin')+
 '<small class="notice">'+notice+'</small>'+photoConsent()+
 '<details class="extras" '+(data.secret||data.gift?'open':'')+'><summary>Add a hidden note or gift</summary>'+
 '<label>Under the stamp<input data-field="secret" maxlength="190" value="'+h(data.secret)+'" placeholder="A little P.S."></label>'+
 '<label>Gift to unwrap<input data-field="gift" maxlength="190" value="'+h(data.gift)+'" placeholder="Dinner for two"></label><small>These two fields stay out of the conversation.</small></details></section>'
}
function interviewBar(talk){
 return '<div class="interviewBar">'+(config.realtime?btn('switch',talk?pen+' Switch to writing':wave+' Switch to voice','switchMode'):'')+
 btn('finish','End interview','endInterview')+'</div>'
}
function conversation(){
 if(!interviewActive)return interviewEntry()
 if(data.channel==='talk')return '<section class="voiceRoom" data-phase="idle">'+
 '<button class="aura" aria-label="Speak" data-act="orb"><span class="halo"><span class="planet"><i></i><i></i><i></i></span></span></button>'+
 '<div id="phase" role="status">Tap to speak</div><h1>'+h(ask())+'</h1>'+
 '<p id="heard">'+h(data.prompt)+'</p>'+
 '<div id="voiceHint">You can interrupt or say “that’s all” to finish.</div>'+interviewBar(true)+'</section>'
 const bubble=(s,i)=>'<div class="bubble '+(i%2?'reply':'question')+'">'+(i%2?'':'<svg aria-hidden="true"><use href="#heart"/></svg>')+'<span>'+h(s)+'</span></div>'
 return '<section class="thread"><div class="dialogue" role="log" aria-label="Your interview">'+[...data.turns,...(data.waiting?[]:[ask()])].map((line,i,lines)=>i>0&&i%2===0&&line===lines[i-2]?'':bubble(line,i)).join('')+'</div>'+
 '<div class="messageLine"><textarea rows="1" maxlength="2200" data-field="prompt" aria-label="Your reply" placeholder="Write a reply…">'+h(data.prompt)+'</textarea>'+
 '<button aria-label="Send reply" class="sendReply" data-act="send" '+(data.prompt.trim()?'':'disabled')+'>'+arrow+'</button></div>'+
 interviewBar(false)+'<small class="chatTip">'+(data.waiting?'Take your time. Continue whenever you’re ready.':'You can ask for ideas or end the interview at any time.')+'</small></section>'
}
function layoutCard(){
 const card=pageCard(),de=card.language==='de'
 const title=de?'Für dich':'For you'
 return {...card,name:de?'dich':'you',sign:'',title,pages:card.pages.map((p,i)=>({
  ...p,title:i===0?title:'',text:i===1?(de?'Hier wird deine persönliche Nachricht stehen.':'Your personal message will appear here.'):'',
  captions:p.captions?.map(()=>'')
 }))}
}
function layoutPreview(){
 if(!data.turns.length)return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+intro('Layout <em>only.</em>','Explore your photos and page turns. Connect the API to start the interview.')+btn('backToChat','Back to interview')+btn('reset','Start a new card','quiet')+'</section></div>'
 const writer=config.writer?.name==='OpenAI'?'Astra':config.writer?.name
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro('Your <em>layout.</em>',writer?'Your interview is saved. '+h(writer)+' will use it as background to write a personal card.':'Your interview is saved. You can explore the photos and page turns now. Astra will write the message once connected.')+
 (writer?btn('compose','Write my card'+arrow)+photoConsent()+'<small>Uses your saved answers and photo dimensions. All three edits stay available.</small>':
 btn('reconnect','Check connection'+arrow)+'<small>Astra is offline. Your answers stay on this device.</small>')+
 btn('reset','Start a new card','quiet')+'</section></div>'
}
function preview(){
 if(data.layoutOnly)return layoutPreview()
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro('One last <em>look.</em>','Open the envelope and turn the card over.')+
 (data.crops?.some(Boolean)?'<div class="draftTools">'+data.crops.map((src,i)=>src?btn('uncrop:'+i,'Restore full photo '+(i+1),'link'):'').join('')+'</div>':'')+
 '<div class="changes"><b>'+data.remaining+' '+(data.remaining===1?'change':'changes')+' left</b>'+
 (data.remaining?(config.ai?composer():'<div class="demoEdits">Connect the writer to request changes.</div>'):'<p>All three changes have been used.</p>')+'</div>'+
 checkoutPanel()+btn('reset','Start a new card','quiet')+'</section></div>'
}
function checkoutPanel(){
 if(isWalkthrough(config))return '<small class="terms">Private preview · Your draft is saved in this browser.</small>'
 const test=config.service==='demo',available=config.service==='test'||config.service==='live'
 return '<div class="bill"><b>Digital card</b><b>CHF '+config.price/100+'</b></div>'+
 (config.public&&available?agreement(config):'')+
 btn('checkout',test?'Try demo checkout':!available?'Checkout unavailable':config.service==='test'?'Test Stripe checkout':'Pay CHF '+config.price/100+' with Stripe','pill',config.service==='disabled'||config.public)+
 (config.public?(config.service==='test'?'<small>Test payment only. No real charge.</small>':''):
 '<small class="terms">'+(test?'Demo only. No charge. ':'Stripe test mode. ')+'Your 30-day link is private to this preview. You can share the HTML download.</small>')
}
function draw(scroll=true,openAt){
 stopVoice()
 const s=data.step
 host.hidden=false;document.body.classList.add('creating')
 document.title='Dear Memori · '+stepTitles[s]
 host.innerHTML=header(s)+'<main class="workshop '+s+'"><div id="mkStorage" role="alert" '+(storageFailed?'':'hidden')+'>This browser couldn’t save your draft. Keep this tab open and check your storage settings.</div><div id="mkStatus" role="status" hidden></div>'+({photos,chat:conversation,preview}[s])()+'</main>'
 if(s==='preview')mountKeepsake($('#mock'),data.layoutOnly?layoutCard():pageCard(),openAt||0,false,openAt!==undefined)
 const log=$('.dialogue')
 if(log){log.scrollTop=log.scrollHeight;resizeReply($('.messageLine textarea'))}
 if(scroll)scrollTo(0,0)
}
async function addPhotos(files){
 const start=epoch
 const list=Array.from(files).slice(0,12-data.photos.length)
 const draft=data.id
 let size=data.photos.reduce((a,x)=>a+x.length,0)
 for(const file of list){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml')throw Error('Choose a JPEG, PNG, AVIF or WebP photo.')
  let img
  try{img=await createImageBitmap(file)}catch{throw Error('Unable to open that image. Try JPEG or PNG.')}
  if(data.id!==draft){img.close();return}
  const scale=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
  const src=canvas.toDataURL('image/jpeg',.82)
  if(src.length>1500000||size+src.length>11600000)throw Error('These images are too large. Try a smaller photo.')
  size+=src.length
  data.ratios[data.photos.length]=Number((canvas.width/canvas.height).toFixed(3))
  data.photos.push(src);changed()
 }
 save();if(start===epoch)draw(false)
}
function approvedCard(){
 const c=pageCard()
 const used=[...new Set(c.pages.flatMap(p=>p.pics))]
 return {...c,photos:used.map(i=>c.photos[i]),pages:c.pages.map(p=>({surprise:'',...p,pics:p.pics.map(i=>used.indexOf(i))}))}
}
async function checkout(){
 if(isWalkthrough(config))return
 if(data.layoutOnly)throw Error('Write the card before checkout.')
 if(!valid())throw Error('Your draft is incomplete. Start a new card to continue.')
 if(config.public&&!$('#acceptTerms')?.checked)throw Error('Please review the terms first.')
 if(!data.order)data.order=newId()
 if(!await save())throw Error('Please enable browser storage before continuing to checkout.')
 let result
 try{result=await request('checkout',{id:data.order,expected:config.service,acceptTerms:!!$('#acceptTerms')?.checked,card:approvedCard()})}
 catch(e){if([409,410].includes(e.status)){data.order='';save()}throw e}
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
async function order(id){
 const status=await request('order',{id})
 if(location.hash!=='#order/'+id)return
 if(status.state==='pending'){
  document.title='Dear Memori · Payment pending'
  const resume=status.url?'<a class="pill" href="'+h(status.url)+'">Resume checkout</a>':''
  asPage(intro('Payment <em>pending.</em>',status.url?'This checkout is still open. If you already paid, check the status before trying again.':'Waiting for Stripe to confirm your payment. You can safely check again.')+
   resume+' '+btn('refresh','Check status','link')+(data.order===id?' '+btn('resume','Back to preview','link'):''))
  if(!status.url){
   const seq=epoch
   setTimeout(()=>{if(seq===epoch&&location.hash==='#order/'+id)locked(()=>order(id))},5000)
  }
  return
 }
 const card=await request('open',{token:status.token})
 if(location.hash!=='#order/'+id)return
 delivery=card
 link=location.origin+'/#card/'+status.token
 document.title='Dear Memori · Your card'
 asPage('<div class="proof"><div>'+intro('Yours to <em>share.</em>')+
 '<p>'+(status.state==='demo'?'Demo complete. No payment was taken.':status.service==='live'?'Payment received. Your card is ready.':'Stripe test payment confirmed. No real charge.')+'</p>'+
 '<div class="demoNotice">'+(config.public?'Anyone with this link can open the card without signing in until ':'This preview link works for the owner until ')+new Date(status.expires).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+'. Download a copy to keep it.</div>'+
 '<small class="orderInfo">Order '+h(id)+'</small>'+
 '<label class="mkField">Card link<input readonly id="cardLink" value="'+h(link)+'"></label>'+
 '<div class="proofActions">'+btn('copy','Copy link')+'<a class="link" href="'+h(link)+'" target="_blank" rel="noopener">Open card</a></div>'+
 btn('download','Download interactive card','minor download')+'<small>One HTML file with the pictures included. Open it in a browser, even offline.</small>'+
 '<div class="proofActions">'+btn('another','Make another','link')+btn('delete','Delete hosted card','quiet')+'</div></div><div id="mock"></div></div>')
 mountKeepsake($('#mock'),card)
}
async function download(){
 const fetchBlob=async name=>{
  const resp=await fetch('media/'+name+'.woff2')
  if(!resp.ok)throw Error('Could not load the fonts. Please try again.')
  const blob=await resp.blob()
  return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)})
 }
 const fonts=await Promise.all([['Instrument','instrument-serif-400-normal'],['Instrument','instrument-serif-400-italic'],['DM','dm-sans-400-normal'],['Hand','caveat-600-normal']].map(async([name,file])=>'@font-face{font-family:'+name+';font-style:'+(file.endsWith('italic')?'italic':'normal')+';src:url('+await fetchBlob(file)+')}'))
 const resource=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Could not package this card. Try again.');return r.text()}
 const css=await resource('make/card.css')
 const notices=(await Promise.all(['instrument-serif','dm-sans','caveat'].map(name=>resource('media/'+name+'-license.txt')))).join('\n').replaceAll('--','—')
 const html=standalone(delivery,fonts,css,notices)
 const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='dearmemori-card.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function route(){
 stopVoice();interviewActive=false
 const seq=++epoch
 const [root,arg]=location.hash.slice(1).split('/')
 if(!['create','order','card','terms','privacy'].includes(root)){host.hidden=true;host.replaceChildren();document.body.classList.remove('creating');return}
 document.body.classList.add('creating');host.hidden=false
 try{
  if(root==='card'){
   document.title='A card for you · Dear Memori'
   host.innerHTML='<div class="recipientBook"></div>'
   const card=await request('open',{token:arg})
   if(seq===epoch)mountKeepsake($('.recipientBook'),card)
   scrollTo(0,0);return
  }
  await configured
  if(!config||(!config.ai&&arg==='chat'))await configure()
  if(seq!==epoch)return
  if(root==='order'&&isWalkthrough(config)){location.replace('#story');return}
  if(root==='terms'||root==='privacy'){
   document.title='Dear Memori · '+(root==='terms'?(isWalkthrough(config)?'Preview terms':'Terms of sale'):'Privacy')
   return asPage(policy(root,config))
  }
  if(config.public&&(!config.account||root==='create'&&config.service==='disabled')){
   document.title='Dear Memori · Sign in'
   return asPage(root==='order'?intro('Your <em>order.</em>','Sign in with the account you used at checkout.')+googleSignIn():gate(config))
  }
  opened??=storage()
  await opened
  if(root==='create'){
   if(writing){
    asPage(intro('Finishing your <em>draft.</em>','Keep this tab open while we finish your last request.'))
    await writing.catch(()=>{})
   }
   if(typeof sampleCatalog!=='undefined')await sampleCatalog
  }
  if(seq!==epoch)return
  if(root==='order')return await order(arg)
  if(!arg||arg==='new'){
   await switchCard()
   if(seq!==epoch)return
   history.replaceState(null,'','#create/photos')
  }
  let step=arg||data.step
  if(!flow().includes(step))step='photos'
  if(data.pages.length&&valid())step='preview'
  else if(step==='preview')step='chat'
  data.step=step
  draw()
 }catch(e){
  if(seq!==epoch)return
  const expired=e.status===401
  if(!e.status)issue('reader')
  const action=expired?(config?.account?sessionSignIn(config):'<a class="pill" href="/">Return to sign in</a>'):btn('refresh','Try again')
  asPage(intro(expired?'Sign in <em>again.</em>':'A little <em>delay.</em>',h(e.status?e.message:'We couldn’t open this page. Please try again.'))+action+reference(e))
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
let live,voice,writeAfterVoice=false,recording=false,interviewActive=false,ending=false,pending=false
function stopVoice(){
 live?.close();live=null;writeAfterVoice=false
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
  orb.setAttribute('aria-label',state==='speaking'?'Interrupt the speaker':label)
  return
 }
 orb.disabled=['waiting','thinking'].includes(state)
 orb.setAttribute('aria-label',({speaking:'Skip question and listen',listening:'Send answer',idle:'Tap to speak'})[state]||label)
}
function startLive(){
 note('')
 const original=data.prompt.trim(),prior=data.turns.length
 live=liveInterview({draft:data.id,waiting:data.waiting,question:ask(),turns:data.turns,photos:data.photos.length,request,phase,
  onWait:()=>{data.waiting=true;save()},
  onQuestion:q=>{
   data.waiting=false;data.question=q;$('.voiceRoom h1').textContent=q;$('#heard').textContent='';save()
  },
  onTurns:turns=>{
   if(original)turns[prior+1]=[original,turns[prior+1]].join(' ')
   data.turns=turns;data.prompt='';$('#heard').textContent=turns.at(-1);save()
  },
  onFinish:()=>{
   live=null
   if(writeAfterVoice){writeAfterVoice=false;data.channel='write';save();draw(false);startQuestion();return}
   locked(endInterview)
  },
  onError:(message,error)=>{
   live=null;writeAfterVoice=false;data.channel='write';save();draw(false);showFailure(error||Error(message),'voice')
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
 if(live){live.finish();return}
 stopVoice()
 if(data.turns.length||data.prompt.trim())return send(true)
 interviewActive=false;draw()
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
  onState:status=>{
   recording=!!status
   info.textContent=status||idle
   button.innerHTML=status?'◼ Stop':mic+' Talk'
   button.classList.toggle('listening',recording)
   button.disabled=recording&&status!=='Listening…'
   active.disabled=recording||!field.value.trim()
   if(!status)voice=null
  },
  onText:text=>{
   const combined=[field.value.trim(),text].filter(Boolean).join(' ')
   if(combined.length>field.maxLength)return note('That recording is too long. Record a shorter message.')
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
 return canvas.toDataURL('image/jpeg',.65)
}
async function send(finish=false,compose=false){
 // A route change may hide the editor while the Worker is still writing.
 // Finish saving this draft before another editor can replace it.
 const task=sendDraft(finish,compose)
 writing=task
 try{return await task}finally{if(writing===task)writing=null}
}
async function sendDraft(finish,compose){
 const edit=data.step==='preview'&&!compose
 const message=compose?'':(edit?data.change:data.prompt).trim()
 if(recording||(!message&&(edit||!finish||!data.turns.length)))return
 if(message.length>2200)return note('Please shorten your answer before sending.')
 const seq=epoch,draft=data.id
 const focus=Number($('#mock .keepsake')?.dataset.page||1)
 const turns=!edit&&message?[...data.turns,ask(),message]:data.turns
 const payload={draft,messages:edit?[message]:turns,interview:!edit,finish,ratios:data.photos.map((_,i)=>data.ratios[i]||1)}
 if(edit){
  const c=pageCard()
  payload.current={name:c.name,sign:c.sign,language:c.language,theme:c.theme,lettering:c.lettering,motion:c.motion,
   frames:data.frames,pages:c.pages.map(({title,text,pics,captions})=>({title,text,pics,captions}))}
  payload.focus=focus
  payload.context=data.turns
 }
 save()
 const field=$(compose?'[data-act=compose]':'[data-act=send]'),consent=$('#photoConsent')
 if(consent)consent.disabled=true
 if(field)field.disabled=true
 if(compose&&field)field.textContent='Writing your card…'
 else if(edit){
  $('.composer textarea').readOnly=true;$('.record').disabled=true;field.textContent='Making changes…'
 }else{
  pending=true
  if($('.switchMode'))$('.switchMode').disabled=true
  $('.endInterview').disabled=finish
  if($('.dialogue')){
   const editor=$('.messageLine textarea');editor.value='';editor.readOnly=true
   if(message)addLine(message,'reply')
   addLine(finish?'Making your card…':'Thinking…','question working')
  }else{
   if(message)$('#heard').textContent=message
   phase('thinking',finish?'Making your card…':'Thinking…')
  }
 }
 let result
 try{
  if(data.sharePreviews&&config.writer?.name==='OpenAI'&&data.photos.length){
   payload.sharePreviews=true
   payload.previews=await Promise.all(data.photos.map(thumbnail))
   if(seq!==epoch||data.id!==draft)return
  }
  result=await request('studio',payload)
 }catch(error){
  error.stage=edit?'edit':finish?'generate':'chat'
  error.retry=compose?'compose':finish?'finish':'send'
  if(seq===epoch&&!edit&&!compose){
   data.channel='write'
   save();draw(false)
  }
  throw error
 }finally{
  pending=false
  if(consent)consent.disabled=false
  if(compose&&field&&seq===epoch){field.disabled=false;field.innerHTML='Write my card'+arrow}
  if(edit&&seq===epoch){
   $('.composer textarea').readOnly=false;$('.record').disabled=false
   field.disabled=false;field.innerHTML='Apply change'+arrow
  }
 }
 if(data.id!==draft)return
 if(result.waiting){
  data.turns=turns;data.waiting=true;data.prompt='';save()
  if(seq!==epoch)return
  if(ending){ending=false;draw(false);return sendDraft(true,false)}
  draw(false)
  startQuestion()
  return
 }
 data.waiting=false
 if(result.question){
  data.turns=turns;data.question=result.question;data.prompt='';save()
  if(seq!==epoch)return
  if(ending){ending=false;draw(false);return sendDraft(true,false)}
  draw(false);startQuestion();return
 }
 const frames=result.frames||[]
 const crops=await Promise.all(data.photos.map((src,i)=>cropPhoto(src,frames[i]).catch(()=>null)))
 if(data.id!==draft)return
 data.crops=crops
 data.frames=frames.map((box,i)=>crops[i]?box:null)
 if(!edit){data.turns=turns;data.question='';data.prompt=''}
 data.layoutOnly=!!result.layoutOnly
 const hidden=edit?data.pages.map(p=>({egg:p.egg,surprise:p.surprise})):[]
 data.pages=result.pages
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
 data.lettering=result.lettering||'hand';data.motion=result.motion||'auto'
 data.style=result.theme;data.language=result.language;data.name=result.name;data.sign=result.sign
 data.order='';data.change='';data.remaining=result.remaining;data.legacy=false
 if(seq!==epoch){data.step='preview';await save();return}
 if(edit){
  save()
  const at=Math.min(focus,data.pages.length)-1
  draw(false,at)
  $('#mock').scrollIntoView({block:'nearest'})
 }else move('preview')
}
async function act(action){
 const [a,k]=action.split(':'),i=Number(k)
 if(a==='backToChat'&&data.layoutOnly&&!data.turns.length){
  data.pages=[];data.name='';data.layoutOnly=false;return move('chat')
 }
 if(a==='layout'&&!config.ai){
  const draft=data.id,seq=epoch
  const result=await request('studio',{draft,messages:data.turns.length?data.turns:['Layout preview'],interview:!!data.turns.length,ratios:data.ratios,finish:true,previewOnly:true})
  if(seq!==epoch||data.id!==draft)return
  if(!result.layoutOnly)throw Error('Connection changed. Please check the connection again.')
  Object.assign(data,{layoutOnly:true,pages:result.pages,name:result.name,style:result.theme,language:result.language})
  return move('preview')
 }
 if(a==='reconnect'){
  const seq=epoch
  await configure()
  if(seq!==epoch)return
  draw(false)
  if(!config.ai)note(['localhost','127.0.0.1'].includes(location.hostname)?
   'Run Connect-OpenAI.command in the app folder, then check again.':
   'Astra is still offline. Try again when the writer is connected.')
  return
 }
 if(a==='uncrop'&&data.crops?.[i]){
  data.crops[i]=null;data.frames[i]=null;data.order='';save()
  draw(false,data.pages.findIndex(p=>p.pics.includes(i)));return
 }
 if(a==='compose'&&data.layoutOnly&&config.ai)return send(true,true)
 if(a==='talk')return talk()
 if(recording&&data.step==='preview')return
 if(a==='choose'&&(config.realtime||k==='write')){
  data.channel=k;save();draw(false);$('[data-act="choose:'+k+'"]').focus({preventScroll:true});return
 }
 if(a==='begin'&&config.ai){
  interviewActive=true;draw()
  startQuestion();return
 }
 if(a==='switch'&&config.realtime){
  if(live){writeAfterVoice=true;live.finish();return}
  data.channel=data.channel==='talk'?'write':'talk';save();draw(false);startQuestion();return
 }
 if(a==='finish')return endInterview()
 if(a==='orb'&&config.realtime)return live?live.interrupt():startLive()
 if(a==='send')return send()

 if(a==='load'&&savedCards.has(k)){
  await switchCard(k);return move(data.step)
 }
 if(a==='forget'&&savedCards.has(k)&&k!==data.id){
  if(!confirm('Delete this saved draft and its photos from this device?'))return
  const tx=db.transaction('local','readwrite'),store=tx.objectStore('local')
  store.delete('card:'+k);store.delete('summary:'+k)
  tx.oncomplete=()=>{savedCards.delete(k);draw(false)}
  tx.onabort=()=>note('Could not delete the draft.')
  return
 }
 if(a==='step')return move(k)
 if(a==='story')return move('chat')
 if(a==='files')return $('#mkFiles').click()
 if(a==='samples'){
  const draft=data.id
  const sample=stories.find(s=>s.slot===2)||stories[0]
  if(!sample)return
  const files=await Promise.all([0,1,2,3].map(async n=>{
   const response=await fetch('gallery/'+sample.id+'/photo'+n+'.webp')
   if(!response.ok)throw Error('Sample photos unavailable. Try your own photos.')
   return response.blob()
  }))
  if(draft===data.id)return addPhotos(files)
  return
 }
 if(a==='removePhoto'){
  data.photos.splice(i,1);data.ratios.splice(i,1)
  changed();draw(false)
 }
else if(a==='checkout')await checkout()
 else if(a==='copy'){try{await navigator.clipboard.writeText(link);note('Private link copied.')}catch{$('#cardLink').select();note('Copy the selected link.')}}
 else if(a==='download')await download()
 else if(a==='refresh')await route()
 else if(a==='resume')move('preview')
 else if(a==='delete'){
  if(!confirm('Delete this hosted card and stop the link working? Downloads will still open.'))return
  await request('delete',{id:location.hash.split('/')[1]});try{if(lastOrder()===location.hash.split('/')[1])localStorage.removeItem('dearly-order')}catch{};if(data.order===location.hash.split('/')[1]){data.order='';save()}location.hash=config.public?'account':'story'
 }else if(a==='another'||a==='reset'){
  location.hash='create/new'
 }
}
host.addEventListener('click',async e=>{
 const leaving=e.target.closest('a[href="#story"],#mkStatus a')
 if(leaving&&meaningful(data)&&location.hash.startsWith('#create')){
  e.preventDefault()
  const seq=epoch
  if(await save()&&seq===epoch)location.href=leaving.href
  else if(seq===epoch)$('#mkStorage')?.scrollIntoView({block:'nearest'})
  return
 }
 const b=e.target.closest('button[data-act]')
 if(b?.dataset.act==='finish'&&busy&&pending&&!b.disabled){
  ending=true;b.textContent='Finishing…';b.disabled=true;return
 }
 if(b&&!b.disabled)locked(()=>act(b.dataset.act))
})
function resizeReply(field){
 field.style.height='auto'
 field.style.height=field.scrollHeight+'px'
}
host.addEventListener('input',e=>{
 const field=e.target.dataset.field
 if(!['change','prompt','secret','gift'].includes(field))return
 if($('#mkStatus [data-act]'))note('')
 data[field]=e.target.value
 if(field==='prompt')resizeReply(e.target)
 if(field==='prompt'||field==='change')$('[data-act=send]').disabled=recording||!data[field].trim()
 clearTimeout(saveTimer);saveTimer=setTimeout(save,250)
})
host.addEventListener('keydown',e=>{
 if(e.target.matches('.composer textarea,.messageLine textarea')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
  e.preventDefault();if(!recording)locked(send)
 }
})
host.addEventListener('change',e=>{
 if(e.target.id==='acceptTerms')$('[data-act=checkout]').disabled=!e.target.checked||config.service==='disabled'
 if(e.target.id==='photoConsent'){data.sharePreviews=e.target.checked;save()}
 if(e.target.id==='mkFiles')locked(()=>addPhotos(e.target.files))
})
addEventListener('pagehide',stopVoice)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&$('.voiceRoom')&&(voice||live)){
  stopVoice();phase('idle','Paused · Tap to speak')
 }else if(document.hidden&&voice){
  const at=Number($('#mock .keepsake')?.dataset.page||1)-1
  stopVoice();draw(false,at)
  note('Recording stopped when you left this tab. Try again or type your change.')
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
