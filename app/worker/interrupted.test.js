import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import {reserve,reserveCard,reclaimInterrupted,chargeAI,usageLimits} from './budget.js'
import worker from './index.js'

const user='alice',other='bob',site='public-total',day='2026-12-29'
const age=600000
async function setup(t,clock='12:00'){
 t.mock.timers.enable({apis:['Date'],now:Date.parse(day+'T'+clock+':00Z')})
 const env=Object.assign(services(),{DEARLY_MODE:'walkthrough'})
 await env.setup()
 const calls=async(owner,key,kind)=>(await env.DB.prepare(
  'SELECT calls FROM creator_budget WHERE owner=? AND draft=? AND kind=?'
 ).bind(owner,key,kind).first())?.calls??0
 const initial=(draft,owner=user)=>reserve(env,owner,draft,'first',1)
 const start=async(draft,owner=user)=>{
  await initial(draft,owner)
  return reserveCard(env,owner,draft)
 }
 return {env,calls,initial,start}
}

test('only an interrupted first write is reclaimed, once, without returning provider attempts',async t=>{
 const {env,calls,start,initial}=await setup(t)
 const refund=await start('draft')
 await reserve(env,user,'draft','studioCalls',10)
 await chargeAI(env,user,'composition')
 t.mock.timers.tick(age)
 await reclaimInterrupted(env,user,'draft')
 await assert.rejects(initial('draft'),{status:429})
 t.mock.timers.tick(1)
 await start('draft',other)
 await start('second')
 await Promise.all([reclaimInterrupted(env,user,'draft'),reclaimInterrupted(env,user,'draft')])
 assert.equal(await calls(user,'draft','first'),0)
 assert.equal(await calls(user,'draft','cardSlot'),0)
 assert.equal(await calls(other,'draft','first'),1)
 assert.equal(await calls(user,'second','first'),1)
 assert.equal(await calls(user,day,'cards'),1)
 assert.equal(await calls(other,day,'cards'),1)
 assert.equal(await calls(site,day,'cards'),2)
 assert.equal(await calls(user,'draft','studioCalls'),1)
 assert.equal(await calls(user,day,'daily'),1)
 for(const owner of [user,site])assert.equal(await calls(owner,day,'composition'),1)
 await start('draft')
 // A late finally from the old attempt cannot release the new receipt.
 await refund()
 assert.equal(await calls(user,'draft','first'),1)
 assert.equal(await calls(user,day,'cards'),2)
 assert.equal(await calls(site,day,'cards'),3)
})

test('a completed draft never gets a second first write or a refund',async t=>{
 const {env,calls,start,initial}=await setup(t)
 const refund=await start('done')
 await reserve(env,user,'done','composed',1)
 t.mock.timers.tick(age+1)
 await reclaimInterrupted(env,user,'done')
 await refund()
 await assert.rejects(initial('done'),{status:429})
 assert.equal(await calls(user,'done','composed'),1)
 for(const owner of [user,site])assert.equal(await calls(owner,day,'cards'),1)
})

test('ordinary failure and repeated cleanup release exactly one initial reservation',async t=>{
 const {start,calls}=await setup(t)
 const refund=await start('draft')
 await refund()
 assert.equal(await calls(user,'draft','first'),0)
 assert.equal(await calls(user,'draft','cardSlot'),0)
 await start('draft')
 await refund()
 assert.equal(await calls(user,'draft','first'),1)
 for(const owner of [user,site])assert.equal(await calls(owner,day,'cards'),1)
})

test('a legacy lock with no receipt can be retried without guessing a daily refund',async t=>{
 const {env,calls,start,initial}=await setup(t)
 await start('elsewhere')
 await initial('legacy')
 t.mock.timers.tick(age+1)
 await reclaimInterrupted(env,user,'legacy')
 for(const owner of [user,site])assert.equal(await calls(owner,day,'cards'),1)
 assert.equal(await initial('legacy'),1)
})

test('the receipt date governs the refund and a late reservation gets its entire lease',async t=>{
 const {env,calls,start,initial}=await setup(t,'23:55')
 await start('yesterday')
 await initial('late')
 t.mock.timers.tick(6*60000)
 await reserveCard(env,user,'late')
 t.mock.timers.tick(5*60000)
 await reclaimInterrupted(env,user,'yesterday')
 await reclaimInterrupted(env,user,'late')
 assert.equal(await calls(user,'late','first'),1)
 for(const owner of [user,site]){
  assert.equal(await calls(owner,day,'cards'),0)
  assert.equal(await calls(owner,'2026-12-30','cards'),1)
 }
 assert.equal((await usageLimits(env,user)).cards.remaining,4)
})

test('a failed global reservation leaves no owner debit or receipt',async t=>{
 const {env,calls,initial}=await setup(t)
 await initial('blocked')
 for(let i=0;i<20;i++)await reserve(env,site,day,'cards',20)
 await assert.rejects(reserveCard(env,user,'blocked'),{status:429})
 assert.equal(await calls(user,'blocked','cardSlot'),0)
 assert.equal(await calls(user,day,'cards'),0)
 t.mock.timers.tick(age+1)
 await reclaimInterrupted(env,user,'blocked')
 assert.equal(await calls(site,day,'cards'),20)
})

test('only one concurrent studio retry after a stale reservation reaches the provider',async t=>{
 const {env,calls,start}=await setup(t)
 const origin='https://cards.example',draft=crypto.randomUUID()
 Object.assign(env,{APP_ORIGIN:origin,GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture',OPENAI_API_KEY:'fixture'})
 await start(draft)
 const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({
  name:'N',sign:'T',question:'',language:'en',theme:'pine',title:'Picnic',hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:0,finale:''
 })}]}]}))
 const post=()=>worker.fetch(new Request(origin+'/api/studio',{
  method:'POST',headers:{Origin:origin,'X-Dearly-Account':user,'Content-Type':'application/json'},
  body:JSON.stringify({draft,messages:['A picnic for N.'],ratios:[],finish:true})
 }),env,{},user,{id:user})
 assert.equal((await post()).status,429)
 assert.equal(fetch.mock.callCount(),0)
 t.mock.timers.tick(age+1)
 const replies=await Promise.all([post(),post()])
 assert.deepEqual(replies.map(r=>r.status).sort(),[200,429])
 t.mock.timers.tick(age+1)
 assert.equal((await post()).status,429)
 assert.equal(fetch.mock.callCount(),1)
 assert.equal(await calls(user,draft,'composed'),1)
 for(const owner of [user,site])assert.equal(await calls(owner,day,'cards'),1)
})
