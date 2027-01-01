import {de} from './locale.js?v=1'
import {googleButton} from './google-button.js?v=1'
import {emailDialog,mountEmail} from './email-login.js?v=3'
const t=(english,german)=>de?german:english

// Only request private data after opening the profile.
let config,activeDialog,inlineLogin,bound=false
const person='<path d="M4 20a8 7 0 0 1 16 0M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"/>'
const envelope='<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'
const icon=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>'

export const isWalkthrough=config=>config?.public===true&&config.service==='walkthrough'
const isDemo=()=>config?.service==='demo'&&!config.public
export const isPublicPreview=config=>isWalkthrough(config)&&config.publicPreview===true&&!config.account
export const isPreviewGuest=config=>isWalkthrough(config)&&typeof config.account?.scope==='string'&&config.account.scope.startsWith('guest:')
export const firstFree=config=>config.public===true&&config.firstFree===true&&['live','test'].includes(config.service)
export const imprintLink=(config,newTab=false)=>config.service==='live'||config.imprint===true?
 '<a '+(newTab?'target="_blank" rel="noopener" ':'')+'href="/impressum?lang='+(de?'de':'en')+'">'+t('Seller &amp; contact','Impressum')+'</a>':''

// The studio still needs current limits to explain when a feature is unavailable.
function validUsage(value){
 return typeof value?.resetAt==='number'&&new Date(value.resetAt)>Date.now()&&
  [value.cards,value.voice].every(item=>Number.isSafeInteger(item?.remaining)&&Number.isSafeInteger(item.limit)&&item.remaining>=0&&item.remaining<=item.limit)
}
export function accountUsage(){
 if(config?.public&&config.account&&validUsage(config.usage))return config.usage
}
export function resetLabel(usage){
 const time=new Date(usage.resetAt).toLocaleTimeString(de?'de-CH':undefined,{hour:'numeric',minute:'2-digit'})
 return t('Daily reset at '+time+' local time.','Täglich um '+time+' Uhr Ortszeit wieder verfügbar.')
}
function usagePanel(){
 const usage=accountUsage()
 if(!usage)return ''
 const row=(label,item)=>'<div><dt>'+label+'</dt><dd>'+item.remaining+t(' of ',' von ')+item.limit+'</dd></div>'
 return '<div><b>'+t('Remaining today','Heute noch verfügbar')+'</b><span>'+resetLabel(usage)+'</span></div><dl>'+
  row(t('New AI card drafts','Neue Kartenentwürfe'),usage.cards)+row(t('Live voice sessions <span>(5 min each)</span>','Sprachinterviews <span>(je 5 Min.)</span>'),usage.voice)+'</dl>'
}
export function updateUsage(next){
 if(!config?.public||!config.account||!validUsage(next))return
 config.usage=next
 const panel=isWalkthrough(config)&&document.querySelector('.accountPage .accountUsage')
 if(panel)panel.innerHTML=usagePanel()
 return next
}

function loginTarget(){
 const route=location.hash
 // A recipient's secret card URL must never be included in an OAuth request.
 const target=/^#(create(?:\/(new|photos|chat|preview))?|(?:order|purchase|cancel)\/[a-f0-9-]{36}|gallery|films)$/.test(route)?route:'#account'
 return '/'+target
}
export const loginURL=()=>'/auth/login?returnTo='+encodeURIComponent(loginTarget())
// https://developers.google.com/identity/branding-guidelines
export function googleSignIn(){
 return '<a class="accountLogin" href="'+loginURL()+'">'+googleButton(de)+'</a>'
}
export function signInOptions(current=config){
 if(!current?.emailAuth?.apiKey||isWalkthrough(current))return googleSignIn()
 return '<span class="signInOptions">'+googleSignIn()+'<button type="button" class="emailLogin" aria-haspopup="dialog">'+
  icon(envelope)+t('Continue with email','Weiter mit E-Mail')+'</button></span>'
}
export function sessionSignIn(current=config){
 return isPreviewGuest(current)?'<a class="link" href="/">'+t('Enter the preview password','Passwort für die Vorschau eingeben')+'</a>':signInOptions(current)
}
export function accountControls(){
 if(!config?.public&&!isDemo())return ''
 const library=isDemo()||config.account&&!isWalkthrough(config)
 const label=library?t('My cards','Meine Karten'):isPreviewGuest(config)?t('Guest','Gast'):config.account?t('Account','Konto'):t('Sign in','Anmelden')
 const href=isPublicPreview(config)?'/?signin=1':config.account||isDemo()?'#profile':'#login'
 return '<a class="accountButton" href="'+href+'" aria-label="'+label+'" title="'+label+'">'+
  icon(person)+'<span>'+label+'</span></a>'
}

function previewRedirect(){
 if(!isPublicPreview(config))return false
 const error=['#password-error','#login-error'].includes(location.hash)
 if(!error&&!['#account','#login','#profile'].includes(location.hash))return false
 location.replace('/?signin=1'+(error?location.hash:''))
 return true
}
function closeLogin(){
 activeDialog?.close()
 if(inlineLogin&&!inlineLogin.content.isConnected){
  inlineLogin.dispose()
  inlineLogin=undefined
 }
}
export function initAccount(next){
 if(config?.account?.scope!==next.account?.scope)closeLogin()
 config=next
 const home=document.getElementById('account')
 if(home)home.innerHTML=accountControls()
 if(!bound){
  bound=true
  document.addEventListener('click',e=>{
   if(config.emailAuth?.apiKey&&!isWalkthrough(config)&&e.target.closest('.emailLogin')){
    activeDialog?.close()
    activeDialog=emailDialog(config.emailAuth.apiKey,loginTarget())
   }
  })
  window.addEventListener('hashchange',()=>{
   closeLogin()
   previewRedirect()
  })
 }
 previewRedirect()
}

function accountHeader(){
 const language=(lang,name,current)=>'<button type="button" lang="'+lang+'" aria-label="'+name+'" '+
  (current?'aria-current="true" disabled':'data-act="language:'+lang+'"')+'>'+lang.toUpperCase()+'</button>'
 return '<div class="makerBar"><a class="logo" href="#story" aria-label="'+t('Dear Memori home','Dear Memori Startseite')+'">'+
  '<svg aria-hidden="true"><use href="#heart"/></svg><span>Dear <span>Memori</span></span></a>'+
  '<span class="languages" role="group" aria-label="'+t('Language','Sprache')+'">'+language('en','English',!de)+
  '<span aria-hidden="true">/</span>'+language('de','Deutsch',de)+'</span></div>'
}

function profileContent(owner,demo,privatePreview,guest){
 return '<div class="profileIntro"><div><h1 id="accountHeading" tabindex="-1">'+
  (privatePreview?t('Private <em>preview.</em>','Private <em>Vorschau.</em>'):t('My <em>cards.</em>','Meine <em>Karten.</em>'))+
  '</h1><p class="accountIdentity"></p></div>'+
  '<a href="#create/new" class="pill">'+t('Create a new card','Neue Karte gestalten')+' <svg aria-hidden="true"><use href="#arrow"/></svg></a></div>'+
  (privatePreview?'<div class="accountUsage" aria-live="polite">'+usagePanel()+'</div>':
   '<section class="accountOrders" aria-label="'+t('Saved cards','Gespeicherte Karten')+'" aria-live="polite"></section>')+
  (demo?'<a class="accountWeb" href="https://dearmemori.com/'+(de?'?lang=de':'')+'#account" target="_blank" rel="noopener noreferrer">'+t('Sign in on dearmemori.com','Auf dearmemori.com anmelden')+' ↗</a>':'')+
  '<p class="accountAlert" role="alert" hidden></p>'+
  '<div class="accountFoot"><a href="#privacy">'+t('Privacy','Datenschutz')+'</a><a href="#terms">'+t('Terms','Bedingungen')+'</a>'+imprintLink(config,true)+
  (owner?'<button type="button">'+(guest?t('Leave preview','Vorschau verlassen'):t('Sign out','Abmelden'))+'</button>':'')+'</div>'
}

// A gated studio or order keeps its own URL for the round trip through sign-in.
// The old #account callback and links normalize to a dedicated page.
export function renderAccount(host,next,keepRoute=false){
 config=next
 if(previewRedirect())return
 const owner=config.account,privatePreview=isWalkthrough(config),guest=isPreviewGuest(config),demo=isDemo()
 const profile=owner||demo
 const failed=location.hash==='#login-error'
 const route=profile?'#profile':'#login'
 if(!keepRoute&&location.hash!==route)history.replaceState(null,'',route)
 document.title=(profile?(privatePreview?t('Private preview','Private Vorschau'):t('My cards','Meine Karten')):t('Sign in','Anmelden'))+' · Dear Memori'
 const email=!profile&&config.emailAuth?.apiKey&&!privatePreview
 const login=profile?'':(failed?'<p role="alert" class="accountAlert">'+(privatePreview||config.service==='test'?
  t('Sign in with the invited Google account.','Melde dich mit dem eingeladenen Google-Konto an.'):
  t('Sign-in didn’t finish. Please try again.','Die Anmeldung hat nicht geklappt. Versuch es noch einmal.'))+'</p>':'')+
  (email?'<div class="emailSheet"></div>':'<h1 id="accountHeading" tabindex="-1">'+t('Sign <em>in.</em>','Anmelden<em>.</em>')+'</h1>'+googleSignIn())
 host.innerHTML=accountHeader()+'<main class="workshop accountPage '+(profile?'profilePage':'loginPage')+'">'+
  (profile?profileContent(owner,demo,privatePreview,guest):login)+'</main>'
 const page=host.querySelector('.accountPage')
 inlineLogin?.dispose()
 inlineLogin=undefined
 if(email){
  const content=page.querySelector('.emailSheet')
  inlineLogin={content,dispose:mountEmail(content,config.emailAuth.apiKey,loginTarget(),googleSignIn())}
 }else page.querySelector('#accountHeading').focus({preventScroll:true})
 scrollTo(0,0)
 if(!profile)return
 const foot=page.querySelector('.accountFoot')
 if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(config.supportEmail)){
  const support=document.createElement('a')
  support.href='mailto:'+config.supportEmail
  support.textContent=t('Get help','Hilfe')
  foot.prepend(support)
 }
 const identity=page.querySelector('.accountIdentity')
 if(demo)identity.textContent=t('Demo cards stay in this browser.','Demo-Karten bleiben in diesem Browser.')
 if(owner){
  const provider=privatePreview?'':owner.scope?.startsWith('google:')?'Google · ':owner.scope?.startsWith('email:')?t('Email · ','E-Mail · '):''
  identity.textContent=guest?t('Guest access. If you choose “Leave preview”, you won’t be able to reopen your drafts.','Du bist als Gast hier. Wenn du „Vorschau verlassen“ wählst, kannst du deine Entwürfe nicht mehr öffnen.'):provider+(owner.email||owner.name)
  foot.querySelector('button').onclick=()=>signOut(page,guest)
 }
 if(!privatePreview)loadCards(page)
}
const post=(path,body={})=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Dearly-Account':config.account?.scope||''},
 body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
async function signOut(page,guest){
 const button=page.querySelector('.accountFoot button')
 const alert=page.querySelector('.accountAlert')
 button.disabled=true;alert.hidden=true
 try{
  const response=await post('/auth/logout')
  if(!response.ok||!(await response.json()).ok)throw Error()
  // Assigning a hash alone would keep the previous sender's UI alive.
  try{localStorage.setItem('dearly-auth',String(Date.now()))}catch{}
  history.replaceState(null,'',guest?'/':'/#story')
  location.reload()
 }catch{
  alert.textContent=(guest?t('We couldn’t close the preview.','Die Vorschau ließ sich nicht schließen.'):t('We couldn’t sign you out.','Die Abmeldung hat nicht geklappt.'))+t(' Please check your connection and try again.',' Prüfe deine Verbindung und versuch es noch einmal.')
  alert.hidden=false;button.disabled=false
 }
}
const date=new Intl.DateTimeFormat(de?'de-CH':'en-GB',{day:'numeric',month:'short',year:'numeric'})
const timestamp=new Intl.DateTimeFormat(de?'de-CH':'en-GB',{dateStyle:'medium',timeStyle:'short'})
const validId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value)
const validTime=time=>Number.isFinite(time)&&Number.isFinite(new Date(time).getTime())

function action(label,click){
 const button=document.createElement('button')
 button.className='link';button.type='button';button.textContent=label;button.onclick=click
 return button
}
function cardRow(href,name,note,hint){
 const row=document.createElement(href?'a':'div')
 row.className='accountOrder'
 const copy=document.createElement('span')
 const title=document.createElement('strong')
 title.textContent=name
 const details=document.createElement('span')
 details.textContent=note
 if(hint)details.title=hint
 copy.append(title,details)
 if(href){
  row.href=href
  const arrow=document.createElement('span')
  arrow.setAttribute('aria-hidden','true')
  arrow.textContent='→'
  row.append(copy,arrow)
 }else row.append(copy)
 return row
}
function orderRow(order){
 const ready=order.state==='paid'||order.state==='free'
 const note=(order.service==='test'?t('Test order · ','Testbestellung · '):'')+
  (order.state==='free'?t('Free · ','Gratis · '):'')+
  (ready?t('Link expires ','Link gültig bis '):t('Payment pending · ','Zahlung ausstehend · '))+date.format(ready?order.expires:order.created)
 return cardRow('#order/'+order.id,order.title||t('Digital card','Digitale Karte'),note,ready&&new Date(order.expires).toLocaleString(de?'de-CH':undefined))
}
function deviceRow(draft){
 const stage=draft.pending?t('Check progress','Fortschritt prüfen'):draft.step==='preview'?t('Preview','Vorschau'):
  draft.step==='chat'?'Interview':t('Photos','Fotos')
 const label=draft.name?t('For ','Für ')+draft.name:t('Untitled card','Karte ohne Titel')
 return cardRow('#create/saved/'+draft.id,label,stage+' · '+timestamp.format(draft.time))
}
function creationRow(item,local){
 if(local?.pending||item.createdCard&&local?.step==='preview')return deviceRow(local)
 const status=item.createdCard?t('Saved on the original device','Auf dem ursprünglichen Gerät gespeichert'):
  item.state==='pending'?t('Resume checkout','Weiter zur Zahlung'):
  item.state==='funded'?t('Already paid · Continue','Bereits bezahlt · Weiter'):
  t('First card · Continue','Erste Karte · Weiter')
 const name=local?.name?t('For ','Für ')+local.name:t('Digital card','Digitale Karte')
 return cardRow('#purchase/'+item.id,name,status+' · '+timestamp.format(item.created))
}
function previewRow(preview,local,reload,expired){
 const {draft,job,state,expires,created}=preview
 const box=document.createElement('div')
 box.className='accountPreview'
 const name=preview.title||local?.name||t('Digital card','Digitale Karte')
 const openLocal=local?'#create/saved/'+local.id:''
 if(state==='pending'){
  const status=t('Making your card','Deine Karte entsteht')+' · '+timestamp.format(created)
  box.append(cardRow(openLocal,name,status),action(t('Check progress','Stand prüfen'),reload))
  return box
 }
 const link=cardRow('#create/cloud/'+draft+'/'+job,name,t('Private preview until ','Private Vorschau bis ')+timestamp.format(expires))
 const remove=action(t('Remove','Entfernen'),()=>{
  const question=document.createElement('span')
  question.textContent=t('Remove this preview from your account? Copies on your devices will stay.','Vorschau aus deinem Konto entfernen? Kopien auf deinen Geräten bleiben erhalten.')
  const cancel=action(t('Keep','Behalten'),()=>{
   box.replaceChildren(link,remove)
   remove.focus()
  })
  const confirm=action(t('Remove preview','Vorschau entfernen'),async()=>{
   confirm.disabled=cancel.disabled=true
   try{
    const response=await post('/api/preview-delete',{draft,job})
    if(response.status===401)return expired()
    if(!response.ok)throw Error()
    reload()
   }catch{
    question.textContent=t('Unable to remove the preview. Please try again.','Die Vorschau konnte nicht entfernt werden. Versuche es erneut.')
    confirm.disabled=cancel.disabled=false
   }
  })
  box.replaceChildren(question,cancel,confirm)
  cancel.focus()
 })
 remove.setAttribute('aria-label',t('Remove preview for ','Vorschau entfernen für ')+name)
 box.append(link,remove)
 return box
}

// Read only the small summaries, without reopening the active draft or
// creating a database for a first-time visitor.
async function deviceDrafts(scope){
 if(!globalThis.indexedDB)return Promise.resolve([])
 return new Promise((resolve,reject)=>{
  const conn=indexedDB.open('dearly-studio'+(scope?':'+scope:''))
  conn.onupgradeneeded=()=>{conn.transaction.abort();resolve([])}
  conn.onblocked=conn.onerror=()=>reject()
  conn.onsuccess=()=>{
   const db=conn.result
   try{
    const store=db.transaction('local','readonly').objectStore('local')
    const req=store.getAll(IDBKeyRange.bound('summary:','summary:~'))
    req.onsuccess=()=>resolve(req.result.filter(item=>validId(item?.id)&&validTime(item.time)).sort((a,b)=>b.time-a.time))
    req.onerror=()=>reject()
   }catch{reject()}finally{db.close()}
  }
 })
}

function loadCards(page){
 const list=page.querySelector('.accountOrders')
 const demo=isDemo(),scope=config.account?.scope
 const current=()=>page.isConnected&&page.refreshCards===reload&&config.account?.scope===scope
 const reload=()=>{if(current())loadCards(page)}
 page.refreshCards=reload
 list.textContent=t('Looking for your cards…','Deine Karten werden geladen…')
 function expired(){
  if(!current())return
  page.refreshCards=null
  list.innerHTML=t('Your session has ended. ','Deine Sitzung ist abgelaufen. ')+sessionSignIn()
 }
 let orders=[],previews=[],creations=[],drafts=[],verified=demo
 let waiting=demo?0:1+Number(!!config.accountPreviews)+Number(!!config.prepay)
 const errors=[]
 function render(){
  if(!current())return
  const delivered=new Set(orders.map(order=>order.id))
  const local=verified?drafts.filter(item=>!delivered.has(item.order)&&!delivered.has(item.creationId)):[]
  const sameDraft=(item,source)=>(item.writerDraft||item.id)===source.draft
  const matches=(item,preview)=>item.cloudJob===preview.job&&sameDraft(item,preview)
  const belongs=(item,creation)=>item.creationId===creation.id||sameDraft(item,creation)
  // The generation may appear in multiple responses while it changes state.
  // Prefer opening the preview or reconnecting to the current job over paying.
  const unfinished=creations.filter(item=>!delivered.has(item.id)&&!previews.some(preview=>preview.draft===item.draft))
  // Keep the new card in reach even for someone with many earlier purchases.
  const rows=[...orders,...previews,...unfinished].sort((a,b)=>b.created-a.created).map(item=>{
   if(item.job)return previewRow(item,local.find(draft=>matches(draft,item)),reload,expired)
   if(item.draft)return creationRow(item,local.find(draft=>belongs(draft,item)))
   return orderRow(item)
  })
  const device=local.filter(item=>!previews.some(preview=>matches(item,preview))&&!creations.some(creation=>belongs(item,creation)))
  if(device.length){
   const heading=document.createElement('h3')
   heading.textContent=t('On this device','Auf diesem Gerät')
   rows.push(heading,...device.map(deviceRow))
  }
  if(errors.length)rows.push(errors.join(' ')+' ',action(t('Try again','Erneut versuchen'),reload))
  if(rows.length)list.replaceChildren(...rows)
  else if(demo)list.textContent=t('Your drafts will appear here.','Hier findest du bald deine Entwürfe.')
  else if(!waiting&&verified)list.textContent=t('Your cards will appear here.','Hier findest du bald deine Karten.')
 }
 // A blocked browser database must not delay purchases. Until the Worker
 // confirms this account in the current tab, keep its local summaries hidden.
 async function load(name,assign,failure){
  try{
   const response=await post('/api/'+name)
   if(response.status===401)return expired()
   if(!response.ok)throw Error()
   assign((await response.json())[name])
   verified=true
  }catch{errors.push(failure)}
  waiting--
  render()
 }
 if(!demo){
  load('orders',items=>{
   orders=items.filter(order=>validId(order?.id)&&['pending','paid','free'].includes(order.state)&&validTime(order.expires)&&validTime(order.created))
  },t('Couldn’t load your orders.','Bestellungen konnten nicht geladen werden.'))
  if(config.accountPreviews)load('previews',items=>{
   previews=items.filter(item=>validId(item?.draft)&&validId(item.job)&&['pending','ready'].includes(item.state)&&validTime(item.created)&&validTime(item.expires))
  },t('Couldn’t load your previews.','Vorschauen konnten nicht geladen werden.'))
  if(config.prepay)load('creations',items=>{
   creations=items.filter(item=>validId(item?.id)&&validId(item.draft)&&['pending','funded','free_ready'].includes(item.state)&&validTime(item.created))
  },t('Couldn’t load unfinished cards.','Angefangene Karten konnten nicht geladen werden.'))
 }
 if(demo||scope)deviceDrafts(scope).then(items=>{drafts=items},()=>{
  errors.push(t('Couldn’t read this device’s drafts.','Die lokalen Entwürfe konnten nicht geladen werden.'))
 }).then(render)
}
