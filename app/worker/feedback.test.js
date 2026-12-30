import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {services} from '../dev.mjs'
import edge from './cloudflare.js'
import app from './index.js'

const origin='https://postcard.example'
const hash=s=>createHash('sha256').update(s).digest('base64url')
const feedback=()=>({id:crypto.randomUUID(),rating:'almost',language:'de',comment:'Etwas mehr Platz, bitte.'})
async function setup(t,mode='walkthrough'){
 const env=services()
 await env.setup()
 delete env.BUCKET
 const provider=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected provider request')})
 const logs=[],keys=[]
 for(const name of ['log','warn','error'])t.mock.method(console,name,(...args)=>logs.push(args))
 const owner='google:'+hash('tester'),token=hash(crypto.randomUUID()),email='sender@example.test'
 Object.assign(env,{
  APP_ORIGIN:origin,DEARLY_MODE:mode,GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'fixture',
  TESTER_EMAILS:email,STRIPE_MODE:'test',PAUSE_AI:'yes',
  CREATOR_LIMITER:{limit:async({key})=>{keys.push(key);return {success:true}}}
 })
 const sql=(q,...args)=>env.DB.prepare(q).bind(...args)
 await sql('INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
  hash(token),owner,email,'Sender',Date.now()+3600000).run()
 async function send(input,overrides={},method='POST'){
  const headers=new Headers({Origin:origin,Cookie:'__Host-dearly-session='+token,'X-Dearly-Account':owner,
   'Content-Type':'application/json; charset=utf-8'})
  for(const [key,value] of Object.entries(overrides))value===null?headers.delete(key):headers.set(key,value)
  const body=typeof input==='string'?input:JSON.stringify(input)
  return edge.fetch(new Request(origin+'/api/feedback',{method,headers,body}),env,{})
 }
 const rows=async()=>(await sql('SELECT * FROM creator_feedback').all()).results
 t.after(()=>assert.equal(provider.mock.callCount(),0))
 return {env,owner,send,logs,keys,rows,sql}
}

for(const mode of ['walkthrough','public']){
 test(mode+' feedback requires the active sender and same origin and has no read operation',async t=>{
  const {send,keys,env,rows}=await setup(t,mode)
  const value=feedback()
  for(const [headers,status] of [
   [{Cookie:null},401],[{'X-Dearly-Account':null},401],[{'X-Dearly-Account':'another'},401],
   [{Origin:null},403],[{Origin:'https://other.example'},403]
  ])assert.equal((await send(value,headers)).status,status)
  assert.equal((await send(undefined,{},'GET')).status,405)
  assert.deepEqual(keys,[])
  assert.deepEqual(await rows(),[])
  assert.equal((await send(value)).status,200)
  env.TESTER_EMAILS=''
  assert.equal((await send(feedback())).status,401)
  assert.equal((await rows()).length,1)
 })
}

test('retry keys deduplicate exact submissions without linking a user or touching AI allowances',async t=>{
 const {send,rows,sql,owner,keys,logs}=await setup(t)
 const value=feedback()
 const responses=await Promise.all([send(value),send(value)])
 for(const response of responses){
  assert.equal(response.status,200)
  assert.match(response.headers.get('Cache-Control'),/no-store/)
  assert.deepEqual(await response.json(),{ok:true})
 }
 const records=await rows()
 assert.equal(records.length,1)
 const {created_at,...stored}=records[0]
 assert.ok(Number.isInteger(created_at)&&created_at>0)
 assert.deepEqual(stored,{...value,edition:null,interaction:null,reason:null,stage:null})
 for(const change of [{rating:'no'},{language:'en'},{comment:'Other'}]){
  const res=await send({...value,...change})
  assert.equal(res.status,409)
  assert.ok(!(await res.text()).includes(value.comment))
 }
 assert.deepEqual(await rows(),records)
 const short={id:crypto.randomUUID(),language:'en',rating:'yes'}
 for(let i=0;i<2;i++)assert.equal((await send(short)).status,200)
 assert.equal((await rows()).length,2)
 assert.equal((await sql('SELECT comment FROM creator_feedback WHERE id=?',short.id).first()).comment,null)
 assert.equal(keys.length,7)
 assert.ok(keys.every(key=>key==='feedback:'+owner))
 assert.ok(!JSON.stringify(logs).includes(value.comment))
 for(const table of ['creator_budget','creator_orders','creator_templates'])
  assert.equal((await sql('SELECT COUNT(*) AS n FROM '+table).first()).n,0)
})

test('feedback accepts only the small JSON schema, UUIDv4 and 500 JS code units',async t=>{
 const {send,rows}=await setup(t)
 const value=feedback()
 for(const change of [
  {id:undefined},{id:value.id.slice(0,14)+'7'+value.id.slice(15)},
  {id:value.id.slice(0,19)+'1'+value.id.slice(20)},{rating:'great'},{rating:1},{language:'fr'},
  {language:undefined},{comment:null},{comment:{}},{comment:'😀'.repeat(250)+'x'},
  {comment:'nul\0text'},{comment:'\ud800'},{draft:crypto.randomUUID()},{owner:'sender'},
  {pages:[]},{photos:['private image']},{interview:'private answers'}
 ])assert.equal((await send({...value,...change})).status,422)
 for(const bad of [null,[],{}])assert.equal((await send(bad)).status,422)
 assert.equal((await send('{invalid')).status,400)
 assert.equal((await send(value,{'Content-Type':'application/jsonx'})).status,415)
 assert.equal((await send('x'.repeat(4097))).status,413)
 assert.deepEqual(await rows(),[])
 const comment='😀'.repeat(250)
 assert.equal((await send({...value,comment})).status,200)
 assert.equal((await rows())[0].comment,comment)
})

test('limiter and storage errors do not disclose the comment or claim a successful submission',async t=>{
 const {env,send,rows,logs}=await setup(t)
 const value=feedback(),limiter=env.CREATOR_LIMITER
 env.CREATOR_LIMITER={limit:async()=>({success:false})}
 const blocked=await send(value)
 assert.equal(blocked.status,429)
 assert.equal(blocked.headers.get('Retry-After'),'60')
 assert.equal((await blocked.json()).usage,undefined)
 delete env.CREATOR_LIMITER
 assert.equal((await send(value)).status,503)
 assert.deepEqual(await rows(),[])
 env.CREATOR_LIMITER=limiter
 const prepare=env.DB.prepare
 t.mock.method(env.DB,'prepare',q=>{
  if(q.includes('INSERT INTO creator_feedback'))throw Object.assign(Error(value.comment),{status:500})
  return prepare(q)
 })
 const failure=await send(value)
 assert.equal(failure.status,503)
 assert.ok(!(await failure.text()).includes(value.comment))
 assert.ok(!JSON.stringify(logs).includes(value.comment))
 assert.deepEqual(await rows(),[])
})

test('local sender can submit to the in-memory database with no external bindings',async()=>{
 const env=services()
 await env.setup()
 const send=owner=>app.fetch(new Request('http://127.0.0.1:8350/api/feedback',{
  method:'POST',headers:{Origin:'http://127.0.0.1:8350','Content-Type':'application/json'},
  body:JSON.stringify(feedback())
 }),env,{},owner)
 assert.equal((await send()).status,401)
 assert.deepEqual(await (await send('local-demo')).json(),{ok:true})
})

test('design report counts only explicit ratings, separates revisions and excludes private material',async t=>{
 const {sql,send,rows}=await setup(t)
 const value={...feedback(),edition:'html-1',stage:'first',interaction:'fold',reason:'personal'}
 const summary=async()=>(await sql('SELECT * FROM creator_design_summary ORDER BY stage').all()).results.map(x=>({...x}))
 for(const invalid of [{interaction:'home'},{stage:0},{edition:'secret'},{reason:'recipient'},{html:'body'},{reason:{text:'sensitive'}}])
  assert.equal((await send({...value,...invalid})).status,422)
 assert.equal((await rows()).length,0)
 assert.equal((await send(feedback())).status,200)
 assert.deepEqual(await summary(),[])
 for(let i=0;i<2;i++)assert.equal((await send(value)).status,200)
 assert.equal((await send({...value,reason:'ease'})).status,409)
 assert.equal((await send({...value,id:crypto.randomUUID()})).status,200)
 assert.equal((await send({...value,stage:'edited',rating:'yes',reason:undefined,id:crypto.randomUUID()})).status,200)
 const dims={edition:'html-1',interaction:'fold'}
 assert.deepEqual(await summary(),[
  {...dims,stage:'edited',reason:'unspecified',rating:'yes',votes:1},
  {...dims,stage:'first',reason:'personal',rating:'almost',votes:2}
 ])
})
