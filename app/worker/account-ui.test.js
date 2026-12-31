import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {isPreviewGuest,sessionSignIn} from '../public/make/account.js'
import {agreement,gate,orderConfirmation,orderHelp,policy,shopHome} from '../public/make/shop.js'

const guest={public:true,service:'walkthrough',account:{scope:'guest:sample',email:'',name:'Guest'}}
const owner={...guest,account:{scope:'owner',email:'guest@example.org',name:'Guest'}}

function install(t,key,value){
 const previous=Object.getOwnPropertyDescriptor(globalThis,key)
 Object.defineProperty(globalThis,key,{value,configurable:true})
 t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key])
}

test('expired guest sessions return to the password gate, owners still get Google',t=>{
 install(t,'location',{hash:'#create/chat'})
 assert.equal(isPreviewGuest(guest),true)
 assert.equal(isPreviewGuest(owner),false)
 assert.equal(isPreviewGuest({...guest,service:'live'}),false)
 assert.equal(isPreviewGuest({...guest,account:null}),false)
 assert.equal(isPreviewGuest({...guest,public:false}),false)
 assert.match(sessionSignIn(guest),/href="\/">Enter the preview password/)
 assert.doesNotMatch(sessionSignIn(guest),/Google|auth\/login|guest:sample|create\/chat/i)
 assert.match(sessionSignIn(owner),/auth\/login\?returnTo=%2F%23create%2Fchat/)
 assert.match(sessionSignIn(owner),/Sign in with Google/)
})

async function menu(t,config,orders=[]){
 const state={calls:[],reloaded:false}
 const fields=new Map()
 const element=selector=>{
  if(!fields.has(selector))fields.set(selector,{querySelector:element})
  return fields.get(selector)
 }
 const dialog={querySelector:element,setAttribute(){},showModal(){this.open=true}}
 element('.accountOrders').replaceChildren=(...rows)=>{state.rows=rows}
 const createElement=tag=>tag==='dialog'?dialog:{setAttribute(){},append(...children){this.children=children}}
 install(t,'document',{getElementById:element,createElement,body:{append(){}},
  addEventListener(name,fn){if(name==='click')state.open=()=>fn({target:{closest:()=>true}})}})
 install(t,'window',{addEventListener(){}})
 install(t,'location',{hash:'#create/preview',reload(){state.reloaded=true}})
 install(t,'history',{replaceState(_object,_title,path){state.path=path}})
 install(t,'localStorage',{setItem(){}})
 t.mock.method(globalThis,'fetch',async(path,options)=>{
  state.calls.push({path,options})
  if(path==='/api/orders')return Response.json({orders})
  return state.failure?new Response('private failure',{status:503}):Response.json({ok:true})
 })
 // Each test mounts the module as it would load on a new page.
 const account=await import('../public/make/account.js?test='+crypto.randomUUID())
 account.initAccount(config)
 state.open()
 return {account,dialog,element,state}
}

test('a free card reopens from My cards with its expiry alongside paid and pending orders',async t=>{
 const expires=Date.UTC(2031,3,28,12),created=Date.UTC(2031,2,29,12)
 const orders=['free','paid','pending','deleted'].map(state=>({state,id:crypto.randomUUID(),title:'Mia',service:'live',expires,created}))
 const {state}=await menu(t,{...owner,service:'live',firstFree:false},orders)
 await settle()
 const [free,paid,pending]=state.rows.map(row=>row.children[0].children[1])
 assert.equal(state.rows.length,3)
 assert.equal(state.rows[0].href,'#order/'+orders[0].id)
 assert.equal(free.textContent,'Free · Link expires 28 Apr 2031')
 assert.equal(free.title,new Date(expires).toLocaleString())
 assert.equal(paid.textContent,'Link expires 28 Apr 2031')
 assert.equal(pending.textContent,'Payment pending · 29 Mar 2031')
})

test('My cards omits daily counters while the studio can still explain an exhausted limit',async t=>{
 const counter={remaining:3,limit:5}
 const usage={cards:counter,voice:counter,resetAt:Date.now()+3600000}
 const {account,dialog,element}=await menu(t,{...owner,service:'live',usage,firstFree:true,price:199})
 await settle()
 assert.match(dialog.innerHTML,/accountOrders/)
 assert.doesNotMatch(dialog.innerHTML,/accountUsage|Remaining today|3 of 5|Daily reset/)
 assert.match(element('.accountOrders').textContent,/first card is free.*CHF 1\.99 per card/)
 const exhausted={...usage,voice:{...counter,remaining:0}}
 account.updateUsage(exhausted)
 assert.equal(element('.accountUsage').innerHTML,undefined)
 assert.equal(account.accountUsage().voice.remaining,0)
 assert.match(account.resetLabel(account.accountUsage()),/Daily reset/)
})

test('sign-in explains who gets the free card and what the next card costs',async t=>{
 const visitor={public:true,service:'live',firstFree:true,price:199,account:null}
 const {dialog}=await menu(t,visitor)
 const intro=/Your first card is free with a Google account.*Then CHF 1\.99 per card/
 assert.match(dialog.innerHTML,intro)
 assert.match(dialog.innerHTML,/Sign in with Google/)
 assert.match(gate(visitor),intro)
 assert.match(gate(visitor),/recipient can open the link without signing in.*Sign in with Google/)
})

test('the first-card offer follows the account and keeps test checkout and invite previews separate',t=>{
 const price={}
 const live={...owner,service:'live',firstFree:true,price:199}
 install(t,'document',{getElementById:id=>id==='shopPrice'?price:{},querySelector:()=>({}),querySelectorAll:()=>[]})
 install(t,'location',{hash:'#create/chat'})
 shopHome({...live,account:null})
 assert.match(price.innerHTML,/first card is free with a Google account.*Then CHF 1\.99 per card/)
 shopHome(live)
 assert.match(price.innerHTML,/Your first card is free/)
 assert.match(gate(live),/first card is free.*Three edits.*30-day.*download/)
 assert.match(agreement(live),/acceptTerms.*free card/)
 assert.doesNotMatch(agreement(live),/payment|checkout|Stripe/)
 const redeemed={...live,firstFree:false}
 shopHome(redeemed)
 assert.doesNotMatch(price.innerHTML,/free/i)
 assert.match(agreement(redeemed),/after payment/)
 assert.match(policy('terms',redeemed),/once per Google account.*saving fails.*CHF 1\.99/)
 assert.match(policy('privacy',live),/don’t go through Stripe.*free or paid.*record remains after the card expires or you delete it/)
 assert.match(gate({...live,service:'test'}),/first card is free.*No real payments/)
 assert.doesNotMatch(gate({...live,service:'disabled'}),/free/i)
 const preview={...guest,firstFree:true}
 shopHome(preview)
 assert.equal(price.hidden,true)
 assert.equal(agreement(preview),'')
 assert.doesNotMatch(gate(preview)+policy('terms',preview)+policy('privacy',preview),/first card|offer|Stripe/)
})

test('the paid pilot links to seller details and discloses the total and upload before purchase',t=>{
 const nodes={shopPrice:{},shopSupport:{}}
 install(t,'document',{getElementById:id=>nodes[id]})
 install(t,'location',{hash:'#create/photos'})
 const live={...owner,service:'live',firstFree:false,offerEnabled:false,price:199,supportEmail:'support@example.test'}
 shopHome(live)
 assert.match(nodes.shopPrice.innerHTML,/CHF 1\.99 per card.*Preview/)
 assert.match(nodes.shopSupport.innerHTML,/href="\/impressum\?lang=en">Seller &amp; contact.*mailto:support@example.test/)
 assert.match(gate(live),/CHF 1\.99.*30-day/)
 assert.match(agreement(live),/Stripe.*uploads your card.*hidden surprises/)
 assert.match(agreement(live),/target="_blank" rel="noopener" href="\/impressum\?lang=en"/)
 assert.doesNotMatch(agreement({...live,offerEnabled:true,firstFree:true}),/Stripe/)
 const terms=policy('terms',live),privacy=policy('privacy',live)
 for(const html of [gate(live),terms,privacy,agreement({...live,firstFree:true}),gate({...live,service:'disabled',imprint:true})]){
  assert.match(html,/href="\/impressum\?lang=en"/)
  assert.doesNotMatch(html,/<address>|Live sales are closed|invitation|Private preview/)
 }
 assert.doesNotMatch(terms+privacy,/\bfree\b|first card|offer/i)
 assert.match(terms,/CHF 1\.99.*corrections.*confirm payment on Stripe.*30 days/)
 assert.match(privacy,/support code.*OpenAI.*320 pixels.*Cloudflare.*United States/)
 location.hash='#terms/contact'
 const imprint=policy('terms',{...live,seller:'Photos & Stories',address:'Example <2>'})
 assert.match(imprint,/href="\/impressum\?lang=en".*mailto:support@example.test/)
 assert.match(imprint,/href="#privacy".*href="#terms"/)
 assert.doesNotMatch(imprint,/CHF|<address>|Photos &amp; Stories|Example/)
})

test('receipts show the actual historical amount and support sees no card token',()=>{
 assert.match(orderConfirmation({state:'paid',service:'live',amount:650}),/CHF 6\.50 received/)
 assert.doesNotMatch(orderConfirmation({state:'paid',service:'live'}),/CHF|NaN/)
 assert.match(orderConfirmation({state:'paid',service:'test',amount:199}),/CHF 1\.99 confirmed.*No real charge/)
 assert.doesNotMatch(orderConfirmation({state:'free',service:'live',amount:0}),/CHF/)
 const id=crypto.randomUUID(),supportEmail='support@example.test',token=crypto.randomUUID()
 const support=orderHelp(id,{supportEmail,token})
 assert.ok(support.includes(id)&&!support.includes(token))
 assert.match(support,/href="mailto:support@example.test"/)
 assert.doesNotMatch(orderHelp('invalid<script>',{supportEmail}),/invalid/)
})

test('guest menu shows preview controls and ends the session without requesting orders',async t=>{
 const {account,dialog,element,state}=await menu(t,guest)
 assert.match(account.accountControls(),/>Guest</)
 assert.match(dialog.innerHTML,/Private <em>preview/)
 assert.match(dialog.innerHTML,/Leave preview/)
 assert.match(dialog.innerHTML,/#create\/new/)
 assert.match(element('.accountIdentity').textContent,/Guest access.*Leave preview.*reopen your drafts/)
 assert.doesNotMatch(dialog.innerHTML,/Google|Sign out|orders|purchases|guest:sample/i)
 assert.match(account.sessionSignIn(),/preview password/)
 assert.deepEqual(state.calls,[])
 state.failure=true
 await element('button').onclick()
 assert.equal(state.reloaded,false)
 assert.match(element('.accountAlert').textContent,/close the preview/)
 assert.equal(element('.accountFoot button').disabled,false)
 state.failure=false
 await element('button').onclick()
 assert.deepEqual(state.calls.map(call=>call.path),['/auth/logout','/auth/logout'])
 assert.equal(state.calls[1].options.method,'POST')
 assert.equal(state.calls[1].options.headers['X-Dearly-Account'],guest.account.scope)
 assert.equal(state.path,'/')
 assert.equal(state.reloaded,true)
})

test('the preview owner retains their account menu and Google sign-in',async t=>{
 const {account,dialog,element,state}=await menu(t,owner)
 assert.match(account.accountControls(),/>Account</)
 assert.match(dialog.innerHTML,/Sign out/)
 assert.doesNotMatch(dialog.innerHTML,/Leave preview|orders|purchases/i)
 assert.equal(element('.accountIdentity').textContent,owner.account.email)
 assert.match(account.sessionSignIn(),/Sign in with Google/)
 assert.deepEqual(state.calls,[])
 await element('button').onclick()
 assert.equal(state.path,'/#story')
 assert.equal(state.reloaded,true)
})

test('visitors can browse terms, proposed pricing and contact before accessing the invitation gate',async t=>{
 const nodes={shopPrice:{},shopSupport:{},account:{}},events={}
 install(t,'document',{getElementById:id=>nodes[id],querySelector:()=>({}),querySelectorAll:()=>[],
  addEventListener(name,fn){events[name]=fn}})
 install(t,'window',{addEventListener(name,fn){events[name]=fn}})
 const location={hash:'#create',replace(path){this.redirect=path}}
 install(t,'location',location)
 const account=await import('../public/make/account.js?test='+crypto.randomUUID())
 const visitor={public:true,service:'walkthrough',publicPreview:true,account:null,price:199,supportEmail:'support@example.test'}
 account.initAccount(visitor)
 shopHome(visitor)
 assert.equal(nodes.shopPrice.hidden,false)
 assert.match(nodes.shopPrice.innerHTML,/Planned price CHF 1\.99 per card.*Sales haven’t opened/)
 assert.match(nodes.account.innerHTML,/href="\/\?signin=1".*Sign in/)
 assert.doesNotMatch(nodes.account.innerHTML,/aria-haspopup|auth\/login/)
 events.click({target:{closest:()=>true}})
 assert.match(nodes.shopSupport.innerHTML,/mailto:support@example.test/)
 assert.doesNotMatch(nodes.shopSupport.innerHTML+gate(visitor),/impressum/)
 assert.match(gate(visitor),/invited testers.*password.*href="\/\?signin=1".*href="#gallery"/)
 assert.doesNotMatch(gate(visitor),/auth\/login|Stripe|first card|free/i)
 assert.equal(agreement(visitor),'')
 assert.match(policy('terms',visitor),/support@example.test.*CHF 1\.99/)
 assert.match(policy('privacy',visitor),/support@example.test.*OpenAI/)
 assert.doesNotMatch(policy('terms',visitor)+policy('privacy',visitor),/impressum|<address>/)
 for(const hash of ['#password-error','#login-error']){
  location.hash=hash
  events.hashchange()
  assert.equal(location.redirect,'/?signin=1'+hash)
 }
 location.hash='#story'
 const signedIn={...visitor,account:guest.account}
 account.initAccount(signedIn)
 shopHome(signedIn)
 assert.equal(nodes.shopPrice.hidden,true)
 assert.match(nodes.account.innerHTML,/aria-haspopup="dialog".*Guest/)
 assert.doesNotMatch(policy('terms',signedIn),/impressum|CHF|Sales haven’t opened/)
})
