import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {isPreviewGuest,sessionSignIn} from '../public/make/account.js'
import {agreement,gate,policy,shopHome} from '../public/make/shop.js'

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

test('the first-card offer follows the account and keeps test checkout and invite previews separate',t=>{
 const price={}
 install(t,'document',{getElementById:id=>id==='shopPrice'?price:{},querySelector:()=>({}),querySelectorAll:()=>[]})
 install(t,'location',{hash:'#create/chat'})
 const live={...owner,service:'live',firstFree:true,price:1000}
 shopHome({...live,account:null})
 assert.match(price.textContent,/new accounts.*CHF 10\.00 per card/)
 shopHome(live)
 assert.match(price.textContent,/Your first card is free/)
 assert.match(gate(live),/first card is free.*Three edits.*30-day.*download/)
 assert.match(agreement(live),/acceptTerms.*free card/)
 assert.doesNotMatch(agreement(live),/payment|checkout|Stripe/)
 const redeemed={...live,firstFree:false}
 shopHome(redeemed)
 assert.doesNotMatch(price.textContent,/free/i)
 assert.match(agreement(redeemed),/after payment/)
 assert.match(policy('terms',redeemed),/once per account.*saving fails.*CHF 10\.00/)
 assert.match(policy('privacy',live),/don’t go through Stripe.*free or paid.*record remains after the card expires or you delete it/)
 assert.match(gate({...live,service:'test'}),/first card is free.*No real payments/)
 assert.doesNotMatch(gate({...live,service:'disabled'}),/free/i)
 const preview={...guest,firstFree:true}
 shopHome(preview)
 assert.equal(price.hidden,true)
 assert.equal(agreement(preview),'')
 assert.doesNotMatch(gate(preview)+policy('terms',preview)+policy('privacy',preview),/first card|offer|Stripe/)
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
