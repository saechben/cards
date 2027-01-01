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

async function page(t,config,orders=[],options={}){
 const state={calls:[],reloaded:false}
 const fields=new Map()
 const element=selector=>{
  if(!fields.has(selector))fields.set(selector,{querySelector:element})
  return fields.get(selector)
 }
 const host={querySelector:element}
 element('.accountPage').isConnected=true
 element('.emailSheet').isConnected=true
 element('#accountHeading').focus=()=>{}
 element('#emailHeading').focus=()=>{}
 const form=element('form')
 form.querySelectorAll=()=>[]
 form.elements={email:{},password:{}}
 install(t,'scrollTo',()=>{})
 element('.accountOrders').replaceChildren=(...rows)=>{state.rows=rows}
 const createElement=tag=>({tag,children:[],setAttribute(){},focus(){state.focus=this},
  append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children}})
 install(t,'document',{getElementById:element,createElement,body:{append(){}},
  addEventListener(){}})
 install(t,'window',{addEventListener(){}})
 install(t,'location',{hash:options.hash||'#account',reload(){state.reloaded=true}})
 install(t,'history',{replaceState(_object,_title,path){location.hash=path;state.path=path}})
 install(t,'localStorage',{setItem(){}})
 t.mock.method(globalThis,'fetch',async(path,request)=>{
  state.calls.push({path,options:request})
  if(options.handle)return options.handle(path,request)
  if(path==='/api/orders')return Response.json({orders})
  if(path==='/api/previews')return Response.json({previews:options.previews})
  if(path==='/api/creations')return Response.json({creations:options.creations})
  return state.failure?new Response('private failure',{status:503}):Response.json({ok:true})
 })
 // Each test mounts the module as it would load on a new page.
 const account=await import('../public/make/account.js?test='+crypto.randomUUID())
 account.initAccount(config)
 account.renderAccount(host,config,options.keepRoute)
 return {account,host,element,state}
}

function drafts(t,items){
 const log=[]
 install(t,'IDBKeyRange',{bound:(from,to)=>[from,to]})
 install(t,'indexedDB',{open(name){
  log.push(name)
  const db={
   transaction(store,mode){log.push([store,mode]);return {objectStore:()=>({getAll(range){
    log.push(range)
    const request={result:items}
    queueMicrotask(()=>request.onsuccess())
    return request
   }})}},
   close(){log.push('closed')},
  }
  const connection={result:db}
  queueMicrotask(()=>connection.onsuccess())
  return connection
 }})
 return log
}

test('the demo has a profile button, local resumes and a separate real sign-in link',async t=>{
 const id=crypto.randomUUID()
 const log=drafts(t,[{id,step:'chat',name:'<b>Sarah</b>',time:Date.now()}])
 const {host,element,state}=await page(t,{public:false,service:'demo'},[],{hash:'#account'})
 await settle()
 assert.match(element('account').innerHTML,/aria-label="My cards".*<svg.*<path/)
 assert.equal(state.path,'#profile') // a fragment-only change preserves the current language query
 assert.match(host.innerHTML,/href="https:\/\/dearmemori\.com\/#account".*Sign in on dearmemori\.com/)
 assert.doesNotMatch(host.innerHTML,/auth\/login|Sign out|Google/)
 assert.equal(state.rows[0].textContent,'On this device')
 assert.equal(state.rows[1].href,'#create/saved/'+id)
 assert.equal(state.rows[1].children[0].children[0].textContent,'For <b>Sarah</b>')
 assert.deepEqual(log,['dearly-studio',['local','readonly'],['summary:','summary:~'],'closed'])
 assert.deepEqual(state.calls,[])
})

test('My cards shows each account preview or purchase once, and includes the active local draft',async t=>{
 const scope='email:demo',time=Date.now(),expires=time+86400000
 const order={id:crypto.randomUUID(),title:'Mia',state:'free',created:time,expires}
 const fresh=()=>({draft:crypto.randomUUID(),job:crypto.randomUUID(),created:time,expires,title:'<i>Travel</i>'})
 const pending={...fresh(),state:'pending'},ready={...fresh(),state:'ready'}
 const local=crypto.randomUUID()
 const log=drafts(t,[{id:crypto.randomUUID(),order:order.id,time},{id:pending.draft,cloudJob:pending.job,pending:true,time},
  {id:crypto.randomUUID(),cloudJob:ready.job,writerDraft:ready.draft,time},{id:local,step:'photos',time}])
 const {state,element}=await page(t,{...owner,service:'live',accountPreviews:true,account:{...owner.account,scope}},[order],{previews:[pending,ready]})
 await settle()
 assert.equal(log[0],'dearly-studio:'+scope)
 assert.equal(element('.accountIdentity').textContent,'Email · '+owner.account.email)
 assert.deepEqual(state.calls.map(call=>call.path),['/api/orders','/api/previews'])
 assert.ok(state.calls.every(call=>call.options.headers['X-Dearly-Account']===scope))
 assert.equal(state.rows.length,5)
 const [purchase,progress,preview,heading,device]=state.rows
 assert.equal(purchase.href,'#order/'+order.id)
 assert.equal(progress.children[0].href,'#create/saved/'+pending.draft)
 assert.equal(progress.children[1].textContent,'Check progress')
 assert.equal(preview.children[0].href,'#create/cloud/'+ready.draft+'/'+ready.job)
 assert.equal(preview.children[0].children[0].children[0].textContent,ready.title)
 assert.match(preview.children[0].children[0].children[1].textContent,/Private preview until/)
 assert.equal(heading.textContent,'On this device')
 assert.equal(device.href,'#create/saved/'+local)
 preview.children[1].onclick()
 assert.equal(state.calls.length,2)
 assert.match(preview.children[0].textContent,/Copies on your devices will stay/)
 preview.children[1].onclick()
 assert.equal(state.calls.length,2)
 preview.children[1].onclick()
 await preview.children[2].onclick()
 assert.equal(state.calls[2].path,'/api/preview-delete')
 assert.deepEqual(JSON.parse(state.calls[2].options.body),{draft:ready.draft,job:ready.job})
 await settle()
})

test('new previews sort above older orders even if the purchase list loads first',async t=>{
 const now=Date.now(),expires=now+86400000
 const order={id:crypto.randomUUID(),title:'Mia',state:'paid',created:now-60000,expires}
 const fresh={draft:crypto.randomUUID(),job:crypto.randomUUID(),created:now,expires,title:'Today',state:'ready'}
 const {state}=await page(t,{...owner,service:'live',accountPreviews:true},[order],{previews:[fresh]})
 await settle()
 assert.equal(state.rows[0].children[0].href,'#create/cloud/'+fresh.draft+'/'+fresh.job)
 assert.equal(state.rows[1].href,'#order/'+order.id)
})

test('a pending preview on another device can be checked without resubmitting a studio job',async t=>{
 const pending={draft:crypto.randomUUID(),job:crypto.randomUUID(),state:'pending',created:Date.now(),expires:Date.now()+1e6}
 const {state}=await page(t,{...owner,service:'live',accountPreviews:true},[],{previews:[pending]})
 await settle()
 assert.equal(state.rows[0].children[0].href,undefined)
 pending.state='ready'
 state.rows[0].children[1].onclick()
 await settle()
 assert.equal(state.rows[0].children[0].href,'#create/cloud/'+pending.draft+'/'+pending.job)
 assert.deepEqual(state.calls.map(call=>call.path),['/api/orders','/api/previews','/api/orders','/api/previews'])
})

test('a profile groups saved previews, unpaid checkouts, free reservations and prepaid generations without duplicate drafts',async t=>{
 const now=Date.now(),expires=now+86400000
 const creation=(state,createdCard=false)=>({id:crypto.randomUUID(),draft:crypto.randomUUID(),created:now,expires,state,createdCard})
 const checking=creation('pending'),paid=creation('funded'),first=creation('free_ready')
 const active=creation('funded'),complete=creation('funded',true),saved=creation('funded',true),lost=creation('funded',true)
 const cloud={draft:complete.draft,job:crypto.randomUUID(),state:'ready',created:now+1,expires,title:'Mia'}
 const local=crypto.randomUUID()
 drafts(t,[{id:checking.draft,step:'chat',creationId:checking.id,time:now},
  {id:local,writerDraft:active.draft,creationId:active.id,time:now,pending:true},
  {id:complete.draft,step:'preview',cloudJob:cloud.job,creationId:complete.id,time:now},
  {id:saved.draft,step:'preview',creationId:saved.id,time:now}])
 const {state}=await page(t,{...owner,service:'live',prepay:true,accountPreviews:true},[],{
  previews:[cloud],creations:[checking,paid,first,active,complete,saved,lost,creation('expired')]
 })
 await settle()
 assert.deepEqual(state.calls.map(call=>call.path),['/api/orders','/api/previews','/api/creations'])
 assert.deepEqual(state.rows.map(row=>row.href||row.children[0].href),[
  '#create/cloud/'+complete.draft+'/'+cloud.job,'#purchase/'+checking.id,'#purchase/'+paid.id,
  '#purchase/'+first.id,'#create/saved/'+local,'#create/saved/'+saved.draft,'#purchase/'+lost.id
 ])
 assert.match(state.rows[1].children[0].children[1].textContent,/Resume checkout/)
 assert.match(state.rows[2].children[0].children[1].textContent,/Already paid · Continue/)
 assert.match(state.rows[3].children[0].children[1].textContent,/First card · Continue/)
})

test('delivery from another device supersedes a stale purchase and the corresponding on-device draft',async t=>{
 const now=Date.now(),id=crypto.randomUUID(),draft=crypto.randomUUID()
 const order={id,title:'Mia',state:'paid',created:now,expires:now+86400000}
 const stale={...order,draft,state:'funded',createdCard:true}
 drafts(t,[{id:draft,step:'preview',creationId:id,time:now}])
 const {state}=await page(t,{...owner,service:'live',prepay:true},[order],{creations:[stale]})
 await settle()
 assert.deepEqual(state.rows.map(row=>row.href),['#order/'+id])
})

test('blocked local storage cannot hold up an account preview or a purchase',async t=>{
 install(t,'indexedDB',{open(){return {}}})
 const shared={created:Date.now(),expires:Date.now()+1e6}
 const preview={...shared,draft:crypto.randomUUID(),job:crypto.randomUUID(),state:'ready'}
 const order={...shared,id:crypto.randomUUID(),state:'paid'}
 const {state}=await page(t,{...owner,service:'live',accountPreviews:true},[order],{previews:[preview]})
 await settle()
 assert.equal(state.rows.length,2)
 assert.equal(state.rows[0].href,'#order/'+order.id)
 assert.equal(state.rows[1].children[0].href,'#create/cloud/'+preview.draft+'/'+preview.job)
})

test('expired sessions never show on-device summaries, even if an earlier lookup returns late',async t=>{
 drafts(t,[{id:crypto.randomUUID(),name:'Private name',step:'chat',time:Date.now()}])
 let finish
 const {element,state}=await page(t,{...owner,service:'live',accountPreviews:true},[],{
  handle:path=>path==='/api/orders'?new Response('',{status:401}):new Promise(resolve=>{finish=resolve})
 })
 await settle()
 finish(Response.json({previews:[]}))
 await settle()
 assert.match(element('.accountOrders').innerHTML,/session has ended/)
 assert.equal(state.rows,undefined)
})

test('a free card reopens from My cards with its expiry alongside paid and pending orders',async t=>{
 const expires=Date.UTC(2031,3,28,12),created=Date.UTC(2031,2,29,12)
 const orders=['free','paid','pending','deleted'].map(state=>({state,id:crypto.randomUUID(),title:'Mia',service:'live',expires,created}))
 const {state}=await page(t,{...owner,service:'live',firstFree:false},orders)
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
 const {account,host,element}=await page(t,{...owner,service:'live',usage,firstFree:true,price:199})
 await settle()
 assert.match(host.innerHTML,/accountOrders/)
 assert.doesNotMatch(host.innerHTML,/accountUsage|Remaining today|3 of 5|Daily reset/)
 assert.equal(element('.accountOrders').textContent,'Your cards will appear here.')
 const exhausted={...usage,voice:{...counter,remaining:0}}
 account.updateUsage(exhausted)
 assert.equal(element('.accountUsage').innerHTML,undefined)
 assert.equal(account.accountUsage().voice.remaining,0)
 assert.match(account.resetLabel(account.accountUsage()),/Daily reset/)
})

test('a minimal sign-in page leaves first-card pricing on the storefront',async t=>{
 const visitor={public:true,service:'live',firstFree:true,price:199,account:null}
 const {host,element,state}=await page(t,visitor)
 const intro=/Your first card is free with a Google account.*Then CHF 1\.99 per card/
 assert.doesNotMatch(host.innerHTML,/free|CHF|recipient|<dialog|accountOrders|aria-haspopup/i)
 assert.match(element('account').innerHTML,/href="#login".*Sign in/)
 assert.equal(state.path,'#login')
 assert.deepEqual(state.calls,[])
 assert.match(host.innerHTML,/Sign in with Google/)
 assert.match(gate(visitor),intro)
 assert.match(gate(visitor),/recipient can open the link without signing in.*Sign in with Google/)
})

test('signed-out profile opens the login page with Google and an inline email form',async t=>{
 const visitor={public:true,service:'live',emailAuth:{apiKey:'fixture-api-key'},firstFree:true,price:199}
 const {host,element,state}=await page(t,visitor,[],{hash:'#profile'})
 const content=element('.emailSheet').innerHTML
 assert.equal(location.hash,'#login')
 assert.match(host.innerHTML,/loginPage/)
 assert.match(content,/<h1.*Sign <em>in.*Sign in with Google.*Email address.*Password.*Create an account.*Forgot password/)
 assert.doesNotMatch(host.innerHTML+content,/CHF|recipient|first card|fixture-api-key|accountOrders|<dialog/i)
 assert.deepEqual(state.calls,[])
})

test('returning users reach their cards directly on old links and on the login route',async t=>{
 const {host,element,state}=await page(t,{...owner,service:'live'},[],{hash:'#login'})
 assert.equal(state.path,'#profile')
 assert.match(element('account').innerHTML,/href="#profile".*My cards/)
 assert.match(host.innerHTML,/profilePage.*My <em>cards.*Create a new card.*Sign out/)
 assert.doesNotMatch(host.innerHTML,/emailSheet|auth\/login|<dialog|aria-haspopup|Remaining today/)
})

test('a gated login preserves the original checkout, new-card and order routes but never returns to a shared card',async t=>{
 const visitor={public:true,service:'live',emailAuth:{apiKey:'fixture'}}
 const hash='#purchase/'+crypto.randomUUID()
 const {account,host,element,state}=await page(t,visitor,[],{hash,keepRoute:true})
 assert.equal(state.path,undefined)
 for(const path of [hash,'#create/new','#order/'+crypto.randomUUID(),'#cancel/'+crypto.randomUUID()]){
  location.hash=path
  account.renderAccount(host,visitor,true)
  assert.equal(location.hash,path)
  assert.ok(element('.emailSheet').innerHTML.includes('/auth/login?returnTo='+encodeURIComponent('/'+path)))
 }
 location.hash='#card/private-link'
 assert.doesNotMatch(account.loginURL(),/private-link/)
 assert.deepEqual(state.calls,[])
})

test('the inline email form returns to the interrupted purchase only after session verification',async t=>{
 const visitor={public:true,service:'live',emailAuth:{apiKey:'fixture'}}
 const hash='#purchase/'+crypto.randomUUID()
 const {state,element}=await page(t,visitor,[],{hash,keepRoute:true,handle:path=>{
  if(path.includes('signInWithPassword'))return Response.json({idToken:'short-lived'})
  if(path.includes('lookup'))return Response.json({users:[{emailVerified:true}]})
  if(path==='/auth/email')return Response.json({ok:true,returnTo:'/'+hash})
  throw Error('Unexpected request')
 }})
 const form=element('form')
 form.elements.email.value='test@example.test'
 form.elements.password.value='fictional-credential'
 let prevented=false
 await form.onsubmit({preventDefault(){prevented=true}})
 assert.equal(prevented,true)
 assert.equal(state.path,'/'+hash)
 assert.equal(state.reloaded,true)
 assert.equal(state.calls.length,3)
 assert.deepEqual(JSON.parse(state.calls.at(-1).options.body),{idToken:'short-lived',returnTo:'/'+hash})
})

test('navigating away while waiting for email login does not take the sender back to a stale page',async t=>{
 const wait=Promise.withResolvers()
 const visitor={public:true,service:'live',emailAuth:{apiKey:'fixture'}}
 const {state,element}=await page(t,visitor,[],{handle:path=>{
  if(path.includes('signInWithPassword'))return Response.json({idToken:'short-lived'})
  if(path.includes('lookup'))return Response.json({users:[{emailVerified:true}]})
  if(path==='/auth/email')return wait.promise
  throw Error('Unexpected request')
 }})
 const task=element('form').onsubmit({preventDefault(){}})
 await settle()
 assert.equal(state.calls.at(-1).path,'/auth/email')
 element('.emailSheet').isConnected=false
 wait.resolve(Response.json({ok:true,returnTo:'/#account'}))
 await task
 assert.equal(state.reloaded,false)
})

test('late profile replies cannot populate a detached page',async t=>{
 const wait=Promise.withResolvers()
 const {state,element}=await page(t,{...owner,service:'live'},[],{handle:()=>wait.promise})
 element('.accountPage').isConnected=false
 wait.resolve(Response.json({orders:[{id:crypto.randomUUID(),state:'free',title:'Private',created:Date.now(),expires:Date.now()+1000}]}))
 await settle()
 assert.equal(state.rows,undefined)
})

test('the first-card offer follows the account and keeps test checkout and invite previews separate',t=>{
 const price={}
 const live={...owner,service:'live',firstFree:true,price:199}
 install(t,'document',{getElementById:id=>id==='shopPrice'?price:{},querySelector:()=>({}),querySelectorAll:()=>[]})
 install(t,'location',{hash:'#create/chat'})
 shopHome({...live,account:null})
 assert.equal(price.innerHTML,'<strong>Your first card is free with a Google account.</strong>')
 shopHome(live)
 assert.equal(price.innerHTML,'<strong>Your first card is free.</strong>')
 assert.equal(price.hidden,false)
 assert.match(gate(live),/first card is free.*Then CHF 1\.99 per card.*Three edits.*30-day.*download/)
 assert.match(agreement(live),/acceptTerms.*free card/)
 assert.doesNotMatch(agreement(live),/payment|checkout|Stripe/)
 const redeemed={...live,firstFree:false}
 shopHome(redeemed)
 assert.equal(price.innerHTML,'')
 assert.equal(price.hidden,true)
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
 assert.equal(nodes.shopPrice.hidden,true)
 assert.equal(nodes.shopPrice.innerHTML,'')
 assert.match(nodes.shopSupport.innerHTML,/href="\/impressum\?lang=en">Seller &amp; contact.*mailto:support@example.test/)
 assert.match(gate(live),/CHF 1\.99.*30-day/)
 assert.match(gate({...live,prepay:true}),/CHF 1\.99 per card.*Review the plan before you pay/)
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

test('guest page shows preview controls and ends the session without requesting orders',async t=>{
 const {account,host,element,state}=await page(t,guest)
 assert.match(account.accountControls(),/>Guest</)
 assert.match(host.innerHTML,/Private <em>preview/)
 assert.match(host.innerHTML,/Leave preview/)
 assert.match(host.innerHTML,/#create\/new/)
 assert.match(element('.accountIdentity').textContent,/Guest access.*Leave preview.*reopen your drafts/)
 assert.doesNotMatch(host.innerHTML,/Google|Sign out|orders|purchases|guest:sample/i)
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

test('the preview owner retains their profile page and Google sign-in',async t=>{
 const {account,host,element,state}=await page(t,owner)
 assert.match(account.accountControls(),/>Account</)
 assert.match(host.innerHTML,/Sign out/)
 assert.doesNotMatch(host.innerHTML,/Leave preview|orders|purchases/i)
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
 assert.match(nodes.account.innerHTML,/href="#profile".*Guest/)
 assert.doesNotMatch(policy('terms',signedIn),/impressum|CHF|Sales haven’t opened/)
})
