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
test('studio avoids sample counts and can clarify a standalone brief before generating',async t=>{
 const {send,calls}=await harness(t,n=>n===1?{...record,question:'Who is it for?'}:record)
 assert.equal((await send()).question,'Who is it for?')
 const card=await send({messages:['Picnic','Who is it for?','N']})
 assert.equal(card.remaining,3)
 assert.equal(card.pages.length,2)
 assert.equal(card.pages[0].turn,'flip')
 assert.equal(card.stationery,'postcard-v1')
 const input=JSON.parse(calls[1].input)
 assert.equal(input.canAsk,false)
 assert.equal(input.referenceMeasurements,undefined)
 assert.equal(input.styleHint,undefined)
 assert.equal(calls[0].model,'gpt-6.3-astra')
 assert.equal(calls[0].reasoning.effort,'xhigh')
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
test('writing and editing use validated image previews outside the structured text',async t=>{
 const photo='data:image/jpeg;base64,/9j/QQ=='
 const {calls,send}=await harness(t,()=>({...record,coverPhoto:1}))
 assert.equal((await send({ratios:[1],previews:['invalid']})).status,422)
 assert.equal((await send({ratios:[1,1],previews:[photo]})).status,422)
 assert.equal(calls.length,0)
 const card=await send({ratios:[1],previews:[photo]})
 const edit=await send({ratios:[1],previews:[photo],current:card})
 assert.equal(edit.remaining,2)
 for(const call of calls){
  const content=call.input[0].content
  assert.doesNotMatch(content[0].text,/base64/)
  assert.equal(content[1].image_url,photo)
 }
})

test('finishing an interview with photos waits for previews without charging a card or repeating the interview',async t=>{
 const photo='data:image/jpeg;base64,/9j/QQ=='
 const {calls,send}=await harness(t,n=>n===1?{action:'finish',message:''}:{...record,coverPhoto:1})
 const input={interview:true,messages:['Who?','For Mia.'],ratios:[1]}
 const decision=await send({...input,deferPhotos:true})
 assert.deepEqual(decision,{status:200,readyToWrite:true})
 assert.equal(calls.length,1)
 assert.equal(JSON.parse(calls[0].input).photoCount,1)
 const result=await send({...input,finish:true,previews:[photo]})
 assert.equal(result.remaining,3)
 assert.equal(calls.length,2)
 assert.equal(calls[1].input[0].content[1].image_url,photo)
 assert.equal((await send({...input,finish:true,previews:[photo]})).status,429)
 assert.equal(calls.length,2)
})

test('a disconnected studio never substitutes a script for a conversation',async t=>{
 const {send}=await harness(t)
 const messages=['Who is it for?','For Amelia, her birthday.','Any memories?','I have to think about this for a second.']
 const offline=await send({messages,interview:true})
 assert.equal(offline.status,503)
 assert.equal(offline.question,undefined)
 const card=await send({interview:true,finish:true,messages:[...messages,'Anything else?','Blue, modern, soft transition and photo 2 on the cover.'],ratios:[1,1]})
 assert.ok(card.layoutOnly)
 assert.equal(card.remaining,3)
 assert.equal(card.theme,'sea')
 assert.equal(card.lettering,'sans')
 assert.equal(card.motion,'fade')
 assert.deepEqual(card.pages[0].pics,[1])
 assert.doesNotMatch(JSON.stringify(card),/Amelia|photo 2|second/)
})
test('a pause after five replies stays on topic, then the agent can continue without spending a revision',async t=>{
 const {send,calls}=await harness(t,n=>n===1?{action:'wait',message:''}:n===2?{action:'reply',message:'What made her laugh?'}:n===3?{action:'finish',message:''}:record)
 const messages=Array(5).fill(['Tell me more','For my sister.']).flat()
 messages.push('What happened at the picnic?','I have to think about this for a second.')
 const next=()=>send({interview:true,messages})
 const pause=await next()
 assert.equal(pause.waiting,true)
 assert.equal(pause.question,undefined)
 assert.equal(pause.pages,undefined)
 assert.equal(calls.length,1)
 assert.match(calls[0].instructions,/Dear Memori/)
 assert.match(calls[0].instructions,/wait silently/i)
 assert.equal(calls[0].model,'gpt-6-luna')
 messages.push(messages.at(-2),'She laughed until she cried.')
 const nextQuestion=(await next()).question
 assert.equal(nextQuestion,'What made her laugh?')
 messages.push(nextQuestion,'A curious squirrel. That’s all.')
 const result=await next()
 assert.equal(result.remaining,3)
 assert.equal(calls.length,4)
 assert.equal(calls[3].model,'gpt-6.3-astra')
 assert.equal(JSON.parse(calls[3].input).interviewContext.at(-1).answer,messages.at(-1))
})
test('hosted interviewer can choose to complete early or ask multiple questions without spending edits',async t=>{
 const {send,calls}=await harness(t,n=>n<3?{action:'reply',message:n===1?'A memory?':'A favourite colour?'}:n===3?{action:'finish',message:''}:{...record,lettering:'sans',motion:'still'})
 const messages=['Who?','For N.']
 const next=()=>send({interview:true,messages})
 messages.push((await next()).question,'We shared a picnic.')
 messages.push((await next()).question,'Green.')
 const result=await next()
 assert.equal(result.remaining,3)
 assert.equal(result.lettering,'sans')
 assert.equal(result.motion,'still')
 const input=JSON.parse(calls.at(-1).input)
 assert.equal(input.canAsk,false)
 assert.equal(input.messages,undefined)
 assert.deepEqual(input.interviewContext.flatMap(t=>[t.question,t.answer]),messages)
 assert.equal((await send({current:result,messages:['Shorter please'],focus:1})).remaining,2)
})
test('manual finish bypasses chat, spoken intent is interpreted in context and malformed turns are rejected',async t=>{
 for(const reply of [null,'I don’t have anything to add.','Das war’s.']){
  const {send,calls}=await harness(t,n=>reply&&n===1?{action:'finish',message:''}:record)
  const messages=['Who?','For Mia.']
  if(reply)messages.push('Any memories?',reply)
  assert.equal((await send({messages:['Who?'],interview:true})).status,422)
  assert.equal((await send({interview:true,messages,finish:!reply})).remaining,3)
  assert.equal(calls.length,reply?2:1)
  assert.equal(JSON.parse(calls.at(-1).input).canAsk,false)
 }
})
test('automatic framing follows photo ids across reordering and falls back safely',async t=>{
 const frame={x:20,y:10,width:60,height:80}
 const {send,calls}=await harness(t,n=>({...record,coverPhoto:2,albums:[{title:'',story:'',prints:[{number:1,caption:''}]}],
  framing:n===3?[]:[{number:2,...frame},{number:1,...frame,x:80}]}))
 const options={ratios:[1,1.25],previews:Array(2).fill('data:image/jpeg;base64,/9j/QQ==')}
 const card=await send(options)
 assert.deepEqual(card.frames,[null,frame])
 const edited=await send({...options,current:card})
 assert.deepEqual(edited.frames,[null,frame])
 assert.deepEqual(edited.pages[0].pics,[1])
 assert.ok(calls[1].text.format.schema.required.includes('framing'))
 const preserved=await send({ratios:options.ratios,current:edited})
 assert.deepEqual(preserved.frames,edited.frames)
 assert.doesNotMatch(calls[2].input,/base64/)
})
test('pixel crops scale relative to the source without stretching or cutting past its edges',async()=>{
 const {pixelRect}=await import('../public/make/framing.js')
 const crop={x:25,y:10,width:75,height:50}
 assert.deepEqual(pixelRect(crop,1200,800),{x:300,y:80,width:900,height:400})
 assert.deepEqual(pixelRect(crop,400,800),{x:100,y:80,width:300,height:400})
 for(const bad of [{x:-1},{width:15},{height:Infinity},{y:'25'},{x:30}])assert.equal(pixelRect({...crop,...bad},1200,800),null)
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

test('a German interview and its chosen visual reference reach both agents',async t=>{
 const style={theme:'sea',motion:'auto',lettering:'serif',design:{motif:'route',cover:'poster',album:'stack',turn:'fold'}}
 const artwork='M12 60 Q65 7 125 36 L150 47'
 const interview=['Für wen?','Für Mia, die sich mit mir auf dem Weg zum Kaffee verlaufen hat.']
 const {send,calls}=await harness(t,n=>n===1?{action:'finish',message:''}:
  {...record,...style,name:'Mia',title:'Kaffeepause',letter:'Mit dir nehme ich jeden Umweg.',artwork,
   language:'de',albums:[{title:'Umweg',story:'Einmal um den Block.',prints:[]}]})
 const result=await send({interview:true,language:'de',messages:interview,template:style})
 assert.equal(result.status,200)
 assert.match(calls[0].instructions,/German/)
 assert.deepEqual(JSON.parse(calls[0].input).styleHint,style)
 const writing=JSON.parse(calls[1].input)
 assert.deepEqual(writing.styleHint,style)
 assert.equal(writing.interfaceLanguage,'de')
 assert.equal(writing.interviewContext[0].answer,interview[1])
 assert.equal(result.artwork,artwork)
 assert.equal(result.pages.length,3)
 assert.equal(result.pages[0].turn,'flip')
 assert.equal(result.pages[1].turn,'fold')
 assert.deepEqual(result.pages[2].pics,[])
 assert.equal(result.pages[2].text,'Einmal um den Block.')
})

test('a photo-free conversation can hand off to a visible building step before the writer starts',async t=>{
 const {send,calls}=await harness(t,n=>n===1?{action:'finish',message:''}:record)
 const interview={interview:true,messages:['For whom?','N, after our picnic.'],ratios:[]}
 assert.deepEqual(await send({...interview,deferPhotos:true}),{status:200,readyToWrite:true})
 assert.equal(calls.length,1)
 assert.equal(JSON.parse(calls[0].input).photoCount,0)
 const card=await send({...interview,finish:true})
 assert.equal(card.remaining,3)
 assert.equal(calls.length,2)
 const writing=JSON.parse(calls[1].input)
 assert.equal(writing.referenceMeasurements,undefined)
 assert.deepEqual(writing.interviewContext,[{question:'For whom?',answer:interview.messages[1]}])
})

test('personal sketches on the letter survive revisions and use the validated offline layout',async t=>{
 const {paperLayout}=await import('../public/make/layout.js')
 const art='M 14 29 Q 20 57 42 57 Q 69 57 75 29 Z M 75 29 Q 98 32 77 43'
 const first={...record,artwork:'M4 28 C6 72 144 72 152 28',letterArt:art}
 const {send,calls,post}=await harness(t,n=>n===1?first:{...record,hello:'',artwork:'keep',letterArt:'keep'})
 const card=await send({interview:true,finish:true,messages:['A memory?','We shared a bowl of soup afterwards.']})
 assert.equal(card.letterArt,art)
 assert.ok(calls[0].text.format.schema.required.includes('letterArt'))
 const change=await send({current:card,messages:['Skip the greeting.']})
 assert.equal(JSON.parse(calls[1].input).current.letterArt,art)
 assert.equal(change.artwork,first.artwork)
 assert.equal(change.letterArt,art)
 const id=crypto.randomUUID()
 const delivery={...change,title:record.title,photos:[]}
 delete delivery.letterArt // The sender ships the compiled page, not the editor field.
 assert.equal((await post({id,expected:'demo',card:delivery},'checkout')).status,200)
 const saved=await post({token:(await post({id},'order')).token},'open')
 for(const version of [card,change,saved]){
  const letter=version.pages[1]
  assert.equal(letter.text,record.letter)
  const {slots,nodes}=paperLayout(letter.html)
  assert.deepEqual(slots,version===card?['title','text']:['text'])
  assert.match(JSON.stringify(nodes),/M 14 29 Q 20 57/)
 }
})

test('a photo scene survives a wording edit and delivery, and classic can remove it',async t=>{
 const scene={paper:'#f8f0da',ink:'#18233c',accent:'#982225',titleBox:{x:10,y:148,w:260,h:40},
  face:'block',align:'left',photoBox:{x:0,y:0,w:300,h:140},edge:'plain',
  layers:[],labels:[],travel:'',behavior:'still',tab:'Lift the corner',aside:'I saved you one.'}
 const {send,calls,post}=await harness(t,n=>({...record,coverPhoto:1,scene:[scene,'keep','classic'][n-1]}))
 const start=await send({finish:true,ratios:[1.5]})
 assert.deepEqual(start.scene,scene)
 const edit=await send({current:start,messages:['Please adjust the wording.'],ratios:[1.5]})
 assert.deepEqual(JSON.parse(calls[1].input).current.scene,scene)
 assert.deepEqual(edit.scene,scene)
 const id=crypto.randomUUID()
 const delivery={...edit,title:record.title,photos:['data:image/jpeg;base64,/9j/AAAA']}
 assert.equal((await post({id,expected:'demo',card:delivery},'checkout')).status,200)
 const opened=await post({token:(await post({id},'order')).token},'open')
 assert.deepEqual(opened.scene,scene)
 const classic=await send({current:edit,messages:['Restore the classic cover.'],ratios:[1.5]})
 assert.equal(classic.status,200)
 assert.equal(classic.scene,undefined)
 assert.equal(calls.length,3)
})

test('multi-line pen strokes survive layout and checkout without a second writer call',async t=>{
 const multiline='M 4 5\n    Q 10 2\t22 7\r\nL 16 22'
 const flat='M 4 5 Q 10 2 22 7 L 16 22'
 const {send,calls,post}=await harness(t,()=>({...record,letterArt:multiline}))
 const card=await send({finish:true})
 assert.equal(card.letterArt,flat)
 assert.ok(card.pages[1].html.includes('<path d="'+flat+'"'))
 assert.equal(calls.length,1)
 const id=crypto.randomUUID()
 // Older drafts can contain a valid cover path with the original spacing.
 const delivery={...card,artwork:multiline,title:record.title,photos:[]}
 assert.equal((await post({id,expected:'demo',card:delivery},'checkout')).status,200)
 const opened=await post({token:(await post({id},'order')).token},'open')
 assert.equal(opened.artwork,flat)
})

test('invalid letter artwork is dropped without sacrificing the personal text or using a repair',async t=>{
 for(const value of ['M10 15 L14 61','M11 20 L101 21','M12 30 L50 40"/><script>hidden</script>','keep']){
  await t.test(value.slice(0,12),async t=>{
   const {send,calls}=await harness(t,()=>({...record,letterArt:value}))
   const card=await send({finish:true})
   assert.equal(card.letterArt,'')
   assert.equal(card.pages[1].text,record.letter)
   assert.doesNotMatch(card.pages[1].html,/path|script/)
   assert.equal(calls.length,1)
  })
 }
})

test('explicit German feedback can override a selected motif and change the layout and pacing',async t=>{
 const template={theme:'sea',motion:'auto',lettering:'serif',design:{motif:'waves',cover:'poster',album:'strip',turn:'slide'}}
 const messages=['Für wen?','Für Lea. Wir haben neulich auf dem Balkon Kartoffeln geerntet.',
  'Was gefällt dir an deinem Beispiel?','Nur die Schrift. Lieber grün, keine Wellen. Erst die Skizze, dann das Foto.']
 const letter='Lea, ich hätte nie gedacht, dass ich auf unserem Balkon mal nach dem Abendessen buddeln würde.'
 const output={...record,language:'de',name:'Lea',title:'Erntedank',hello:'',letter,
  lettering:'serif',motion:'auto',theme:'pine',design:{motif:'none',cover:'split',album:'story',turn:'fold'},
  artwork:'M20 42 C16 8 118 6 131 37 C148 74 31 79 20 42 Z M55 33 L58 35',
  albums:[{title:'',story:'',prints:[{number:1,caption:'Reicht für zwei.'}]}]}
 const {send,calls}=await harness(t,()=>output)
 const card=await send({interview:true,language:'de',finish:true,messages,ratios:[.9],template})
 assert.equal(calls.length,1)
 const input=JSON.parse(calls[0].input)
 assert.equal(input.referenceMeasurements,undefined)
 assert.deepEqual(input.styleHint,template)
 assert.equal(input.interviewContext.at(-1).answer,messages.at(-1))
 assert.deepEqual(card.design,output.design)
 assert.equal(card.theme,'pine')
 assert.equal(card.pages[1].text,letter)
 assert.deepEqual(card.pages.map(p=>p.pics),[[],[],[0]])
 assert.doesNotMatch(JSON.stringify(card),/Wellen|Schrift|interviewContext/)
})
