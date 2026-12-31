import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {services} from '../dev.mjs'
import {sealCard,parseLink,unsealCard,validStampPhoto} from '../public/make/shared.js'
import {templateFor} from './templates.js'
import {reserve} from './budget.js'
import edge from './cloudflare.js'

const origin='https://postcard.example'
const hash=(value,format='base64url')=>createHash('sha256').update(value).digest(format)
const binary='application/octet-stream'
const bytes=crypto.getRandomValues(new Uint8Array(32))
const lifetime=30*24*60*60*1000

async function setup(t){
 const logs=[]
 for(const name of ['log','warn','error'])t.mock.method(console,name,(...args)=>logs.push(args))
 const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected external request')})
 t.after(()=>assert.equal(network.mock.callCount(),0))
 const limiter={limit:async()=>({success:true})}
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',STRIPE_MODE:'test',OPENAI_API_KEY:'fixture',
  GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'fixture',TESTER_EMAILS:'author@example.test',
  PREVIEW_PASSWORD_HASH:hash('fixture','hex'),AUTH_LIMITER:limiter,CREATOR_LIMITER:limiter,
  ASSETS:{async fetch(req){
   const path=new URL(req.url).pathname
   const body=await readFile('public'+path)
   return new Response(body,{headers:{'Content-Type':path.endsWith('.css')?'text/css':'text/javascript'}})
  }}
 })
 await env.setup()
 const sql=(q,...params)=>env.DB.prepare(q).bind(...params)
 const owner='google:'+hash('author'),token=hash(crypto.randomUUID()),draft=crypto.randomUUID()
 await sql('INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
  hash(token),owner,env.TESTER_EMAILS,'Author',Date.now()+3600000).run()
 await reserve(env,owner,draft,'composed',1)
 const author={Cookie:'__Host-dearly-session='+token,'X-Dearly-Account':owner}
 const get=(path,headers={})=>edge.fetch(new Request(origin+path,{headers}),env,{})
 const post=(path,body,options={})=>{
  const headers=new Headers({Origin:origin})
  for(const [key,value] of Object.entries(options))value===null?headers.delete(key):headers.set(key,value)
  return edge.fetch(new Request(origin+path,{method:'POST',headers,body}),env,{})
 }
 async function guest(){
  const login=await post('/auth/preview',new URLSearchParams({password:'fixture'}))
  assert.equal(login.status,303)
  const Cookie=login.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')
  const {account}=await (await get('/api/config',{Cookie})).json()
  assert.match(account.scope,/^guest:/)
  return {Cookie,'X-Dearly-Account':account.scope}
 }
 const share=(body=bytes,options={})=>post('/api/share',body,{...author,'Content-Type':binary,'X-Dearly-Draft':draft,...options})
 const open=(id,options)=>post('/api/shared',id,options)
 const revoke=(id,options={})=>post('/api/revoke',id,{...author,...options})
 const row=id=>sql('SELECT * FROM creator_shares WHERE id=?',id).first()
 const object=id=>env.BUCKET.get('shares/'+id)
 async function publish(){
  const response=await share()
  assert.equal(response.status,200)
  return response.json()
 }
 async function cleanup(){
  const jobs=[]
  await edge.scheduled({},env,{waitUntil:promise=>jobs.push(promise)})
  await Promise.all(jobs)
 }
 return {env,owner,author,logs,get,post,sql,guest,share,open,revoke,row,object,publish,cleanup}
}

test('anonymous recipients get the card reader without access to the creator or its APIs',async t=>{
 const {get,post}=await setup(t)
 const shell=await get('/card')
 assert.equal(shell.status,200)
 assert.match(shell.headers.get('content-type'),/^text\/html/)
 assert.match(shell.headers.get('x-robots-tag'),/noindex/)
 assert.equal(shell.headers.get('referrer-policy'),'no-referrer')
 const html=await shell.text()
 assert.match(html,/make\/receive\.js/)
 assert.doesNotMatch(html,/make\/walk\.js|auth\/preview|api\/config/)
 for(const file of ['receive.js','shared.js','card.js','layout.js','choreography.js','context-turn.js','arrivals.js','scene.js','scene-render.js','direct.js','direct-reader.js','receive.css','card.css']){
  const asset=await get('/make/'+file+'?v=1')
  assert.equal(asset.status,200,file)
  assert.equal(asset.headers.get('content-type'),file.endsWith('.js')?'text/javascript':'text/css')
 }
 assert.equal((await get('/media/fraunces-800-normal.woff2')).status,200)
 for(const path of ['/make/walk.js','/app.js','/api/config','/api/templates'])assert.equal((await get(path)).status,401,path)
 for(const path of ['/api/studio','/api/share','/api/revoke'])assert.equal((await post(path,bytes)).status,401,path)
})

test('a share stores only opaque bytes and minimal metadata, and opens without a session',async t=>{
 const {owner,logs,publish,row,object,open}=await setup(t)
 const start=Date.now()
 const result=await publish()
 const {id,expires}=result
 assert.deepEqual(result,{id,expires})
 assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
 assert.ok(expires>=start+lifetime&&expires<=Date.now()+lifetime)
 assert.deepEqual({...await row(id)},{id,owner,expires})
 assert.deepEqual(new Uint8Array(await new Response((await object(id)).body).arrayBuffer()),bytes)
 const response=await open(id)
 assert.equal(response.status,200)
 assert.equal(response.headers.get('content-type'),binary)
 assert.match(response.headers.get('cache-control'),/no-store/)
 assert.equal(response.headers.get('x-content-type-options'),'nosniff')
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes)
 assert.equal((await open(crypto.randomUUID())).status,404)
 assert.ok(!JSON.stringify(logs).includes(id))
})

test('a guest can send a finished card without the interview, unused photos or the link key reaching storage',async t=>{
 const {env,guest,share,open,object,row,logs}=await setup(t)
 const sender=await guest(),draft=crypto.randomUUID()
 await reserve(env,sender['X-Dearly-Account'],draft,'composed',1)
 const photo='data:image/jpeg;base64,/9j/QQ=='
 const stampPhoto='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=='
 const {body,key}=await sealCard({
  stationery:'postcard-v1',name:'Mia',title:'Für dich',language:'de',turns:['Private interview'],
  stampPhoto,photos:['data:image/jpeg;base64,/9j/Qg==',photo],
  pages:[{type:'cover',title:'Für dich',pics:[1]},{type:'end',text:'Bis bald!',egg:'PS!',pics:[]}]
 })
 const reply=await share(body,{...sender,'X-Dearly-Draft':draft})
 assert.equal(reply.status,200)
 const {id}=await reply.json()
 const link=parseLink(id+'.'+key)
 const stored=await new Response((await object(id)).body).text()
 for(const value of [key,'Private interview','Für dich',photo,stampPhoto]){
  assert.ok(!stored.includes(value))
  assert.ok(!JSON.stringify([await row(id),logs]).includes(value))
 }
 const response=await open(link.id)
 const card=await unsealCard(await response.arrayBuffer(),link.key)
 assert.equal(card.title,'Für dich')
 assert.equal(card.pages[1].text,'Bis bald!')
 assert.equal(card.pages[1].egg,'PS!')
 assert.equal(card.stampPhoto,stampPhoto)
 assert.deepEqual(card.photos,[photo])
 assert.deepEqual(card.pages[0].pics,[0])
 assert.equal(card.turns,undefined)
})

test('a stamp never consumes an album slot or enters a reusable design',async()=>{
 const stampPhoto='data:image/jpeg;base64,/9j/'+'A'.repeat(399964)+'AAAA/9k='
 assert.equal(stampPhoto.length,399999)
 assert.ok(validStampPhoto(stampPhoto))
 assert.equal(validStampPhoto(stampPhoto.replace('/9j/','/9j/AAAA')),false)
 const original={stationery:'postcard-v1',name:'Lou',title:'Hello',theme:'pine',motion:'auto',lettering:'hand',
  photos:Array(12).fill('data:image/jpeg;base64,/9j/QQ=='),
  pages:['cover','note','end'].map((type,i)=>({type,pics:[0,1,2,3].map(j=>i*4+j)}))}
 const withStamp={...original,stampPhoto}
 assert.deepEqual(templateFor(withStamp),templateFor(original))
 const {body,key}=await sealCard(withStamp)
 const card=await unsealCard(body,key)
 assert.equal(card.stampPhoto,stampPhoto)
 assert.equal(card.photos.length,12)
 assert.deepEqual(card.pages,original.pages)
 const plain=await sealCard(original)
 assert.equal(Object.hasOwn(await unsealCard(plain.body,plain.key),'stampPhoto'),false)
})

test('invalid hidden image data is rejected before encryption and after decryption',async t=>{
 const card={stationery:'postcard-v1',name:'Lou',title:'Hello',photos:[],
  pages:[{type:'cover',pics:[]},{type:'end',pics:[]}]}
 const {body,key}=await sealCard(card)
 for(const stampPhoto of [null,[],'','https://example.test/a.jpg','data:image/svg+xml;base64,/9j/AAAA/9k=',
  'data:image/jpeg;base64,QkJC4AAQSkZJRgABAQAAAQABAAD/2Q==','data:image/jpeg;base64,/9j/4AAQAAAA',
  'data:image/jpeg;base64,/9j/=AAA/9k=','data:image/jpeg;base64,/9j/AAAA/9l=',
  'data:image/jpeg;base64,/9j/'+'A'.repeat(400000)+'AAAA/9k=']){
  await assert.rejects(sealCard({...card,stampPhoto}),/Invalid card/)
 }
 // A valid key does not guarantee that the sender used our editor.
 const fake=new TextEncoder().encode(JSON.stringify({...card,stampPhoto:'https://example.test/tracker.jpg'}))
 t.mock.method(crypto.subtle,'decrypt',async()=>fake.buffer)
 await assert.rejects(unsealCard(body,key),/Invalid card/)
})

test('only the author of a composed draft can share it and revoke its links',async t=>{
 const {share,guest,revoke,open,publish,row,object}=await setup(t)
 const other=await guest()
 assert.equal((await share(bytes,other)).status,409)
 assert.equal((await share(bytes,{'X-Dearly-Draft':crypto.randomUUID()})).status,409)
 assert.equal((await share(bytes,{'X-Dearly-Account':other['X-Dearly-Account']})).status,401)
 const {id}=await publish()
 assert.equal((await revoke(id,{'X-Dearly-Account':null})).status,401)
 assert.equal((await revoke(id,other)).status,200)
 assert.equal((await open(id)).status,200)
 for(let i=0;i<2;i++)assert.equal((await revoke(id)).status,200)
 assert.equal((await open(id)).status,404)
 assert.equal(await object(id),null)
 assert.ok(!await row(id))
})

test('sharing, reading and revocation require the site origin and reject GET',async t=>{
 const {get,author,share,open,revoke,publish}=await setup(t)
 const {id}=await publish()
 for(const Origin of [null,'https://different.example']){
  assert.equal((await share(bytes,{Origin})).status,403)
  assert.equal((await open(id,{Origin})).status,403)
  assert.equal((await revoke(id,{Origin})).status,403)
 }
 for(const path of ['/api/share','/api/revoke'])assert.equal((await get(path,author)).status,405)
 assert.equal((await get('/api/shared',author)).status,404)
 assert.equal((await open(id)).status,200)
})

test('only bounded binary uploads are stored, even when content length is absent',async t=>{
 const {share,sql}=await setup(t)
 assert.equal((await share(bytes,{'X-Dearly-Draft':null})).status,400)
 assert.equal((await share(bytes,{'X-Dearly-Draft':'invalid'})).status,400)
 assert.equal((await share(bytes,{'Content-Type':'application/json'})).status,415)
 assert.equal((await share(new Uint8Array(31))).status,400)
 assert.equal((await share(new Uint8Array(12500001))).status,413)
 assert.equal((await sql('SELECT COUNT(*) AS n FROM creator_shares').first()).n,0)
 assert.equal((await share(new Uint8Array(12500000))).status,200)
})

test('ten daily shares per creator under concurrent uploads, with independent guest allowance',async t=>{
 const {env,guest,share,sql}=await setup(t)
 const results=await Promise.all(Array.from({length:11},()=>share()))
 assert.equal(results.filter(r=>r.status===200).length,10)
 assert.equal(results.filter(r=>r.status===429).length,1)
 assert.equal((await sql('SELECT COUNT(*) AS n FROM creator_shares').first()).n,10)
 const other=await guest(),draft=crypto.randomUUID()
 await reserve(env,other['X-Dearly-Account'],draft,'composed',1)
 assert.equal((await share(bytes,{...other,'X-Dearly-Draft':draft})).status,200)
})

test('expiry immediately denies access and scheduled cleanup erases only expired snapshots',async t=>{
 const {sql,publish,open,object,row,cleanup}=await setup(t)
 const old=await publish(),current=await publish()
 await sql('UPDATE creator_shares SET expires=? WHERE id=?',Date.now()-1,old.id).run()
 assert.equal((await open(old.id)).status,404)
 await cleanup()
 assert.equal(await object(old.id),null)
 assert.ok(!await row(old.id))
 assert.equal((await open(current.id)).status,200)
})

test('revocation blocks reads immediately even if the object must be deleted on retry',async t=>{
 const {env,revoke,publish,open,object,row,cleanup}=await setup(t)
 const {id}=await publish()
 const failure=t.mock.method(env.BUCKET,'delete',async()=>{throw Error('Storage unavailable')})
 assert.equal((await revoke(id)).status,200)
 assert.equal((await open(id)).status,404)
 assert.ok(await object(id))
 failure.mock.restore()
 await cleanup()
 assert.equal(await object(id),null)
 assert.ok(!await row(id))
})

test('reads and writes stop when throttled or the limiter is unavailable',async t=>{
 const {env,open,share,revoke,publish}=await setup(t)
 const {id}=await publish()
 env.CREATOR_LIMITER.limit=async()=>({success:false})
 assert.equal((await share()).status,429)
 assert.equal((await open(id)).status,429)
 assert.equal((await revoke(id)).status,429)
 delete env.CREATOR_LIMITER
 assert.equal((await share()).status,503)
 assert.equal((await open(id)).status,503)
})

test('only an exact id retrieves a snapshot, and a missing object returns the same generic 404',async t=>{
 const {env,open,revoke,publish}=await setup(t)
 const {id}=await publish()
 assert.equal((await open(id+'x')).status,404)
 assert.equal((await revoke(JSON.stringify(id))).status,400)
 assert.equal((await open(id)).status,200)
 await env.BUCKET.delete('shares/'+id)
 assert.equal((await open(id)).status,404)
})

test('public checkout keeps old links readable and revocable by their sender without creating more',async t=>{
 const {env,share,revoke,publish,open}=await setup(t)
 const {id}=await publish()
 env.DEARLY_MODE='public'
 assert.equal((await share()).status,404)
 assert.equal((await open(id)).status,200)
 assert.equal((await revoke(id,{'X-Dearly-Account':'google:other'})).status,401)
 assert.equal((await open(id)).status,200)
 assert.equal((await revoke(id)).status,200)
 assert.equal((await open(id)).status,404)
})
