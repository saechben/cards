import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
import {readFileSync} from 'node:fs'

const record={name:'N',sign:'T',question:'',language:'en',theme:'pine',title:'Picnic',hello:'Dear N,',letter:'I ate three.',albums:[],coverPhoto:0,finale:''}
async function harness(t,generate){
 const env=services()
 await env.setup()
 const draft=crypto.randomUUID(),calls=[]
 if(generate){
  env.OPENAI_API_KEY='mock'
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
   if(url.includes('/audio/')){
    assert.equal(body.get('model'),'gpt-transcribe')
    assert.ok(body.get('file').size)
    return Response.json({text:'Dear N'})
   }
   const req=JSON.parse(body)
   calls.push(req)
   const result=generate(calls.length)
   return result===null?new Response(null,{status:503}):Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]})
  })
 }
 async function post(data,path='studio'){
  const req=new Request('https://local.test/api/'+path,{method:'POST',headers:{'content-type':data instanceof Blob?data.type:'application/json'},body:data instanceof Blob?data:JSON.stringify(data)})
  const r=await worker.fetch(req,env,{waitUntil:p=>p.catch(assert.fail)},'owner')
  return {status:r.status,...await r.json()}
 }
 const send=extra=>post({draft,messages:['Dear N, I ate three.'],ratios:[],...extra})
 return {draft,send,calls,post}
}
test('studio uses the measured records and asks at most one question before generating',async t=>{
 const {send,calls}=await harness(t,n=>n===1?{...record,question:'Who is it for?'}:record)
 assert.equal((await send()).question,'Who is it for?')
 const card=await send({messages:['Picnic','Who is it for?','N']})
 assert.equal(card.remaining,3)
 assert.equal(card.pages.length,2)
 assert.equal(card.pages[0].turn,'flip')
 assert.equal(card.stationery,'postcard-v1')
 const input=JSON.parse(calls[1].input)
 assert.equal(input.canAsk,false)
 assert.equal(input.referenceMeasurements.stories,10)
 assert.equal(input.referenceMeasurements.printsPerAlbum.median,3)
 assert.equal(calls[0].model,'gpt-6.3-astra')
 assert.equal(calls[0].reasoning.effort,'high')
 assert.equal(calls[0].store,false)
 assert.doesNotMatch(calls[0].instructions,/cqw|inline CSS|HTML/)
 assert.equal((await send()).status,429)
})
test('successful changes cost one slot each. Provider failures and internal repairs do not',async t=>{
 const {send,calls}=await harness(t,n=>n===2?null:n===3?{...record,letter:''}:record)
 const current=await send()
 current.pages[1].egg='sender-secret';current.pages[1].surprise='private-ticket'
 const revise=()=>send({messages:['Shorten the note'],current,focus:2})
 assert.equal((await revise()).status,502)
 for(const remaining of [2,1,0])assert.equal((await revise()).remaining,remaining)
 assert.equal((await revise()).status,429)
 assert.equal(calls.length,6)
 assert.equal(JSON.parse(calls[1].input).focusedPage,2)
 assert.doesNotMatch(JSON.stringify(calls),/sender-secret|private-ticket|image\/jpeg/)
})
test('photo order and captions survive checkout even with a photo-only ending',async t=>{
 const {post,send}=await harness(t,()=>({...record,coverPhoto:3,albums:[{title:'Picnic',story:'',prints:[{number:2,caption:'First'},{number:1,caption:'Second'}]}]}))
 const result=await send({ratios:[1,1.3,1]})
 assert.equal(result.status,200)
 assert.deepEqual(result.pages.map(p=>p.pics),[[2],[],[1,0]])
 const id=crypto.randomUUID(),card={...result,title:record.title,photos:Array(3).fill('data:image/jpeg;base64,QQ==')}
 assert.equal((await post({id,expected:'demo',card},'checkout')).status,200)
 const {token}=await post({id},'order')
 const saved=await post({token},'open')
 assert.deepEqual(saved.pages.at(-1).captions,['First','Second'])
})
test('local preview uses the same reader and album size for 0 to 12 images',async t=>{
 for(let n=0;n<=12;n++){
  const {send}=await harness(t)
  const r=await send({ratios:Array(n).fill(1)})
  assert.equal(r.source,'local')
  assert.equal(r.stationery,'postcard-v1')
  assert.equal(r.pages.length,2+Math.ceil((n-1)/3))
  assert.ok(r.layoutOnly)
  assert.doesNotMatch(JSON.stringify(r),/I ate three/)
  assert.deepEqual(r.pages.flatMap(p=>p.pics),Array.from({length:n},(_,i)=>i))
 }
})
test('voice never calls a model with missing credentials or an invalid format',async t=>{
 const saved=await harness(t),fake=new Blob(['fixture'],{type:'audio/webm'})
 assert.equal((await saved.post(fake,'voice?draft='+saved.draft)).status,503)
 const {post,draft}=await harness(t,()=>record)
 const path='voice?draft='+draft
 assert.equal((await post(new Blob(['bad'],{type:'text/plain'}),path)).status,415)
 assert.equal((await post(fake,path)).text,'Dear N')
})
test('no legacy guided/manual path in the studio',()=>{
 const js=readFileSync(new URL('../public/make/walk.js',import.meta.url),'utf8')
 assert.doesNotMatch(js,/['"]Manual|['"]Guided|request\('assist'/)
 assert.match(js,/\['photos','chat','preview'\]/)
})
test('image previews require explicit opt-in and stay out of structured text',async t=>{
 const photo='data:image/jpeg;base64,/9j/QQ=='
 const {calls,send}=await harness(t,()=>({...record,coverPhoto:1}))
 assert.equal((await send({ratios:[1],sharePreviews:true,previews:['invalid']})).status,422)
 assert.equal(calls.length,0)
 const card=await send({ratios:[1],previews:[photo]})
 assert.doesNotMatch(calls[0].input,/base64/)
 await send({ratios:[1],previews:[photo],sharePreviews:true,current:card})
 const content=calls[1].input[0].content
 assert.doesNotMatch(content[0].text,/base64/)
 assert.equal(content[1].image_url,photo)
})

test('interview asks for missing visuals, then applies them without printing instructions',async t=>{
 const {send}=await harness(t)
 const messages=['Who is it for?','For Amelia, her birthday.']
 const next=()=>send({messages,interview:true,ratios:[1,1]})
 const memory=(await next()).question
 assert.match(memory,/Amelia/)
 const note='You saved my camping trip with that spare pair of socks. I still have them.'
 messages.push(memory,note)
 const style=(await next()).question
 assert.match(style,/look/)
 messages.push(style,'A blue card with modern lettering, a soft transition and photo 2 on the cover.')
 const card=await next()
 assert.equal(card.remaining,3)
 assert.equal(card.theme,'sea')
 assert.equal(card.lettering,'sans')
 assert.equal(card.motion,'fade')
 assert.deepEqual(card.pages[0].pics,[1])
 assert.ok(card.layoutOnly)
 assert.doesNotMatch(JSON.stringify(card),/socks|Amelia|photo 2/)
})
test('finish button, closing phrases and sufficient detail end the interview',async t=>{
 for(const reply of ["I don't have anything to add.",'That’s all!','Ich habe nichts mehr hinzuzufügen.',null]){
  const {send}=await harness(t)
  const messages=['Who?','For Mia, her birthday.']
  if(reply)messages.push('Any memories?',reply)
  const card=await send({interview:true,messages,finish:!reply})
  assert.ok(card.layoutOnly)
  assert.doesNotMatch(JSON.stringify(card),/Mia|anything to add|That’s all|hinzuzufügen/)
  assert.equal(card.remaining,3)
 }
 const {send}=await harness(t)
 const card=await send({interview:true,messages:['Who?','For Mia. Thanks for making the best pancakes. Make it pink and elegant.']})
 assert.equal(card.theme,'rose')
 assert.equal(card.lettering,'serif')
 assert.ok(card.layoutOnly)
 assert.doesNotMatch(JSON.stringify(card),/pancakes|Mia/)
})
test('hosted interviewer can choose to complete early or ask multiple questions without spending edits',async t=>{
 const {send,calls}=await harness(t,n=>n<3?{...record,question:n===1?'A memory?':'A favourite colour?'}:{...record,lettering:'sans',motion:'still'})
 const messages=['Who?','For N.']
 const next=()=>send({interview:true,messages})
 messages.push((await next()).question,'We shared a picnic.')
 messages.push((await next()).question,'Green.')
 const result=await next()
 assert.equal(result.remaining,3)
 assert.equal(result.lettering,'sans')
 assert.equal(result.motion,'still')
 const input=JSON.parse(calls.at(-1).input)
 assert.equal(input.canAsk,true)
 assert.equal(input.messages,undefined)
 assert.deepEqual(input.interviewContext.flatMap(t=>[t.question,t.answer]),messages)
 assert.equal((await send({current:result,messages:['Shorter please'],focus:1})).remaining,2)
})
test('completion signals disable another provider question and malformed turns are rejected',async t=>{
 for(const body of [{finish:true},{reply:'I don’t have anything to add.'},{reply:'Das war’s.'},{max:true}]){
  const {send,calls}=await harness(t,()=>record)
  const messages=Array(body.max?5:1).fill(['Who?',body.reply||'Mia']).flat()
  assert.equal((await send({messages:['Who?'],interview:true})).status,422)
  assert.equal((await send({interview:true,messages,finish:body.finish})).remaining,3)
  assert.equal(JSON.parse(calls[0].input).canAsk,false)
 }
})
test('a misheard noun before "is for" does not become the addressee',async t=>{
 const {send}=await harness(t)
 const messages=['Who are we making this card for?', 'The coat is for my sister.']
 assert.match((await send({interview:true,messages})).question,/to Sister\?/)
 const result=await send({interview:true,messages,finish:true})
 assert.ok(result.layoutOnly)
 assert.doesNotMatch(result.pages[1].text,/coat/)
})

test('Astra gets the full interview as context and private side fields stay out of the card request',async t=>{
 const messages=['Who is it for?', 'For my mum.', 'What happened?', 'Um, she rescued my camping trip with dry socks. Can you make it blue?']
 const original='Mum, I packed the tent and forgot the one thing that mattered. My toes still owe you one.'
 const {send,calls}=await harness(t,()=>({...record,name:'Mum',theme:'sea',letter:original}))
 const card=await send({interview:true,finish:true,messages,secret:'private note',gift:'private ticket'})
 assert.equal(card.pages[1].text,original)
 assert.equal(card.remaining,3)
 assert.equal(calls.length,1)
 assert.equal(calls[0].model,'gpt-6.3-astra')
 assert.match(calls[0].instructions,/background only/)
 assert.doesNotMatch(JSON.stringify(calls),/private note|private ticket/)
 assert.doesNotMatch(JSON.stringify(card),/she rescued|make it blue|interviewContext/)
 const change='Keep the socks but make the ending warmer.'
 await send({messages:[change],context:messages,current:card,focus:2})
 const revision=JSON.parse(calls[1].input)
 assert.deepEqual(revision.interviewContext,JSON.parse(calls[0].input).interviewContext)
 assert.equal(revision.revisionRequest,change)
 assert.equal(revision.messages,undefined)
})
test('copied interview content is rewritten across the letter, captions, titles and finale',async t=>{
 const answer='Every Sunday we take the long train home together'
 for(const field of ['title','letter','caption','story','finale','sign']){
  await t.test(field,async t=>{
   const {send,calls}=await harness(t,n=>{
    const card={...record,albums:[{title:'Sunday',story:'',prints:[{number:1,caption:''}]}]}
    if(n===1){
     const echo=answer.toUpperCase()+'.'
     if(field==='caption')card.albums[0].prints[0].caption=echo
     else if(field==='story')card.albums[0].story=echo
     else card[field]=echo
    }
    return card
   })
   const result=await send({messages:['A memory?',answer],interview:true,finish:true,ratios:[1]})
   assert.equal(result.status,200)
   assert.equal(result.remaining,3)
   assert.equal(calls.length,2)
   assert.match(JSON.parse(calls[1].input).correction.problem,/copied/)
   assert.doesNotMatch(JSON.stringify(result),/long train/i)
  })
 }
})
test('repeated echoes fail safely and leave the first generation and revision slots available',async t=>{
 const note='I want her to know that her weekly visits got me through the winter.'
 const {send}=await harness(t,n=>({...record,letter:n<=2?'Well, HER WEEKLY VISITS GOT ME THROUGH THE WINTER.':n<=3?record.letter:n<=5?'Make this letter shorter.':'I ate two.'}))
 const create=()=>send({messages:['Any memories?',note],interview:true,finish:true})
 assert.equal((await create()).status,422)
 const current=await create()
 assert.equal(current.remaining,3)
 const change=()=>send({messages:['Make this letter shorter'],current})
 assert.equal((await change()).status,422)
 assert.equal((await change()).remaining,2)
})
test('a local layout can later be written by Astra without using a change',async t=>{
 const env=services();await env.setup()
 const input={draft:crypto.randomUUID(),messages:['Who?','Für Ella. Sie hat mir beim Umzug geholfen.'],ratios:[],interview:true,finish:true}
 async function post(data){
  const res=await worker.fetch(new Request('https://local.test/api/studio',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{},'owner')
  return {status:res.status,...await res.json()}
 }
 const preview=await post(input)
 assert.ok(preview.layoutOnly)
 assert.doesNotMatch(JSON.stringify(preview),/Ella|Umzug/)
 assert.equal((await post({...input,current:preview,messages:['Please make it warmer.']})).status,503)
 env.OPENAI_API_KEY='mock'
 t.mock.method(globalThis,'fetch',async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({...record,letter:'Ella, ohne dich säße ich immer noch zwischen Kisten.'})}]}]}))
 const card=await post(input)
 assert.equal(card.remaining,3)
 assert.equal(card.source,'OpenAI')
 assert.ok(!card.layoutOnly)
 assert.match(card.pages[1].text,/Kisten/)
})
