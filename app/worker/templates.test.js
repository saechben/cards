import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {services} from '../dev.mjs'
import edge from './cloudflare.js'
import app from './index.js'
import {normalizeTemplate,templateFor,saveTemplate,listTemplates} from './templates.js'

const style={theme:'sea',lettering:'hand',motion:'auto',design:{motif:'route',cover:'split',album:'story',turn:'flip'}}
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
async function setup(){
 const env=services()
 await env.setup()
 return env
}

test('only approved style fields survive, with legacy defaults limited to old cards',()=>{
 const legacy={theme:'pine',lettering:'sans',motion:'still'}
 assert.equal(normalizeTemplate(legacy),undefined)
 assert.deepEqual(templateFor(legacy),{...legacy,design:{motif:'none',cover:'split',album:'story',turn:'slide'}})
 for(const field of ['theme','lettering','motion','motif','cover','album','turn']){
  for(const invalid of [undefined,null,12,'untrusted',['sea']]){
   const input=structuredClone(style)
   const target=field in input?input:input.design
   if(invalid===undefined)delete target[field]
   else target[field]=invalid
   assert.equal(normalizeTemplate(input),undefined,field)
   assert.equal(templateFor(input),undefined,field)
  }
 }
 for(const bad of [null,{},[],Object.create(style),{...style,design:null},{...style,design:[]}]){
  assert.equal(normalizeTemplate(bad),undefined)
  assert.equal(templateFor(bad),undefined)
 }
})

test('no private or freeform data survives in storage, even nested under design',async()=>{
 const env=await setup()
 const card={...style,name:'Private name',owner:'Private owner',draft:'Private ID',sign:'Private signature',
  gift:'Private surprise',secret:'Private note',relationship:'Private relation',usage:{input:120},
  photos:['data:image/jpeg;base64,private'],pages:[{text:'Private text',egg:'Private egg'}],
  design:{...style.design,html:'<div>Private</div>',path:'M100 0Z',comment:'Private',motifs:['Private']}}
 assert.deepEqual(normalizeTemplate(card),style)
 assert.deepEqual(templateFor(card),style)
 await saveTemplate(env,card)
 await saveTemplate(env,{...style,theme:'private'})
 const {results}=await sql(env,'SELECT * FROM creator_templates').all()
 assert.equal(results.length,1)
 const {touched,...saved}=results[0]
 assert.ok(Number.isInteger(touched)&&touched>0)
 assert.deepEqual(saved,{theme:'sea',lettering:'hand',motion:'auto',...style.design,uses:1})
 assert.deepEqual(await listTemplates(env),[style])
 await assert.rejects(sql(env,"UPDATE creator_templates SET motif='private'").run(),/CHECK constraint failed/)
})

test('equivalent designs count once in the latest 24 styles and move to the front on reuse',async()=>{
 const env=await setup()
 assert.deepEqual(await listTemplates(env),[])
 const designs=[]
 for(const theme of ['rose','sun','sea','pine']){
  for(const motif of ['heart','celebration','waves','botanical','none','stars','route']){
   designs.push({...style,theme,design:{...style.design,motif}})
  }
 }
 for(const option of designs)await saveTemplate(env,option)
 const newest=designs.toReversed()
 assert.deepEqual(await listTemplates(env),newest.slice(0,24))
 const count=async()=>sql(env,'SELECT uses,touched FROM creator_templates WHERE theme=? AND motif=?','rose','heart').first()
 const before=await count()
 await Promise.all([saveTemplate(env,designs[0]),saveTemplate(env,{...designs[0],name:'Another sender'})])
 assert.deepEqual(await listTemplates(env),[designs[0],...newest.slice(0,23)])
 const after=await count()
 assert.equal(after.uses,3)
 assert.ok(after.touched>before.touched)
})

const origin='https://postcard.example'
const hash=value=>createHash('sha256').update(value).digest('base64url')
async function site(mode){
 const email='sender@example.test',token=hash(crypto.randomUUID()),owner='google:'+hash('sender')
 const env=Object.assign(await setup(),{
  APP_ORIGIN:origin,DEARLY_MODE:mode,GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'fixture',
  TESTER_EMAILS:email,OPENAI_API_KEY:'fake',STRIPE_MODE:'test'
 })
 await sql(env,'INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
  hash(token),owner,email,'Sender',Date.now()+3600000).run()
 const headers={Cookie:'__Host-dearly-session='+token,'X-Dearly-Account':owner,Origin:origin,'Content-Type':'application/json'}
 async function request(path='/api/templates',options={headers}){
  const tasks=[]
  const result=await edge.fetch(new Request(origin+path,options),env,{waitUntil:p=>tasks.push(p)})
  await Promise.all(tasks)
  return result
 }
 const write=body=>request('/api/studio',{method:'POST',headers,body:JSON.stringify(body)})
 return {env,request,write,headers}
}

test('template lookup requires a valid session on both hosted modes and spends no AI allowance',async t=>{
 const provider=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected provider request')})
 for(const mode of ['walkthrough','public']){
  const {env,request,headers}=await site(mode)
  await saveTemplate(env,style)
  assert.equal((await request('/api/templates',{})).status,401)
  const response=await request()
  assert.equal(response.status,200)
  assert.match(response.headers.get('Cache-Control'),/no-store/)
  assert.deepEqual(await response.json(),{templates:[style]})
  const post=await request('/api/templates',{headers,method:'POST',body:JSON.stringify(style)})
  assert.equal(post.status,405)
  env.TESTER_EMAILS=''
  assert.equal((await request()).status,401)
  assert.equal((await sql(env,'SELECT COUNT(*) AS n FROM creator_budget').first()).n,0)
 }
 const local=await setup()
 await saveTemplate(local,style)
 const response=await app.fetch(new Request(origin+'/api/templates'),local,{},'local-demo')
 assert.deepEqual(await response.json(),{templates:[style]})
 assert.equal(provider.mock.callCount(),0)
})

test('finished creations and successful edits add only style, never interview turns or failed generations',async t=>{
 const {env,write,request}=await site('walkthrough')
 const record={...style,name:'Mia',sign:'Jo',question:'',language:'en',title:'Picnic',hello:'Dear Mia,',
  letter:'I ate three.',albums:[],coverPhoto:0,finale:'',framing:[]}
 const edited={...style,theme:'rose'}
 const replies=[{action:'reply',message:'What made her smile?'},record,{...record,...edited}]
 t.mock.method(globalThis,'fetch',async()=>{
  const value=replies.shift()
  return value?Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]}):new Response(null,{status:503})
 })
 const draft=crypto.randomUUID(),input={draft,interview:true,messages:['Who?','My sister'],ratios:[]}
 assert.equal((await (await write(input)).json()).question,'What made her smile?')
 assert.deepEqual(await listTemplates(env),[])
 const card=await (await write({...input,finish:true})).json()
 assert.equal(card.remaining,3)
 assert.deepEqual(await listTemplates(env),[style])
 const change={draft,current:card,messages:['Use rose ink'],ratios:[]}
 assert.equal((await (await write(change)).json()).remaining,2)
 assert.equal((await write(change)).status,502)
 assert.deepEqual(await (await request()).json(),{templates:[edited,style]})
 assert.equal((await sql(env,'SELECT SUM(uses) AS n FROM creator_templates').first()).n,2)
})

test('only approved hints reach the writer and a template storage outage cannot discard the new card',async t=>{
 const {env,write}=await site('walkthrough')
 const input={draft:crypto.randomUUID(),messages:['A postcard for Mia'],finish:true,ratios:[]}
 const record={...style,name:'Mia',sign:'Jo',question:'',language:'en',title:'Picnic',hello:'Dear Mia,',
  letter:'I ate three.',albums:[],coverPhoto:0,finale:'',framing:[]}
 let hint
 const provider=t.mock.method(globalThis,'fetch',async(url,{body})=>{
  hint=JSON.parse(JSON.parse(body).input).styleHint
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(record)}]}]})
 })
 assert.equal((await write({...input,template:{...style,design:{}}})).status,422)
 assert.equal(provider.mock.callCount(),0)
 const warn=t.mock.method(console,'warn',()=>{})
 const prepare=env.DB.prepare
 t.mock.method(env.DB,'prepare',query=>{
  if(query.includes('INSERT INTO creator_templates'))throw Error('private storage details')
  return prepare(query)
 })
 const template={...style,creator:'private sender',design:{...style.design,path:'private drawing'}}
 const card=await (await write({...input,template})).json()
 assert.deepEqual(hint,style)
 assert.equal(card.remaining,3)
 assert.equal(card.pages[0].title,'Picnic')
 assert.equal(provider.mock.callCount(),1)
 const logs=JSON.stringify(warn.mock.calls.map(c=>c.arguments))
 assert.match(logs,/template_save_failed/)
 assert.doesNotMatch(logs,/private|Picnic|Mia/)
})
