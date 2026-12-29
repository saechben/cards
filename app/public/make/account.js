// Home and the studio share a single account dialog. Keep account data out of
// the button markup and only load purchases when the sender opens the dialog.
let config,activeDialog,bound=false
const person='<path d="M4 20a8 7 0 0 1 16 0M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"/>'
const envelope='<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'
const icon=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>'

export const isWalkthrough=config=>config?.public===true&&config.service==='walkthrough'
export const isPreviewGuest=config=>isWalkthrough(config)&&typeof config.account?.scope==='string'&&config.account.scope.startsWith('guest:')

// Counts are advisory. A stale tab must never block a new draft or an edit.
function validUsage(value){
 return typeof value?.resetAt==='number'&&new Date(value.resetAt)>Date.now()&&
  [value.cards,value.voice].every(item=>Number.isSafeInteger(item?.remaining)&&Number.isSafeInteger(item.limit)&&item.remaining>=0&&item.remaining<=item.limit)
}
export function accountUsage(){
 if(config?.public&&config.account&&validUsage(config.usage))return config.usage
}
export function resetLabel(usage){
 return 'Daily reset at '+new Date(usage.resetAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+' local time.'
}
function usagePanel(){
 const usage=accountUsage()
 if(!usage)return ''
 const row=(label,item)=>'<div><dt>'+label+'</dt><dd>'+item.remaining+' of '+item.limit+'</dd></div>'
 return '<div><b>Remaining today</b><span>'+resetLabel(usage)+'</span></div><dl>'+
  row('New AI card drafts',usage.cards)+row('Live voice sessions <span>(5 min each)</span>',usage.voice)+'</dl>'
}
export function updateUsage(next){
 if(!config?.public||!config.account||!validUsage(next))return
 config.usage=next
 const panel=activeDialog?.querySelector('.accountUsage')
 if(panel)panel.innerHTML=usagePanel()
 return next
}

export function loginURL(){
 const route=location.hash
 // A recipient's secret card URL must never be included in an OAuth request.
 const target=/^#(create\/(new|photos|chat|preview)|order\/[a-f0-9-]{36}|gallery|films)$/.test(route)?route:'#account'
 return '/auth/login?returnTo='+encodeURIComponent('/'+target)
}
// Official Google Identity light web pill, unmodified @2x PNG.
// https://developers.google.com/identity/branding-guidelines
export function googleSignIn(){
 return '<a class="accountLogin" href="'+loginURL()+'"><img src="make/google-sign-in.png" width="180" height="40" alt="Sign in with Google"></a>'
}
export function sessionSignIn(current=config){
 return isPreviewGuest(current)?'<a class="link" href="/">Enter the preview password</a>':googleSignIn()
}
export function accountControls(){
 if(!config?.public)return ''
 const orders=config.account&&!isWalkthrough(config)
 const label=orders?'My cards':isPreviewGuest(config)?'Guest':config.account?'Account':'Sign in'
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
   if(config?.public&&e.target.closest('.accountButton'))showAccount()
  })
  window.addEventListener('hashchange',()=>{
   activeDialog?.close()
   handleReturn()
  })
 }
 handleReturn()
}
function handleReturn(){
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
 dialog.innerHTML='<button class="accountClose" type="button" aria-label="Close dialog" autofocus>×</button>'+
  (owner?
   '<h2 id="accountHeading">'+(privatePreview?'Private <em>preview.</em>':'My <em>cards.</em>')+'</h2><p class="accountIdentity"></p>'+
   '<div class="accountUsage" aria-live="polite">'+usagePanel()+'</div>'+
   (privatePreview?'':'<section class="accountOrders" aria-label="Orders" aria-live="polite"></section>')+
   '<a href="#create/new" class="pill">Create a new card <svg aria-hidden="true"><use href="#arrow"/></svg></a>':
   '<h2 id="accountHeading">'+(failed?'Let’s try <em>again.</em>':'Sign in to <em>Dear Memori.</em>')+'</h2>'+
   '<p>'+(failed?(privatePreview||config.service==='test'?'The preview is invite-only. Try signing in with the Google account that was invited.':
    'Sign-in didn’t finish. Try your Google account again or return to Dear Memori.'):
    privatePreview?'Use your invited Google account to create a card in the private preview.':
    'Create your card, find past purchases and download a copy to keep. Your recipient can open their link without signing in.')+'</p>'+
   googleSignIn())+
  '<p class="accountAlert" role="alert" hidden></p>'+
  '<div class="accountFoot"><a href="#privacy">Privacy</a><a href="#terms">Terms</a>'+
  (owner?'<button type="button">'+(guest?'Leave preview':'Sign out')+'</button>':'')+'</div>'
 const foot=dialog.querySelector('.accountFoot')
 if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(config.supportEmail)){
  const support=document.createElement('a')
  support.href='mailto:'+config.supportEmail
  support.textContent='Get help'
  foot.prepend(support)
 }
 if(owner){
  dialog.querySelector('.accountIdentity').textContent=guest?'Guest access. If you choose “Leave preview”, you won’t be able to reopen your drafts.':owner.email||owner.name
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
  alert.textContent=(guest?'We couldn’t close the preview.':'We couldn’t sign you out.')+' Please check your connection and try again.'
  alert.hidden=false;button.disabled=false
 }
}
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'})
function orderRow(order){
 const paid=order.state==='paid'
 const link=document.createElement('a')
 link.className='accountOrder'
 link.href='#order/'+order.id
 const copy=document.createElement('span')
 const title=document.createElement('strong')
 title.textContent=order.title||'Digital card'
 const details=document.createElement('span')
 details.textContent=(order.service==='test'?'Test order · ':'')+(paid?'Link expires ':'Payment pending · ')+date.format(paid?order.expires:order.created)
 if(paid)details.title=new Date(order.expires).toLocaleString()
 copy.append(title,details)
 const arrow=document.createElement('span')
 arrow.setAttribute('aria-hidden','true')
 arrow.textContent='→'
 link.append(copy,arrow)
 return link
}
async function loadOrders(dialog){
 const list=dialog.querySelector('.accountOrders')
 list.textContent='Looking for your cards…'
 try{
  const response=await post('/api/orders')
  if(!dialog.open)return
  if(response.status===401){
   list.innerHTML='Your session has ended. '+sessionSignIn()
   return
  }
  if(!response.ok)throw Error()
  const {orders}=await response.json()
  const rows=orders.filter(order=>['pending','paid'].includes(order.state)&&/^[a-f0-9-]{36}$/.test(order.id))
  if(!rows.length){
   list.textContent='Your orders will appear here. You can reopen a card or download it while its link is active.'
   return
  }
  list.replaceChildren(...rows.map(orderRow))
 }catch{
  list.textContent='We couldn’t load your cards. '
  const retry=document.createElement('button')
  retry.type='button';retry.className='link';retry.textContent='Try again'
  retry.onclick=()=>loadOrders(dialog)
  list.append(retry)
 }
}
