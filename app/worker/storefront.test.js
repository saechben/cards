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
  VOICE_CUTOFF:{create:async()=>({id:'test'})},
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
 const config=async(cookie='',query='')=>(await dispatch('/api/config'+query,{headers:{cookie}})).json()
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
 const bookmark=await config('','?stripe=test')
 assert.equal(bookmark.service,'disabled')
 assert.equal(bookmark.firstFree,false)
 assert.equal(live.service,'live')
 assert.equal(live.imprint,true)
 assert.equal(live.address,undefined)
 assert.equal(live.seller,undefined)
 assert.ok(policy('privacy',live).includes('href="mailto:hello@example.test"'))
})

test('only the dedicated live imprint discloses seller details, in either language',async()=>{
 const {env,dispatch,config,signIn}=await setup()
 Object.assign(env,{SELLER_NAME:'Example & Co',SELLER_ADDRESS:'Test Street 1\n<City>',SUPPORT_EMAIL:'hello@example.test'})
 const {cookie}=await signIn('sam')
 const page='/impressum'
 assert.equal((await dispatch(page)).status,404)
 Object.assign(env,{STRIPE_MODE:'live',STRIPE_SECRET_KEY:'rk_live_fixture'})
 assert.equal((await dispatch(page)).status,404)
 env.ENABLE_SALES='yes'
 for(const client of [await config(),await config(cookie),await config('','?stripe=test')]){
  assert.equal(client.imprint,true)
  assert.doesNotMatch(JSON.stringify(client),/Test Street|Example & Co/)
 }
 for(const [lang,title] of [['de','Impressum'],['en','Seller &amp; contact']]){
  const res=await dispatch(page+'?lang='+lang)
  assert.equal(res.status,200)
  assert.match(res.headers.get('Cache-Control'),/no-store/)
  assert.match(res.headers.get('X-Robots-Tag'),/noindex/)
  const body=await res.text()
  assert.ok(body.includes('<h1>'+title+'</h1>'))
  assert.match(body,/Example &amp; Co/)
  assert.match(body,/Test Street 1\n&lt;City&gt;/)
  assert.match(body,/mailto:hello@example.test/)
  assert.doesNotMatch(body,/<City>|<script|fixture/)
 }
 assert.equal(await (await dispatch(page,{method:'HEAD'})).text(),'')
 assert.equal((await dispatch(page,{method:'POST'})).status,405)
 env.DEARLY_MODE='walkthrough'
 assert.doesNotMatch(await (await dispatch(page,{headers:{cookie}})).text(),/Test Street/)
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

test('only delivered cards from the current payment environment are available by share token',async()=>{
 const {signIn,seed,post}=await setup()
 const sender=await signIn('sender'),owner=sender['X-Dearly-Account']
 for(const [state,mode,expires] of [['demo','demo'],['paid','live'],['pending','test'],['paid','test',1],['free','live'],['free_pending','test'],['free','test',1]]){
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

test('checkout rejects a malformed or remote stamp before saving the card or contacting Stripe',async t=>{
 const {env,post,signIn}=await setup()
 const sender=await signIn('author')
 const provider=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 for(const stampPhoto of ['https://example.test/a.jpg','data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==',
  'data:image/jpeg;base64,/9j/AAAA','data:image/jpeg;base64,/9j/'+'A'.repeat(400000)+'AAAA/9k=',null,[]]){
  const id=uuid()
  const result=await post('checkout',{id,expected:'test',acceptTerms:true,card:{...card,stationery:'postcard-v1',stampPhoto}},sender)
  assert.equal(result.status,400)
  assert.equal(await env.BUCKET.get('cards/'+id),null)
 }
 assert.equal(provider.mock.callCount(),0)
})

const freeRequest=()=>({id:uuid(),expected:'test',card,acceptTerms:true,firstFree:true})
test('verified email and Google sessions share one offer but cannot see each other’s orders',async()=>{
 const {env,signIn,config,post}=await setup()
 const google=await signIn('author')
 Object.assign(env,{FIREBASE_PROJECT_ID:'example-project',FIREBASE_WEB_API_KEY:'AIza'+'x'.repeat(35),
  AUTH_LIMITER:{limit:async()=>({success:true})}})
 const token=hash(uuid()),owner='email:'+hash('author-id')
 await sql(env,'INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
  hash(token),owner,'author@example.test','',Date.now()+3600000).run()
 const email={cookie:'__Host-dearly-session='+token,'X-Dearly-Account':owner}
 const request=freeRequest(),{id}=request
 assert.equal((await config(email.cookie)).firstFree,true)
 assert.equal((await post('checkout',{...request,email:'forged@example.test'},email)).status,200)
 assert.equal((await config(google.cookie)).firstFree,false)
 assert.equal((await post('checkout',freeRequest(),google)).status,409)
 assert.equal((await post('order',{id},google)).status,404)
 assert.deepEqual((await (await post('orders',{},google)).json()).orders,[])
 assert.equal((await post('order',{id},email)).status,200)
 delete env.FIREBASE_PROJECT_ID
 assert.equal((await post('order',{id},email)).status,401)
})

test('one approved card per Google account gets a 30-day link without Stripe, even after signing in again',async t=>{
 const {env,signIn,config,post}=await setup()
 const sender=await signIn('author'),other=await signIn('other')
 const request=freeRequest(),{id}=request
 const stripe=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 assert.equal((await config()).firstFree,true)
 assert.equal((await config(sender.cookie)).firstFree,true)
 assert.equal((await post('checkout',request)).status,401)
 assert.equal((await post('checkout',{...request,acceptTerms:false},sender)).status,422)
 assert.equal((await post('checkout',{...request,firstFree:'yes'},sender)).status,400)
 assert.equal((await post('checkout',{...request,card:{...card,pages:[]}},sender)).status,400)
 assert.equal((await config(sender.cookie)).firstFree,true)
 const start=Date.now()
 const claim=()=>post('checkout',{...request,card:{...card,interview:'private'}},sender)
 for(const response of await Promise.all([claim(),claim()]))assert.deepEqual(await response.json(),{id})
 const order=async()=>(await post('order',{id},sender)).json()
 const {state,token,expires}=await order()
 assert.equal(state,'free')
 assert.ok(token&&expires>=start+30*86400000&&expires<=Date.now()+30*86400000)
 assert.deepEqual(await (await claim()).json(),{id})
 assert.equal((await order()).token,token)
 assert.equal((await post('checkout',{...request,card:{...card,title:'Different'}},sender)).status,409)
 assert.equal((await post('checkout',{...request,firstFree:false},sender)).status,409)
 assert.equal((await post('checkout',request,other)).status,409)
 for(const path of ['order','delete'])assert.equal((await post(path,{id},other)).status,404)
 assert.deepEqual(await (await post('open',{token})).json(),card)
 const {orders}=await (await post('orders',{},sender)).json()
 assert.deepEqual(orders.map(o=>[o.id,o.state]),[[id,'free']])
 assert.ok(!JSON.stringify(orders).includes(token))
 assert.equal((await post('delete',{id},sender)).status,200)
 assert.equal((await post('open',{token})).status,404)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 const returning=await signIn('author')
 assert.equal((await config(returning.cookie)).firstFree,false)
 assert.equal((await post('checkout',request,returning)).status,409)
 assert.equal((await post('checkout',freeRequest(),returning)).status,409)
 assert.equal((await config(other.cookie)).firstFree,true)
 assert.equal(stripe.mock.callCount(),0)
 // Subsequent paid orders still use the server price.
 const second=uuid()
 stripe.mock.mockImplementation(async()=>Response.json({id:'cs_test_second',url:'https://checkout.stripe.com/c/pay/second',
  status:'open',payment_status:'unpaid',amount_total:199,mode:'payment',currency:'chf',client_reference_id:second,livemode:false}))
 const paid=await post('checkout',{...request,id:second,firstFree:false,expectedAmount:199},returning)
 assert.equal((await paid.json()).url,'https://checkout.stripe.com/c/pay/second')
 assert.equal(stripe.mock.calls[0].arguments[1].body.get('line_items[0][price_data][unit_amount]'),'199')
})

test('two drafts racing for the same benefit release only one link and cleanup never reissues it',async()=>{
 const {env,signIn,config,post}=await setup()
 const sender=await signIn('author'),requests=[freeRequest(),freeRequest()]
 const original=env.BUCKET.put,ready=Promise.withResolvers()
 let writes=0
 env.BUCKET.put=async(...args)=>{
  if(++writes===2)ready.resolve()
  await ready.promise
  await original(...args)
 }
 const results=await Promise.all(requests.map(r=>post('checkout',r,sender)))
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
 const {orders}=await (await post('orders',{},sender)).json()
 assert.equal(orders.length,1)
 assert.equal(orders[0].id,requests[results.findIndex(r=>r.ok)].id)
 await sql(env,'UPDATE creator_orders SET expires=0').run()
 const tasks=[]
 await worker.scheduled({},env,{waitUntil:p=>tasks.push(p)})
 await Promise.all(tasks)
 for(const {id} of requests)assert.equal(await env.BUCKET.get('cards/'+id),null)
 assert.equal((await config(sender.cookie)).firstFree,false)
 assert.equal((await post('checkout',freeRequest(),sender)).status,409)
})

test('failed uploads keep the offer and retry the same snapshot without starting a payment',async t=>{
 const {env,signIn,config,post}=await setup()
 const sender=await signIn('author'),request=freeRequest()
 const put=t.mock.method(env.BUCKET,'put')
 put.mock.mockImplementationOnce(async()=>{throw Error('storage unavailable')})
 assert.equal((await post('checkout',request,sender)).status,500)
 assert.equal((await config(sender.cookie)).firstFree,true)
 assert.deepEqual((await (await post('orders',{},sender)).json()).orders,[])
 assert.equal((await post('order',{id:request.id},sender)).status,404)
 assert.equal((await post('checkout',{...request,firstFree:false},sender)).status,409)
 assert.equal((await post('checkout',request,sender)).status,200)
 assert.equal((await config(sender.cookie)).firstFree,false)
})

test('free checkout respects the launch gates and separates test from live receipts',async()=>{
 const {env,signIn,config,post}=await setup()
 const sender=await signIn('author'),request=freeRequest()
 env.DEARLY_MODE='walkthrough'
 assert.equal((await config(sender.cookie)).firstFree,false)
 assert.equal((await post('checkout',request,sender)).status,404)
 env.DEARLY_MODE='public'
 env.FIRST_CARD_FREE='no'
 assert.equal((await config()).firstFree,false)
 assert.equal((await post('checkout',request,sender)).status,409)
 delete env.FIRST_CARD_FREE
 assert.equal((await post('checkout',request,sender)).status,200)
 assert.equal((await config(sender.cookie)).firstFree,false)
 Object.assign(env,{STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',SELLER_NAME:'Example',SELLER_ADDRESS:'Test',SUPPORT_EMAIL:'support@example.test'})
 const live={...freeRequest(),expected:'live'}
 assert.equal((await config(sender.cookie)).firstFree,false)
 assert.equal((await post('checkout',live,sender)).status,503)
 env.ENABLE_SALES='yes'
 assert.equal((await config(sender.cookie)).firstFree,true)
 assert.equal((await post('order',{id:request.id},sender)).status,404)
 assert.equal((await post('checkout',live,sender)).status,200)
 assert.equal((await config(sender.cookie)).firstFree,false)
})

test('test checkout, Stripe return and delivery stay scoped to the sender until shared or deleted',async t=>{
 const {env,signIn,post,config}=await setup()
 const sender=await signIn('lou'),other=await signIn('sam'),id=uuid()
 const session={id:'cs_test_fixture',url:'https://checkout.stripe.com/c/pay/fixture',status:'open',payment_status:'unpaid',
  amount_total:199,mode:'payment',currency:'chf',client_reference_id:id,livemode:false}
 const stripe=t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 // A single red pixel, independent of the visible photo set.
 const stampPhoto='data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCfAEKK/9k='
 const delivery={...card,stationery:'postcard-v1',stampPhoto}
 const checkout={id,expected:'test',expectedAmount:199,email:'ignored@example.test',card:{...delivery,interview:'private',pages:card.pages.map(p=>({...p,transcript:'private'}))}}
 assert.equal((await post('checkout',checkout,sender)).status,422)
 assert.equal(stripe.mock.callCount(),0)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 const purchase=await post('checkout',{...checkout,acceptTerms:true},sender)
 assert.deepEqual(await purchase.json(),{url:session.url})
 const [url,{body}]=stripe.mock.calls[0].arguments
 assert.equal(url,'https://api.stripe.com/v1/checkout/sessions')
 assert.equal(body.get('success_url'),origin+'/#order/'+id)
 assert.equal(body.get('customer_email'),'lou@example.test')
 assert.ok(![...body.values()].some(value=>value.includes(stampPhoto)))
 assert.equal(body.get('payment_intent_data[receipt_email]'),'lou@example.test')
 const order=async()=>(await post('order',{id},sender)).json()
 const history=async person=>(await (await post('orders',{},person)).json()).orders
 const pending=await order()
 assert.equal(pending.state,'pending')
 assert.equal((await config(sender.cookie)).firstFree,true)
 assert.equal((await post('checkout',{...checkout,acceptTerms:true,firstFree:true},sender)).status,409)
 assert.equal(pending.token,null)
 assert.equal(pending.url,session.url)
 assert.deepEqual((await history(sender)).map(o=>[o.id,o.state]),[[id,'pending']])
 assert.equal((await post('delete',{id},sender)).status,409)
 Object.assign(session,{payment_status:'paid',status:'complete',payment_intent:'pi_test_order'})
 const paid=await order()
 assert.equal(paid.state,'paid')
 assert.equal((await config(sender.cookie)).firstFree,false)
 assert.ok(paid.token)
 assert.equal((await order()).token,paid.token)
 const [entry]=await history(sender)
 assert.equal(entry.title,card.title)
 assert.equal(entry.state,'paid')
 assert.ok(!Object.hasOwn(entry,'token'))
 assert.ok(!Object.hasOwn(entry,'stampPhoto'))
 assert.deepEqual(await history(other),[])
 for(const path of ['order','delete'])assert.equal((await post(path,{id},other)).status,404)
 assert.deepEqual(await (await post('open',{token:paid.token})).json(),delivery)
 assert.equal((await post('delete',{id},sender)).status,200)
 assert.equal((await post('open',{token:paid.token})).status,404)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 assert.deepEqual(await history(sender),[])
})

test('Stripe can notify the Worker without a browser session but never converts a free delivery',async()=>{
 const {env,post,signIn}=await setup()
 const sender=await signIn('author'),request=freeRequest(),{id}=request
 assert.equal((await post('checkout',request,sender)).status,200)
 const original=await (await post('order',{id},sender)).json()
 const event={type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_other',client_reference_id:id,livemode:false,
  status:'complete',payment_status:'paid',payment_intent:'pi_test_other',mode:'payment',currency:'chf',amount_total:199}}}
 const stamp=Math.floor(Date.now()/1000)
 const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(stamp+'.'+JSON.stringify(event)).digest('hex')
 assert.equal((await post('stripe-hook',event,{},{Origin:null})).status,403)
 const response=await post('stripe-hook',event,{},{Origin:null,'Stripe-Signature':'t='+stamp+',v1='+mac})
 assert.deepEqual(await response.json(),{received:true})
 assert.deepEqual(await (await post('order',{id},sender)).json(),original)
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

test('private walkthrough serves only sign-in until invited and blocks live billing and delivery',async t=>{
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

test('the private sandbox is opt-in and a signed test webhook delivers the order exactly once',async t=>{
 const {env,post,signIn,config}=await setup()
 Object.assign(env,{DEARLY_MODE:'walkthrough',STRIPE_TESTER_EMAIL:'lou@example.test'})
 const sender=await signIn('lou'),id=uuid()
 const session={id:'cs_test_private',url:'https://checkout.stripe.com/c/pay/private',status:'open',payment_status:'unpaid',
  amount_total:199,mode:'payment',currency:'chf',client_reference_id:id,livemode:false}
 const stripe=t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 for(const query of ['','?stripe=live'])assert.equal((await config(sender.cookie,query)).service,'walkthrough')
 const sandbox=await config(sender.cookie,'?stripe=test')
 assert.equal(sandbox.service,'test')
 assert.equal(sandbox.privateSandbox,true)
 assert.equal(sandbox.firstFree,false)
 assert.deepEqual(sandbox.usage.cards,{limit:5,remaining:5})
 assert.doesNotMatch(JSON.stringify(sandbox),/sk_test|whsec_|STRIPE_TESTER_EMAIL/)
 const checkout={id,expected:'test',expectedAmount:199,card,acceptTerms:true}
 assert.equal((await post('checkout',{...checkout,firstFree:true},sender)).status,409)
 assert.equal((await post('checkout',{...checkout,acceptTerms:false},sender)).status,422)
 assert.equal((await post('checkout',checkout,sender,{Origin:null})).status,403)
 assert.equal((await post('checkout',checkout,sender,{'X-Dearly-Account':null})).status,401)
 assert.equal(stripe.mock.callCount(),0)
 assert.deepEqual(await (await post('checkout',checkout,sender)).json(),{url:session.url})
 const [url,{body}]=stripe.mock.calls[0].arguments
 assert.equal(url,'https://api.stripe.com/v1/checkout/sessions')
 assert.equal(body.get('success_url'),origin+'/?stripe=test#order/'+id)
 assert.equal(body.get('cancel_url'),origin+'/?stripe=test#create/preview')
 assert.equal(body.get('allowed_payment_method_types[0]'),'card')
 assert.match(body.get('custom_text[submit][message]'),/No real charge.*signed-in test account/)
 assert.equal(body.get('line_items[0][price_data][unit_amount]'),'199')
 assert.equal(body.get('line_items[0][price_data][currency]'),'chf')
 const event={type:'checkout.session.completed',livemode:false,data:{object:{...session,
  status:'complete',payment_status:'paid',payment_intent:'pi_test_private'}}}
 const notify=value=>{
  const stamp=Math.floor(Date.now()/1000)
  const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(stamp+'.'+JSON.stringify(value)).digest('hex')
  return post('stripe-hook',value,{},{Origin:null,'Stripe-Signature':'t='+stamp+',v1='+mac})
 }
 assert.equal((await post('stripe-hook',event,{},{Origin:null})).status,403)
 assert.equal((await notify({...event,livemode:true})).status,403)
 const history=async()=>(await (await post('orders',{},sender)).json()).orders.map(o=>[o.id,o.state])
 assert.deepEqual(await history(),[[id,'pending']])
 const order=async()=>(await post('order',{id},sender)).json()
 assert.deepEqual(await (await notify(event)).json(),{received:true})
 const paid=await order()
 assert.equal(paid.state,'paid')
 assert.ok(paid.token)
 assert.equal((await notify(event)).status,200)
 assert.deepEqual(await order(),paid)
 assert.deepEqual(await history(),[[id,'paid']])
 assert.equal(stripe.mock.callCount(),1)
 const open=()=>post('open',{token:paid.token},{cookie:sender.cookie})
 assert.deepEqual(await (await open()).json(),card)
 assert.equal((await post('delete',{id},sender)).status,200)
 assert.equal((await open()).status,404)
 assert.deepEqual(await history(),[])
 assert.equal((await config(sender.cookie)).service,'walkthrough')
})

test('staged live notifications and sandbox notifications require separate signatures and cannot enable live sales',async t=>{
 const {env,post,signIn,config}=await setup()
 Object.assign(env,{DEARLY_MODE:'walkthrough',STRIPE_TESTER_EMAIL:'lou@example.test',
  STRIPE_LIVE_SECRET_KEY:'rk_live_fixture',STRIPE_LIVE_WEBHOOK_SECRET:'whsec_live_fixture',
  SELLER_NAME:'Example',SELLER_ADDRESS:'Test',SUPPORT_EMAIL:'support@example.test',ENABLE_SALES:'yes'})
 const user=await signIn('lou')
 const external=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 const sandbox=await config(user.cookie,'?stripe=test')
 assert.equal(sandbox.service,'test')
 assert.equal(sandbox.address,undefined)
 assert.equal((await config(user.cookie)).service,'walkthrough')
 assert.equal((await post('checkout',{id:uuid(),expected:'live',expectedAmount:199,acceptTerms:true,card},user)).status,409)
 const notify=(secret,live)=>{
  const value={type:'charge.refunded',livemode:live,data:{object:{livemode:live,refunded:true,payment_intent:'pi_shared'}}}
  const stamp=Math.floor(Date.now()/1000)
  const mac=createHmac('sha256',secret).update(stamp+'.'+JSON.stringify(value)).digest('hex')
  return post('stripe-hook',value,{},{Origin:null,'Stripe-Signature':'t='+stamp+',v1='+mac})
 }
 const refunds=async()=>(await sql(env,'SELECT service FROM creator_refunds ORDER BY service').all()).results.map(r=>r.service)
 const live=env.STRIPE_LIVE_WEBHOOK_SECRET,sandboxKey=env.STRIPE_WEBHOOK_SECRET
 assert.equal((await notify(sandboxKey,true)).status,403)
 assert.equal((await notify(live,false)).status,403)
 assert.deepEqual(await refunds(),[])
 assert.equal((await notify(sandboxKey,false)).status,200)
 assert.deepEqual(await refunds(),['test'])
 const liveKey=env.STRIPE_LIVE_SECRET_KEY
 delete env.STRIPE_LIVE_SECRET_KEY
 assert.equal((await notify(sandboxKey,true)).status,403)
 assert.equal((await notify(live,true)).status,200)
 assert.deepEqual(await refunds(),['live','test'])
 assert.equal((await config(user.cookie)).service,'walkthrough')
 env.STRIPE_LIVE_SECRET_KEY=liveKey
 delete env.STRIPE_TESTER_EMAIL
 assert.equal((await notify(sandboxKey,false)).status,403)
 assert.equal((await notify(live,true)).status,200)
 Object.assign(env,{DEARLY_MODE:'public',STRIPE_MODE:'live',ENABLE_SALES:'no'})
 assert.equal((await notify(sandboxKey,false)).status,403)
 assert.equal((await notify(live,true)).status,200)
 assert.equal((await config()).service,'disabled')
 assert.equal(external.mock.callCount(),0)
})

test('cutover uses a complete restricted live pair and never substitutes test or legacy secrets',async t=>{
 const {env,post,signIn,config}=await setup()
 Object.assign(env,{STRIPE_MODE:'live',ENABLE_SALES:'yes',FIRST_CARD_FREE:'no',SELLER_NAME:'Test',
  SELLER_ADDRESS:'Test',SUPPORT_EMAIL:'support@example.test',STRIPE_SECRET_KEY:'sk_live_legacy'})
 const user=await signIn('lou'),id=uuid()
 const external=t.mock.method(globalThis,'fetch',async()=>Response.json({
  id:'cs_live_session',livemode:true,client_reference_id:id,mode:'payment',status:'open',payment_status:'unpaid',
  currency:'chf',amount_total:199,url:'https://checkout.stripe.com/c/pay/session'}))
 const checkout=()=>post('checkout',{id,expected:'live',expectedAmount:199,card,acceptTerms:true},user)
 for(const [key,secret] of [['rk_live_new',undefined],[undefined,'whsec_new'],['rk_test_new','whsec_new'],['rk_live_new',env.STRIPE_WEBHOOK_SECRET]]){
  Object.assign(env,{STRIPE_LIVE_SECRET_KEY:key,STRIPE_LIVE_WEBHOOK_SECRET:secret})
  const settings=await config()
  assert.equal(settings.service,'disabled')
  assert.equal(settings.address,undefined)
  assert.equal((await checkout()).status,503)
 }
 assert.equal(external.mock.callCount(),0)
 Object.assign(env,{STRIPE_LIVE_SECRET_KEY:'rk_live_new',STRIPE_LIVE_WEBHOOK_SECRET:'whsec_new'})
 const settings=await config()
 assert.equal(settings.service,'live')
 assert.doesNotMatch(JSON.stringify(settings),/rk_live|whsec_|sk_live/)
 assert.equal((await checkout()).status,200)
 assert.equal(external.mock.calls[0].arguments[1].headers.Authorization,'Bearer rk_live_new')
})

test('the private sandbox excludes guests, other invitees and revoked Google sessions even with the test URL',async t=>{
 const {env,post,dispatch,config,signIn,seed}=await setup()
 Object.assign(env,{DEARLY_MODE:'walkthrough',STRIPE_TESTER_EMAIL:'lou@example.test',
  PREVIEW_PASSWORD_HASH:createHash('sha256').update('preview').digest('hex'),AUTH_LIMITER:{limit:async()=>({success:true})}})
 const stripe=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 const sender=await signIn('lou'),other=await signIn('sam')
 const {id,token}=await seed(sender['X-Dearly-Account'])
 const login=await dispatch('/auth/preview',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password:'preview'})})
 assert.equal(login.status,303)
 const cookie=login.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')
 const guest={cookie,'X-Dearly-Account':(await config(cookie)).account.scope}
 assert.match(guest['X-Dearly-Account'],/^guest:/)
 for(const session of [guest,other]){
  const settings=await config(session.cookie,'?stripe=test')
  assert.equal(settings.service,'walkthrough')
  assert.equal(settings.firstFree,false)
  assert.doesNotMatch(JSON.stringify(settings),/lou@example\.test/)
 }
 assert.equal((await dispatch('/api/config?stripe=test')).status,401)
 assert.equal((await post('orders',{},sender,{cookie:other.cookie})).status,404)
 const denied=async(session,status)=>{
  for(const [path,value] of Object.entries({open:{token},order:{id},delete:{id},orders:{},
   checkout:{id:uuid(),expected:'test',acceptTerms:true,card}})){
   assert.equal((await post(path,value,session)).status,status,path)
  }
 }
 await denied({},401)
 await denied(guest,404)
 await denied(other,404)
 env.TESTER_EMAILS='sam@example.test'
 assert.equal((await dispatch('/api/config?stripe=test',{headers:sender})).status,401)
 await denied(sender,401)
 assert.equal(stripe.mock.callCount(),0)
})

test('missing test credentials and a fully configured live account cannot enable private payments',async t=>{
 const {env,signIn,config,post}=await setup()
 env.DEARLY_MODE='walkthrough'
 const sender=await signIn('lou')
 const stripe=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 const settings={STRIPE_TESTER_EMAIL:'lou@example.test',STRIPE_MODE:'test',
  STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture'}
 for(const change of [{STRIPE_TESTER_EMAIL:''},{STRIPE_WEBHOOK_SECRET:''},{STRIPE_SECRET_KEY:''},
  {STRIPE_MODE:'live'},{STRIPE_SECRET_KEY:'sk_live_fixture'},
  {STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',ENABLE_SALES:'yes',
   SELLER_NAME:'Example',SELLER_ADDRESS:'Test Street 1',SUPPORT_EMAIL:'support@example.test'}]){
  Object.assign(env,settings,change)
  const result=await config(sender.cookie,'?stripe=test')
  assert.equal(result.service,'walkthrough')
  assert.equal(result.address,undefined)
  for(const expected of ['test','live']){
   assert.equal((await post('checkout',{id:uuid(),expected,card,acceptTerms:true},sender)).status,404)
  }
 }
 assert.equal(stripe.mock.callCount(),0)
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
  if(url.endsWith('/realtime/calls'))return new Response(offer,{headers:{Location:'/v1/realtime/calls/rtc_u1_test'}})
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

const sampleRecord={name:'N',sign:'T',question:'',language:'en',theme:'pine',title:'Picnic',hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:0,finale:''}
const responseFor=record=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(record)}]}]})
const requestDraft=()=>({draft:uuid(),messages:['A picnic for N.'],ratios:[],finish:true})
const freeQuote=({draft})=>({id:uuid(),draft,firstFree:true,expected:'test',expectedAmount:0,language:'en',acceptTerms:true})
async function freeDraft(post,user,body=requestDraft()){
 const request=freeQuote(body)
 const res=await post('begin-creation',request,user)
 assert.equal(res.status,200)
 const grant=await res.json()
 assert.equal(grant.id,request.id)
 assert.equal(grant.state,'free_ready')
 assert.equal(grant.createdCard,false)
 return {...body,creationId:grant.id}
}

test('only an approved signed-in draft can use the one free generation, even on the direct studio route',async t=>{
 const {post,signIn,config}=await setup()
 const a=await signIn('author'),b=await signIn('other'),body=requestDraft()
 const external=t.mock.method(globalThis,'fetch',async()=>responseFor(sampleRecord))
 assert.equal((await config()).account,null)
 assert.equal((await post('begin-creation',freeQuote(body))).status,401)
 assert.equal((await post('studio',body)).status,401)
 assert.equal((await config(a.cookie)).prepay,true)
 assert.equal((await config(a.cookie)).firstFree,true)
 assert.equal((await post('begin-creation',{...freeQuote(body),acceptTerms:false},a)).status,422)
 assert.equal((await post('studio',body,a)).status,402)
 assert.equal((await post('studio',{...body,finish:false},a)).status,402)
 assert.equal((await post('studio',{...body,creationId:uuid()},a)).status,404)
 const approved=await freeDraft(post,a,body)
 assert.equal((await post('studio',approved,b)).status,404)
 assert.equal((await post('studio',{...approved,draft:uuid()},a)).status,402)
 assert.equal((await post('begin-creation',freeQuote(requestDraft()),a)).status,409)
 assert.equal(external.mock.callCount(),0)
 assert.equal((await post('studio',approved,a)).status,200)
 assert.equal((await config(a.cookie)).firstFree,false)
 assert.equal((await post('begin-creation',freeQuote(requestDraft()),a)).status,409)
 assert.equal((await post('studio',requestDraft(),a)).status,402)
 assert.equal((await post('studio',{...approved,draft:uuid()},a)).status,402)
 assert.equal(external.mock.callCount(),1)
})

test('card allowance is shared across tabs and drafts, and edits stay available',async t=>{
 const {env,post,signIn,config}=await setup()
 env.DEARLY_MODE='walkthrough'
 const a=await signIn('alice'),secondTab=await signIn('alice'),b=await signIn('bob')
 const external=t.mock.method(globalThis,'fetch',async()=>responseFor(sampleRecord))
 assert.deepEqual((await config(a.cookie)).usage.cards,{limit:5,remaining:5})
 const drafts=Array.from({length:6},requestDraft)
 const replies=await Promise.all(drafts.map((d,i)=>post('studio',d,i===1?secondTab:a)))
 assert.deepEqual(replies.map(r=>r.status).sort(),[200,200,200,200,200,429])
 const blocked=replies.find(r=>r.status===429)
 assert.ok(Number(blocked.headers.get('Retry-After'))>0)
 assert.equal((await blocked.json()).usage.cards.remaining,0)
 assert.equal(external.mock.callCount(),5)
 const interview={...requestDraft(),finish:false,interview:true,messages:['Who is this for?','Emma']}
 assert.equal((await post('studio',interview,a)).status,429)
 assert.equal((await post('realtime',{draft:uuid(),offer:'v=0\r\nm=audio 9'},a)).status,429)
 assert.equal(external.mock.callCount(),5)
 const i=replies.findIndex(r=>r.status===200),current=await replies[i].json()
 const revise={...drafts[i],messages:['Make it shorter'],current}
 assert.equal((await post('studio',{...revise,draft:uuid()},a)).status,409)
 assert.equal((await post('studio',revise,b)).status,409)
 assert.equal(external.mock.callCount(),5)
 for(const n of [2,1,0]){
  const edited=await post('studio',revise,a)
  assert.equal(edited.status,200)
  const data=await edited.json()
  assert.equal(data.remaining,n)
  assert.equal(data.usageLimits.cards.remaining,0)
 }
 assert.equal((await post('studio',revise,a)).status,429)
 assert.equal((await config(a.cookie)).usage.cards.remaining,0)
 assert.equal((await config(b.cookie)).usage.cards.remaining,5)
 assert.equal((await post('studio',requestDraft(),b)).status,200)
 env.DEARLY_MODE='public'
 assert.equal((await config()).usage,undefined)
})

test('failed writing releases a draft slot but still counts its provider attempt',async t=>{
 const {env,post,signIn,config}=await setup()
 const user=await signIn('lou'),draft=requestDraft()
 let fail=true
 t.mock.method(globalThis,'fetch',async()=>fail?new Response(null,{status:503}):responseFor(sampleRecord))
 assert.equal((await post('studio',await freeDraft(post,user,draft),user)).status,502)
 assert.equal((await config(user.cookie)).usage.cards.remaining,8)
 assert.equal((await config(user.cookie)).firstFree,true)
 fail=false
 assert.equal((await post('studio',await freeDraft(post,user,draft),user)).status,200)
 assert.equal((await config(user.cookie)).usage.cards.remaining,7)
 assert.equal((await config(user.cookie)).firstFree,false)
 const used=await sql(env,"SELECT calls FROM creator_budget WHERE owner=? AND kind='composition'",user['X-Dearly-Account']).first()
 assert.equal(used.calls,2)
})

for(const [mode,personal,global] of [['public',8,8],['walkthrough',5,20]]){
 test(mode+' site-wide quota holds across accounts and resets at midnight UTC',async t=>{
  const {env,post,signIn,config}=await setup()
  env.DEARLY_MODE=mode
  const perUser=mode==='public'?1:personal
  const users=await Promise.all(Array.from({length:global/perUser+1},(_,i)=>signIn('tester'+i)))
  const external=t.mock.method(globalThis,'fetch',async()=>responseFor(sampleRecord))
  const nextDraft=user=>mode==='public'?freeDraft(post,user):requestDraft()
  // The ninth user can approve before capacity fills. Check both this race
  // and a fresh approval after the studio is already at its daily limit.
  const last=users.at(-1),reserved=await nextDraft(last)
  for(const user of users.slice(0,-1))for(let i=0;i<perUser;i++){
   assert.equal((await post('studio',await nextDraft(user),user)).status,200)
  }
  const denied=await post('studio',reserved,last)
  assert.equal(denied.status,429)
  assert.match((await denied.json()).error,/studio has reached/)
  if(mode==='public')assert.equal((await post('begin-creation',freeQuote(requestDraft()),last)).status,429)
  assert.equal((await post('studio',{...requestDraft(),finish:false,interview:true,messages:['Who is this for?','Emma']},last)).status,429)
  assert.equal((await post('realtime',{draft:uuid(),offer:'v=0\r\nm=audio 9'},last)).status,429)
  assert.equal(external.mock.callCount(),global)
  assert.equal((await config(last.cookie)).usage.cards.remaining,personal)
  const summary=(await config(users[0].cookie)).usage
  assert.equal(new Date(summary.resetAt).toISOString().slice(11),'00:00:00.000Z')
  const date=new Date().toISOString().slice(0,10)
  await sql(env,"UPDATE creator_budget SET draft='2000-01-01' WHERE draft=?",date).run()
  assert.equal((await config(users[0].cookie)).usage.cards.remaining,personal)
  if(mode==='public')assert.equal((await post('begin-creation',freeQuote(requestDraft()),users[0])).status,409)
  assert.equal((await post('studio',await nextDraft(last),last)).status,200)
 })

 test(mode+' keeps voice attempts separate from the card allowance',async t=>{
  const {env,post,signIn,config}=await setup()
  env.DEARLY_MODE=mode
  const user=await signIn('lou')
  const offer='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
  const external=t.mock.method(globalThis,'fetch',async url=>url.endsWith('calls')?
   new Response(offer,{headers:{Location:'/v1/realtime/calls/rtc_voice_test'}}):responseFor(sampleRecord))
  const used=mode==='walkthrough'?2:0,limit=mode==='walkthrough'?10:2
  for(let i=0;i<used;i++)assert.equal((await post('studio',requestDraft(),user)).status,200)
  assert.deepEqual((await config(user.cookie)).usage.cards,{limit:personal,remaining:personal-used})
  assert.deepEqual((await config(user.cookie)).usage.voice,{limit,remaining:limit})
  for(let n=limit-1;n>=0;n--){
   const reply=await post('realtime',{draft:uuid(),offer},user)
   assert.equal(reply.status,200)
   assert.deepEqual((await reply.json()).usageLimits.voice,{limit,remaining:n})
  }
  assert.equal((await post('realtime',{draft:uuid(),offer},user)).status,429)
  assert.equal((await config(user.cookie)).usage.voice.remaining,0)
  assert.equal(external.mock.callCount(),used+limit)
  const draft=mode==='public'?await freeDraft(post,user):requestDraft()
  assert.equal((await post('studio',draft,user)).status,200)
 })

}

test('walkthrough voice caps apply across testers and drafts before contacting the provider',async t=>{
 const {env,post,signIn,config}=await setup()
 env.DEARLY_MODE='walkthrough'
 const [a,b,c]=await Promise.all(['a','b','c'].map(signIn))
 const offer='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
 const start=(user,draft=uuid())=>post('realtime',{draft,offer},user)
 const external=t.mock.method(globalThis,'fetch',async()=>
  new Response(offer,{headers:{Location:'/v1/realtime/calls/rtc_voice_test'}}))
 const draft=uuid()
 for(let i=0;i<3;i++)assert.equal((await start(a,draft)).status,200)
 assert.equal((await start(a,draft)).status,429)
 assert.equal((await config(a.cookie)).usage.voice.remaining,7)
 for(let i=0;i<7;i++)assert.equal((await start(a)).status,200)
 for(let i=0;i<10;i++)assert.equal((await start(b)).status,200)
 const denied=await start(c)
 assert.equal(denied.status,429)
 assert.match((await denied.json()).error,/studio has reached/)
 assert.equal(external.mock.callCount(),20)
 const date=new Date().toISOString().slice(0,10)
 await sql(env,"UPDATE creator_budget SET draft='2000-01-01' WHERE draft=?",date).run()
 assert.equal((await config(a.cookie)).usage.voice.remaining,10)
 assert.equal((await start(c)).status,200)
})

test('the creator throttle, AI pause and text cap act before provider calls without blocking sign-in',async t=>{
 const {env,post,signIn,config}=await setup()
 const user=await signIn('lou')
 const external=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected')})
 env.CREATOR_LIMITER={limit:async({key})=>{assert.equal(key,user['X-Dearly-Account']);return {success:false}}}
 for(const path of ['voice','studio','realtime']){
  const denied=await post(path,{},user)
  assert.equal(denied.status,429)
  assert.ok(Number(denied.headers.get('Retry-After'))<=60)
 }
 assert.equal((await post('orders',{},user)).status,200)
 delete env.CREATOR_LIMITER
 assert.equal((await post('studio',{...requestDraft(),interview:true,messages:Array(14).fill('a'.repeat(2000))},user)).status,422)
 env.PAUSE_AI='yes'
 assert.equal((await post('studio',requestDraft(),user)).status,503)
 assert.equal((await post('begin-creation',freeQuote(requestDraft()),user)).status,503)
 assert.equal((await config(user.cookie)).usage.cards.remaining,8)
 assert.equal(external.mock.callCount(),0)
})

test('international checkout keeps one price across countries and recovers paid orders while sales are paused',async t=>{
 const {env,signIn,post}=await setup()
 Object.assign(env,{STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',SELLER_NAME:'Example',SELLER_ADDRESS:'Test',
   SUPPORT_EMAIL:'support@example.test',ENABLE_SALES:'yes',FIRST_CARD_FREE:'no'})
 const sender=await signIn('author'),id=uuid()
 const session={id:'cs_live_ch',url:'https://checkout.stripe.com/c/pay/ch',status:'open',payment_status:'unpaid',
  amount_total:199,mode:'payment',currency:'chf',client_reference_id:id,livemode:true}
 const provider=t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 const request=(country,action,body)=>{
  const req=new Request(origin+'/api/'+action,{method:body?'POST':'GET',headers:{...sender,Origin:origin,
   'CF-IPCountry':country||'XX','Content-Type':'application/json'},body:JSON.stringify(body)})
  if(country)Object.defineProperty(req,'cf',{value:{country}})
  return worker.fetch(req,env,{})
 }
 const purchase={id,card,expected:'live',expectedAmount:199,acceptTerms:true}
 for(const country of ['DE','XX',undefined]){
  const config=await (await request(country,'config')).json()
  assert.equal(config.price,199)
  assert.equal(config.offerEnabled,false)
  assert.equal(config.currency,'chf')
  assert.equal((await request(country,'checkout',{...purchase,expectedAmount:1000})).status,409)
 }
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 assert.equal(provider.mock.callCount(),0)
 assert.equal((await (await request('DE','checkout',purchase)).json()).url,session.url)
 assert.equal(provider.mock.calls[0].arguments[1].body.get('line_items[0][price_data][unit_amount]'),'199')
 for(const country of ['CH','DE','FR',undefined]){
  assert.equal((await (await request(country,'order',{id})).json()).url,session.url)
 }
 env.ENABLE_SALES='no'
 assert.equal((await request('DE','checkout',{...purchase,id:uuid()})).status,503)
 assert.equal((await (await request('CH','order',{id})).json()).url,undefined)
 Object.assign(session,{payment_status:'paid',status:'complete',payment_intent:'pi_ch'})
 const receipt=await (await request('DE','order',{id})).json()
 assert.equal(receipt.amount,199)
 assert.equal(receipt.state,'paid')
 assert.deepEqual(await (await post('open',{token:receipt.token})).json(),card)
})

test('signed-in public diagnostic events accept only empty, bounded reports',async()=>{
 const {env,dispatch,signIn}=await setup()
 const {cookie}=await signIn('tester')
 const call=(value,body)=>dispatch('/api/diagnostic',{method:'POST',headers:{Origin:origin,cookie,'X-Dearly-Issue':value},body})
 env.CREATOR_LIMITER={limit:async()=>({success:true})}
 assert.equal((await call('reader')).status,204)
 assert.equal((await call('reader','private data')).status,400)
 assert.equal((await call('anything else')).status,400)
 env.CREATOR_LIMITER={limit:async()=>({success:false})}
 assert.equal((await call('reader')).status,429)
})

test('public tour allows only the gallery and landing files while studio and checkout require an invitation',async t=>{
 const {env,dispatch,post,signIn,config}=await setup()
 Object.assign(env,{DEARLY_MODE:'walkthrough',PUBLIC_PREVIEW:'yes',SUPPORT_EMAIL:'support@example.test',
  SELLER_NAME:'Example',SELLER_ADDRESS:'Test Street 1',STRIPE_TESTER_EMAIL:'alice@example.test'})
 const external=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request')})
 const page=await dispatch('/')
 assert.match(page.headers.get('x-robots-tag'),/noindex/)
 assert.equal(await page.text(),'Home')
 for(const path of ['/language.js','/make/walk.js?v=41','/make/account.css','/gallery/reader.js','/media/caveat-600-normal.woff2',
  '/media/courier.webp','/media/flight.webp','/media/paper-grain.webp']){
  assert.equal((await dispatch(path)).status,200,path)
 }
 const login=await (await dispatch('/?signin=1&lang=de')).text()
 assert.match(login,/signin=1&amp;lang=en/)
 assert.match(login,/Google/)
 const guest=await config('','?stripe=test')
 assert.deepEqual(guest,{public:true,publicPreview:true,account:null,ai:false,service:'walkthrough',firstFree:false,
  offerEnabled:false,price:199,currency:'chf',supportEmail:'support@example.test'})
 assert.equal((await dispatch('/api/templates')).status,401)
 for(const path of ['/private.json','/gallery/custom.json','/media/body.webp','/make/secrets.txt','/reactions/foo']){
  assert.equal((await dispatch(path)).status,401,path)
 }
 for(const path of ['config','studio','studio-job','realtime','voice','share','checkout','orders','open','diagnostic']){
  assert.equal((await post(path,{})).status,401,path)
 }
 const alice=await signIn('alice')
 assert.equal((await config(alice.cookie)).publicPreview,undefined)
 assert.equal((await config(alice.cookie,'?stripe=test')).service,'test')
 assert.equal(external.mock.callCount(),0)
})
