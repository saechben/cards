import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import {reportWebhook,triggerArgs} from '../scripts/check-cloud.mjs'
import entry from './cloudflare.js'
import {checkLiveWebhook} from './payments.js'

const success={configured:true,created:true,expired:true,received:true,cleaned:true}
async function fixture(t,expireError=false){
 const env=Object.assign(services(),{
  APP_ORIGIN:'https://cards.example',DEARLY_MODE:'walkthrough',STRIPE_MODE:'test',ENABLE_SALES:'no',
  STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_sandbox',
  STRIPE_LIVE_SECRET_KEY:'rk_live_fixture',STRIPE_LIVE_WEBHOOK_SECRET:'whsec_live_fixture',
  STRIPE_TESTER_EMAIL:'tester@example.test',SUPPORT_EMAIL:'support@example.test'
 })
 await env.setup()
 const session={id:'cs_live_fixture',livemode:true,mode:'payment',currency:'chf',amount_total:199,
  payment_status:'unpaid',status:'open',url:'https://checkout.stripe.com/c/pay/fixture'}
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  calls.push({url,...params})
  if(params.body)session.client_reference_id=params.body.get('client_reference_id')
  else if(expireError)throw Error('private provider details')
  else session.status='expired'
  return Response.json(session)
 })
 const rows=async()=> (await env.DB.prepare('SELECT * FROM creator_orders').bind().all()).results
 const put=t.mock.method(env.BUCKET,'put')
 return {env,session,calls,rows,put}
}

test('only an explicit first dispatch on main can request one fixed live check',()=>{
 const args=['--verify-live-webhook'],env={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'123',VERIFY_LIVE_WEBHOOK:'true'}
 assert.deepEqual(triggerArgs(args,env),['{"verifyLiveWebhook":true}','--id','stripe-expiry-123'])
 assert.deepEqual(triggerArgs([],env),[])
 for(const change of [{GITHUB_ACTIONS:''},{GITHUB_EVENT_NAME:'push'},{GITHUB_REF:'refs/heads/other'},
  {GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'custom'},{VERIFY_LIVE_WEBHOOK:'false'}])
  assert.throws(()=>triggerArgs(args,{...env,...change}))
 assert.throws(()=>triggerArgs([...args,'custom'],env))
 assert.throws(()=>triggerArgs(['--generate'],env))
 const messages=[],out={log:s=>messages.push(s)}
 assert.ok(reportWebhook({...success,private:'secret'},out))
 for(const key in success)assert.equal(reportWebhook({...success,[key]:'secret'},out),false)
 assert.doesNotMatch(messages.join(' '),/secret|private/)
})

test('a live check refuses public sales, a missing or shared pair and unrestricted keys',async t=>{
 const {env,calls,rows}=await fixture(t)
 for(const change of [{DEARLY_MODE:'public'},{DEARLY_MODE:'private'},{STRIPE_MODE:'live'},{ENABLE_SALES:'yes'},
  {STRIPE_LIVE_SECRET_KEY:'sk_live_fixture'},{STRIPE_LIVE_SECRET_KEY:'rk_test_fixture'},
  {STRIPE_LIVE_SECRET_KEY:undefined},{STRIPE_LIVE_WEBHOOK_SECRET:undefined},
  {STRIPE_LIVE_WEBHOOK_SECRET:env.STRIPE_WEBHOOK_SECRET},{APP_ORIGIN:'http://cards.example'}])
  assert.equal((await checkLiveWebhook({...env,...change})).configured,false)
 assert.deepEqual(calls,[])
 assert.deepEqual(await rows(),[])
})

test('one unpaid session expires immediately and only a delayed signed webhook confirms receipt',async t=>{
 const {env,calls,session,rows,put}=await fixture(t)
 let pending,delivery,ticks=0
 const wait=t.mock.method(globalThis,'setTimeout',async resolve=>{
  if(++ticks===3){
   pending=(await rows())[0]
   const body=JSON.stringify({type:'checkout.session.expired',livemode:true,data:{object:session}})
   const time=Math.floor(Date.now()/1000)
   const mac=createHmac('sha256',env.STRIPE_LIVE_WEBHOOK_SECRET).update(time+'.'+body).digest('hex')
   delivery=await entry.fetch(new Request(env.APP_ORIGIN+'/api/stripe-hook',{method:'POST',
    headers:{'Stripe-Signature':'t='+time+',v1='+mac},body}),env,{})
  }
  resolve()
 })
 assert.deepEqual(await checkLiveWebhook(env),success)
 assert.equal(delivery.status,200)
 assert.equal(wait.mock.callCount(),3)
 assert.equal(pending.state,'pending')
 assert.equal(pending.checkout,session.id)
 assert.equal(pending.id,session.client_reference_id)
 assert.equal(pending.service,'live')
 assert.equal(pending.owner,'diagnostic:stripe-expiry')
 const endpoint='https://api.stripe.com/v1/checkout/sessions'
 assert.deepEqual(calls.map(c=>c.url),[endpoint,endpoint+'/'+session.id+'/expire'])
 for(const call of calls){
  assert.equal(call.method,'POST')
  assert.equal(call.redirect,'manual')
  assert.equal(call.headers.Authorization,'Bearer rk_live_fixture')
 }
 const body=calls[0].body
 assert.equal(body.get('line_items[0][price_data][unit_amount]'),'199')
 assert.equal(body.get('line_items[0][price_data][currency]'),'chf')
 assert.doesNotMatch(body.toString(),/customer|email|%40|@/)
 assert.equal(put.mock.callCount(),0)
 assert.deepEqual(await rows(),[])
})

test('expiry alone never confirms receipt, and a timeout cleans up only the fixture',async t=>{
 const {env,calls,rows}=await fixture(t)
 await env.DB.prepare(`INSERT INTO creator_orders(id,owner,digest,state,expires,service,created)
  VALUES('other','google:owner','draft','pending',0,'live',0)`).bind().run()
 const before=await rows()
 const wait=t.mock.method(globalThis,'setTimeout',resolve=>resolve())
 assert.deepEqual(await checkLiveWebhook(env),{...success,received:false})
 assert.equal(wait.mock.callCount(),25)
 assert.equal(calls.length,2)
 assert.deepEqual(await rows(),before)
})

test('failed expiration is not retried and releases the pending fixture without disclosing details',async t=>{
 const {env,calls,rows}=await fixture(t,true)
 assert.deepEqual(await checkLiveWebhook(env),{...success,expired:false,received:false})
 assert.equal(calls.length,2)
 assert.deepEqual(await rows(),[])
})

test('a failed D1 insert still expires the new session exactly once',async t=>{
 const {env,calls,session}=await fixture(t)
 const db=t.mock.method(env.DB,'prepare',()=>{throw Error('private database details')})
 assert.deepEqual(await checkLiveWebhook(env),{...success,received:false,cleaned:false})
 assert.equal(db.mock.callCount(),1)
 assert.equal(calls.length,2)
 assert.equal(calls[1].url,'https://api.stripe.com/v1/checkout/sessions/'+session.id+'/expire')
})
