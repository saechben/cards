import {de} from './locale.js?v=1'
import {googleButton} from './google-button.js?v=1'
import {amount,firstCardOffer} from './pricing.js?v=2'
import {emailDialog} from './email-login.js?v=1'
const t=(english,german)=>de?german:english

// Home and the studio share a single account dialog. Keep account data out of
// the button markup and only load purchases when the sender opens the dialog.
let config,activeDialog,bound=false
const person='<path d="M4 20a8 7 0 0 1 16 0M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"/>'
const envelope='<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'
const icon=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>'

export const isWalkthrough=config=>config?.public===true&&config.service==='walkthrough'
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
 const panel=isWalkthrough(config)&&activeDialog?.querySelector('.accountUsage')
 if(panel)panel.innerHTML=usagePanel()
 return next
}

function loginTarget(){
 const route=location.hash
 // A recipient's secret card URL must never be included in an OAuth request.
 const target=/^#(create(?:\/(new|photos|chat|preview))?|order\/[a-f0-9-]{36}|gallery|films)$/.test(route)?route:'#account'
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
 if(!config?.public)return ''
 const orders=config.account&&!isWalkthrough(config)
 const label=orders?t('My cards','Meine Karten'):isPreviewGuest(config)?t('Guest','Gast'):config.account?t('Account','Konto'):t('Sign in','Anmelden')
 if(isPublicPreview(config))return '<a class="accountButton" href="/?signin=1" aria-label="'+label+'" title="'+label+'">'+icon(person)+'<span>'+label+'</span></a>'
 return '<button type="button" class="accountButton" aria-haspopup="dialog" aria-label="'+label+'" title="'+label+'">'+
  icon(orders?envelope:person)+'<span>'+label+'</span></button>'
}
export function initAccount(next){
 config=next
 const home=document.getElementById('account')
 if(home)home.innerHTML=accountControls()
 if(!bound){
  bound=true
  document.addEventListener('click',e=>{
   if(!config?.public||isPublicPreview(config))return
   if(e.target.closest('.accountButton'))showAccount()
   else if(config.emailAuth?.apiKey&&!isWalkthrough(config)&&e.target.closest('.emailLogin')){
    activeDialog?.close()
    activeDialog=emailDialog(config.emailAuth.apiKey,loginTarget())
   }
  })
  window.addEventListener('hashchange',()=>{
   activeDialog?.close()
   handleReturn()
  })
 }
 handleReturn()
}
function handleReturn(){
 if(isPublicPreview(config)){
  if(['#password-error','#login-error','#account'].includes(location.hash))location.replace('/?signin=1'+(location.hash==='#account'?'':location.hash))
  return
 }
 if(!config?.public||!['#login-error','#account'].includes(location.hash))return
 const failed=location.hash==='#login-error'
 history.replaceState(null,'','/#story')
 showAccount(failed)
}
function showAccount(failed=false){
 if(activeDialog?.open)return
 const dialog=document.createElement('dialog')
 activeDialog=dialog
 dialog.className='accountSheet'
 dialog.setAttribute('aria-labelledby','accountHeading')
 const owner=config.account,privatePreview=isWalkthrough(config),guest=isPreviewGuest(config)
 dialog.innerHTML='<button class="accountClose" type="button" aria-label="'+t('Close dialog','Dialog schließen')+'" autofocus>×</button>'+
  (owner?
   '<h2 id="accountHeading">'+(privatePreview?t('Private <em>preview.</em>','Private <em>Vorschau.</em>'):t('My <em>cards.</em>','Meine <em>Karten.</em>'))+'</h2><p class="accountIdentity"></p>'+
   (privatePreview?'<div class="accountUsage" aria-live="polite">'+usagePanel()+'</div>':
    '<section class="accountOrders" aria-label="'+t('Orders','Bestellungen')+'" aria-live="polite"></section>')+
   '<a href="#create/new" class="pill">'+t('Create a new card','Neue Karte gestalten')+' <svg aria-hidden="true"><use href="#arrow"/></svg></a>':
   '<h2 id="accountHeading">'+(failed?t('Let’s try <em>again.</em>','Noch ein <em>Versuch.</em>'):t('Sign in to <em>Dear Memori.</em>','Bei <em>Dear Memori</em> anmelden'))+'</h2>'+
   '<p>'+(failed?(privatePreview||config.service==='test'?t('The preview is invite-only. Try signing in with the Google account that was invited.','Die Vorschau ist nur auf Einladung zugänglich. Versuch es mit dem eingeladenen Google-Konto.'):
    t('Sign-in didn’t finish. Try your Google account again or return to Dear Memori.','Die Anmeldung hat nicht geklappt. Versuch es erneut mit deinem Google-Konto oder kehre zu Dear Memori zurück.')):
    privatePreview?t('Use your invited Google account to create a card in the private preview.','Melde dich mit dem eingeladenen Google-Konto an, um eine Karte zu gestalten.'):
    firstFree(config)?firstCardOffer(de,amount(config),false,config.emailAuth).html:
    t('Create your card, find past purchases and download a copy to keep. Your recipient can open their link without signing in.','Gestalte deine Karte, sieh dir deine Bestellungen an und lade eine Kopie herunter. Wer den Link bekommt, kann die Karte ohne Anmeldung öffnen.'))+'</p>'+
   signInOptions())+
  '<p class="accountAlert" role="alert" hidden></p>'+
  '<div class="accountFoot"><a href="#privacy">'+t('Privacy','Datenschutz')+'</a><a href="#terms">'+t('Terms','Bedingungen')+'</a>'+imprintLink(config,true)+
  (owner?'<button type="button">'+(guest?t('Leave preview','Vorschau verlassen'):t('Sign out','Abmelden'))+'</button>':'')+'</div>'
 const foot=dialog.querySelector('.accountFoot')
 if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(config.supportEmail)){
  const support=document.createElement('a')
  support.href='mailto:'+config.supportEmail
  support.textContent=t('Get help','Hilfe')
  foot.prepend(support)
 }
 if(owner){
  dialog.querySelector('.accountIdentity').textContent=guest?t('Guest access. If you choose “Leave preview”, you won’t be able to reopen your drafts.','Du bist als Gast hier. Wenn du „Vorschau verlassen“ wählst, kannst du deine Entwürfe nicht mehr öffnen.'):owner.email||owner.name
  foot.querySelector('button').onclick=()=>signOut(dialog,guest)
 }
 dialog.querySelector('.accountClose').onclick=()=>dialog.close()
 dialog.onclick=event=>{
  if(event.target.closest('a[href^="#"]'))dialog.close()
  if(event.target!==dialog)return
  const box=dialog.getBoundingClientRect()
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close()
 }
 dialog.onclose=()=>{
  if(activeDialog===dialog)activeDialog=null
  dialog.remove()
 }
 document.body.append(dialog)
 dialog.showModal()
 if(owner&&!privatePreview)loadOrders(dialog)
}
const post=path=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Dearly-Account':config.account?.scope||''},body:'{}',cache:'no-store',redirect:'error'})
async function signOut(dialog,guest){
 const button=dialog.querySelector('.accountFoot button')
 const alert=dialog.querySelector('.accountAlert')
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
function orderRow(order){
 const ready=order.state==='paid'||order.state==='free'
 const link=document.createElement('a')
 link.className='accountOrder'
 link.href='#order/'+order.id
 const copy=document.createElement('span')
 const title=document.createElement('strong')
 title.textContent=order.title||t('Digital card','Digitale Karte')
 const details=document.createElement('span')
 details.textContent=(order.service==='test'?t('Test order · ','Testbestellung · '):'')+
  (order.state==='free'?t('Free · ','Gratis · '):'')+
  (ready?t('Link expires ','Link gültig bis '):t('Payment pending · ','Zahlung ausstehend · '))+date.format(ready?order.expires:order.created)
 if(ready)details.title=new Date(order.expires).toLocaleString(de?'de-CH':undefined)
 copy.append(title,details)
 const arrow=document.createElement('span')
 arrow.setAttribute('aria-hidden','true')
 arrow.textContent='→'
 link.append(copy,arrow)
 return link
}
async function loadOrders(dialog){
 const list=dialog.querySelector('.accountOrders')
 list.textContent=t('Looking for your cards…','Deine Karten werden geladen…')
 try{
  const response=await post('/api/orders')
  if(!dialog.open)return
  if(response.status===401){
   list.innerHTML=t('Your session has ended. ','Deine Sitzung ist abgelaufen. ')+sessionSignIn()
   return
  }
  if(!response.ok)throw Error()
  const {orders}=await response.json()
  const rows=orders.filter(order=>['pending','paid','free'].includes(order.state)&&/^[a-f0-9-]{36}$/.test(order.id))
  if(!rows.length){
   list.textContent=(firstFree(config)?firstCardOffer(de,amount(config),true).text+' ':t('Your cards will appear here. ','Hier findest du deine Karten. '))+
    t('You can reopen a card or download it while its link is active.','Solange der Link gültig ist, kannst du die Karte öffnen oder herunterladen.')
   return
  }
  list.replaceChildren(...rows.map(orderRow))
 }catch{
  list.textContent=t('We couldn’t load your cards. ','Deine Karten konnten nicht geladen werden. ')
  const retry=document.createElement('button')
  retry.type='button';retry.className='link';retry.textContent=t('Try again','Erneut versuchen')
  retry.onclick=()=>loadOrders(dialog)
  list.append(retry)
 }
}
