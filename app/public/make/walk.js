import {liveInterview} from './realtime.js?v=14'
import {dictation,speak} from './voice.js?v=14'
import {mountKeepsake,standalone} from './card.js?v=14'
;(()=>{
const $=q=>document.querySelector(q),host=$('#maker')
const h=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const newId=()=>crypto.randomUUID()
const empty=()=>({id:newId(),studio:true,photos:[],ratios:[],motion:'auto',language:'',style:'pine',pages:[],name:'',sign:'',channel:'write',turns:[],question:'',lettering:'hand',prompt:'',change:'',gift:'',secret:'',remaining:3,step:'photos'})
let data=empty(),db,config,busy=false,epoch=0
const btn=(a,t,cls='pill',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+a+'" '+(disabled?'disabled':'')+'>'+t+'</button>'
const intro=(title,desc='')=>'<h1>'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')
const flow=()=>['photos','chat','preview']
const stepTitles={photos:'Photos',chat:'Interview',preview:'Preview'}
const pageCard=()=>({stationery:'postcard-v1',signOnLetter:!data.legacy,name:data.name.trim(),sign:data.sign.trim(),theme:data.style,lettering:data.lettering,motion:data.motion||'auto',language:data.language||'en',title:data.pages[0]?.title||'',photos:data.photos,pages:data.pages})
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
  res=await fetch('/api/'+action,value?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),signal}:{cache:'no-store'})
 }catch{
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  throw Object.assign(Error(local?'Can’t reach the local preview. Start the Dearly server and try again. Your draft is still here.':'Connection lost. Check your network and try again. Your draft is still here.'),{status:503})
 }
 let info
 try{info=await res.json()}catch{throw Error('The service isn’t available. Please try again.')}
 if(!res.ok)throw Object.assign(Error(info.error||'Please try again.'),{status:res.status})
 return info
}
function storage(){
 return new Promise(resolve=>{
  try{
   const conn=indexedDB.open('dearly-studio',1)
   conn.onupgradeneeded=()=>conn.result.createObjectStore('local')
   conn.onerror=()=>resolve()
   conn.onsuccess=()=>{
    db=conn.result
    const saved=db.transaction('local').objectStore('local').get('studio')
    saved.onsuccess=()=>{
     if(saved.result){data=restore(saved.result);resolve();return}
     if(location.hash!=='#create/preview'){resolve();return}
     const prior=db.transaction('local').objectStore('local').get('draft')
     prior.onsuccess=()=>{if(prior.result)data=restore(prior.result);resolve()}
     prior.onerror=()=>resolve()
    }
    saved.onerror=()=>resolve()
   }
  }catch{resolve()}
 })
}
const opened=storage()
let saveTimer
function save(){
 clearTimeout(saveTimer);saveTimer=undefined
 if(!db||data.legacy)return
 try{
  const tx=db.transaction('local','readwrite')
  tx.objectStore('local').put(data,'studio')
  tx.onabort=()=>note('Your browser couldn’t save this draft. Keep this page open.')
 }catch{note('Keep this tab open to retain your changes.')}
}
function changed(){data.order='';clearTimeout(saveTimer);saveTimer=setTimeout(save,300)}
addEventListener('pagehide',()=>{if(saveTimer)save()})
function note(message){
 const n=$('#mkStatus')
 if(n){n.textContent=message;n.hidden=!message}
}
function move(step){
 data.step=step;save()
 const url='#create/'+step
 if(location.hash===url)draw()
 else location.hash=url
}
function header(active){
 const steps=flow(),current=steps.indexOf(active)
 return '<div class="makerBar"><a class="logo" href="#story" aria-label="Dearly home"><svg><use href="#heart"/></svg>Dearly</a>'+
 (current>=0?'<nav class="stepNav" aria-label="Create a card">'+steps.map((s,i)=>'<button data-act="step:'+s+'" '+(i===current?'aria-current="step"':'')+(i>=current||active==='preview'?' disabled':'')+'>'+stepTitles[s]+'</button>').join('')+'</nav><a href="#story" class="exit">Save &amp; exit<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M5 15L15 5"/></svg></a>':'')+'</div>'
}
function lastOrder(){
 try{const id=localStorage.getItem('dearly-order');return /^[0-9a-f-]{36}$/.test(id)?id:''}catch{return ''}
}
const arrow='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12h19m-8-8 8 8-8 8"/></svg>'
const mic='<svg width="19" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></svg>'
function prints(){
 const story=stories.find(s=>s.slot===2)||stories[0]
 if(!story)return '<span class="paperIcon">♥</span>'
 return [0,2,1].map(n=>'<img alt="" src="gallery/'+story.id+'/photo'+n+'.webp">').join('')
}
function photos(){
 const has=data.photos.length,old=!!data.pages.length
 return '<section class="upload">'+intro('Start with <em>your photos.</em>','Pick up to 12 favourites. We’ll turn them into a card together.')+
 '<input id="mkFiles" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden>'+
 (has?'<div class="contactSheet">'+data.photos.map((v,i)=>'<div><img src="'+v+'" alt="Photo '+(i+1)+'"><button class="cross" aria-label="Remove photo '+(i+1)+'" data-act="removePhoto:'+i+'">×</button></div>').join('')+
 (has<12?btn('files','+ Add photos','morePhotos'):'')+'</div>':
 '<button class="drop" data-act="files"><span class="littlePrints">'+prints()+'</span><span class="pill">Choose photos '+arrow+'</span><span>or drop them here</span></button>')+
 '<div class="underPhotos">'+(has?'<span>'+has+' / 12 photos</span>':stories.length?btn('samples','Try sample photos','link'):'')+'<small>Original photos stay here until checkout.</small></div>'+
 '<div class="startActions">'+btn('story',has?'Tell me your story '+arrow:'Continue without photos '+arrow,has?'pill':'link')+'</div>'+
 '<div class="draftTools">'+(old?btn('resume','Return to preview','link'):'')+(old||has||data.prompt||data.turns.length?btn('reset','Start over','quiet'):'')+(lastOrder()?'<a class="quiet" href="#order/'+lastOrder()+'">Last order</a>':'')+'</div></section>'
}
const pen='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M13 21h8"/></svg>'
const wave='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/></svg>'
const opening='Who’s the card for, and what’s the occasion?'
function localClip(){
 if(!config?.localVoice||data.channel!=='talk')return
 const q=data.question
 if(!q||q===opening)return 'opening'
 if(/love to say/i.test(q))return 'memory'
 if(/möchtest du/i.test(q))return 'erinnerung'
 if(/should it look|colour or style/i.test(q))return data.photos.length?'cover':'style'
 if(/wie soll|welche farbe/i.test(q))return data.photos.length?'foto':'stil'
}
const ask=()=>config?.localVoice?.[localClip()]||data.question||opening
const voiceNotice=()=>config.realtime?'Live AI voice · Audio streams to OpenAI.':speakingNotice()+' Answers send after a pause.'
const speakingNotice=()=>config.speech==='hosted'?'OpenAI transcribes your voice.':config.speech==='local'?'Voice is transcribed locally.':'Voice uses your browser’s speech service.'
const photoConsent=()=>data.photos.length&&config.writer?.name==='OpenAI'?'<label class="photoConsent"><input type="checkbox" id="photoConsent" '+(data.sharePreviews?'checked':'')+'> Let Astra see small photo previews for this card</label>':''
function composer(){
 return '<div class="composer"><textarea aria-label="What would you like to change?" rows="2" maxlength="2200" data-field="change" placeholder="Make the ending funnier and put the beach photo first…">'+h(data.change)+'</textarea>'+
 '<div class="composeBar"><button class="record" type="button" data-act="talk">'+mic+' Talk</button>'+
 btn('send','Apply change'+arrow,'pill',!data.change.trim())+'</div></div>'+
 '<small id="voiceInfo" role="status">'+speakingNotice()+' Review before sending.</small>'+photoConsent()
}
function interviewEntry(){
 const mode=(key,icon,title,sub)=>'<button data-act="choose:'+key+'" class="method" aria-pressed="'+(data.channel===key)+'"><span class="methodIcon">'+icon+'</span><span><b>'+title+'</b><small>'+sub+'</small></span><i></i></button>'
 return '<section class="chatDesk welcome">'+
 (data.photos.length?'<button class="miniRoll" data-act="step:photos" aria-label="Review photos">'+data.photos.slice(0,5).map(v=>'<img src="'+v+'" alt="">').join('')+(data.photos.length>5?'<span>+'+(data.photos.length-5)+'</span>':'')+'</button>':'')+
 '<h1>How shall we <em>chat?</em></h1><p>Tell me about them. I’ll use your stories to write a card in your voice.</p>'+
 '<div class="methods" role="group" aria-label="Interview mode">'+mode('talk',wave,'Talk',config.realtime?'Live conversation':'Answer out loud')+mode('write',pen,'Write','Chat by text')+'</div>'+
 btn('begin',(data.turns.length?'Resume interview':'Start interview')+arrow,'pill begin')+
 '<small class="notice">'+(data.channel==='talk'?voiceNotice()+' ':'')+
 (config.ai?'Your answers go to '+h(config.writer.name)+'.':'Astra is offline. You can save the interview and preview the layout.')+'</small>'+photoConsent()+
 '<details class="extras" '+(data.secret||data.gift?'open':'')+'><summary>Add a hidden note or gift</summary>'+
 '<label>Under the stamp<input data-field="secret" maxlength="190" value="'+h(data.secret)+'" placeholder="A little P.S."></label>'+
 '<label>Gift to unwrap<input data-field="gift" maxlength="190" value="'+h(data.gift)+'" placeholder="Dinner for two"></label><small>These two fields stay out of the conversation.</small></details></section>'
}
function interviewBar(talk){
 return '<div class="interviewBar">'+btn('switch',talk?pen+' Switch to writing':wave+' Switch to voice','switchMode')+
 btn('finish','End interview','endInterview')+'</div>'
}
function conversation(){
 if(!interviewActive)return interviewEntry()
 if(data.channel==='talk')return '<section class="voiceRoom" data-phase="idle">'+
 '<button class="aura" aria-label="Speak" data-act="orb"><span class="halo"><span class="planet"><i></i><i></i><i></i></span></span></button>'+
 '<div id="phase" role="status">Tap to speak</div><h1>'+h(ask())+'</h1>'+
 '<p id="heard">'+h(data.prompt)+'</p>'+
 '<div id="voiceHint">'+(config.realtime?'You can interrupt or say “that’s all” to finish.':'Pause or tap the orb to send. Say “that’s all” to finish.')+'</div>'+interviewBar(true)+'</section>'
 const bubble=(s,i)=>'<div class="bubble '+(i%2?'reply':'question')+'">'+(i%2?'':'<svg aria-hidden="true"><use href="#heart"/></svg>')+'<span>'+h(s)+'</span></div>'
 return '<section class="thread"><div class="dialogue" role="log" aria-label="Your interview">'+[...data.turns,ask()].map(bubble).join('')+'</div>'+
 '<div class="messageLine"><textarea rows="1" maxlength="2200" data-field="prompt" aria-label="Your reply" placeholder="Write a reply…">'+h(data.prompt)+'</textarea>'+
 '<button aria-label="Send reply" class="sendReply" data-act="send" '+(data.prompt.trim()?'':'disabled')+'>'+arrow+'</button></div>'+
 interviewBar(false)+'<small class="chatTip">'+voiceNotice()+'</small></section>'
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
 const writer=config.writer?.name==='OpenAI'?'Astra':config.writer?.name
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro('Your <em>layout.</em>',writer?'Your interview is saved. '+h(writer)+' will use it as background to write a personal card.':'Your interview is saved. You can explore the photos and page turns now. Astra will write the message once connected.')+
 (writer?btn('compose','Write my card'+arrow)+photoConsent()+'<small>Uses your saved answers and photo dimensions. All three edits stay available.</small>':
 btn('reconnect','Check connection'+arrow)+'<small>Astra is offline. Your answers stay on this device.</small>')+
 btn('reset','Start a new card','quiet')+'</section></div>'
}
function preview(){
 if(data.layoutOnly)return layoutPreview()
 const test=config.service==='demo'
 return '<div class="proof previewDesk"><div class="desk"><div id="mock"></div></div><section class="review">'+
 intro('One last <em>look.</em>','Open the envelope and turn the card over.')+
 '<div class="changes"><b>'+data.remaining+' '+(data.remaining===1?'change':'changes')+' left</b>'+
 (data.remaining?(config.ai?composer():'<div class="demoEdits">Connect the writer to request changes.</div>'):'<p>All three changes have been used.</p>')+'</div>'+
 '<div class="bill"><b>Digital card</b><b>CHF '+config.price/100+'</b></div>'+
 btn('checkout',test?'Try demo checkout':config.service==='test'?'Continue to Stripe':'Checkout unavailable','pill',config.service==='disabled')+
 '<small class="terms">'+(test?'Demo only. No charge. ':'Stripe test mode. ')+'Checkout uploads your card and photos. The 30-day link is private to you. You can share the HTML download.</small>'+
 btn('reset','Start a new card','quiet')+'</section></div>'
}
function draw(scroll=true,openAt){
 stopVoice()
 const s=data.step
 host.hidden=false;document.body.classList.add('creating')
 document.title='Dearly · '+stepTitles[s]
 host.innerHTML=header(s)+'<main class="workshop '+s+'"><div id="mkStatus" role="status" hidden></div>'+({photos,chat:conversation,preview}[s])()+'</main>'
 if(s==='preview')mountKeepsake($('#mock'),data.layoutOnly?layoutCard():pageCard(),openAt||0,false,openAt!==undefined)
 const log=$('.dialogue')
 if(log){log.scrollTop=log.scrollHeight;resizeReply($('.messageLine textarea'))}
 if(scroll)scrollTo(0,0)
}
async function addPhotos(files){
 const list=Array.from(files).slice(0,12-data.photos.length)
 let size=data.photos.reduce((a,x)=>a+x.length,0)
 for(const file of list){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml')throw Error('Choose a JPEG, PNG, AVIF or WebP photo.')
  let img
  try{img=await createImageBitmap(file)}catch{throw Error('Unable to open that image. Try JPEG or PNG.')}
  const scale=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
  const src=canvas.toDataURL('image/jpeg',.82)
  if(src.length>1500000||size+src.length>11600000)throw Error('These images are too large. Try a smaller photo.')
  size+=src.length
  data.ratios[data.photos.length]=Number((canvas.width/canvas.height).toFixed(3))
  data.photos.push(src);changed()
 }
 save();draw(false)
}
function approvedCard(){
 const c=pageCard()
 const used=[...new Set(c.pages.flatMap(p=>p.pics))]
 return {...c,photos:used.map(i=>c.photos[i]),pages:c.pages.map(p=>({surprise:'',...p,pics:p.pics.map(i=>used.indexOf(i))}))}
}
async function checkout(){
 if(data.layoutOnly)throw Error('Write the card before checkout.')
 if(!valid())throw Error('Your draft is incomplete. Start a new card to continue.')
 if(!data.order)data.order=newId()
 save()
 let result
 try{result=await request('checkout',{id:data.order,expected:config.service,card:approvedCard()})}
 catch(e){if([409,410].includes(e.status)){data.order='';save()}throw e}
 try{localStorage.setItem('dearly-order',data.order)}catch{}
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
 if(status.state==='pending')return asPage(intro('Checking <em>payment.</em>','No confirmed payment yet. You can check again without paying twice.')+btn('refresh','Check again')+' '+btn('resume','Back to preview','link'))
 const card=await request('open',{token:status.token})
 if(location.hash!=='#order/'+id)return
 delivery=card
 link=location.origin+'/#card/'+status.token
 document.title='Dearly · Your card'
 asPage('<div class="proof"><div>'+intro('Yours to <em>share.</em>')+
 '<p>'+(status.state==='demo'?'Demo complete. No payment was taken.':'Stripe test payment confirmed. No real charge.')+'</p>'+
 '<div class="demoNotice">This link works for the site owner until '+new Date(status.expires).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+'. To send it to someone else during the private pilot, share the downloaded HTML file.</div>'+
 '<label class="mkField">Private card link<input readonly id="cardLink" value="'+h(link)+'"></label>'+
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
 const a=document.createElement('a');a.href=url;a.download='Dearly-card.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function route(){
 stopVoice();interviewActive=false
 const seq=++epoch
 const [root,arg]=location.hash.slice(1).split('/')
 if(!['create','order','card'].includes(root)){host.hidden=true;host.replaceChildren();document.body.classList.remove('creating');return}
 document.body.classList.add('creating');host.hidden=false
 try{
  if(root==='card'){
   document.title='A card for you'
   host.innerHTML='<div class="recipientBook"></div>'
   const card=await request('open',{token:arg})
   if(seq===epoch)mountKeepsake($('.recipientBook'),card)
   scrollTo(0,0);return
  }
  await opened
  if(root==='create')await sampleCatalog
  if(root==='order')return await order(arg)
  if(!config)config=await request('config')
  if(seq!==epoch)return
  let step=arg||data.step
  if(!flow().includes(step))step='photos'
  if(data.pages.length&&valid())step='preview'
  else if(step==='preview')step='chat'
  data.step=step
  draw()
 }catch(e){if(seq===epoch)asPage(intro('A little <em>hiccup.</em>',h(e.message))+btn('refresh','Try again'))}
}
async function locked(fn){
 if(busy)return
 busy=true;host.setAttribute('aria-busy','true');note('')
 const start=epoch
 try{await fn()}catch(err){
  if(epoch===start){
   if(data.step==='photos')draw(false)
   note(err.message==='Failed to fetch'?'Connection lost. Please check the server and try again.':err.message);$('#mkStatus')?.scrollIntoView({block:'nearest'})
  }
 }finally{busy=false;host.removeAttribute('aria-busy')}
}
let live,voice,writeAfterVoice=false,recording=false,interviewActive=false,cancelPrompt,ending=false,pending=false
function stopVoice(){
 live?.close();live=null;writeAfterVoice=false
 cancelPrompt?.();cancelPrompt=null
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
 live=liveInterview({draft:data.id,question:ask(),turns:data.turns,photos:data.photos.length,request,phase,
  onQuestion:q=>{
   data.question=q;$('.voiceRoom h1').textContent=q;$('#heard').textContent='';save()
  },
  onTurns:turns=>{
   if(original)turns[prior+1]=[original,turns[prior+1]].join(' ')
   data.turns=turns;data.prompt='';$('#heard').textContent=turns.at(-1);save()
  },
  onFinish:()=>{
   live=null
   if(writeAfterVoice&&data.turns.length<10){writeAfterVoice=false;data.channel='write';save();draw(false);startQuestion();return}
   locked(endInterview)
  },
  onError:message=>{
   live=null;writeAfterVoice=false;data.channel='write';save();draw(false);note(message)
  }
 })
 live.start()
}
function startQuestion(){
 if(data.channel!=='talk'){
  $('.messageLine textarea')?.focus()
  return
 }
 if(document.hidden)return
 if(config.realtime)return startLive()
 phase('speaking','Speaking…')
 cancelPrompt=speak(ask(),()=>{cancelPrompt=null;listen()},localClip())
}
function listen(){
 if(!$('.voiceRoom')||document.hidden)return
 note('')
 voice=dictation({service:config.speech,draft:data.id,automatic:true,
  onLevel:v=>$('.aura')?.style.setProperty('--level',v),
  onState:s=>{
   recording=!!s
   if(s)phase(s==='Listening…'?'listening':'waiting',s)
   else voice=null
  },
  onText:text=>{
   data.prompt=[data.prompt.trim(),text].filter(Boolean).join(' ')
   save()
   const finish=ending;ending=false
   if(data.prompt.length>2200){
    data.channel='write';draw(false)
    return note('Please shorten your answer before sending.')
   }
   locked(()=>send(finish))
  },
  onError:message=>{
   if(ending&&data.turns.length){ending=false;return locked(()=>send(true))}
   ending=false;phase('idle','Tap to try again');note(message)
  }
 })
 voice.start()
}
function endInterview(){
 if(live){live.finish();return}
 if(voice&&(voice.heard()||voice.processing())){
  ending=true;voice.stop();return
 }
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
 voice=dictation({service:config.speech,draft:data.id,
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
  onError:note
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
   pages:c.pages.map(({title,text,pics,captions})=>({title,text,pics,captions}))}
  payload.focus=focus
  payload.context=data.turns
 }
 save()
 const field=$(compose?'[data-act=compose]':'[data-act=send]'),consent=$('#photoConsent')
 if(consent)consent.disabled=true
 if(field)field.disabled=true
 if(compose)field.textContent='Writing your card…'
 else if(edit){
  $('.composer textarea').readOnly=true;$('.record').disabled=true;field.textContent='Making changes…'
 }else{
  pending=true
  $('.switchMode').disabled=true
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
  if(seq===epoch&&!edit&&!compose){
   data.channel='write'
   // A completed realtime session may already have reached the five-answer
   // limit. Put the final answer back into the composer so retry still fits.
   if(!message&&data.turns.length>=10){
    const [q,a]=data.turns.splice(-2);data.question=q;data.prompt=a
   }
   save();draw(false)
  }
  throw error
 }finally{
  pending=false
  if(consent)consent.disabled=false
  if(compose&&seq===epoch){field.disabled=false;field.innerHTML='Write my card'+arrow}
  if(edit&&seq===epoch){
   $('.composer textarea').readOnly=false;$('.record').disabled=false
   field.disabled=false;field.innerHTML='Apply change'+arrow
  }
 }
 if(seq!==epoch||data.id!==draft)return
 if(result.question){
  data.turns=turns;data.question=result.question;data.prompt='';save()
  if(ending){ending=false;draw(false);return send(true)}
  draw(false);startQuestion();return
 }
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
 if(edit){
  save()
  const at=Math.min(focus,data.pages.length)-1
  draw(false,at)
  $('#mock').scrollIntoView({block:'nearest'})
 }else move('preview')
}
async function act(action){
 const [a,k]=action.split(':'),i=Number(k)
 if(a==='reconnect'){
  const seq=epoch
  const next=await request('config')
  if(seq!==epoch)return
  config=next;draw(false)
  if(!config.ai)note(['localhost','127.0.0.1'].includes(location.hostname)?
   'Add OPENAI_API_KEY to app/.dev.vars, restart the preview server, then check again.':
   'Astra is still offline. Try again when the writer is connected.')
  return
 }
 if(a==='compose'&&data.layoutOnly&&config.ai)return send(true,true)
 if(a==='talk')return talk()
 if(recording&&data.step==='preview')return
 if(a==='choose'){
  data.channel=k;save();draw(false);$('[data-act="choose:'+k+'"]').focus({preventScroll:true});return
 }
 if(a==='begin'){
  interviewActive=true;draw()
  if(data.turns.length>=10)return send(true)
  startQuestion();return
 }
 if(a==='switch'){
  if(live){writeAfterVoice=true;live.finish();return}
  data.channel=data.channel==='talk'?'write':'talk';save();draw(false);startQuestion();return
 }
 if(a==='finish')return endInterview()
 if(a==='orb'){
  if(live)return live.interrupt()
  if(config.realtime)return startLive()
  if(voice)return voice.stop()
  cancelPrompt?.();cancelPrompt=null;listen();return
 }
 if(a==='send')return send()

 if(a==='step')return move(k)
 if(a==='story')return move('chat')
 if(a==='files')return $('#mkFiles').click()
 if(a==='samples'){
  const sample=stories.find(s=>s.slot===2)||stories[0]
  if(!sample)return
  const files=await Promise.all([0,1,2,3].map(async n=>{
   const response=await fetch('gallery/'+sample.id+'/photo'+n+'.webp')
   if(!response.ok)throw Error('Sample photos unavailable. Try your own photos.')
   return response.blob()
  }))
  return addPhotos(files)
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
  await request('delete',{id:location.hash.split('/')[1]});try{if(lastOrder()===location.hash.split('/')[1])localStorage.removeItem('dearly-order')}catch{};data.order='';save();location.hash='story'
 }else if(a==='another'||a==='reset'){
  if(a==='reset'&&!data.legacy&&!confirm('Remove this draft and its photos from this device?'))return
  data=empty();save();move('photos')
 }
}
host.addEventListener('click',e=>{
 if(e.target.closest('a[href="#story"]')&&saveTimer)save()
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
 if(e.target.id==='photoConsent'){data.sharePreviews=e.target.checked;save()}
 if(e.target.id==='mkFiles')locked(()=>addPhotos(e.target.files))
})
addEventListener('pagehide',stopVoice)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&$('.voiceRoom')&&(voice||cancelPrompt||live)){
  stopVoice();phase('idle','Paused · Tap to speak')
 }
})
host.addEventListener('dragover',e=>{if(data.step==='photos')e.preventDefault()})
host.addEventListener('drop',e=>{if(data.step==='photos'){e.preventDefault();locked(()=>addPhotos(e.dataTransfer.files))}})
window.addEventListener('hashchange',route)
route()
})()
