import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,createHmac} from 'node:crypto'
import worker from './cloudflare.js'
import {policy} from '../public/make/shop.js'
import {services} from '../dev.mjs'

const origin='https://postcard.example'
const uuid=()=>crypto.randomUUID()
const hash=value=>createHash('sha256').update(value).digest('base64url')
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const card={
 title:'Day trip',name:'Alex',sign:'Lou',theme:'pine',photos:[],
 pages:['cover','end'].map(type=>({type,title:'Day trip',text:'Hi',surprise:'',pics:[]}))
}

// Go through the published Worker entry point, including session lookup and
// request guards. Only Google provisioning and outgoing Stripe calls are mocked.
async function setup(){
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'public',SAMPLES:{get:async()=>null},
  GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture-google-secret',
  OPENAI_API_KEY:'fixture-openai-secret',STRIPE_MODE:'test',
  STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',
  ASSETS:{fetch:async()=>new Response('Home',{headers:{'Content-Type':'text/html'}})}
 })
 await env.setup()
 async function dispatch(path,options={}){
  const tasks=[]
  const res=await worker.fetch(new Request(origin+path,options),env,{waitUntil:p=>tasks.push(p)})
  await Promise.all(tasks)
  return res
 }
 const config=async(cookie='')=>(await dispatch('/api/config',{headers:{cookie}})).json()
 async function post(name,value,session={},extra={}){
  const headers=new Headers({'Content-Type':'application/json',Origin:origin,...session})
  for(const [key,v] of Object.entries(extra))v==null?headers.delete(key):headers.set(key,v)
  return dispatch('/api/'+name,{method:'POST',headers,body:JSON.stringify(value)})
 }
 async function signIn(name){
  const token=hash(uuid()),owner='google:'+hash(name),email=name+'@example.test'
  env.TESTER_EMAILS=[env.TESTER_EMAILS,email].filter(Boolean).join(',')
  await sql(env,'INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
   hash(token),owner,email,name,Date.now()+3600000).run()
  const cookie='__Host-dearly-session='+token
  const {account}=await config(cookie)
  assert.deepEqual(account,{scope:owner,name,email})
  return {cookie,'X-Dearly-Account':account.scope}
 }
 async function seed(owner,state='paid',service='test',expires=Date.now()+3600000){
  const id=uuid(),token=uuid()
  await sql(env,'INSERT INTO creator_orders(id,owner,digest,title,state,token,service,created,expires) VALUES (?,?,?,?,?,?,?,?,?)',
   id,owner,'digest',card.title,state,token,service,Date.now(),expires).run()
  await env.BUCKET.put('cards/'+id,JSON.stringify(card))
  return {id,token}
 }
 return {env,dispatch,config,post,signIn,seed}
}

test('support links work without a seller address and cannot enable live payments',async()=>{
 const {env,config}=await setup()
 env.SUPPORT_EMAIL='  hello@example.test  '
 const guest=await config()
 assert.equal(guest.supportEmail,'hello@example.test')
 for(const page of ['privacy','terms']){
  const html=policy(page,guest)
  assert.ok(html.includes('href="mailto:hello@example.test"'))
  assert.doesNotMatch(html,/<address>|undefined/)
 }
 Object.assign(env,{STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',ENABLE_SALES:'yes',SELLER_NAME:'Example'})
 const paused=await config()
 assert.equal(paused.service,'disabled')
 assert.equal(paused.supportEmail,guest.supportEmail)
 assert.equal(paused.seller,undefined)
 env.SELLER_ADDRESS='Test Street 1'
 env.SUPPORT_EMAIL='hello@example.test?bcc=other@example.test'
 const invalid=await config()
 assert.equal(invalid.service,'disabled')
 assert.equal(invalid.supportEmail,undefined)
 assert.equal(invalid.address,undefined)
 assert.doesNotMatch(policy('terms',invalid),/mailto:/)
 env.SUPPORT_EMAIL=guest.supportEmail
 const live=await config()
 assert.equal(live.service,'live')
 assert.equal(live.address,env.SELLER_ADDRESS)
 assert.ok(policy('privacy',live).includes('href="mailto:hello@example.test"'))
})

test('the public Worker serves the storefront, but sales require a configured API and matching Stripe environment',async()=>{
 const {env,dispatch,config,post,signIn}=await setup()
 const page=await dispatch('/')
 assert.equal(page.status,200)
 assert.match(page.headers.get('cache-control'),/no-store/)
 assert.equal(page.headers.get('referrer-policy'),'no-referrer')
 const guest=await config()
 assert.equal(guest.public,true)
 assert.equal(guest.account,null)
 assert.equal(guest.service,'test')
 assert.doesNotMatch(JSON.stringify(guest),/fixture|sk_test|whsec_/)
 const sender=await signIn('lou')
 assert.equal((await post('checkout',{expected:'demo',id:uuid(),card,acceptTerms:true},sender)).status,409)
 for(const key of ['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_MODE','OPENAI_API_KEY','SAMPLES','BUCKET']){
  const original=env[key]
  delete env[key]
  assert.equal((await config()).service,'disabled',key)
  assert.equal((await post('studio',{},sender)).status,503,key)
  assert.equal((await post('checkout',{expected:'demo'},sender)).status,503,key)
  env[key]=original
 }
 env.STRIPE_MODE='live'
 assert.equal((await config()).service,'disabled')
 env.STRIPE_SECRET_KEY='sk_live_fixture'
 assert.equal((await config()).service,'disabled')
 Object.assign(env,{SELLER_NAME:'Example',SELLER_ADDRESS:'Example 1',SUPPORT_EMAIL:'support@example.test'})
 assert.equal((await config()).service,'disabled')
 env.ENABLE_SALES='yes'
 assert.equal((await config()).service,'live')
 delete env.GOOGLE_CLIENT_SECRET
 assert.equal((await dispatch('/api/config')).status,503)
 env.APP_ORIGIN='https://another.example'
 assert.equal((await dispatch('/')).status,404)
 delete env.DEARLY_MODE
 assert.equal((await dispatch('/')).status,403)
})

test('login, origin and matching account scope are required for creator requests and order history',async()=>{
 const {post,signIn,dispatch}=await setup()
 for(const path of ['orders','order','delete','checkout','studio','voice','realtime']){
  assert.equal((await post(path,{})).status,401,path)
 }
 const alice=await signIn('alice'),bob=await signIn('bob')
 assert.equal((await post('orders',{},alice,{Origin:null})).status,403)
 assert.equal((await post('orders',{},alice,{Origin:'https://another.example'})).status,403)
 assert.equal((await post('orders',{},alice,{'X-Dearly-Account':null})).status,401)
 assert.equal((await post('orders',{},alice,{cookie:bob.cookie})).status,401)
 assert.equal((await post('assist',{},alice)).status,404)
 assert.equal((await dispatch('/auth/logout',{method:'POST',headers:{Origin:origin,cookie:alice.cookie}})).status,200)
 assert.equal((await post('orders',{},alice)).status,401)
 assert.equal((await post('orders',{},bob)).status,200)
})

test('only active, paid cards from the current payment environment are available by share token',async()=>{
 const {signIn,seed,post}=await setup()
 const sender=await signIn('sender'),owner=sender['X-Dearly-Account']
 for(const [state,mode,expires] of [['demo','demo'],['paid','live'],['pending','test'],['paid','test',1]]){
  const {token}=await seed(owner,state,mode,expires)
  assert.equal((await post('open',{token})).status,404)
 }
 const {id,token}=await seed(owner)
 assert.equal((await post('open',{token:id})).status,404)
 const opened=await post('open',{token})
 assert.deepEqual(await opened.json(),card)
 assert.match(opened.headers.get('cache-control'),/no-store/)
 const {orders}=await (await post('orders',{},sender)).json()
 assert.deepEqual(orders.map(o=>o.id),[id])
 assert.ok(!JSON.stringify(orders).includes(token))
})

test('test checkout, Stripe return and delivery stay scoped to the sender until shared or deleted',async t=>{
 const {env,signIn,post}=await setup()
 const sender=await signIn('lou'),other=await signIn('sam'),id=uuid()
 const session={id:'cs_test_fixture',url:'https://checkout.stripe.com/c/pay/fixture',status:'open',payment_status:'unpaid',
  amount_total:1000,mode:'payment',currency:'chf',client_reference_id:id,livemode:false}
 const stripe=t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 const checkout={id,expected:'test',email:'ignored@example.test',card:{...card,interview:'private',pages:card.pages.map(p=>({...p,transcript:'private'}))}}
 assert.equal((await post('checkout',checkout,sender)).status,422)
 assert.equal(stripe.mock.callCount(),0)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 const purchase=await post('checkout',{...checkout,acceptTerms:true},sender)
 assert.deepEqual(await purchase.json(),{url:session.url})
 const [url,{body}]=stripe.mock.calls[0].arguments
 assert.equal(url,'https://api.stripe.com/v1/checkout/sessions')
 assert.equal(body.get('success_url'),origin+'/#order/'+id)
 assert.equal(body.get('customer_email'),'lou@example.test')
 assert.equal(body.get('payment_intent_data[receipt_email]'),'lou@example.test')
 const order=async()=>(await post('order',{id},sender)).json()
 const history=async person=>(await (await post('orders',{},person)).json()).orders
 const pending=await order()
 assert.equal(pending.state,'pending')
 assert.equal(pending.token,null)
 assert.equal(pending.url,session.url)
 assert.deepEqual((await history(sender)).map(o=>[o.id,o.state]),[[id,'pending']])
 assert.equal((await post('delete',{id},sender)).status,409)
 Object.assign(session,{payment_status:'paid',status:'complete',payment_intent:'pi_test_order'})
 const paid=await order()
 assert.equal(paid.state,'paid')
 assert.ok(paid.token)
 assert.equal((await order()).token,paid.token)
 const [entry]=await history(sender)
 assert.equal(entry.title,card.title)
 assert.equal(entry.state,'paid')
 assert.ok(!Object.hasOwn(entry,'token'))
 assert.deepEqual(await history(other),[])
 for(const path of ['order','delete'])assert.equal((await post(path,{id},other)).status,404)
 assert.deepEqual(await (await post('open',{token:paid.token})).json(),card)
 assert.equal((await post('delete',{id},sender)).status,200)
 assert.equal((await post('open',{token:paid.token})).status,404)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 assert.deepEqual(await history(sender),[])
})

test('Stripe can notify the Worker without a browser session, while unsigned notifications are rejected',async()=>{
 const {env,post}=await setup()
 const event={type:'checkout.session.completed',livemode:false,data:{object:{}}}
 const stamp=Math.floor(Date.now()/1000)
 const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(stamp+'.'+JSON.stringify(event)).digest('hex')
 assert.equal((await post('stripe-hook',event,{},{Origin:null})).status,403)
 const response=await post('stripe-hook',event,{},{Origin:null,'Stripe-Signature':'t='+stamp+',v1='+mac})
 assert.deepEqual(await response.json(),{received:true})
})

test('scheduled cleanup revokes expired sessions and cards while preserving current customer data',async()=>{
 const {env,signIn,seed,post}=await setup()
 const earlier=await signIn('earlier')
 await sql(env,'UPDATE customer_sessions SET expires=0').run()
 const current=await signIn('current'),owner=current['X-Dearly-Account']
 const expired=await seed(owner,'paid','test',0),kept=await seed(owner)
 const tasks=[]
 await worker.scheduled({},env,{waitUntil:p=>tasks.push(p)})
 await Promise.all(tasks)
 assert.equal(await env.BUCKET.get('cards/'+expired.id),null)
 assert.equal((await sql(env,'SELECT COUNT(*) AS n FROM customer_sessions').first()).n,1)
 assert.equal((await post('orders',{},earlier)).status,401)
 assert.equal((await post('orders',{},current)).status,200)
 assert.equal((await post('open',{token:kept.token})).status,200)
})

test('removing a tester stops creator access without breaking delivery',async t=>{
 const {env,signIn,config,post,seed}=await setup()
 const sender=await signIn('invited')
 const {token}=await seed(sender['X-Dearly-Account'])
 env.TESTER_EMAILS='other@example.test'
 const publicConfig=await config(sender.cookie)
 assert.equal(publicConfig.account,null)
 assert.doesNotMatch(JSON.stringify(publicConfig),/other@example\.test/)
 const external=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected provider request')})
 for(const path of ['orders','order','delete','checkout','studio','voice','realtime']){
  assert.equal((await post(path,{},sender)).status,401,path)
 }
 assert.equal((await post('open',{token})).status,200)
 assert.equal(external.mock.callCount(),0)
})

test('private walkthrough serves only sign-in until invited, always disables billing and delivery',async t=>{
 const {env,dispatch,post,signIn,config}=await setup()
 Object.assign(env,{DEARLY_MODE:'walkthrough',STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',
  ENABLE_SALES:'yes',SUPPORT_EMAIL:'support@example.test',SELLER_NAME:'Example',SELLER_ADDRESS:'Test Street 1'})
 const guest=await dispatch('/')
 assert.equal(guest.status,200)
 assert.match(guest.headers.get('x-robots-tag'),/noindex/)
 const html=await guest.text()
 assert.match(html,/Sign in with Google/)
 assert.doesNotMatch(html,/Test Street|example.test|fixture|Home|<script/)
 assert.equal((await dispatch('/auth/login')).status,303)
 assert.equal((await dispatch('/make/google-sign-in.png')).status,200)
 for(const path of ['/api/config','/make/walk.js','/gallery/stories.json','/media/fan.webp','/index.html']){
  assert.equal((await dispatch(path)).status,401,path)
 }
 const alice=await signIn('alice')
 const me=await config(alice.cookie)
 assert.equal(me.service,'walkthrough')
 assert.equal(me.address,undefined)
 assert.equal(me.seller,undefined)
 const page=await dispatch('/',{headers:{cookie:alice.cookie}})
 assert.equal(await page.text(),'Home')
 assert.match(page.headers.get('cache-control'),/no-store/)
 const provider=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected provider request')})
 for(const path of ['open','assist','checkout','stripe-hook','orders','order','delete']){
  assert.equal((await post(path,{expected:'walkthrough',acceptTerms:true,card},alice)).status,404,path)
 }
 for(const path of ['voice','studio','realtime']){
  assert.equal((await post(path,{},alice,{'X-Dearly-Account':null})).status,401,path)
  assert.equal((await post(path,{},alice,{Origin:'https://other.example'})).status,403,path)
 }
 assert.equal(provider.mock.callCount(),0)
 delete env.TESTER_EMAILS
 assert.equal((await dispatch('/api/config',{headers:alice})).status,401)
 assert.match(await (await dispatch('/',{headers:alice})).text(),/Sign in with Google/)
})

test('invited creators can use voice and the writer before connecting Stripe',async t=>{
 const {env,post,signIn}=await setup()
 env.DEARLY_MODE='walkthrough'
 delete env.STRIPE_MODE
 delete env.STRIPE_SECRET_KEY
 delete env.STRIPE_WEBHOOK_SECRET
 const user=await signIn('author')
 const draft=uuid()
 const offer='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  calls.push(url)
  if(url.endsWith('/realtime/calls'))return new Response(offer)
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({name:'',sign:'',albums:[],question:'Who is it for?'})}]}]})
 })
 const voice=await post('realtime',{draft,offer},user)
 assert.equal(voice.status,200)
 assert.equal((await voice.json()).answer,offer)
 const studio=await post('studio',{draft,messages:['I have two photos.'],ratios:[]},user)
 assert.equal(studio.status,200)
 assert.equal((await studio.json()).question,'Who is it for?')
 assert.deepEqual(calls,['https://api.openai.com/v1/realtime/calls','https://api.openai.com/v1/responses'])
})
