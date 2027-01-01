import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'
import {StudioJob} from './studio-job.js'
import {stagePreview,finishPreview,previewEnabled} from './account-previews.js'

const origin='https://postcard.example'
const hash=s=>createHash('sha256').update(s).digest('base64url')
const id=()=>crypto.randomUUID()
const ref=({draft,job})=>({draft,job})
const sql=(env,q,...args)=>env.DB.prepare(q).bind(...args)
const photo='data:image/jpeg;base64,'+btoa('\xff\xd8\xffsmall image\xff\xd9')
const card=()=>({draft:id(),job:id(),messages:['interview-only details'],ratios:[1.5],finish:true,
 accountSave:{photos:[photo],stampPhoto:photo,secret:'behind the stamp',gift:'tickets'}})
const quote=({draft})=>({id:id(),draft,firstFree:true,expected:'test',expectedAmount:0,language:'en',acceptTerms:true})
async function firstCard(post){
 const body=card(),request=quote(body)
 const res=await post('begin-creation',request)
 assert.equal(res.status,200)
 const grant=await res.json()
 assert.equal(grant.id,request.id)
 assert.equal(grant.state,'free_ready')
 return {...body,creationId:grant.id}
}
async function legacyPreview(env,owner){
 const body=card(),row=await stagePreview(env,owner,body)
 assert.equal(await finishPreview(env,row,body.accountSave,body.ratios,{pages:[{title:'Picnic'}]}),true)
 return body
}
const success=(title='Picnic')=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({
 name:'N',sign:'T',question:'',language:'en',theme:'pine',title,hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:1,finale:''
})}]}]})

// Use the full session, database migrations, Worker, job and spending limits.
// Only the provider, object namespace and bucket are local substitutes.
async function setup(t){
 const jobs=new Map(),objects=new Map(),tasks=[],logs=[]
 const provider=t.mock.method(globalThis,'fetch',()=>success())
 for(const level of ['log','warn','error'])t.mock.method(console,level,event=>logs.push(event))
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'public',SAMPLES:{get:async()=>null},OPENAI_API_KEY:'fixture',
  GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture',TESTER_EMAILS:'author@example.test',
  AUTH_LIMITER:{limit:async()=>({success:true})},FIREBASE_PROJECT_ID:'email-auth',FIREBASE_WEB_API_KEY:'AIza'+'B'.repeat(35),
  STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',
  BUCKET:{put:async(k,v)=>objects.set(k,v),get:async k=>objects.has(k)?{body:objects.get(k)}:null,delete:async k=>objects.delete(k)},
  STUDIO_JOBS:{idFromName:name=>name,get(key){
   if(!jobs.has(key))jobs.set(key,new StudioJob({waitUntil:p=>tasks.push(p),storage:{setAlarm:async()=>{}}},env))
   return {fetch:(url,init)=>jobs.get(key).fetch(new Request(url,init))}
  }}
 })
 await env.setup()
 const dispatch=(route,options)=>worker.fetch(new Request(origin+'/api/'+route,options),env,{waitUntil:p=>tasks.push(p)})
 const config=async(cookie='')=>(await dispatch('config',{headers:{cookie}})).json()
 async function login(owner='google:'+hash('author')){
  const token=hash(id()),cookie='__Host-dearly-session='+token
  await sql(env,'INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
   hash(token),owner,'author@example.test','A',Date.now()+3600000).run()
  const post=(route,body={},extra={})=>dispatch(route,{method:'POST',
   headers:{Origin:origin,cookie,'X-Dearly-Account':owner,'Content-Type':'application/json',...extra},body:JSON.stringify(body)})
  return {owner,cookie,post,list:async()=>(await (await post('previews')).json()).previews}
 }
 async function cleanup(){
  const pending=[]
  await worker.scheduled({},env,{waitUntil:p=>pending.push(p)})
  await Promise.all(pending)
 }
 return {env,config,dispatch,login,cleanup,provider,jobs,objects,tasks,logs,...await login()}
}

test('a background job without a valid grant never generates or leaves a private preview',async t=>{
 const {post,provider,jobs,objects,list,tasks}=await setup(t)
 const body=card()
 assert.equal((await post('studio',body)).status,402)
 assert.equal(jobs.size,0)
 assert.equal((await post('studio',{...body,creationId:id()})).status,202)
 await Promise.all(tasks)
 assert.equal((await post('studio-job',ref(body))).status,404)
 assert.equal(provider.mock.callCount(),0)
 assert.equal(objects.size,0)
 assert.deepEqual(await list(),[])
})

test('a generation completes without a browser, recovers after eviction and never stores its interview',async t=>{
 const {env,config,cookie,post,list,jobs,tasks,objects,provider,logs,login}=await setup(t)
 assert.equal((await config(cookie)).accountPreviews,true)
 assert.equal((await config()).accountPreviews,undefined)
 const body=await firstCard(post),preview=ref(body),wait=Promise.withResolvers()
 provider.mock.mockImplementation(()=>wait.promise)
 const starts=await Promise.all([post('studio',body),post('studio',body)])
 for(const res of starts){
  assert.equal(res.status,202)
  assert.deepEqual(await res.json(),{pending:true,accountSaved:true})
 }
 assert.equal(tasks.length,1)
 const [pending]=await list()
 assert.deepEqual(pending,{...preview,title:'',state:'pending',created:pending.created,expires:pending.created+1200000})
 assert.equal(objects.size,0)
 assert.equal((await post('preview',preview)).status,404)
 wait.resolve(success())
 await Promise.all(tasks)
 jobs.clear()
 const [ready]=await list()
 assert.deepEqual(ready,{...pending,state:'ready',title:'Picnic',expires:ready.expires})
 assert.ok(ready.expires>=ready.created+7*86400000)
 assert.equal(objects.size,1)
 const [key]=objects.keys()
 assert.match(key,/^account-previews\/[a-f0-9-]+$/)
 assert.doesNotMatch(objects.get(key),/interview-only|messages|confirmedPlan|usage|owner|job|draft/)
 assert.doesNotMatch(JSON.stringify(logs),/interview-only|Picnic|stamp|tickets|google:/)
 assert.doesNotMatch(provider.mock.calls[0].arguments[1].body,/small image|accountSave|behind the stamp|tickets|\/9j\//)
 const signedInAgain=await login()
 const res=await signedInAgain.post('preview',preview)
 assert.equal(res.status,200)
 assert.match(res.headers.get('Cache-Control'),/no-store/)
 const {result,creation,...rest}=await res.json()
 assert.deepEqual(creation,{id:body.creationId,state:'free_ready'})
 assert.equal(result.pages[0].title,'Picnic')
 assert.deepEqual(rest,{...preview,...body.accountSave,ratios:body.ratios})
 assert.deepEqual(await (await post('studio-job',preview)).json(),{...result,accountSaved:true})
 assert.equal((await post('studio',body)).status,202)
 assert.equal(provider.mock.callCount(),1)
 assert.deepEqual(await (await post('orders')).json(),{orders:[]})
 assert.equal((await config(cookie)).firstFree,false)
 assert.equal((await post('open',{token:body.job})).status,404)
 assert.equal((await sql(env,'SELECT COUNT(*) AS n FROM creator_previews').first()).n,1)
})

test('session scope, origin and billing mode protect private previews, including same-mailbox accounts',async t=>{
 const {env,login,post,config,owner,cookie,tasks,objects}=await setup(t)
 const other=await login('email:'+hash('other')),body=await firstCard(post),preview=ref(body)
 assert.equal((await config(other.cookie)).accountPreviews,true)
 assert.equal((await post('studio',body)).status,202)
 await Promise.all(tasks)
 for(const route of ['previews','preview','preview-delete']){
  assert.equal((await post(route,preview,{cookie:''})).status,401)
  assert.equal((await post(route,preview,{cookie:other.cookie})).status,401)
  assert.equal((await post(route,preview,{Origin:'https://elsewhere.example'})).status,403)
 }
 assert.deepEqual(await other.list(),[])
 assert.equal((await other.post('preview',preview)).status,404)
 assert.equal((await other.post('preview-delete',preview)).status,404)
 assert.equal((await other.post('studio-job',preview)).status,410)
 env.STRIPE_MODE='live'
 assert.deepEqual(await (await post('previews')).json(),{previews:[]})
 assert.equal((await post('preview',preview)).status,404)
 assert.equal((await post('studio-job',preview)).status,410)
 env.STRIPE_MODE='test'
 assert.equal((await post('preview-delete',preview)).status,200)
 assert.equal((await config(other.cookie)).firstFree,false)
 assert.equal((await other.post('begin-creation',quote(card()))).status,409)
 assert.equal((await post('preview',preview)).status,404)
 assert.equal((await post('studio-job',preview)).status,410)
 assert.equal(objects.size,0)
 for(const DEARLY_MODE of ['walkthrough','demo'])assert.equal(previewEnabled({...env,DEARLY_MODE},owner),false)
 assert.equal(previewEnabled(env,'guest:visitor'),false)
 delete env.STUDIO_JOBS
 assert.equal((await config(cookie)).accountPreviews,undefined)
 assert.equal((await post('previews')).status,404)
})

test('only bounded render copies with matching ratios can enter a finished generation',async t=>{
 const {env,post,list,provider,jobs}=await setup(t)
 const {accountSave,...input}=await firstCard(post)
 for(const patch of [
  {photos:[]},{photos:['https://example.test']},{photos:[photo+'a'.repeat(1600000)]},
  {stampPhoto:'untrusted'},{secret:'x'.repeat(191)},{gift:1},{messages:[]},{ratios:[3]},{originals:[]}
 ])assert.equal((await post('studio',{...input,accountSave:{...accountSave,...patch}})).status,400)
 for(const patch of [{finish:false},{job:undefined},{previewOnly:true},...[null,[],true,'',{},42].map(accountSave=>({accountSave}))]){
  assert.equal((await post('studio',{...input,accountSave,...patch})).status,400)
 }
 assert.equal((await post('studio',null)).status,400)
 assert.equal((await post('studio',{...input,accountSave,ratios:[-1]})).status,422)
 assert.equal((await post('studio',{...input,accountSave,notes:'a'.repeat(1500001)})).status,413)
 assert.equal((await post('studio',input,{'Content-Length':'14000001'})).status,413)
 assert.deepEqual(await list(),[])
 assert.equal(provider.mock.callCount(),0)
 assert.equal(jobs.size,0)
 env.DEARLY_MODE='walkthrough'
 assert.equal((await post('studio',{...input,accountSave})).status,400)
})

test('a direct HTML card and crop instructions survive a large upload, without giving the model the saved photos',async t=>{
 const {post,provider,objects,tasks}=await setup(t)
 const body=await firstCard(post),large='data:image/jpeg;base64,'+btoa('\xff\xd8\xff'+'x'.repeat(700000)+'\xff\xd9')
 Object.assign(body,{format:'html-v1',ratios:[1.5,1.3],previews:[photo,photo],accountSave:{photos:[large,large]}})
 const html='<main><h1>Picnic</h1><img src="photo:1" alt="Orchard"><details><summary>Open</summary><img src="photo:2" alt="Tree"><p>Thanks, Jo.</p></details></main>'
 const css='main{background:#ffefd0;color:#452722}h1{font:italic 3rem Instrument}details[open] p{transform:rotate(-2deg)}'
 const crop={number:1,x:10,y:15,width:70,height:60}
 const output={name:'N',sign:'Jo',language:'en',title:'Picnic',letter:'Thanks, Jo.',html,css,framing:[crop]}
 provider.mock.mockImplementation(()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]}))
 assert.equal((await post('studio',body)).status,202)
 await Promise.all(tasks)
 const saved=await (await post('preview',ref(body))).json()
 assert.equal(objects.size,1)
 assert.deepEqual(saved.result.direct,{html,css})
 assert.equal(saved.result.frames[0].width,70)
 assert.equal(saved.photos[1].length,large.length)
 assert.equal(provider.mock.calls[0].arguments[1].body.includes(large),false)
})

test('a failed edit and an R2 outage both preserve the last good version and avoid duplicate charges',async t=>{
 const {env,post,list,provider,objects,tasks,cleanup}=await setup(t)
 const body=await firstCard(post),original=ref(body)
 await post('studio',body)
 const current=await (await post('studio-job',original)).json()
 assert.equal(current.accountSaved,true)
 const edit={...body,job:id(),current,finish:false,messages:['Retitle it.']}
 provider.mock.mockImplementationOnce(()=>Response.json({error:'failed'},{status:400}))
 await post('studio',edit)
 const failed=await post('studio-job',ref(edit))
 assert.equal(failed.ok,false)
 assert.equal((await failed.json()).accountSaved,false)
 assert.deepEqual((await list()).map(ref),[original])
 const put=env.BUCKET.put
 env.BUCKET.put=async(k,v)=>{await put(k,v);throw Error('uncertain write')}
 provider.mock.mockImplementationOnce(()=>success('Afternoon'))
 edit.job=id()
 await post('studio',edit)
 const result=await (await post('studio-job',ref(edit))).json()
 assert.equal(result.accountSaved,false)
 assert.equal(result.pages[0].title,'Afternoon')
 assert.equal(result.remaining,2)
 assert.deepEqual((await list()).map(ref),[original])
 assert.equal(objects.size,2)
 await cleanup()
 assert.equal(objects.size,1)
 env.BUCKET.put=put
 edit.job=id()
 provider.mock.mockImplementationOnce(()=>success('Four o’clock'))
 await post('studio',edit)
 await Promise.all(tasks)
 assert.equal((await list())[0].title,'Four o’clock')
 assert.equal((await post('preview',original)).status,404)
 assert.equal((await post('studio-job',original)).status,410)
 await cleanup()
 assert.equal(objects.size,1)
 assert.equal(provider.mock.callCount(),4)
})

test('newest successful edit wins, staging is bounded, and expiry works before and after the sweep',async t=>{
 const {env,owner,post,list,objects,cleanup}=await setup(t)
 const body=card(),edit={...body,job:id()}
 const write=(row,title)=>finishPreview(env,row,body.accountSave,body.ratios,{pages:[{title}]})
 const earlier=await stagePreview(env,owner,body),newer=await stagePreview(env,owner,edit)
 assert.equal(await write(newer,'Later'),true)
 assert.equal(await write(earlier,'Earlier'),false)
 assert.deepEqual((await list()).map(ref),[ref(edit)])
 assert.equal(objects.size,1)
 for(let i=0;i<4;i++)assert.ok(await stagePreview(env,owner,card()))
 assert.equal((await post('studio',await firstCard(post))).status,409)
 assert.equal((await list()).length,5)
 await sql(env,'UPDATE creator_previews SET expires=?',Date.now()-1).run()
 assert.deepEqual(await list(),[])
 assert.equal((await post('preview',ref(edit))).status,404)
 assert.equal(objects.size,1)
 await cleanup()
 assert.equal(objects.size,0)
 assert.equal((await sql(env,'SELECT COUNT(*) AS n FROM creator_previews').first()).n,0)
})

const checkout=(body,free=false)=>({
 id:id(),preview:ref(body),expected:'test',acceptTerms:true,firstFree:free,expectedAmount:free?0:199,
 card:{title:'Picnic',name:'N',sign:'T',theme:'pine',photos:body.accountSave.photos,
  pages:['cover','end'].map(type=>({type,title:'Picnic',text:'Hi',surprise:'',pics:type==='cover'?[0]:[]}))}
})

test('delivery of the free card retires only an owned preview and deleting the order never restores it',async t=>{
 const {env,owner,post,list,objects,cleanup,tasks,config,cookie}=await setup(t)
 const first=await firstCard(post)
 assert.equal((await post('studio',first)).status,202)
 await Promise.all(tasks)
 const second=await legacyPreview(env,owner)
 assert.deepEqual((await list()).map(ref),[ref(second),ref(first)])
 const order={...checkout(first,true),id:first.creationId,draft:first.draft}
 assert.equal((await post('finish-creation',{...order,acceptTerms:false})).status,422)
 assert.equal((await list()).length,2)
 assert.equal((await post('finish-creation',order)).status,200)
 assert.deepEqual((await list()).map(ref),[ref(second)])
 assert.equal((await post('preview',ref(first))).status,404)
 assert.equal((await post('delete',{id:order.id})).status,200)
 assert.equal((await config(cookie)).firstFree,false)
 assert.deepEqual((await list()).map(ref),[ref(second)])
 await cleanup()
 assert.equal(objects.size,1)
})

const stripeSession=order=>({id:'cs_test_fixture',client_reference_id:order.id,mode:'payment',livemode:false,amount_total:199,
 currency:'chf',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/fixture'})
async function pay(env,dispatch,session){
 const data=JSON.stringify({livemode:false,type:'checkout.session.completed',data:{object:{
  ...session,status:'complete',payment_status:'paid',payment_intent:'pi_fixture'}}})
 const ts=Math.floor(Date.now()/1000)
 const sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(ts+'.'+data).digest('hex')
 const response=await dispatch('stripe-hook',{method:'POST',headers:{'Stripe-Signature':'t='+ts+',v1='+sig},body:data})
 assert.equal(response.status,200)
}

test('a second card needs payment before generation, can retry a failed job, and remains private until approved',async t=>{
 const {env,dispatch,post,login,list,provider}=await setup(t)
 const first=await firstCard(post)
 delete first.accountSave
 assert.equal((await post('studio',first)).status,202)
 assert.equal((await post('studio-job',ref(first))).status,200)
 assert.deepEqual(await list(),[])
 const body=card(),order={...quote(body),firstFree:false,expectedAmount:199},session=stripeSession(order)
 provider.mock.mockImplementationOnce(()=>Response.json(session))
 const checkoutResponse=await post('begin-creation',order)
 assert.equal(checkoutResponse.status,200)
 assert.equal((await checkoutResponse.json()).url,session.url)
 body.creationId=order.id
 async function run(){
  body.job=id()
  assert.equal((await post('studio',body)).status,202)
  return post('studio-job',ref(body))
 }
 assert.equal((await run()).status,402)
 assert.equal(provider.mock.callCount(),2)
 await pay(env,dispatch,session)
 provider.mock.mockImplementationOnce(()=>Response.json({error:'failed'},{status:400}))
 assert.equal((await run()).ok,false)
 assert.deepEqual(await list(),[])
 const receipt=await (await post('creation',{id:order.id})).json()
 assert.equal(receipt.state,'funded')
 assert.equal(receipt.createdCard,false)
 assert.equal((await run()).status,200)
 const returning=await login()
 const saved=await (await returning.post('preview',ref(body))).json()
 assert.deepEqual(saved.creation,{id:order.id,state:'funded'})
 assert.deepEqual(await (await returning.post('orders')).json(),{orders:[]})
 const delivery={...checkout(body),id:order.id,draft:body.draft}
 assert.equal((await returning.post('finish-creation',delivery)).status,200)
 assert.deepEqual(await list(),[])
 const [delivered]=(await (await post('orders')).json()).orders
 assert.equal(delivered.id,order.id)
 assert.equal(delivered.state,'paid')
 assert.equal(provider.mock.calls.filter(({arguments:[url]})=>String(url).startsWith('https://api.stripe.com/')).length,1)
})

test('an unpaid legacy checkout keeps the preview, a signed Stripe event retires it without a browser',async t=>{
 const {env,owner,dispatch,post,list,objects,cleanup,provider}=await setup(t)
 const body=await legacyPreview(env,owner),order=checkout(body),session=stripeSession(order)
 provider.mock.mockImplementationOnce(()=>Response.json(session))
 assert.equal((await post('checkout',order)).status,200)
 assert.deepEqual((await list()).map(ref),[ref(body)])
 assert.equal((await post('preview',ref(body))).status,200)
 await pay(env,dispatch,session)
 assert.deepEqual(await list(),[])
 assert.equal((await post('preview',ref(body))).status,404)
 assert.equal((await (await post('orders')).json()).orders[0].state,'paid')
 await cleanup()
 assert.deepEqual([...objects.keys()],['cards/'+order.id])
})
