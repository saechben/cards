import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './engine.js'
import {designStudio,prepareStudio} from './studio.js'
import {collectJob,studioWaitMs} from '../public/make/collect-job.js'
import {services} from '../dev.mjs'
import worker from './index.js'

const interview=['Who is it for?', 'My cousin Nia got me on a train to Basel.']
const brief={format:'html-v1',messages:interview,interview:true,finish:true,ratios:[]}
const writer={OPENAI_API_KEY:'mock'}
const photo='data:image/jpeg;base64,/9j/AAAA'
const letter='I would have stayed on the platform. You took my hand.'
function reply(count=0){
 const images=Array.from({length:count},(_,i)=>'<img src="photo:'+(count-i)+'" alt="At the station">').join('')
 return {name:'Nia',sign:'Jo',language:'en',title:'Platform two',letter,framing:[],
  html:'<main><h1>Platform two</h1>'+images+'<details><summary>My ticket</summary><p>'+letter+'</p><p>Jo</p></details></main>',
  css:'main{background:#ffefd0;color:#452722}h1{font:italic 3rem Instrument}details[open] p{transform:rotate(-2deg)}'}
}
const patch=(field,before,after)=>({changes:[{field,before,after}],framing:[]})
function harness(t,...replies){
 const requests=[],charges=[]
 t.mock.method(engine,'complete',async(env,rules,input,schema,limit,options)=>{
  requests.push({rules,input,schema,limit,options})
  const raw=JSON.stringify(replies.shift())
  return {raw,usage:{input:120,output:200,model:'fixture'}}
 })
 const write=(body=brief)=>designStudio(writer,prepareStudio(body),async kind=>charges.push(kind||'composition'))
 return {write,requests,charges}
}

test('a direct card goes through the usual chat decision, photo handoff and crop path',async t=>{
 const box={number:1,x:10,y:15,width:70,height:60}
 const record={...reply(1),framing:[box]}
 const {write,requests,charges}=harness(t,{action:'wait'},{action:'finish'},record)
 const body={...brief,ratios:[1.5],finish:false,deferPhotos:true}
 assert.deepEqual(await write(body),{waiting:true})
 assert.deepEqual(await write(body),{readyToWrite:true})
 const card=await write({...body,finish:true,previews:[photo]})
 assert.deepEqual(charges,['conversation','conversation','composition'])
 const {input,schema,options,rules}=requests[2]
 assert.equal(options.creative,true)
 assert.deepEqual(options.previews,[photo])
 assert.equal(input.interviewContext[0].answer,interview[1])
 assert.equal(input.messages,undefined)
 assert.equal(input.canAsk,false)
 assert.deepEqual(schema.required,Object.keys(schema.properties))
 assert.deepEqual(schema.required.toSorted(),['css','framing','html','language','letter','name','sign','title'])
 assert.equal(schema.additionalProperties,false)
 assert.match(rules,/HTML/)
 assert.doesNotMatch(rules,/coverPhoto|titleBox|design\.turn/)
 assert.deepEqual(card.direct,{html:record.html,css:record.css})
 assert.deepEqual(card.frames,[{x:10,y:15,width:70,height:60}])
 assert.equal(card.usage.attempts,1)
 assert.doesNotMatch(JSON.stringify(card),/cousin|base64/)
})

test('full HTML builds use high effort, edits use medium and keep the repair inside the job deadline',async t=>{
 let now=Date.now()
 const timeouts=[],payloads=[]
 t.mock.method(Date,'now',()=>now)
 t.mock.method(AbortSignal,'timeout',ms=>{
  timeouts.push(ms)
  return new AbortController().signal
 })
 t.mock.method(globalThis,'fetch',async(_url,{body})=>{
  payloads.push(JSON.parse(body))
  const first=payloads.length===1
  now+=first?365000:50000
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(first?{}:payloads.length===2?reply():patch('css','#ffefd0','#ffbb33'))}]}]})
 })
 const write=body=>designStudio(writer,prepareStudio(body),async()=>{})
 const card=await write(brief)
 assert.equal(card.usage.attempts,2)
 const edit=await write({messages:['A warmer yellow.'],ratios:[],current:card})
 assert.equal(edit.usage.attempts,1)
 assert.deepEqual(timeouts,[420000,115000,420000])
 assert.equal(timeouts[1]+365000,studioWaitMs-30000)
 assert.ok(studioWaitMs<600000)
 assert.deepEqual(payloads.map(p=>p.reasoning.effort),['high','high','medium'])
 for(const p of payloads){
  assert.equal(p.max_output_tokens,18000)
 }
})

test('the browser can collect a late card after six minutes without issuing a new generation',async t=>{
 let now=Date.now(),reads=0
 t.mock.method(Date,'now',()=>now)
 const read=async(route,body)=>{
  assert.equal(route,'studio-job')
  assert.deepEqual(body,{draft:'same',job:'original'})
  now+=10000
  return ++reads===48?reply():{pending:true}
 }
 assert.deepEqual(await collectJob(read,'same','original'),reply())
 await assert.rejects(collectJob(read,'same','original'),{disconnected:true})
 assert.equal(reads,48+studioWaitMs/10000)
})

test('freehand layout order is independent from the fallback photo manifest',async t=>{
 const counts=[0,1,4,5,8,9,12]
 const {write}=harness(t,...counts.map(reply))
 for(const count of counts){
  const card=await write({...brief,ratios:Array(count).fill(1)})
  assert.equal(card.direct.html,reply(count).html)
  assert.equal(card.stationery,'postcard-v1')
  assert.equal(card.pages[0].title,'Platform two')
  assert.equal(card.pages.at(-1).text,letter)
  assert.ok(card.pages.every(p=>p.pics.length<=4&&p.surprise===''))
  assert.deepEqual(card.pages.flatMap(p=>p.pics),Array.from({length:count},(_,i)=>i))
 }
})

test('a direct edit carries over validated source, never the sender’s private surprise or stock page settings',async t=>{
 const revised={...reply(),css:'main{background:#ffffcc;color:#121212}'}
 const {write,requests}=harness(t,reply(),patch('css',reply().css,revised.css))
 const current=await write()
 current.pages[1].egg='under the stamp'
 current.pages[1].surprise='private present'
 const change='Please change the background to yellow.'
 const body={messages:[change],ratios:[],context:interview,current}
 const result=await write(body)
 const {input}=requests[1]
 assert.deepEqual(input.current.direct,current.direct)
 assert.equal(input.revisionRequest,change)
 assert.equal(input.interviewContext[0].answer,interview[1])
 assert.doesNotMatch(JSON.stringify(input.current),/under the stamp|private present|theme|pages/)
 assert.equal(result.direct.css,revised.css)
 assert.equal(result.direct.html,current.direct.html)
 current.direct.html='<script>no</script>'
 assert.throws(()=>prepareStudio(body),{status:422})
 assert.equal(requests.length,2)
})

test('a transcript copied only inside the illustrated card receives one repair',async t=>{
 const echoed=reply()
 echoed.html=echoed.html.replace('My ticket','My cousin Nia got me on a train to Basel.')
 const {write,requests,charges}=harness(t,echoed,reply())
 const card=await write()
 assert.match(requests[1].input.correction.problem,/copied/)
 assert.equal(card.usage.attempts,2)
 assert.equal(charges.length,2)
 assert.doesNotMatch(JSON.stringify(card),/cousin/)
})

test('invalid freehand output cannot spend a third attempt or become a generic card',async t=>{
 const invalid={...reply(),html:'<script>no</script>'}
 const {write,charges}=harness(t,invalid,invalid)
 await assert.rejects(write(),{status:422})
 assert.equal(charges.length,2)
})

test('one direct generation and three edits survive the API and demo checkout with every photo reference intact',async t=>{
 const env=services()
 await env.setup()
 env.OPENAI_API_KEY='mock'
 const draft=crypto.randomUUID(),id=crypto.randomUUID()
 const photos=['data:image/jpeg;base64,QQ==','data:image/jpeg;base64,Qg==']
 const writeBody={...brief,draft,ratios:[1,1]}
 const record=reply(2)
 const {requests}=harness(t,record,patch('css','#ffefd0','#ffdeba'),patch('css','#ffdeba','#ffceaa'),patch('css','#ffceaa','#ffcc77'))
 const post=async(path,data)=>{
  const req=new Request('https://local.test/api/'+path,{method:'POST',
   headers:{'content-type':'application/json'},body:JSON.stringify(data)})
  const r=await worker.fetch(req,env,{waitUntil:p=>p.catch(assert.fail)},'owner')
  return {status:r.status,...await r.json()}
 }
 let current=await post('studio',writeBody)
 assert.equal(current.remaining,3)
 for(const remaining of [2,1,0]){
  current=await post('studio',{draft,current,ratios:writeBody.ratios,context:interview,messages:['Try a warmer tone.']})
  assert.equal(current.remaining,remaining)
 }
 assert.equal((await post('studio',{...writeBody,current,messages:['Try a new font.']})).status,429)
 assert.equal(requests.length,4)
 const card={...current,title:current.pages[0].title,photos}
 assert.equal((await post('checkout',{id,expected:'demo',card})).status,200)
 const {token}=await post('order',{id})
 const saved=await post('open',{token})
 assert.deepEqual(saved.direct,{html:record.html,css:record.css.replace('#ffefd0','#ffcc77')})
 assert.deepEqual(saved.photos,photos)
})

test('approved details accompany HTML creation and revisions without entering saved card metadata',async t=>{
 const {write,requests}=harness(t,reply(),patch('css','#ffefd0','#ffff33'))
 const approved={story:'Thank Nia for her patience.',design:'Start with a cherry-red ticket.'}
 const current=await write({...brief,confirmedPlan:{...approved,privateNote:'omit this field'}})
 const change='Use yellow for the ticket instead.'
 const edited=await write({messages:[change],ratios:[],context:interview,current,confirmedPlan:approved})
 for(const {input,rules} of requests){
  assert.deepEqual(input.confirmedPlan,approved)
  assert.match(rules,/later revisionRequest takes precedence/)
 }
 assert.equal(requests[1].input.revisionRequest,change)
 assert.doesNotMatch(JSON.stringify([current,edited]),/confirmedPlan|patience|cherry-red|privateNote/)
 for(const invalid of [{...approved,story:''},{...approved,design:'<p>Red</p>'}]){
  assert.throws(()=>prepareStudio({...brief,confirmedPlan:invalid}),{status:422})
 }
})

test('a precise title edit uses a short patch, keeps the artwork and changes the reading copy',async t=>{
 const record=reply(1)
 const art=Array.from({length:600},(_,i)=>'<path d="M'+i+' 0v30" stroke="#ffe0cc"/>').join('')
 record.html=record.html.replace('<main>','<main><svg viewBox="0 0 600 30">'+art+'</svg>')
 const delta={changes:['html','title'].map(field=>({field,before:record.title,after:'Cherry Express'})),framing:[]}
 const {write,requests,charges}=harness(t,record,delta)
 const current=await write({...brief,ratios:[1]})
 const card=await write({messages:['Change the title to Cherry Express.'],current,ratios:[1],effort:'xhigh'})
 assert.equal(requests[1].options.effort,'low')
 assert.equal(requests[1].options.editMode,'patch')
 assert.deepEqual(requests[1].schema.required,['changes','framing'])
 assert.equal(card.pages[0].title,'Cherry Express')
 assert.equal(card.direct.html,record.html.replace(record.title,'Cherry Express'))
 assert.equal(card.direct.css,current.direct.css)
 assert.equal(card.pages.at(-1).text,current.pages.at(-1).text)
 assert.ok(JSON.stringify(delta).length<JSON.stringify(record).length/100)
 assert.deepEqual(charges,['composition','composition'])
})

test('small creative edits and complex transitions can both keep the original document',async t=>{
 const {write,requests}=harness(t,reply(),patch('html','My ticket','One way?'),patch('css','-2deg','-10deg'))
 const current=await write()
 const first=await write({messages:['Make the button funnier.'],current,ratios:[]})
 const next=await write({messages:['Ändere den Übergang beim Öffnen.'],current:first,ratios:[]})
 assert.deepEqual(requests.slice(1).map(r=>[r.options.effort,r.options.editMode]),[['medium','patch'],['high','patch']])
 assert.equal(next.direct.html,first.direct.html)
 assert.match(next.direct.css,/-10deg/)
})

test('a full redesign goes straight to the complete high-effort writer',async t=>{
 const rebuilt={...reply(),css:'main{background:gold}details{color:navy}'}
 const {write,requests}=harness(t,reply(),rebuilt)
 const current=await write()
 const edited=await write({current,ratios:[],messages:['Redesign the card as a concert programme.'],effort:'low'})
 assert.equal(requests[1].options.editMode,'full')
 assert.equal(requests[1].options.effort,'high')
 assert.ok(requests[1].schema.required.includes('html'))
 assert.equal(edited.usage.attempts,1)
 assert.equal(edited.direct.css,rebuilt.css)
})

test('invalid edits repair from the original once and always validate the final card',async t=>{
 const first=reply()
 const replacement={...first,title:'Pear',html:first.html.replace('Platform two','Pear')}
 const invalid=[
  patch('html','not here','new'),
  patch('html','My ticket','<script>no</script>'),
  patch('html','My ticket',interview[1]),
  patch('html','My ticket','<img src="photo:1" alt="extra">'),
  patch('title',first.title,'Pear'),
  patch('html',first.title,'Pear'),
  patch('html',first.letter,'All aboard!'),
  patch('html','<p>Jo</p>','<p>Ann</p>'),
  patch('css',first.css,first.css+' '),
  {changes:[],framing:[]}
 ]
 const {write,requests}=harness(t,first,...invalid.flatMap(p=>[p,replacement]))
 const current=await write()
 for(let i=0;i<invalid.length;i++){
  const card=await write({messages:['Change the title to Pear.'],current,context:interview,ratios:[]})
  const [attempt,repair]=requests.slice(-2)
  assert.equal(card.usage.attempts,2)
  assert.equal(attempt.options.effort,'low')
  assert.equal(repair.options.effort,'high')
  assert.equal(repair.options.editMode,'repair')
  assert.deepEqual(repair.input.current.direct,current.direct)
  assert.ok(!repair.input.correction.previous)
  assert.equal(card.direct.html,replacement.html)
 }
 assert.equal(requests.length,1+2*invalid.length)
})

test('a crop-only edit needs image previews and a real change, with no third call',async t=>{
 const crop={changes:[],framing:[{number:1,x:10,y:15,width:70,height:60}]}
 const {write,requests}=harness(t,reply(1),crop,crop,reply(1))
 const current=await write({...brief,ratios:[1]})
 const request={current,messages:['Please crop the first photo.'],ratios:[1]}
 const edited=await write({...request,previews:[photo]})
 assert.equal(edited.frames[0].x,10)
 assert.equal(edited.direct.html,current.direct.html)
 await assert.rejects(write(request),{status:422})
 assert.equal(requests.length,4)
 assert.equal(current.frames[0],null)
})
