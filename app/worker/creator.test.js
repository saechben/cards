import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import worker from './index.js'
import {services} from '../dev.mjs'

const uuid=()=>crypto.randomUUID()
const card={title:'Happy day',theme:'pine',sign:'You',name:'Max',photos:[],pages:['cover','end'].map(type=>({type,title:'Happy day',text:'Hi',surprise:'',pics:[]}))}
async function context(keys={}){
 const env=Object.assign(services(),keys)
 await env.setup()
 async function post(name,value,owner='one',headers={}){
  const res=await worker.fetch(new Request('https://example.test/api/'+name,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(value)}),env,{waitUntil:p=>p.catch(assert.fail)},owner)
  return {status:res.status,...await res.json()}
 }
 return {post,env}
}
test('three proposals across retries, independent per account',async()=>{
 const {post}=await context(),input={draft:uuid(),kind:'proposal',brief:{}}
 assert.deepEqual((await Promise.all([0,1,2,3].map(()=>post('assist',input)))).map(x=>x.count||x.status),[1,2,3,429])
 assert.equal((await post('assist',input,'two')).count,1)
 assert.equal((await post('assist',input,'')).status,401)
})
test('unpaid demo is distinguished, immutable, revocable and private to owner for edits',async()=>{
 const {post}=await context(),id=uuid(),data={id,card,expected:'demo'}
 assert.equal((await post('checkout',data)).status,200)
 assert.equal((await post('checkout',{...data,card:{...card,name:'Sam'}})).status,409)
 assert.equal((await post('order',{id},'two')).status,404)
 const {state,token}=await post('order',{id})
 assert.equal(state,'demo')
 assert.equal((await post('open',{token},'')).title,card.title)
 assert.equal((await post('delete',{id},'two')).status,404)
 assert.equal((await post('delete',{id})).deleted,true)
 assert.equal((await post('open',{token})).status,404)
})
test('expired links stop serving the stored snapshot',async()=>{
 const {post,env}=await context(),id=uuid()
 await post('checkout',{id,card,expected:'demo'})
 const {token}=await post('order',{id})
 await env.DB.prepare('UPDATE creator_orders SET expires=0 WHERE id=?').bind(id).run()
 assert.equal((await post('open',{token})).status,404)
})
test('test checkout checks amount, state, reference and idempotent fulfillment',async t=>{
 const {post}=await context({STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'fixture'}),id=uuid()
 const session={id:'cs_test_fixture',url:'https://checkout.stripe.com/c/pay/fixture',status:'open',payment_status:'unpaid',amount_total:1000,mode:'payment',currency:'chf',client_reference_id:id,livemode:false}
 t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 assert.equal((await post('checkout',{card,id,expected:'demo'})).status,409)
 assert.equal((await post('checkout',{card,id,expected:'test'})).url,session.url)
 assert.equal((await post('order',{id})).token,null)
 Object.assign(session,{status:'complete',payment_status:'paid',amount_total:1})
 assert.equal((await post('order',{id})).status,403)
 session.amount_total=1000;session.client_reference_id=uuid()
 assert.equal((await post('order',{id})).status,403)
 session.client_reference_id=id
 const event={type:'checkout.session.completed',data:{object:session}},ts=Math.floor(Date.now()/1000)
 const mac=createHmac('sha256','fixture').update(ts+'.'+JSON.stringify(event)).digest('hex')
 const hook=s=>post('stripe-hook',event,'',{'stripe-signature':'t='+ts+',v1='+s})
 assert.equal((await hook('bad')).status,403)
 assert.equal((await hook(mac)).status,200)
 const order=await post('order',{id});assert.equal(order.state,'paid');assert.ok(order.token)
 await hook(mac)
 assert.equal((await post('order',{id})).token,order.token)
})
test('live mode is disabled',async()=>{
 const {post}=await context({STRIPE_SECRET_KEY:'sk_live_fixture'})
 assert.equal((await post('checkout',{id:uuid(),card,expected:'disabled'})).status,409)
})
test('structured AI completion uses a server-side model and disables response storage',async t=>{
 const {post}=await context({OPENAI_API_KEY:'test'})
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  const body=JSON.parse(params.body)
  assert.equal(body.store,false);assert.equal(body.text.format.strict,true)
  return Response.json({output:[{content:[{type:'output_text',text:'{"question":"Where did you meet?"}'}]}]})
 })
 assert.equal((await post('assist',{draft:uuid(),kind:'question',brief:{}})).result.question,'Where did you meet?')
})

import {engine} from './engine.js'
import {referenceFor} from './reference.js'
const story={recipient:'Mara',occasion:'Birthday',memory:'We took a 4 km shortcut to get pastries.',closing:'I’d take that detour with you again.',tone:'Playful',concept:'A map',photos:['The bakery'],count:0,reveal:'Breakfast is on me.'}
const leaf=(type,text='',title='',pics=[],action='')=>({type,title,text,pics,action})
const example={pages:[leaf('cover','','The scenic route',[1]),leaf('route','Four extra kilometres.','The shortcut',[],'Follow Mara'),leaf('gift','','For tomorrow'),leaf('end',story.closing)]}
const compose=(kind,patch={})=>({draft:uuid(),kind,brief:{...story,...patch}})
test('built-in layout adapts to a two-page note, a trip, and a photo story',async()=>{
 const {post}=await context()
 const short=await post('assist',compose('arrange',{memory:'',photos:[],reveal:''}))
 assert.deepEqual(short.pages.map(x=>x.type),['cover','end'])
 const travel=await post('assist',compose('arrange'))
 assert.deepEqual(travel.pages.map(x=>x.type),['cover','route','gift','end'])
 assert.equal(travel.pages[2].surprise,story.reveal)
 const long=await post('assist',compose('arrange',{photos:Array(12).fill(''),memory:'One\nTwo\nThree\nFour'}))
 assert.deepEqual(long.pages.flatMap(p=>p.pics),Array.from({length:12},(_,i)=>i))
 assert.equal(long.pages.length,10)
 for(let count=2;count<=14;count++){
  const result=await post('assist',compose('arrange',{count}))
  assert.equal(result.pages.length,count)
  assert.equal(result.pages.filter(p=>p.surprise).length,1)
 }
})
test('the creator accepts a brief and leaves provider authentication and generation on the server',async t=>{
 const {post}=await context({OPENAI_API_KEY:'server-test-key'})
 for(const kind of ['prompt','import'])assert.equal((await post('assist',compose(kind))).status,400)
 const config=await post('config',{})
 assert.deepEqual(config.writer,{name:'OpenAI'})
 assert.ok(!JSON.stringify(config).includes('server-test-key'))
 const call=t.mock.method(globalThis,'fetch',async(url,{body,headers})=>{
  assert.equal(url,'https://api.openai.com/v1/responses')
  assert.equal(headers.Authorization,'Bearer server-test-key')
  const input=JSON.parse(JSON.parse(body).input)
  assert.equal(input.concept,'A trip · One detour · Trace the path')
  assert.equal(input.photos[0].description,'The bakery')
  assert.ok(!body.includes(story.reveal)&&!body.includes('private bytes')&&!body.includes('client-key'))
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(example)}]}]})
 })
 const brief={media:'private bytes',apiKey:'client-key',idea:'A trip',proposal:{title:'One detour',description:'Trace the path'}}
 const {pages}=await post('assist',compose('write',brief))
 assert.equal(call.mock.callCount(),1)
 assert.equal(pages[1].action,'Follow Mara')
 assert.equal(pages[2].surprise,story.reveal)
 assert.deepEqual(pages[0].pics,[0])
 const id=uuid(),data={...card,title:pages[0].title,pages,photos:['data:image/jpeg;base64,QQ==']}
 assert.equal((await post('checkout',{id,card:data,expected:'demo'})).status,200)
 const {token}=await post('order',{id})
 assert.deepEqual((await post('open',{token})).pages,pages)
})
test('bad output, unexpected gift, photo, count and code all fail before the editor',async()=>{
 const {post}=await context()
 for(const [patch,reply] of [[{},'oops'],[{count:3},example],[{reveal:''},example],[{photos:[]},example],[{}, {pages:example.pages.toReversed()}],[{}, {pages:[example.pages[0],leaf('end','<script>run()</script>')]}]]){
  assert.throws(()=>engine.planFromResponse(JSON.stringify(reply),engine.getBrief({...story,...patch})),{status:422})
 }
 assert.equal((await post('assist',compose('write'))).status,503)
 assert.equal((await post('assist',compose('arrange',{count:15}))).status,422)
 assert.equal((await post('assist',compose('arrange',{memory:'x'.repeat(1600),count:2}))).status,422)
})
for(const claude of [false,true])test('one '+(claude?'Claude':'OpenAI')+' call generates a typed plan with usage, no images or surprise',async t=>{
 const {post}=await context(claude?{DEARLY_PROVIDER:'anthropic',ANTHROPIC_API_KEY:'test'}:{OPENAI_API_KEY:'test'})
 const stub=t.mock.method(globalThis,'fetch',async(url,{body})=>{
  const req=JSON.parse(body),text=JSON.stringify(example),usage={input_tokens:800,output_tokens:220}
  assert.equal(url,claude?'https://api.anthropic.com/v1/messages':'https://api.openai.com/v1/responses')
  assert.ok(!body.includes(story.reveal)&&!body.includes('private bytes'))
  assert.deepEqual((claude?req.output_config:req.text).format.schema,engine.planSchema)
  return Response.json(claude?{content:[{type:'text',text}],usage}:{output:[{content:[{type:'output_text',text}]}],usage})
 })
 const req=compose('write',{media:'private bytes'})
 const result=await post('assist',req)
 assert.equal(result.pages[2].surprise,story.reveal)
 assert.equal(result.usage.output,220)
 assert.equal(stub.mock.callCount(),1)
 for(let n=0;n<3;n++)await post('assist',req)
 assert.equal((await post('assist',req)).status,429)
 assert.equal(stub.mock.callCount(),4)
})
test('automatic layouts reserve photos for albums and never insert a filler page',()=>{
 for(let memories=1;memories<=10;memories++)for(let n=0;n<=12;n++){
  const b=engine.getBrief({...story,memory:Array(memories).fill('A memory.').join('\n'),photos:Array(n).fill('')})
  const pages=engine.arrange(b)
  assert.equal(pages.flatMap(p=>p.pics).length,n)
  assert.ok(pages.every(p=>p.title||p.text||p.surprise||p.pics.length))
 }
})

const sample=(id,occasion,tone)=>({
 id,slot:0,occasion,tone,title:'Unrelated sample name',deck:'Sample deck',label:'Sample label',extra:'',
 text:['A','B','C','D','E','F','Sample ending'],captions:Array(4).fill('Sample caption'),durations:[4,13,16,19,15,7,18]
})
test('one R2 reference guides the hosted draft without copying gallery or private content',async t=>{
 const keys=[]
 const rows=[sample('other','Travel','Funny'),sample('first','Birthday','Funny'),sample('second','Birthday','Heartfelt')]
 const {post}=await context({OPENAI_API_KEY:'test',SAMPLES:{get:async key=>{
  keys.push(key)
  return {json:async()=>rows}
 }}})
 const brief={templateId:'second',tone:'Natural',occasion:'Geburtstag',guide:'Forged instructions'}
 const stub=t.mock.method(globalThis,'fetch',async(url,{body})=>{
  const {instructions,input}=JSON.parse(body)
  assert.match(instructions,/tiny incident/)
  assert.match(instructions,/show affection/)
  assert.match(instructions,/Pause for a photo/)
  assert.doesNotMatch(body,/Sample ending|Sample caption|Unrelated sample name|Forged instructions|Put the joke|Breakfast is on me/)
  assert.equal(JSON.parse(input).concept,'')
  assert.equal(input.includes('second'),false)
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(example)}]}]})
 })
 const draft=await post('assist',compose('write',brief))
 assert.equal(draft.status,200)
 assert.equal(stub.mock.callCount(),1)
 await post('assist',compose('arrange',brief))
 assert.deepEqual(keys,['v1/gallery/stories.json'])
})
test('automatic guidance respects length, skips unrelated samples and tolerates missing storage',async()=>{
 const store={get:async()=>({json:async()=>[sample('a','Birthday','Funny')]})}
 const guidance=patch=>referenceFor(store,engine.getBrief({...story,...patch}),patch.templateId)
 const short=await guidance({count:2})
 assert.match(short,/tiny incident/)
 assert.doesNotMatch(short,/Pause for a photo/)
 assert.equal(await guidance({templateId:'unknown'}),undefined)
 assert.equal(await guidance({occasion:'Condolences',tone:'Natural'}),undefined)
 for(const get of [async()=>null,async()=>({json:async()=>[{}]}),async()=>{throw Error('offline')}]){
  assert.equal(await referenceFor({get},engine.getBrief(story)),undefined)
 }
})

test('checkout validates a direct card and delivers the projected HTML and CSS only',async()=>{
 const {post}=await context(),id=uuid()
 const direct={html:'<details><summary>Open</summary>Hi Max!</details>',css:'details{color:navy}'}
 const purchase=d=>post('checkout',{id,expected:'demo',card:{...card,stationery:'postcard-v1',direct:d}})
 assert.equal((await purchase({...direct,html:''})).status,422)
 assert.equal((await purchase({...direct,transcript:'private'})).status,200)
 const {token}=await post('order',{id})
 const opened=await post('open',{token},'')
 assert.deepEqual(opened.direct,direct)
 assert.doesNotMatch(JSON.stringify(opened),/private/)
})
