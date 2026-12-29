import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
import {paperLayout} from '../public/make/layout.js'
const brief={recipient:'N',occasion:'Travel',memory:'The night train.',closing:'Again?',reveal:'private-gift',count:0,tone:'Dry',photos:['Window','Clock'],taste:'Quiet paper cuts',palette:'sea',motion:'fold'}
const page=(title,text,html,pics=[])=>({title,text,pics,html,turn:'fold',action:'',effect:'none'})
const pages=[
 page('North','','<div style="font-family:Instrument;font-size:10cqw">{{title}}</div>{{1}}',[2]),
 {...page('','The train','{{1}}<div style="background:var(--paper)">{{text}}</div>',[1]),effect:'ink',action:'Look'},
 page('','Again?','<div><path d="M1 1L11 12"/></div>{{text}}')
]
const draft={theme:'pine',pages,language:'en'}
async function setup(t,respond,expectedEffort='max'){
 const env={...services(),OPENAI_API_KEY:'mock'}
 await env.setup()
 const id=crypto.randomUUID(),requests=[]
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  const params=JSON.parse(body)
  assert.equal(url,'https://api.openai.com/v1/responses')
  assert.equal(params.store,false)
  assert.equal(params.reasoning.effort,expectedEffort)
  assert.equal(params.model,'gpt-6.3-astra')
  assert.doesNotMatch(body,/private-gift|private-signature|egg-words|jpeg;base64/)
  requests.push(JSON.parse(params.input))
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(respond(requests.length))}]}],usage:{input_tokens:30,output_tokens:55}})
 })
 const post=async(path,value)=>{
  const response=await worker.fetch(new Request('https://local.test/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}),env,{waitUntil:p=>p.catch(assert.fail)},'owner')
  return {status:response.status,...await response.json()}
 }
 return {id,requests,post,create:(extra={})=>post('assist',{kind:'design',draft:id,brief,...extra})}
}
test('creative plan keeps editable slots, local photos, palette, reveal and checkout parity',async t=>{
 const {id,create,post,requests}=await setup(t,()=>draft)
 const r=await create()
 assert.equal(r.status,200)
 assert.equal(r.theme,'sea')
 assert.equal(requests[0].taste,brief.taste)
 assert.equal(requests[0].motion,'fold')
 assert.deepEqual(r.pages.map(p=>p.pics),[[1],[0],[]])
 assert.equal(r.pages.at(-1).surprise,brief.reveal)
 r.pages[1].egg='egg-words'
 assert.equal(r.stationery,'postcard-v1')
 const card={stationery:r.stationery,theme:r.theme,language:r.language,motion:'flip',title:'North',name:'N',sign:'private-signature',pages:r.pages,photos:brief.photos.map(()=>'data:image/jpeg;base64,QQ==')}
 const checkout=()=>post('checkout',{id,card,expected:'demo'})
 assert.equal((await checkout()).status,200)
 const {token}=await post('order',{id})
 const opened=await post('open',{token})
 assert.deepEqual(opened.pages,card.pages)
 assert.equal(opened.stationery,'postcard-v1')
 card.stationery='unknown'
 assert.equal((await checkout()).status,400)
 delete card.stationery
 assert.equal((await post('checkout',{id:crypto.randomUUID(),card,expected:'demo'})).status,200)
 card.pages[0].html='<form></form>'
 assert.equal((await checkout()).status,422)
})
test('one bounded correction, usage and budgets count both, impossible lengths cost nothing',async t=>{
 const {create,requests}=await setup(t,n=>n%2?{...draft,pages:pages.slice(1)}:draft)
 assert.equal((await create({brief:{...brief,count:2,photos:Array(9).fill('')}})).status,422)
 assert.equal(requests.length,0)
 const r=await create()
 assert.equal(r.usage.attempts,2)
 assert.equal(r.usage.output,110)
 assert.equal(r.count,2)
 assert.ok(requests[1].correction.problem)
 assert.equal((await create()).count,4)
 assert.equal((await create()).status,429)
 assert.equal(requests.length,4)
})
test('invalid layouts and missing photos never replace the draft',async t=>{
 const {create,requests}=await setup(t,()=>({...draft,pages:[pages[0],pages[2]]}))
 assert.equal((await create()).status,422)
 assert.equal(requests.length,2)
 for(const html of ['<iframe>','{{title}}{{title}}','<div style="display:none">{{text}}</div>','<div style="background:url(example)">{{1}}</div>','<div>{{title}}','<div onclick="x()">','<script>'])assert.throws(()=>paperLayout(html),{status:422})
})
test('revision shares only the chosen page and review flags, preserves its photos',async t=>{
 const {requests,create}=await setup(t,()=>({...pages[1],text:'Night train'}))
 const revision={index:1,total:3,current:{...pages[1],pics:[0],egg:'egg-words',sign:'private-signature',photos:['data:image/jpeg;base64,QQ==']},preview:{smallText:true},request:'Shorter'}
 const r=await create({kind:'revise',revision})
 assert.equal(r.page.text,'Night train')
 assert.equal(r.page.pics,undefined)
 assert.deepEqual(requests[0].revision.current.pics,[1])
 assert.equal(requests[0].revision.preview.smallText,true)
 assert.equal(requests.length,1)
})
test('standalone export packages both parser and reader without external script dependencies',async()=>{
 const {standalone}=await import('../public/make/card.js')
 const {Script}=await import('node:vm')
 const html=standalone({...draft,language:'de',sign:'A < B'},[],'','')
 assert.match(html,/lang="de"/)
 assert.doesNotMatch(html,/<script src|A < B/)
 const code=html.split('<script>')[1].split('</script>')[0]
 assert.match(code,/function paperLayout/)
 assert.match(code,/function mountKeepsake/)
 assert.doesNotThrow(()=>new Script(code))
})
test('live font labels resolve to the bundled families in the preview and export',()=>{
 for(const [name,expected] of [['Instrument serif','Instrument, serif'],['DM sans','DM, sans-serif'],['Hand handwriting','Hand, cursive']]){
  const layout=paperLayout('<div style="font-family:'+name+'">{{text}}</div>')
  assert.deepEqual(layout.nodes[0].style,[['font-family',expected]])
 }
})
test('from-scratch proposals keep their original reasoning effort on the same creative model',async t=>{
 const {id,post}=await setup(t,()=>({title:'Night train'}),'xhigh')
 const r=await post('assist',{kind:'proposal',draft:id,brief:{idea:'Our trip'}})
 assert.equal(r.status,200)
 assert.equal(r.usage.model,'gpt-6.3-astra')
})
