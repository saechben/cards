import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import {checkout,cleanup,day,firstCardAvailable,getOrder,removeOrder,service,webhook} from './payments.js'

async function context(t,mode='live'){
 const env=Object.assign(services(),{
  APP_ORIGIN:'https://cards.example',DEARLY_MODE:'public',STRIPE_MODE:mode,
  STRIPE_SECRET_KEY:'sk_'+mode+'_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture'
 })
 await env.setup()
 const id=crypto.randomUUID(),card={title:'A private birthday card',photos:['private photo']}
 const creation={id,card,expected:mode,expectedAmount:199}
 const calls=[],session={id:'cs_'+mode+'_fixture',client_reference_id:id,mode:'payment',livemode:mode==='live',
   amount_total:199,currency:'chf',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/fixture'}
 const paid={...session,status:'complete',payment_status:'paid',payment_intent:'pi_fixture'}
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  calls.push({url,...params})
  return Response.json(session)
 })
 const start=(overrides={},owner='customer')=>checkout(env,owner,{...creation,...overrides},env.APP_ORIGIN)
 const read=async()=>await (await getOrder(env,'customer',id)).json()
 const row=()=>env.DB.prepare('SELECT * FROM creator_orders WHERE id=?').bind(id).first()
 const send=(type,object,age=0)=>{
  const raw=JSON.stringify({livemode:mode==='live',type,data:{object}})
  const ts=Math.floor(Date.now()/1000)-age
  const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(ts+'.'+raw).digest('hex')
  return webhook(new Request(env.APP_ORIGIN+'/api/stripe-hook',{method:'POST',headers:{'Stripe-Signature':'t='+ts+',v1=invalid,v1='+mac},body:raw}),env)
 }
 const refund=(full=true)=>send('charge.refunded',{payment_intent:paid.payment_intent,refunded:full,livemode:mode==='live'})
 return {env,id,session,paid,calls,creation,start,read,row,send,refund}
}

test('email sign-in can redeem once without Stripe, with separate account and mailbox limits',async t=>{
 const {env,id,creation,calls,row}=await context(t)
 const owner='email:author',email='Sam.Lee+cards@gmail.com'
 const eligible=(user,mail,mode='live')=>firstCardAvailable(env,user,mode,mail)
 const claim=(user,mail,orderId=id)=>checkout(env,user,{...creation,id:orderId,firstFree:true},env.APP_ORIGIN,mail)
 for(const [user,mail] of [['guest:visitor',email],['email:author',''],['email:author',undefined],['google:visitor','invalid']]){
  assert.equal(await eligible(user,mail),false)
  await assert.rejects(claim(user,mail),{status:409})
 }
 assert.equal(await eligible(owner,email),true)
 assert.deepEqual(await (await claim(owner,email)).json(),{id})
 const order=await row()
 assert.equal(order.state,'free')
 assert.match(order.offer_key,/^mailbox:[0-9a-f]{64}$/)
 assert.doesNotMatch(JSON.stringify(order),/gmail|sam\.lee/i)
 assert.deepEqual(await (await claim(owner,email)).json(),{id})
 assert.equal((await row()).token,order.token)
 await assert.rejects(getOrder(env,'google:author',id),{status:404})
 await removeOrder(env,owner,id)
 assert.equal(await eligible('google:author','samlee@googlemail.com'),false)
 assert.equal(await eligible('email:recreated','samlee@gmail.com'),false)
 assert.equal(await eligible(owner,'other@example.test'),false)
 assert.equal(await eligible('email:recreated','samlee@gmail.com','test'),true)
 assert.equal(await eligible('google:other','another@example.test'),true)
 await assert.rejects(claim('google:author','samlee@gmail.com',crypto.randomUUID()),{status:409})
 assert.equal(calls.length,0)
})

test('Google and email checkouts racing with one verified mailbox release just one link',async t=>{
 const {env,creation,calls}=await context(t)
 const put=env.BUCKET.put,ready=Promise.withResolvers()
 let uploads=0
 env.BUCKET.put=async(...args)=>{
  if(++uploads===2)ready.resolve()
  await ready.promise
  await put(...args)
 }
 const attempts=['email:author','google:author'].map((owner,i)=>checkout(env,owner,
  {...creation,id:crypto.randomUUID(),firstFree:true},env.APP_ORIGIN,i?'Alex@example.test':'alex@example.test'))
 const results=await Promise.allSettled(attempts)
 assert.equal(uploads,2)
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(results.find(r=>r.status==='rejected').reason.status,409)
 const {results:orders}=await env.DB.prepare('SELECT state,token FROM creator_orders').bind().all()
 assert.equal(orders.filter(order=>order.token&&order.state==='free').length,1)
 assert.equal(orders.filter(order=>!order.token&&order.state==='expired').length,1)
 assert.equal(calls.length,0)
})

test('webhook settlement and returning legacy Google accounts also consume the shared mailbox offer',async t=>{
 const {env,creation,send,paid}=await context(t)
 const email='person@example.test'
 await checkout(env,'email:buyer',creation,env.APP_ORIGIN,email)
 assert.equal(await firstCardAvailable(env,'google:buyer','live',email),true)
 await send('checkout.session.completed',paid)
 assert.equal(await firstCardAvailable(env,'google:buyer','live',email),false)
 await env.DB.prepare('INSERT INTO creator_first_cards(service,owner) VALUES(?,?)').bind('live','google:existing').run()
 assert.equal(await firstCardAvailable(env,'google:existing','live','legacy@example.test'),false)
 assert.equal(await firstCardAvailable(env,'email:new','live','legacy@example.test'),false)
 const {results}=await env.DB.prepare('SELECT owner FROM creator_first_cards').bind().all()
 assert.equal(results.length,4)
 assert.ok(results.every(row=>!row.owner.includes('@')))
})

test('customer checkout requires explicit matching mode, keys, storage and canonical HTTPS',async t=>{
 const {env,creation,calls}=await context(t)
 assert.equal(service(env),'live')
 for(const change of [{STRIPE_MODE:''},{STRIPE_MODE:'test'},{STRIPE_SECRET_KEY:undefined},{STRIPE_WEBHOOK_SECRET:''},
     {APP_ORIGIN:'http://cards.example'},{APP_ORIGIN:'https://cards.example/app'},{BUCKET:null},{DB:null},{DEARLY_MODE:'private'}])
  assert.equal(service({...env,...change}),'disabled')
 await assert.rejects(checkout(env,'customer',creation,'https://different.example'),{status:403})
 assert.equal(calls.length,0)
})
test('Stripe sees server price and reference only. Retries reuse one immutable session',async t=>{
 const {env,id,calls,session,start,read,row}=await context(t)
 assert.equal((await (await start()).json()).url,session.url)
 const body=calls[0].body
 assert.equal(calls[0].headers['Stripe-Version'],'2026-12-16.endive')
 assert.equal(body.get('allowed_payment_method_types[0]'),'card')
 assert.equal(body.has('payment_method_types[0]'),false)
 assert.equal(body.get('success_url'),env.APP_ORIGIN+'/#order/'+id)
 assert.equal(body.get('line_items[0][price_data][unit_amount]'),'199')
 assert.equal(body.get('line_items[0][price_data][currency]'),'chf')
 assert.equal(body.get('line_items[0][price_data][product_data][name]'),'Dear Memori · One digital card')
 assert.match(body.get('payment_intent_data[description]'),/^Dear Memori digital card /)
 assert.doesNotMatch(body.toString(),/private|birthday|customer/)
 assert.match(calls[0].headers['Idempotency-Key'],/^dearly-[a-f0-9]{64}$/)
 assert.equal((await row()).title,'A private birthday card')
 assert.equal((await read()).token,null)
 await start()
 assert.equal(calls.filter(c=>c.method==='POST').length,1)
 await assert.rejects(start({expected:'test'}),{status:409})
 await assert.rejects(start({card:{title:'Changed'}}),{status:409})
 await assert.rejects(start({},'another'),{status:409})
 await assert.rejects(getOrder(env,'another',id),{status:404})
 await assert.rejects(removeOrder(env,'customer',id),{status:409})
})
test('verified live settlement cannot be replayed to rotate a link, stretch expiry or revive a refund',async t=>{
 const {env,start,paid,read,send,refund,row}=await context(t)
 await start()
 const complete=(fields,age)=>send('checkout.session.completed',{...paid,...fields},age)
 await assert.rejects(complete({},700),{status:403})
 for(const delta of [{amount_total:9},{currency:'eur'},{livemode:false},{payment_intent:null}])
  await assert.rejects(complete(delta),{status:403})
 assert.equal((await read()).state,'pending')
 await Promise.all([complete(),complete()])
 const first=await read()
 assert.equal(first.state,'paid')
 assert.ok(first.token&&first.expires>Date.now()+29*day)
 await complete()
 assert.deepEqual(await read(),first)
 await refund(false)
 assert.deepEqual(await read(),first)
 env.STRIPE_SECRET_KEY=undefined
 assert.deepEqual(await read(),first)
 env.STRIPE_SECRET_KEY='sk_live_fixture'
 await refund()
 await complete()
 await assert.rejects(read(),{status:404})
 assert.equal((await row()).token,null)
})
test('a refund received before checkout completion also blocks browser reconciliation',async t=>{
 const {start,session,paid,read,refund,row}=await context(t,'test')
 await start()
 await refund()
 Object.assign(session,paid)
 await assert.rejects(read(),{status:410})
 assert.equal((await row()).state,'refunded')
})
test('return from Stripe recovers a missed webhook. Deleted links stop working even during storage errors',async t=>{
 const {env,id,start,session,paid,read,row}=await context(t)
 await start()
 Object.assign(session,paid)
 assert.ok((await read()).token)
 const drop=env.BUCKET.delete
 env.BUCKET.delete=async()=>{throw Error('Storage unavailable')}
 const result=await (await removeOrder(env,'customer',id)).json()
 assert.ok(result.deleted&&result.cleanupPending)
 assert.equal((await row()).token,null)
 await assert.rejects(read(),{status:404})
 env.BUCKET.delete=drop
 await cleanup(env)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 assert.equal(await row(),undefined)
})
test('an expired checkout can be replaced without releasing a card',async t=>{
 const {start,read,session,send,row}=await context(t)
 await start()
 await send('checkout.session.expired',{...session,status:'expired'})
 await assert.rejects(read(),{status:404})
 assert.equal((await row()).token,null)
})
test('Stripe receipt uses only a verified account and the sender can resume an unpaid session',async t=>{
 const {env,id,session,paid,read,calls,creation}=await context(t)
 env.SUPPORT_EMAIL='help@example.com'
 await checkout(env,'customer',{...creation,receipt_email:'from-request@example.com'},env.APP_ORIGIN,'verified@example.com')
 const body=calls[0].body
 assert.equal(body.get('customer_email'),'verified@example.com')
 assert.equal(body.get('payment_intent_data[receipt_email]'),'verified@example.com')
 assert.ok(body.get('custom_text[submit][message]').includes(env.APP_ORIGIN+'/#order/'+id))
 assert.ok(body.get('payment_intent_data[description]').includes(env.SUPPORT_EMAIL))
 assert.doesNotMatch(body.toString(),/from-request|birthday|private/)
 assert.equal((await read()).url,session.url)
 session.url='https://invalid.example'
 await assert.rejects(read(),{status:502})
 Object.assign(session,paid)
 assert.equal((await read()).url,undefined)
})
test('scheduled and checkout cleanup cannot race the same object',async t=>{
 const {env,id,start,row,session}=await context(t)
 await start()
 session.status='expired'
 await env.DB.prepare('UPDATE creator_orders SET expires=0 WHERE id=?').bind(id).run()
 const drop=t.mock.method(env.BUCKET,'delete')
 await Promise.all([cleanup(env),cleanup(env)])
 assert.equal(drop.mock.callCount(),1)
 assert.equal(await row(),undefined)
})
test('scheduled cleanup recovers a paid order before erasing a timed-out checkout',async t=>{
 const {env,id,start,session,paid,read,calls,send}=await context(t)
 await start()
 Object.assign(session,paid)
 await env.DB.prepare('UPDATE creator_orders SET created=?,expires=? WHERE id=?')
  .bind(Date.now()-3*day,Date.now()-day,id).run()
 await cleanup(env)
 assert.equal(calls.at(-1).method,'GET')
 assert.equal(calls.at(-1).url,'https://api.stripe.com/v1/checkout/sessions/'+session.id)
 const order=await read()
 assert.equal(order.state,'paid')
 assert.ok(order.token)
 assert.ok(await env.BUCKET.get('cards/'+id))
 await send('checkout.session.completed',paid)
 assert.deepEqual(await read(),order)
})
test('a late successful webhook wins over a temporary Stripe outage at cleanup',async t=>{
 const {env,id,start,paid,read,send,row}=await context(t)
 await start()
 await env.DB.prepare('UPDATE creator_orders SET created=?,expires=? WHERE id=?')
  .bind(Date.now()-3*day,Date.now()-day,id).run()
 globalThis.fetch.mock.mockImplementationOnce(async()=>new Response(null,{status:503}))
 await cleanup(env)
 assert.equal((await row()).state,'pending')
 await assert.rejects(read(),{status:404})
 await send('checkout.session.completed',paid)
 assert.equal((await read()).state,'paid')
 assert.ok(await env.BUCKET.get('cards/'+id))
})
test('unconfirmed pending snapshots cannot be retained indefinitely during a Stripe outage',async t=>{
 const {env,id,start,row}=await context(t)
 await start()
 await env.DB.prepare('UPDATE creator_orders SET created=?,expires=? WHERE id=?')
  .bind(Date.now()-6*day,Date.now()-4*day,id).run()
 globalThis.fetch.mock.mockImplementationOnce(async()=>{throw Error('offline')})
 await cleanup(env)
 assert.equal(await row(),undefined)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
})

test('checkout rejects a missing, stale or client-selected amount before taking a copy',async t=>{
 const {env,id,start,calls,row}=await context(t)
 for(const expectedAmount of [undefined,0,1000,1,'199',199.1]){
  await assert.rejects(start({expectedAmount}),{status:409})
 }
 assert.equal(calls.length,0)
 assert.equal(await row(),undefined)
 assert.equal(await env.BUCKET.get('cards/'+id),null)
 await start()
 assert.equal((await row()).amount,199)
})

test('old CHF 10 sessions can still settle after a price change but cannot reopen at a different price',async t=>{
 const {env,id,session,paid,read,start,send,row}=await context(t)
 await start()
 // Model the database row left by the old worker which omitted amount.
 const old=await row()
 await env.DB.prepare('DELETE FROM creator_orders WHERE id=?').bind(id).run()
 await env.DB.prepare('INSERT INTO creator_orders(id,owner,digest,state,expires,service,created,checkout) VALUES(?,?,?,?,?,?,?,?)')
  .bind(id,old.owner,old.digest,old.state,old.expires,old.service,old.created,old.checkout).run()
 assert.equal((await row()).amount,1000)
 await assert.rejects(start(),{status:409})
 await assert.rejects(send('checkout.session.completed',paid),{status:403})
 session.amount_total=1000
 assert.equal((await read()).url,undefined)
 await send('checkout.session.completed',{...paid,amount_total:1000})
 const receipt=await read()
 assert.equal(receipt.state,'paid')
 assert.equal(receipt.amount,1000)
 assert.ok(receipt.token)
})

test('Stripe delivery instructions and receipts follow the checkout language, even on a retry',async t=>{
 const {env,calls,start}=await context(t)
 env.SUPPORT_EMAIL='help@example.test'
 globalThis.fetch.mock.mockImplementationOnce(async(_url,params)=>{calls.push(params);throw Error('offline')})
 await assert.rejects(start({language:'de'}),{status:502})
 await start({language:'en'})
 const {body}=calls[1]
 assert.equal(body.get('locale'),'de')
 assert.match(body.get('line_items[0][price_data][product_data][name]'),/Eine digitale Karte/)
 assert.match(body.get('custom_text[submit][message]'),/Nach der Zahlung.*30 Tage.*help@example.test/)
 assert.equal(calls[0].body.toString(),body.toString())
})
