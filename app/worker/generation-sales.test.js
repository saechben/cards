import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import {beginCreation,creationStatus,listCreations,authorizeCreation,releaseFreeCreation,markCreated,
 finishCreation,requiresCreation,firstCardAvailable,checkout,webhook,cleanup,getOrder,removeOrder,day} from './payments.js'

const origin='https://postcard.example',owner='google:author',email='Some.One+work@gmail.com'
const newId=()=>crypto.randomUUID()
const sql=(env,q,...args)=>env.DB.prepare(q).bind(...args)
const data={title:'Paper boats',name:'Jo',photos:['private']}
const request=(free=true)=>({id:newId(),draft:newId(),firstFree:free,expected:'test',
 expectedAmount:free?0:199,acceptTerms:true,language:'en'})
const approved=({id,draft},card=data)=>({id,draft,card,acceptTerms:true})

async function setup(t,offer='yes'){
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'public',FIRST_CARD_FREE:offer,STRIPE_MODE:'test',
  STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture'
 })
 await env.setup()
 const calls=[]
 const session={id:'cs_test_fixture',mode:'payment',livemode:false,amount_total:199,currency:'chf',
  status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/fixture'}
 const paid=()=>({...session,payment_status:'paid',status:'complete',payment_intent:'pi_fixture'})
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  calls.push({url,...params})
  if(params.body)session.client_reference_id=params.body.get('client_reference_id')
  return Response.json(session)
 })
 const send=async(type,object)=>{
  const raw=JSON.stringify({livemode:false,type,data:{object}})
  const ts=Math.floor(Date.now()/1000),mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(ts+'.'+raw).digest('hex')
  return webhook(new Request(origin+'/api/stripe-hook',{method:'POST',headers:{'Stripe-Signature':'t='+ts+',v1='+mac},body:raw}),env)
 }
 const begin=async(body,user=owner,mail=email)=>(await beginCreation(env,user,body,origin,mail)).json()
 const status=async id=>(await creationStatus(env,owner,id)).json()
 const list=()=>listCreations(env,owner)
 const free=(user=owner,mail=email)=>firstCardAvailable(env,user,'test',mail)
 const row=id=>sql(env,'SELECT * FROM creator_orders WHERE id=?',id).first()
 const authorize=({id,draft},edit=false)=>authorizeCreation(env,owner,draft,id,edit)
 const mark=({id,draft},edit=false)=>markCreated(env,owner,draft,id,edit)
 const refund=()=>send('charge.refunded',{payment_intent:'pi_fixture',refunded:true,livemode:false})
 return {env,session,calls,paid,send,begin,status,list,free,row,authorize,mark,refund}
}

test('one introductory generation across devices and providers, even without delivery',async t=>{
 const {env,begin,free,status,authorize,mark,calls,list,row}=await setup(t)
 const p=request()
 const first=await begin(p)
 assert.equal(first.state,'free_ready')
 assert.equal(first.createdCard,false)
 assert.deepEqual(await begin({...p,id:newId()}),first)
 assert.equal(await free(),false)
 assert.equal(await free('email:other','someone@googlemail.com'),false)
 assert.equal(await free(owner,'different@example.test'),false)
 await assert.rejects(begin(request(),'email:other','someone@googlemail.com'),{status:409})
 await assert.rejects(creationStatus(env,'email:other',p.id),{status:404})
 await assert.rejects(getOrder(env,owner,p.id),{status:404})
 await assert.rejects(finishCreation(env,owner,approved(p)),{status:409})
 await assert.rejects(authorize({...p,draft:newId()}),{status:402})
 await assert.rejects(authorize(p,true),{status:409})
 await authorize(p)
 await mark(p)
 assert.equal((await row(p.id)).token,null)
 assert.equal((await status(p.id)).createdCard,true)
 assert.equal((await list()).length,1)
 await assert.rejects(authorize(p),{status:409})
 await assert.rejects(mark(p),{status:409})
 await authorize(p,true)
 await mark(p,true)
 assert.deepEqual((await sql(env,'SELECT kind,calls FROM creator_budget ORDER BY kind').all()).results.map(r=>[r.kind,r.calls]),
  [['composed',1],['grant',1]])
 await releaseFreeCreation(env,owner,p.draft,p.id)
 assert.equal((await status(p.id)).createdCard,true)
 await sql(env,'UPDATE creator_orders SET expires=0').run()
 await cleanup(env)
 assert.deepEqual(await list(),[])
 assert.equal(await free(),false)
 assert.equal(await free('email:other','someone@gmail.com'),false)
 assert.equal(calls.length,0)
})
test('only one free hold can win simultaneous claims, while failed jobs and stale holds return the offer',async t=>{
 const {env,begin,free,calls,list}=await setup(t)
 const p=request(),other=request()
 const race=await Promise.allSettled([begin(p),begin(other,'email:other','someone@gmail.com')])
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
 const [winner,user]=race[0].status==='fulfilled'?[p,owner]:[other,'email:other']
 await releaseFreeCreation(env,'google:wrong',winner.draft,winner.id)
 assert.equal(await free(),false)
 await releaseFreeCreation(env,user,winner.draft,winner.id)
 assert.equal(await free(),true)
 await begin(p)
 await sql(env,'UPDATE creator_orders SET expires=0').run()
 assert.equal(await free(),true)
 assert.equal((await begin(p)).id,p.id)
 assert.equal((await list()).length,1)
 assert.equal(calls.length,0)
})
test('a concurrent legacy free checkout cannot bypass the introductory generation hold',async t=>{
 const {env,begin,calls}=await setup(t)
 const wait=Promise.withResolvers(),started=Promise.withResolvers(),put=env.BUCKET.put
 env.BUCKET.put=async(...args)=>{started.resolve();await wait.promise;return put(...args)}
 const legacy=checkout(env,owner,{...request(),card:data},origin,email)
 await started.promise
 await begin(request())
 wait.resolve()
 await assert.rejects(legacy,{status:409})
 await assert.rejects(checkout(env,owner,{...request(),card:data},origin,email),{status:409})
 assert.equal(calls.length,0)
})
test('prepayment requires an explicit quote, accepted terms, correct origin, account and service',async t=>{
 const {env,begin,calls}=await setup(t)
 const p=request(false)
 await assert.rejects(begin(p),{status:409})
 env.FIRST_CARD_FREE='no'
 await assert.rejects(beginCreation(env,owner,p,'https://other.example',email),{status:403})
 await assert.rejects(begin({...p,expectedAmount:0}),{status:409})
 await assert.rejects(begin({...p,expected:'live'}),{status:409})
 await assert.rejects(begin({...p,acceptTerms:false}),{status:422})
 await assert.rejects(begin(p,'guest:A'),{status:403})
 await assert.rejects(begin(p,owner,''),{status:403})
 await assert.rejects(begin(request()),{status:409})
 assert.equal(calls.length,0)
})
test('one paid checkout per draft, no token until generation and approval, R2 failures retry without payment',async t=>{
 const {env,begin,calls,session,paid,list,authorize,mark,status,row}=await setup(t,'no')
 const p=request(false)
 const [opened,second]=await Promise.all([begin(p),begin({...p,id:newId()})])
 assert.equal(opened.id,second.id)
 p.id=opened.id
 assert.equal(opened.url,session.url)
 assert.equal((await list()).length,1)
 assert.equal(new Set(calls.map(c=>c.headers['Idempotency-Key'])).size,1)
 const form=calls[0].body
 assert.equal(form.get('success_url'),origin+'/#purchase/'+p.id)
 assert.equal(form.get('cancel_url'),origin+'/#cancel/'+p.id)
 assert.equal(form.get('line_items[0][price_data][unit_amount]'),'199')
 assert.equal(form.get('line_items[0][price_data][currency]'),'chf')
 assert.equal(form.get('payment_intent_data[receipt_email]'),email)
 assert.ok(!form.toString().includes(p.draft))
 assert.equal(await env.BUCKET.get('cards/'+p.id),null)
 await assert.rejects(authorize(p),{status:402})
 await assert.rejects(mark(p),{status:409})
 await assert.rejects(finishCreation(env,owner,approved(p)),{status:409})
 await assert.rejects(getOrder(env,owner,p.id),{status:404})
 Object.assign(session,paid())
 assert.equal((await status(p.id)).state,'funded')
 const count=calls.length
 assert.equal((await row(p.id)).token,null)
 assert.equal((await begin({...p,id:newId()})).id,p.id)
 await authorize(p)
 await releaseFreeCreation(env,owner,p.draft,p.id)
 await authorize(p)
 await mark(p)
 await authorize(p,true)
 await mark(p,true)
 await assert.rejects(finishCreation(env,owner,{...approved(p),acceptTerms:false}),{status:422})
 const put=env.BUCKET.put
 env.BUCKET.put=async()=>{throw Error('offline')}
 await assert.rejects(finishCreation(env,owner,approved(p)),/offline/)
 assert.equal((await row(p.id)).token,null)
 env.BUCKET.put=put
 const response=await finishCreation(env,owner,approved(p))
 assert.deepEqual(await response.json(),{id:p.id})
 const delivery=await row(p.id)
 assert.equal(delivery.state,'paid')
 assert.ok(delivery.expires>=Date.now()+29*day)
 assert.ok(delivery.token)
 await finishCreation(env,owner,approved(p))
 assert.deepEqual(await row(p.id),delivery)
 await assert.rejects(finishCreation(env,owner,approved(p,{title:'Different'})),{status:409})
 await assert.rejects(authorize(p,true),{status:402})
 assert.deepEqual(await list(),[])
 assert.equal(calls.length,count)
 assert.deepEqual(JSON.parse((await env.BUCKET.get('cards/'+p.id)).body),data)
})
test('verified webhook grants one generation, early or late refunds revoke it without unlocking legacy edits',async t=>{
 const {env,begin,send,paid,authorize,row,mark,list,refund}=await setup(t,'no')
 const p=request(false)
 await begin(p)
 await assert.rejects(send('checkout.session.completed',{...paid(),amount_total:20}),{status:403})
 await send('checkout.session.completed',paid())
 assert.equal((await row(p.id)).state,'funded')
 await authorize(p)
 await mark(p)
 await send('checkout.session.completed',paid())
 assert.equal((await row(p.id)).token,null)
 await refund()
 await assert.rejects(authorize(p,true),{status:402})
 await assert.rejects(finishCreation(env,owner,approved(p)),{status:409})
 await cleanup(env)
 assert.equal(await requiresCreation(env,owner,p.draft),true)
 assert.deepEqual(await list(),[])
 assert.equal(await row(p.id),undefined)
})
test('refund arriving before settlement never enables generation',async t=>{
 const {begin,send,paid,authorize,row,refund}=await setup(t,'no')
 const p=request(false)
 await begin(p)
 await refund()
 await send('checkout.session.completed',paid())
 await assert.rejects(authorize(p),{status:402})
 assert.equal((await row(p.id)).state,'refunded')
})
test('unpaid expiry closes a purchase, cleanup reconciles a late payment without releasing a card',async t=>{
 const {env,begin,session,paid,status,list,row}=await setup(t,'no')
 const p=request(false)
 await begin(p)
 session.status='expired'
 await assert.rejects(status(p.id),{status:410})
 assert.deepEqual(await list(),[])
 await cleanup(env)
 session.status='open'
 const next=request(false)
 await begin(next)
 Object.assign(session,paid())
 await sql(env,'UPDATE creator_orders SET expires=0').run()
 await cleanup(env)
 assert.equal((await row(next.id)).state,'funded')
 assert.equal((await row(next.id)).token,null)
})
test('free delivery retires only its own preview and a deleted order cannot restore generation',async t=>{
 const {env,begin,mark,free}=await setup(t)
 const p=request(),job=newId()
 await begin(p)
 await mark(p)
 await sql(env,`INSERT INTO creator_previews(owner,service,draft,job,object_id,state,created,expires)
 VALUES(?,'test',?,?,?,'ready',?,?)`,owner,p.draft,job,newId(),Date.now(),Date.now()+day).run()
 await finishCreation(env,owner,{...approved(p),preview:{draft:p.draft,job}})
 assert.equal((await sql(env,'SELECT state FROM creator_previews').first()).state,'retired')
 assert.equal((await (await getOrder(env,owner,p.id)).json()).state,'free')
 await removeOrder(env,owner,p.id)
 assert.equal(await requiresCreation(env,owner,p.draft),true)
 assert.equal(await free(),false)
})
test('finishing a local-only edit retires the earlier account preview for this draft only',async t=>{
 const {env,begin,mark}=await setup(t)
 const p=request(),other=newId()
 await begin(p)
 await mark(p)
 for(const draft of [p.draft,other]){
  await sql(env,`INSERT INTO creator_previews(owner,service,draft,job,object_id,state,created,expires)
   VALUES(?,'test',?,?,?,'ready',?,?)`,owner,draft,newId(),newId(),Date.now(),Date.now()+day).run()
 }
 await finishCreation(env,owner,approved(p))
 assert.equal((await sql(env,'SELECT state FROM creator_previews WHERE draft=?',p.draft).first()).state,'retired')
 assert.equal((await sql(env,'SELECT state FROM creator_previews WHERE draft=?',other).first()).state,'ready')
})
test('a delivery in progress cannot be overwritten by a competing version, and failed uploads permit corrected retries',async t=>{
 const {env,begin,mark,authorize,row}=await setup(t)
 const p=request()
 await begin(p)
 await mark(p)
 const put=env.BUCKET.put,started=Promise.withResolvers(),wait=Promise.withResolvers()
 env.BUCKET.put=async()=>{started.resolve();await wait.promise;throw Error('offline')}
 const first=finishCreation(env,owner,approved(p))
 await started.promise
 const corrected=approved(p,{...data,title:'Paper planes'})
 await assert.rejects(finishCreation(env,owner,corrected),{status:409})
 wait.resolve()
 await assert.rejects(first,/offline/)
 assert.equal((await row(p.id)).token,null)
 await authorize(p,true)
 await mark(p,true)
 env.BUCKET.put=put
 await finishCreation(env,owner,corrected)
 assert.deepEqual(JSON.parse((await env.BUCKET.get('cards/'+p.id)).body),corrected.card)
 assert.equal((await row(p.id)).title,corrected.card.title)
})
test('concurrent retries for the same free draft receive one canonical reservation',async t=>{
 const {begin,list,calls}=await setup(t)
 const p=request()
 const grants=await Promise.all([begin(p),begin({...p,id:newId()}),begin({...p,id:newId()})])
 assert.equal(new Set(grants.map(g=>g.id)).size,1)
 assert.equal((await list()).length,1)
 assert.equal(calls.length,0)
})
test('a lost Stripe creation response has no visible checkout and safely reuses the same session key',async t=>{
 const {env,begin,status,list,calls}=await setup(t,'no')
 const p=request(false)
 const original=globalThis.fetch
 let lost=true
 t.mock.method(globalThis,'fetch',async(...args)=>{
  const response=await original(...args)
  if(lost){lost=false;throw Error('lost response')}
  return response
 })
 await assert.rejects(begin(p),{status:502})
 await assert.rejects(status(p.id),{status:409})
 assert.deepEqual(await list(),[])
 const retry=await begin({...p,id:newId()})
 assert.equal(retry.id,p.id)
 assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key'])
 await assert.rejects(creationStatus({...env,STRIPE_MODE:'live'},owner,p.id),{status:404})
})
