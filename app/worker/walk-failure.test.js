import test from 'node:test'
import {memes} from '../public/make/memes.js'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'

const proposedPlan={story:'Wish Mia a happy birthday on the lake.',design:'Open with the blue ferry ticket.'}
const card={name:'Mia',sign:'Jo',theme:'pine',remaining:3,layoutOnly:false,
 pages:[{type:'cover',title:'Birthday',text:'',pics:[]},{type:'end',title:'',text:'See you soon!',pics:[]}]}
function install(t,key,value,target=globalThis){
 const previous=Object.getOwnPropertyDescriptor(target,key)
 Object.defineProperty(target,key,{value,configurable:true})
 t.after(()=>previous?Object.defineProperty(target,key,previous):delete target[key])
}

// Exercise the real event handlers and imported modules. Only the browser APIs
// are fakes. Clone writes so mutating a draft in memory cannot pass a save test.
async function workshop(t,initial={},other,store={},boot={}){
 t.mock.timers.enable({apis:['setTimeout']})
 const id=initial.id||crypto.randomUUID()
 const state={requests:[],stopped:0,respond:boot.respond}
 const records=boot.records??new Map([['studio',id],['card:'+id,{id,studio:true,...initial}]])
 if(!boot.records)records.set('summary:'+id,{id,count:initial.photos?.length||0,step:'chat',revision:initial.revision})
 if(other){
  records.set('summary:'+other.id,other)
  records.set('card:'+other.id,other)
 }
 // Run the guard read and dependent writes in the same serialized transaction.
 const db={transaction(){
  const writes=[],reads=[]
  const read=value=>{
   const req={}
   reads.push(()=>{req.result=structuredClone(value());req.onsuccess()})
   return req
  }
  const store={get:k=>read(()=>records.get(k)),getAll:()=>read(()=>[...records].filter(([key])=>key.startsWith('summary:')).map(([,entry])=>entry)),
   put:(value,key)=>{const copy=structuredClone(value);writes.push(()=>records.set(key,copy))},
   delete:key=>writes.push(()=>records.delete(key))}
  const tx={objectStore:()=>store}
  queueMicrotask(()=>{
   for(const read of reads)read()
   if(state.rejectWrites&&writes.length)return tx.onabort()
   for(const write of writes)write()
   tx.oncomplete?.()
  })
  return tx
 }}
 install(t,'indexedDB',{open(){
  const req={result:db}
  queueMicrotask(()=>boot.open?boot.open(req):req.onsuccess())
  return req
 }})
 install(t,'IDBKeyRange',{bound(){}})
 const node=()=>({dataset:{},children:[],style:{setProperty(){}},value:'',classList:{add(){},remove(){},toggle(){}},
  append(...items){for(const child of items)if(child){child.parentElement=this;this.children.push(child)}},focus(){},scrollIntoView(){},setAttribute(){},removeAttribute(){},replaceChildren(){},
  addEventListener(name,fn){this[name]=fn}})
 const host=node(),elements=new Map(),listeners=new Map()
 const win={addEventListener(name,fn){
  if(!listeners.has(name))listeners.set(name,[])
  listeners.get(name).push(fn)
 }}
 const select=key=>{
  if(key==='#maker')return host
  if(key.startsWith('.')&&!key.startsWith('.hero')&&!key.startsWith('.siteFooter')&&
     !host.innerHTML.includes(key.slice(1).split(' ')[0]))return null
  if(!elements.has(key))elements.set(key,node())
  return elements.get(key)
 }
 let html=''
 Object.defineProperty(host,'innerHTML',{get:()=>html,set:value=>{html=value;elements.clear()}})
 const doc={...node(),body:node(),createElement:node,querySelector:select,getElementById:select,querySelectorAll:()=>[]}
 install(t,'document',doc);install(t,'window',win);install(t,'addEventListener',win.addEventListener.bind(win))
 install(t,'scrollTo',()=>{})
 install(t,'matchMedia',()=>({matches:false}))
 const location=new URL('https://preview.test/#create/'+(initial.step||(initial.pages?.length?'preview':'chat')))
 location.replace=path=>{state.redirect=path}
 location.assign=path=>{state.redirect=path}
 if(boot.search)location.search=boot.search
 if(boot.hash)location.hash=boot.hash
 install(t,'location',location)
 if(boot.records||boot.hash)install(t,'history',{replaceState(_state,_title,hash){location.hash=hash}})
 class Recorder{
  static isTypeSupported(){return true}
  start(){this.state='recording';state.recording=true}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'])});this.onstop()}
 }
 win.MediaRecorder=Recorder
 install(t,'MediaRecorder',Recorder)
 install(t,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[{stop(){state.stopped++}}]})},navigator)
 t.mock.method(globalThis,'fetch',async(path,options)=>{
  if(path.startsWith('/media/')&&path.endsWith('.woff2'))return new Response(null,{status:404})
  if((path==='/api/config'||path==='/api/config?stripe=test')&&boot.config)return boot.config(path)
  if(path==='/api/config')return Response.json({public:true,service:'walkthrough',ai:true,writer:{name:'OpenAI'},
   account:{scope:'guest:test',name:'Guest',email:''},speech:'hosted',realtime:true,...store})
  if(path==='/api/diagnostic'){
   state.diagnostics??=[]
   state.diagnostics.push(options)
   return new Response(null,{status:204})
  }
  if(path==='/api/studio'&&JSON.parse(options.body).review==='now'){
   const body=JSON.parse(options.body)
   assert.ok(!body.job&&!body.finish&&!body.previews&&body.deferPhotos)
   state.reviews??=[]
   state.reviews.push(body)
   if(state.reviewReply)return state.reviewReply(body)
   return Response.json({readyToWrite:true,plan:proposedPlan})
  }
  state.requests.push(path)
  if(path==='/api/realtime')return Response.json({answer:'test',usageLimits:state.afterVoice})
  if(path==='/api/share')return state.respond(options.body,path,options)
  if(['/api/studio','/api/studio-job','/api/feedback','/api/checkout','/api/order','/api/open','/api/preview',
      '/api/begin-creation','/api/creation','/api/finish-creation','/api/previews'].includes(path))return state.respond(JSON.parse(options.body),path,options)
  throw Error('Unexpected request')
 })
 // Reloading the same draft must still instantiate a new editor.
 await import('../public/make/walk.js?test='+crypto.randomUUID())
 await settle()
 async function click(act){
  if(act==='reviewAndCreate'){
   await click('finish')
   assert.match(html,/Does this <em>feel right/)
   assert.doesNotMatch(html,/class="cardBuilding"/)
   return click('approvePlan')
  }
  // The inline voice review replaces only its nested plan, not the editor.
  const markup=html+(elements.get('#voicePlan')?.innerHTML||'')
  assert.ok(markup.includes('data-act="'+act+'"'),'Missing '+act+' button')
  const target={dataset:{act},closest:key=>key.startsWith('button')?target:null}
  await host.click({target});await settle()
 }
 function type(field,value){
  const target=select(field==='prompt'?'.messageLine textarea':field==='secret'?'#stampLine':'.composer textarea')
  Object.assign(target,{value,dataset:{field}})
  host.input({target})
 }
 async function navigate(hash){
  location.hash=hash
  for(const fn of listeners.get('hashchange'))await fn()
  await settle()
 }
 async function exit(){
  const link={href:'https://preview.test/#story'}
  let prevented=false
  await host.click({target:{closest:key=>key.includes('#story')?link:null},preventDefault(){prevented=true}})
  if(!prevented)location.href=link.href
  if(location.hash==='#story')return navigate('#story')
  await settle()
 }
 const online=()=>Promise.all((listeners.get('online')||[]).map(fn=>fn()))
 return {id,records,state,host,doc,select,click,type,navigate,exit,online,saved:()=>records.get('card:'+id)}
}

test('startup shows progress and waits for an explicit retry after a single config timeout',async t=>{
 const request=Promise.withResolvers()
 let calls=0
 const boot={config:()=>{calls++;return request.promise}}
 const {host,click}=await workshop(t,{},undefined,{},boot)
 assert.match(host.innerHTML,/role="status">Opening the studio/)
 request.reject(new DOMException('timeout','TimeoutError'));await settle()
 assert.equal(calls,1)
 assert.match(host.innerHTML,/Try again/)
 delete boot.config
 await click('refresh')
 assert.match(host.innerHTML,/Start interview/)
})

test('blocked storage offers retry, closes stale connections and leaves the saved preview intact',async t=>{
 let request,closed=false
 const boot={open:req=>{request=req}}
 const {host,records,click}=await workshop(t,{...card,step:'preview'},undefined,{},boot)
 const original=structuredClone(records)
 assert.match(host.innerHTML,/Opening the studio/)
 request.onblocked();await settle()
 assert.match(host.innerHTML,/Close other Dear Memori tabs/)
 assert.doesNotMatch(host.innerHTML,/Start interview/)
 delete boot.open
 await click('refresh')
 assert.match(host.innerHTML,/workshop preview/)
 assert.match(host.innerHTML,/id="mkStorage" role="alert" hidden/)
 request.result={close(){closed=true}}
 request.onsuccess();await settle()
 assert.ok(closed)
 assert.deepEqual(records,original)
})

test('reloading a written interview shows the saved conversation and unsent reply immediately',async t=>{
 const turns=['Who?','Mia']
 const {host,state,doc,type,saved}=await workshop(t,{step:'chat',turns,question:'Which beach?',prompt:'The cove'})
 assert.match(host.innerHTML,/Mia<\/span>/)
 assert.match(host.innerHTML,/Which beach\?/)
 assert.match(host.innerHTML,/The cove<\/textarea>/)
 type('prompt','The cove by the pier')
 doc.hidden=true;doc.visibilitychange();await settle()
 assert.equal(saved().prompt,'The cove by the pier')
 assert.deepEqual(saved().turns,turns)
 assert.deepEqual(state.requests,[])
})

test('a saved voice interview resumes paused and never opens a voice session automatically',async t=>{
 const {host,state,select,click}=await workshop(t,{step:'chat',channel:'talk',turns:['Who?','Mia'],question:'Which beach?'})
 assert.match(host.innerHTML,/class="voiceRoom"/)
 assert.match(host.innerHTML,/Which beach\?/)
 assert.match(select('#phase').textContent,/tap to resume/i)
 await click('switch')
 assert.match(host.innerHTML,/Mia<\/span>/)
 assert.deepEqual(state.requests,[])
})

test('Save & exit during generation keeps the finished card in the original draft without reopening the editor',async t=>{
 const {state,host,click,type,exit,saved}=await workshop(t)
 const pending=Promise.withResolvers()
 state.respond=()=>pending.promise
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 assert.deepEqual(state.requests,['/api/studio'])
 await exit()
 assert.equal(host.hidden,true)
 assert.equal(saved().prompt,'For Mia')
 pending.resolve(Response.json(card));await settle()
 assert.equal(host.hidden,true)
 assert.equal(saved().step,'preview')
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().turns.at(-1),'For Mia')
 assert.deepEqual(state.requests,['/api/studio'])
})

test('hiding the tab cancels edit dictation and leaves the typed edit usable without sending audio',async t=>{
 const {state,doc,host,select,click,type}=await workshop(t,card)
 type('change','Use blue ink');await click('talk')
 assert.equal(state.recording,true)
 doc.hidden=true;doc.visibilitychange();await settle()
 assert.equal(state.stopped,1)
 assert.deepEqual(state.requests,[])
 assert.match(host.innerHTML,/Use blue ink/)
 assert.match(select('#mkStatus').textContent,/recording stopped/i)
 assert.ok(!select('[data-act=send]').disabled)
})

test('a failed interview reply preserves the unsent answer and previous conversation',async t=>{
 const turns=['Who?','Mia']
 const {state,host,select,click,type,saved}=await workshop(t,{turns,question:'What do you remember?'})
 state.respond=()=>new Response('private failure',{status:503})
 await click('begin');type('prompt','The picnic');await click('send')
 assert.deepEqual(saved().turns,turns)
 assert.equal(saved().prompt,'The picnic')
 assert.match(host.innerHTML,/The picnic/)
 assert.match(host.innerHTML,/What do you remember/)
 assert.ok(!select('.messageLine textarea').readOnly)
 assert.match(select('#mkStatus').innerHTML,/data-act="send"/)
 assert.doesNotMatch(select('#mkStatus').innerHTML,/private failure/)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('a long resumed interview can still finish and accept a short edit after hitting its text budget',async t=>{
 const turns=Array.from({length:11},()=>['How was it?','A'.repeat(2100)]).flat()
 const {state,select,click,type,navigate,saved}=await workshop(t,{step:'chat',turns,question:'Anything else?'})
 state.respond=payload=>Response.json(payload.current?{...card,remaining:2}:card)
 type('prompt','B'.repeat(1000));await click('send')
 assert.deepEqual(state.requests,[])
 assert.match(select('#mkStatus').textContent,/shorten/i)
 type('prompt','');await click('reviewAndCreate');await navigate(location.hash)
 assert.deepEqual(saved().turns,turns)
 type('change','C'.repeat(1000));await click('send')
 assert.deepEqual(state.requests,['/api/studio'])
 assert.match(select('#mkStatus').textContent,/shorter/i)
 type('change','Use red ink.');await click('send')
 assert.equal(saved().remaining,2)
 assert.deepEqual(state.requests,['/api/studio','/api/studio'])
})

test('a non-JSON session expiry during an edit preserves the card, edit text and edit balance',async t=>{
 const {state,select,click,type,saved}=await workshop(t,card)
 state.respond=()=>new Response('<html>private failure</html>',{status:401})
 type('change','Use blue ink');await click('send')
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().remaining,3)
 assert.equal(saved().change,'Use blue ink')
 assert.equal(select('.composer textarea').value,'Use blue ink')
 assert.equal(select('.composer textarea').readOnly,false)
 assert.match(select('#mkStatus').innerHTML,/preview password/)
 assert.doesNotMatch(select('#mkStatus').innerHTML,/private failure|Google/)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('Save & exit keeps the editor open if browser storage rejects the draft',async t=>{
 const {state,host,select,click,type,exit}=await workshop(t)
 await click('begin');type('prompt','The picnic')
 state.rejectWrites=true
 await exit()
 assert.equal(host.hidden,false)
 assert.equal(select('#mkStorage').hidden,false)
 assert.equal(select('.messageLine textarea').value,'The picnic')
})

test('a malformed first card response keeps the original prompt available for one manual retry',async t=>{
 const {state,host,select,click,type,saved}=await workshop(t)
 const attempts=[]
 state.respond=payload=>{
  attempts.push(payload)
  return Response.json(attempts.length===1?{pages:[]}:card)
 }
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 assert.equal(attempts.length,1)
 assert.equal(saved().prompt,'For Mia')
 assert.deepEqual(saved().turns,[])
 assert.match(host.innerHTML,/Wish Mia a happy birthday on the lake/)
 assert.match(select('#mkStatus').innerHTML,/data-act="approvePlan"/)
 await click('approvePlan')
 assert.equal(attempts.length,2)
 assert.deepEqual(attempts[1].messages,attempts[0].messages)
 assert.equal(attempts[1].draft,attempts[0].draft)
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().prompt,'')
})

const original='data:image/jpeg;base64,/9j/QUJDREVGR0g='
const small='data:image/jpeg;base64,/9j/QQ==',crop='data:image/jpeg;base64,/9j/QUJD'

test('Interview in the Photos menu returns directly to the active chat with edits intact',async t=>{
 const turns=['Who?','Mia']
 const {host,click,navigate,type,saved,state}=await workshop(t,{turns,question:'Which beach?',photos:[original,small],ratios:[1,2]})
 await click('begin')
 const choice=host.innerHTML.match(/data-act="(template:[^"]+)"/)[1]
 await click(choice)
 type('prompt','The little cove')
 await click('step:photos');await navigate(location.hash)
 assert.match(host.innerHTML,/data-act="step:chat"\s*>Interview/)
 assert.match(host.innerHTML,/Back to interview/)
 assert.match(host.innerHTML,/data-act="step:preview"[^>]*disabled/)
 await click('removePhoto:0')
 await click('step:chat');await navigate(location.hash)
 assert.equal(location.hash,'#create/chat')
 assert.match(host.innerHTML,/Which beach\?/)
 assert.match(host.innerHTML,/The little cove<\/textarea>/)
 assert.ok(host.innerHTML.includes('data-act="'+choice+'" aria-pressed="true"'))
 assert.deepEqual(saved().turns,turns)
 assert.deepEqual(saved().photos,[small])
 assert.deepEqual(saved().ratios,[2])
 await navigate('#create/photos')
 await click('story');await navigate(location.hash)
 assert.match(host.innerHTML,/The little cove<\/textarea>/)
 await navigate('#create/photos')
 install(t,'history',{replaceState(_state,_title,hash){location.hash=hash}})
 await click('reset');await navigate(location.hash)
 assert.doesNotMatch(host.innerHTML,/Back to interview/)
 await click('step:chat');await navigate(location.hash)
 assert.match(host.innerHTML,/Start interview/)
 assert.deepEqual(state.requests,[])
})

test('switching interview modes keeps the optional extras without a notice under Start',async t=>{
 const {host,click}=await workshop(t)
 for(const channel of ['write','talk','write']){
  await click('choose:'+channel)
  assert.doesNotMatch(host.innerHTML,/class="notice"|Audio streams to OpenAI|Audio wird an OpenAI/)
  assert.match(host.innerHTML,/data-act="begin"/)
  assert.doesNotMatch(host.innerHTML,/Your answers go to|These two fields stay out/)
  assert.match(host.innerHTML,/data-field="secret"/)
  assert.match(host.innerHTML,/data-field="gift"/)
 }
})

test('Photos to Interview before starting still offers voice or writing, even with no photos',async t=>{
 install(t,'stories',[{slot:2,id:'ferry'}])
 install(t,'sampleCatalog',Promise.resolve())
 const {host,click,navigate,state}=await workshop(t)
 await click('step:photos');await navigate(location.hash)
 assert.doesNotMatch(host.innerHTML,/data-act="samples"|small previews|Originals stay/)
 assert.match(host.innerHTML,/Choose photos/)
 assert.match(host.innerHTML,/data-act="step:chat"\s*>Interview/)
 await click('step:chat');await navigate(location.hash)
 assert.match(host.innerHTML,/Start interview/)
 assert.match(host.innerHTML,/choose:talk/)
 assert.deepEqual(state.requests,[])
})

function installVoice(t,state){
 const sessions=[]
 const emit=(...args)=>sessions.at(-1).emit(...args)
 let permissions=0
 class Peer{
  createDataChannel(){
   const sent=[]
   const channel=this.channel={send:raw=>sent.push(JSON.parse(raw)),close(){}}
   sessions.push({sent,emit:(type,extra={})=>channel.onmessage({data:JSON.stringify({type,item_id:'last',...extra})})})
   return channel
  }
  addTrack(){}
  async createOffer(){return {sdp:'offer'}}
  async setLocalDescription(){}
  async setRemoteDescription(){this.channel.onopen()}
  close(){}
 }
 install(t,'RTCPeerConnection',Peer)
 install(t,'RTCPeerConnection',Peer,window)
 install(t,'Audio',class{pause(){}})
 navigator.mediaDevices.getUserMedia=async()=>{
  permissions++
  const track={stop(){state.stopped++}}
  return {getTracks:()=>[track],getAudioTracks:()=>[track]}
 }
 return {emit,sessions,permissions:()=>permissions}
}

function readPlan(session,plan=proposedPlan){
 const {emit,sent}=session
 emit('response.done',{response:{id:'proposal',status:'completed',output:[
  {type:'function_call',name:'finish_interview',arguments:JSON.stringify(plan)}]}})
 const {metadata}=sent.findLast(e=>e.type==='response.create').response
 assert.ok(metadata?.review)
 emit('response.created',{response:{id:'s',metadata}})
 emit('output_audio_buffer.started',{response_id:'s'})
 return ()=>{
  emit('response.done',{response:{id:'s',status:'completed',metadata,output:[]}})
  emit('output_audio_buffer.stopped',{response_id:'s'})
 }
}

function say(emit,transcript,item_id='correction'){
 emit('input_audio_buffer.speech_started',{item_id})
 emit('input_audio_buffer.committed',{item_id})
 emit('conversation.item.input_audio_transcription.completed',{item_id,transcript})
}

function sessionContext({sent}){
 const context=sent.find(e=>e.type==='conversation.item.create'&&e.item.role==='user')
 return JSON.parse(context.item.content[0].text)
}

test('interrupted voice offers review of captured answers without approving a generation or logging speech',async t=>{
 const {host,state,select,saved,click}=await workshop(t,{channel:'talk'})
 const {emit}=installVoice(t,state)
 await click('begin')
 emit('conversation.item.input_audio_transcription.completed',{transcript:'For Mia on the ferry.'})
 emit('conversation.item.input_audio_transcription.failed',{item_id:'missing',error:{message:'private detail'}})
 await settle()
 assert.equal(saved().channel,'write')
 assert.equal(saved().turns.at(-1),'For Mia on the ferry.')
 assert.match(select('#mkStatus').innerHTML,/data-act="finish".*Review story and design/)
 assert.deepEqual(state.diagnostics.map(o=>o.headers['X-Dearly-Issue']),['voice_transcript'])
 assert.doesNotMatch(JSON.stringify(state.diagnostics),/private detail|Mia|ferry/)
 assert.equal(state.reviews,undefined)
 await click('finish')
 assert.equal(state.reviews[0].messages.at(-1),'For Mia on the ferry.')
 assert.match(host.innerHTML,/Does this <em>feel right/)
 assert.deepEqual(state.requests,['/api/realtime'])
})

test('a photo detour waits for the last voice transcript, then requires a tap to reconnect',async t=>{
 const {host,click,navigate,state,select,saved}=await workshop(t,{channel:'talk',photos:[original],ratios:[1]})
 const {emit,permissions}=installVoice(t,state)
 await click('begin')
 emit('input_audio_buffer.speech_started')
 emit('input_audio_buffer.speech_stopped')
 await click('step:photos')
 t.mock.timers.tick(500)
 assert.equal(location.hash,'#create/chat')
 emit('conversation.item.input_audio_transcription.completed',{transcript:'For Mia'})
 await settle()
 assert.equal(location.hash,'#create/photos')
 await navigate(location.hash)
 assert.equal(state.stopped,1)
 assert.equal(saved().turns.at(-1),'For Mia')
 await click('step:chat');await navigate(location.hash)
 assert.match(host.innerHTML,/class="voiceRoom"/)
 assert.match(select('#phase').textContent,/tap to resume/i)
 assert.equal(permissions(),1)
 assert.deepEqual(state.requests,['/api/realtime'])
 await click('orb')
 assert.equal(permissions(),2)
 assert.deepEqual(state.requests,['/api/realtime','/api/realtime'])
})

test('an exhausted voice allowance starts in writing and never prompts for a microphone',async t=>{
 const usage={cards:{remaining:2,limit:4},voice:{remaining:0,limit:5},resetAt:Date.now()+60000}
 const {host,click,state}=await workshop(t,{channel:'talk'},undefined,{usage})
 const {permissions}=installVoice(t,state)
 assert.match(host.innerHTML,/No voice sessions left today/)
 const available=act=>[...host.innerHTML.matchAll(/<button[^>]*>/g)].some(([tag])=>tag.includes('data-act="'+act+'"')&&!tag.includes('disabled'))
 if(available('choose:talk'))await click('choose:talk')
 await click('begin')
 if(available('switch'))await click('switch')
 assert.equal(permissions(),0)
 assert.deepEqual(state.requests,[])
 assert.match(host.innerHTML,/class="messageLine"/)
})

test('hiding the last voice session preserves pending speech and returns to a usable chat',async t=>{
 const usage={cards:{remaining:2,limit:4},voice:{remaining:1,limit:5},resetAt:Date.now()+60000}
 const {host,click,state,doc,select,saved}=await workshop(t,{channel:'talk'},undefined,{usage})
 state.afterVoice={...usage,voice:{remaining:0,limit:5}}
 const {emit,permissions}=installVoice(t,state)
 await click('begin')
 emit('input_audio_buffer.speech_started')
 emit('input_audio_buffer.speech_stopped')
 doc.hidden=true;doc.visibilitychange();await settle()
 t.mock.timers.tick(500)
 emit('conversation.item.input_audio_transcription.completed',{transcript:'He waved from the train.'})
 await settle()
 doc.hidden=false;doc.visibilitychange();await settle()
 assert.equal(saved().turns.at(-1),'He waved from the train.')
 assert.match(host.innerHTML,/class="messageLine"/)
 assert.doesNotMatch(host.innerHTML,/data-act="orb"|data-act="switch"/)
 assert.match(select('#mkStatus').textContent,/continue in writing/i)
 assert.equal(permissions(),1)
 assert.deepEqual(state.requests,['/api/realtime'])
})

test('hiding the tab after End cannot approve a voice plan or start a writer',async t=>{
 const {click,state,doc,saved}=await workshop(t,{channel:'talk'})
 const {emit}=installVoice(t,state)
 await click('begin')
 emit('input_audio_buffer.speech_started')
 emit('input_audio_buffer.speech_stopped')
 await click('finish')
 doc.hidden=true;doc.visibilitychange()
 t.mock.timers.tick(500)
 emit('conversation.item.input_audio_transcription.completed',{transcript:'For my brother'})
 await settle()
 assert.deepEqual(state.requests,['/api/realtime'])
 assert.equal(saved().turns.at(-1),'For my brother')
 assert.equal(location.hash,'#create/chat')
})

test('failed storage during voice exit leaves the final transcript available to edit and retry',async t=>{
 const {host,click,state,exit,select,saved}=await workshop(t,{channel:'talk'})
 const {emit}=installVoice(t,state)
 await click('begin')
 state.rejectWrites=true
 emit('input_audio_buffer.speech_started')
 emit('input_audio_buffer.speech_stopped')
 await exit()
 t.mock.timers.tick(500)
 emit('conversation.item.input_audio_transcription.completed',{transcript:'Her yellow porch light.'})
 await settle()
 assert.equal(location.hash,'#create/chat')
 assert.match(host.innerHTML,/Her yellow porch light/)
 assert.match(host.innerHTML,/class="messageLine"/)
 assert.doesNotMatch(host.innerHTML,/id="mkStorage" role="alert" hidden/)
 state.rejectWrites=false
 await exit()
 assert.equal(location.hash,'#story')
 assert.equal(saved().turns.at(-1),'Her yellow porch light.')
 assert.deepEqual(state.requests,['/api/realtime'])
})

test('switching to voice never merges an unsent text reply with a later transcript',async t=>{
 const {host,state,select,type,click}=await workshop(t,{step:'chat',turns:['Who?','Mia'],question:'What happened?'})
 const {permissions}=installVoice(t,state)
 const answer='It was a cold morning. '.repeat(95).trim()
 type('prompt',answer)
 await click('switch')
 assert.equal(permissions(),0)
 assert.deepEqual(state.requests,[])
 assert.match(host.innerHTML,/class="messageLine"/)
 assert.equal(select('.messageLine textarea').value,answer)
 assert.match(select('#mkStatus').textContent,/send|clear/i)
 type('prompt','')
 await click('switch')
 assert.equal(permissions(),1)
 assert.deepEqual(state.requests,['/api/realtime'])
})

test('Save & exit waits for the final spoken answer without starting card generation',async t=>{
 const {click,state,saved,exit}=await workshop(t)
 const {emit}=installVoice(t,state)
 await click('choose:talk');await click('begin')
 // No previous answers or photos would otherwise trigger a save on exit.
 assert.equal(saved(),undefined)
 emit('input_audio_buffer.speech_started')
 emit('input_audio_buffer.speech_stopped')
 const leaving=exit()
 await settle()
 t.mock.timers.tick(500)
 assert.equal(location.hash,'#create/chat')
 emit('conversation.item.input_audio_transcription.completed',{transcript:'We missed the last train.'})
 await leaving;await settle()
 assert.equal(location.hash,'#story')
 assert.equal(saved().turns.at(-1),'We missed the last train.')
 assert.deepEqual(state.requests,['/api/realtime'])
 assert.equal(state.stopped,1)
})

test('switching languages immediately after removing the last photo commits the deletion before reload',async t=>{
 const {state,navigate,click,saved}=await workshop(t,{photos:[original],ratios:[1.5]})
 await navigate('#create/photos')
 await click('removePhoto:0')
 await click('language:de')
 assert.equal(state.redirect,'?lang=de#create/photos')
 assert.equal(saved(),undefined)
})

test('returning to photos during decoding shows the imported photo on the same draft',async t=>{
 const {host,doc,navigate,saved}=await workshop(t)
 const image=Promise.withResolvers()
 install(t,'createImageBitmap',()=>image.promise)
 const make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(){}}),
  toDataURL:()=>original
 }
 await navigate('#create/photos')
 host.change({target:{id:'mkFiles',files:[{type:'image/jpeg'}]}})
 await navigate('#story')
 const returning=navigate('#create/photos')
 await settle()
 image.resolve({width:1200,height:800,close(){}})
 await returning
 await settle()
 assert.deepEqual(saved().photos,[original])
 assert.ok(host.innerHTML.includes(original))
 assert.doesNotMatch(host.innerHTML,/Continue without photos/)
})

async function photoWorkshop(t,initial,store,boot){
 const studio=await workshop(t,{photos:[original],ratios:[1.5],sharePreviews:false,...initial},undefined,store,boot)
 install(t,'Image',class{naturalWidth=1200;naturalHeight=800;async decode(){}})
 const make=studio.doc.createElement
 studio.doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({drawImage(){}}),
  toDataURL(){
   if(studio.state.invalidPreview)return 'data:,'
   if(this.width===600&&this.height===400)return crop
   return this.width<=320&&this.height<=320?small:original
  }
 }
 assert.doesNotMatch(studio.host.innerHTML,/photoConsent|Astra/i)
 return studio
}

// Each subtest owns a fresh editor, DOM, timers and fetch mock. Only the
// structured-cloned IndexedDB records can carry a job across the reload.
async function reloadDuringJob(t,edit,afterReload){
 let snapshot
 await t.test('submit once and interrupt the first poll',async tab=>{
  const initial=edit?{...card,step:'preview',turns:['Who?','Mia']}:{turns:['Who?','Mia'],question:'Where?'}
  const {state,click,type,saved,records,id,select}=await photoWorkshop(tab,initial,{resumable:true})
  const calls=[]
  state.respond=(body,path)=>{
   calls.push({body,stored:structuredClone(saved().pendingJob)})
   if(path==='/api/studio')return Response.json({pending:true},{status:202})
   return new Promise(()=>{})
  }
  if(edit){type('change','Make it warmer');await click('send')}
  else{await click('begin');type('prompt','At the cove');await click('reviewAndCreate')}
  assert.deepEqual(state.requests,['/api/studio','/api/studio-job'])
  const [{body,stored},poll]=calls
  assert.match(body.job,/^[0-9a-f-]{36}$/)
  assert.equal(stored.id,body.job)
  assert.equal(body.pickupMinutes,30)
  assert.equal(stored.edit,edit)
  if(edit){
   assert.ok(select('#voiceInfo').innerHTML.includes('data-start="'+stored.startedAt+'" data-edit'))
   assert.match(select('#voiceInfo').innerHTML,/5 minutes for a redesign/)
  }
  assert.equal(body.format,edit?undefined:'html-v1')
  assert.equal(body.draft,id)
  assert.deepEqual(body.previews,[small])
  assert.deepEqual(poll.body,{draft:id,job:body.job})
  assert.doesNotMatch(JSON.stringify(saved().pendingJob),/data:image|"previews"|"current"/)
  assert.deepEqual(saved().photos,[original])
  snapshot=structuredClone(records)
 })
 if(!snapshot)return
 await t.test('resume from local storage in a fresh tab',async tab=>{
  const draft=snapshot.get('studio'),initial=snapshot.get('card:'+draft)
  const job=initial.pendingJob.id,reply=Promise.withResolvers(),calls=[]
  const studio=await photoWorkshop(tab,initial,{resumable:true},{records:snapshot,respond(body,path,options){
   calls.push({path,body,method:options.method,stored:structuredClone(snapshot.get('card:'+draft))})
   if(body.ack)return Response.json({ack:true})
   if(edit&&calls.length===1)return Response.json({pending:true},{status:202})
   return reply.promise
  }})
  if(edit){tab.mock.timers.tick(10000);await settle()}
  assert.equal(calls.length,edit?2:1)
  for(const poll of calls){
   assert.equal(poll.path,'/api/studio-job')
   assert.equal(poll.method,'POST')
   assert.deepEqual(poll.body,{draft,job})
  }
  assert.equal(studio.saved().pendingJob.id,job)
  if(edit)assert.match(studio.host.innerHTML,/5 minutes for a redesign/)
  assert.doesNotMatch(studio.host.innerHTML,/Start interview|Resume interview/)
  await afterReload({...studio,tab,calls,reply,draft,job})
 })
}

for(const edit of [false,true])test('reloading during '+(edit?'an edit':'card generation')+' collects the same result and acknowledges it only after saving',async t=>{
 await reloadDuringJob(t,edit,async({state,calls,reply,draft,job,saved})=>{
  const pages=structuredClone(card.pages)
  pages[1].text='Meet you there.'
  reply.resolve(Response.json({...card,pages,remaining:edit?2:3,frames:[{x:25,y:25,width:50,height:50}]},{headers:{'X-Dearly-Job':'complete'}}))
  await settle()
  assert.deepEqual(state.requests,Array(edit?3:2).fill('/api/studio-job'))
  const ack=calls.at(-1)
  assert.equal(ack.method,'POST')
  assert.deepEqual(ack.body,{draft,job,ack:true})
  assert.deepEqual(ack.stored.pages,pages)
  assert.equal(ack.stored.step,'preview')
  assert.ok(!ack.stored.pendingJob)
  assert.equal(saved().id,draft)
  assert.deepEqual(saved().photos,[original])
  assert.deepEqual(saved().crops,[crop])
  assert.equal(saved().remaining,edit?2:3)
  assert.deepEqual(saved().turns,edit?['Who?','Mia']:['Who?','Mia','Where?','At the cove'])
  assert.equal(saved().change,'')
  assert.equal(saved().prompt,'')
 })
})

test('a timed-out job after reload keeps the last answer and offers manual retry without another paid request',async t=>{
 await reloadDuringJob(t,false,async({state,reply,saved,select,tab})=>{
  reply.resolve(Response.json({code:'provider_timeout'},{status:504,headers:{'X-Dearly-Ref':'abc123456789','X-Dearly-Job':'complete'}}))
  await settle()
  tab.mock.timers.tick(30000);await settle()
  assert.deepEqual(state.requests,['/api/studio-job'])
  assert.match(select('#mkStatus').innerHTML,/Try again/)
  assert.match(select('#mkStatus').innerHTML,/abc123456789/)
  assert.ok(!saved().pendingJob)
  assert.deepEqual(saved().photos,[original])
  assert.deepEqual(saved().turns,['Who?','Mia'])
  assert.equal(saved().prompt,'At the cove')
 })
})

test('a failed local save after reload does not acknowledge the only copy of a result',async t=>{
 await reloadDuringJob(t,false,async({state,reply,saved,job})=>{
  state.rejectWrites=true
  reply.resolve(Response.json(card,{headers:{'X-Dearly-Job':'complete'}}))
  await settle()
  assert.deepEqual(state.requests,['/api/studio-job'])
  assert.equal(saved().pendingJob.id,job)
 })
})

test('an expired creation keeps its local draft and uses a fresh writer ID only on explicit retry',async t=>{
 await reloadDuringJob(t,false,async({state,reply,saved,records,select,click,type,draft,navigate,tab})=>{
  reply.resolve(Response.json({code:'job_expired'},{status:410}))
  await settle()
  tab.mock.timers.tick(10000);await settle()
  assert.deepEqual(state.requests,['/api/studio-job'])
  assert.match(select('#mkStatus').innerHTML,/another card/)
  assert.match(select('#mkStatus').innerHTML,/data-act="approvePlan"/)
  const {writerDraft}=saved()
  assert.match(writerDraft,/^[0-9a-f-]{36}$/)
  assert.notEqual(writerDraft,draft)
  assert.equal(saved().id,draft)
  assert.deepEqual(saved().photos,[original])
  assert.equal(saved().prompt,'At the cove')
  assert.deepEqual(saved().turns,['Who?','Mia'])
  assert.ok(!saved().pendingJob)
  const calls=[]
  state.respond=(body,path)=>{
   calls.push(body)
   if(path==='/api/studio')return Response.json({pending:true},{status:202})
   if(body.ack)return Response.json({ack:true})
   return Response.json(card,{headers:{'X-Dearly-Job':'complete'}})
  }
  await click('approvePlan')
  await navigate(location.hash)
  assert.deepEqual(calls[0].messages,['Who?','Mia','Where?','At the cove'])
  type('change','Make the letter warmer');await click('send')
  assert.equal(calls.length,6)
  assert.ok(calls[3].current)
  assert.ok(calls.every(call=>call.draft===writerDraft))
  assert.equal(calls[2].ack,true)
  assert.equal(calls[5].ack,true)
  assert.equal(saved().id,draft)
  assert.equal(records.get('studio'),draft)
  assert.ok(!records.has('card:'+writerDraft))
  assert.deepEqual(saved().pages,card.pages)
  const uploaded=Promise.withResolvers()
  select('.shareCard').querySelector=()=>({})
  state.respond=(_body,_path,options)=>{
   uploaded.resolve(options.headers)
   return Response.json({id:crypto.randomUUID(),expires:Date.now()+60000})
  }
  await click('share:create')
  assert.equal((await uploaded.promise)['X-Dearly-Draft'],writerDraft)
  await settle()
  assert.equal(saved().id,draft)
  assert.ok(saved().shared)
 })
})

test('an expired edit preserves the existing card, text and writer without resubmitting',async t=>{
 await reloadDuringJob(t,true,async({state,reply,saved,select,draft,tab})=>{
  reply.resolve(Response.json({code:'job_expired'},{status:410}))
  await settle()
  tab.mock.timers.tick(10000);await settle()
  assert.deepEqual(state.requests,['/api/studio-job','/api/studio-job'])
  assert.match(select('#mkStatus').innerHTML,/another edit/)
  assert.match(select('#mkStatus').innerHTML,/data-act="send"/)
  assert.equal(saved().id,draft)
  assert.equal(saved().writerDraft,undefined)
  assert.equal(saved().change,'Make it warmer')
  assert.deepEqual(saved().pages,card.pages)
  assert.ok(!saved().pendingJob)
 })
})

test('a missing job does not rotate the writer and a replacement job resumes under its own ID',async t=>{
 const writerDraft=crypto.randomUUID(),id=crypto.randomUUID(),job=crypto.randomUUID()
 const pendingJob={id:job,edit:false,compose:false,question:'Where?'}
 const calls=[]
 const {state,saved,select}=await workshop(t,{id,step:'chat',writerDraft,pendingJob,turns:['Who?','Mia'],prompt:'At the cove'},undefined,{resumable:true},{
  respond(body){
   calls.push(body)
   return Response.json({code:'job_missing'},{status:410})
  }
 })
 t.mock.timers.tick(2500);await settle()
 assert.deepEqual(state.requests,['/api/studio-job','/api/studio-job'])
 assert.deepEqual(calls,[{draft:writerDraft,job},{draft:writerDraft,job}])
 assert.equal(saved().writerDraft,writerDraft)
 assert.equal(saved().id,id)
 assert.equal(saved().prompt,'At the cove')
 assert.ok(!saved().pendingJob)
 assert.match(select('#mkStatus').innerHTML,/Try again/)
})

test('a lost submission response checks the saved job and waits for upload without paying twice',async t=>{
 const {id,state,host,saved,click,type}=await photoWorkshop(t,{}, {resumable:true})
 const calls=[]
 state.respond=(body,path)=>{
  calls.push({body,stored:saved().pendingJob?.id})
  if(path==='/api/studio')throw new TypeError('Failed to fetch')
  if(body.ack)return Response.json({ack:true})
  if(calls.length===2)return Response.json({code:'job_missing'},{status:410})
  return Response.json(card,{headers:{'X-Dearly-Job':'complete'}})
 }
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 const job=saved().pendingJob.id
 assert.match(host.innerHTML,/cardBuilding/)
 assert.equal(calls[0].body.job,job)
 assert.equal(calls[0].stored,job)
 assert.deepEqual(state.requests,['/api/studio','/api/studio-job'])
 t.mock.timers.tick(2500);await settle()
 assert.deepEqual(state.requests,['/api/studio','/api/studio-job','/api/studio-job','/api/studio-job'])
 assert.deepEqual(calls.slice(1).map(call=>call.body),[{draft:id,job},{draft:id,job},{draft:id,job,ack:true}])
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().turns.at(-1),'For Mia')
 assert.ok(!saved().pendingJob)
})

test('an automatic interview finish sends a small preview only when writing the card',async t=>{
 const {state,click,type,saved}=await photoWorkshop(t)
 const requests=[]
 state.respond=payload=>{
  requests.push(payload)
  return Response.json(requests.length===1?{readyToWrite:true,plan:proposedPlan}:{...card,frames:[{x:25,y:25,width:50,height:50}]})
 }
 await click('begin');type('prompt','For Mia');await click('send')
 assert.equal(requests.length,1)
 assert.deepEqual(saved().plan,proposedPlan)
 await click('approvePlan')
 assert.equal(requests.length,2)
 const [chat,write]=requests
 assert.equal(chat.deferPhotos,true)
 assert.equal(chat.format,'html-v1')
 assert.equal(write.format,'html-v1')
 assert.equal(chat.previews,undefined)
 assert.equal(write.finish,true)
 assert.deepEqual(write.confirmedPlan,proposedPlan)
 assert.deepEqual(write.messages,chat.messages)
 assert.deepEqual(write.previews,[small])
 assert.equal(write.sharePreviews,undefined)
 assert.ok(!JSON.stringify(requests).includes(original))
 assert.deepEqual(saved().photos,[original])
 assert.deepEqual(saved().crops,[crop])
 assert.deepEqual(saved().pages,card.pages)
})

test('ending the interview explicitly sends previews with the final request only',async t=>{
 const {state,click,type,saved}=await photoWorkshop(t)
 const requests=[]
 state.respond=payload=>{
  requests.push(payload)
  return Response.json(payload.finish?card:{question:'Anything else?'})
 }
 await click('begin');type('prompt','For Mia');await click('send');await click('reviewAndCreate')
 assert.equal(requests.length,2)
 assert.equal(requests[0].previews,undefined)
 assert.deepEqual(requests[1].previews,[small])
 assert.deepEqual(saved().pages,card.pages)
})

test('an unusable thumbnail falls back to dimensions without dropping the original photo',async t=>{
 const {state,click,type,saved}=await photoWorkshop(t)
 state.invalidPreview=true
 let write
 state.respond=payload=>{write=payload;return Response.json(card)}
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 assert.deepEqual(write.ratios,[1.5])
 assert.equal(write.previews,undefined)
 assert.ok(!JSON.stringify(write).includes(original))
 assert.deepEqual(saved().photos,[original])
 assert.deepEqual(saved().pages,card.pages)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('editing a saved card automatically frames photos without the old checkbox',async t=>{
 const {state,click,type,saved}=await photoWorkshop(t,card)
 let edit
 state.respond=payload=>{edit=payload;return Response.json({...card,remaining:2})}
 type('change','Make the photo bigger');await click('send')
 assert.deepEqual(edit.previews,[small])
 assert.equal(edit.sharePreviews,undefined)
 assert.ok(!JSON.stringify(edit).includes(original))
 assert.equal(saved().remaining,2)
})

test('language switch waits for draft storage, retains the card language and stays on the same step',async t=>{
 const {state,host,click,type,saved}=await workshop(t,{...card,language:'en'})
 assert.doesNotMatch(host.innerHTML,/Private preview ·/)
 assert.match(host.innerHTML,/Would you send this card as it is/)
 assert.match(host.innerHTML,/data-act="language:de"/)
 type('change','Make it more playful')
 state.rejectWrites=true
 await click('language:de')
 assert.equal(state.redirect,undefined)
 state.rejectWrites=false
 await click('language:de')
 assert.equal(state.redirect,'?lang=de#create/preview')
 assert.equal(saved().language,'en')
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().change,'Make it more playful')
 assert.deepEqual(state.requests,[])
})

test('only explicit feedback is sent, and a retry keeps the comment and the same independent receipt',async t=>{
 const {state,host,saved}=await workshop(t,{...card,secret:'hidden note',turns:['Who?','Someone']})
 const fields={disabled:false},error={},attempts=[]
 const form={dataset:{},matches:q=>q==='.cardFeedback',querySelector:q=>q==='fieldset'?fields:error,
  elements:{rating:{value:'almost'},comment:{value:'  A little more colour  '}}}
 const submit=()=>host.submit({target:form,preventDefault(){}})
 state.respond=value=>{
  attempts.push(value)
  return attempts.length===1?new Response(null,{status:503}):Response.json({ok:true})
 }
 await submit()
 assert.equal(fields.disabled,false)
 assert.match(error.textContent,/try again/i)
 assert.equal(form.elements.comment.value.trim(),'A little more colour')
 assert.equal(saved().feedbackSent,undefined)
 await submit()
 await settle()
 assert.equal(attempts.length,2)
 const {id}=attempts[0]
 assert.ok(id&&id!==saved().id)
 assert.deepEqual(attempts[0],{id,rating:'almost',comment:'A little more colour',language:'en'})
 assert.deepEqual(attempts[1],attempts[0])
 assert.match(form.outerHTML,/Thanks for the feedback/)
 assert.equal(saved().feedbackSent,true)
 assert.equal(saved().remaining,3)
 assert.doesNotMatch(JSON.stringify(saved()),/more colour/)
 assert.deepEqual(state.requests,['/api/feedback','/api/feedback'])
})

test('returning to preview while feedback is in flight cannot create a second receipt',async t=>{
 const {state,host,exit,navigate,saved}=await workshop(t,card)
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 function submit(){
  const fields={disabled:false},error={}
  const form={dataset:{},matches:q=>q==='.cardFeedback',querySelector:q=>q==='fieldset'?fields:error,
   elements:{rating:{value:'yes'},comment:{value:''}}}
  return host.submit({target:form,preventDefault(){}})
 }
 assert.match(host.innerHTML,/<form class="cardFeedback"/)
 const first=submit()
 await exit()
 await navigate('#create/preview')
 assert.match(host.innerHTML,/Apply change/)
 // A redraw can replace the disabled form with an enabled one before
 // the first response arrives. Submit only if a fresh form is offered.
 const second=host.innerHTML.includes('<form class="cardFeedback"')&&!host.innerHTML.includes('<fieldset disabled')?submit():undefined
 response.resolve(Response.json({ok:true}))
 await Promise.all([first,second])
 assert.deepEqual(state.requests,['/api/feedback'])
 assert.equal(saved().feedbackSent,true)
})

test('a failed revision restores dictation and keeps the requested change available',async t=>{
 const {state,click,type,select,saved}=await workshop(t,card)
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 type('change','Redesign it as a departure board')
 await click('send')
 assert.match(select('#voiceInfo').innerHTML,/Reading your request.*role="progressbar".*Small edits can take seconds.*5 minutes/)
 assert.equal(select('.record').disabled,true)
 await click('send')
 response.resolve(Response.json({code:'provider_timeout'},{status:504}))
 await settle()
 assert.equal(select('#voiceInfo').textContent,'OpenAI transcribes your voice. Review before sending.')
 assert.equal(select('.record').disabled,false)
 assert.deepEqual(state.requests,['/api/studio'])
 assert.equal(saved().remaining,3)
 assert.equal(saved().change,'Redesign it as a departure board')
})

test('opening a new draft while a revision is pending preserves the revision on the original only',async t=>{
 const {state,host,click,type,navigate,saved}=await workshop(t,card)
 install(t,'history',{replaceState(_state,_title,hash){location.hash=hash}})
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 type('change','Use blue ink');await click('send')
 const opening=navigate('#create/new')
 await settle()
 assert.match(host.innerHTML,/Finishing your/)
 response.resolve(Response.json({...card,theme:'sea',remaining:2}))
 await opening
 assert.match(host.innerHTML,/Choose photos/)
 assert.doesNotMatch(host.innerHTML,/Apply change/)
 assert.equal(saved().remaining,2)
 assert.equal(saved().style,'sea')
 assert.equal(saved().change,'')
 assert.deepEqual(state.requests,['/api/studio'])
})

test('Save & exit cannot put photos back after another tab removed them',async t=>{
 const {id,records,host,exit,select,saved,click,navigate}=await workshop(t,{photos:[original,small],ratios:[1,1]})
 await navigate('#create/photos')
 const updated={...saved(),revision:'newer',photos:[small],ratios:[1],step:'photos'}
 records.set('card:'+id,updated)
 records.set('summary:'+id,{id,count:1,step:'photos',revision:'newer'})
 await exit()
 assert.deepEqual(saved(),updated)
 assert.equal(host.hidden,false)
 assert.match(select('#mkStorage').innerHTML,/another tab/)
 install(t,'confirm',()=>true)
 const button={dataset:{act:'reloadDraft'},closest:key=>key.startsWith('button')?button:null}
 await host.click({target:button})
 await settle()
 assert.ok(!host.innerHTML.includes(original))
 assert.ok(host.innerHTML.includes(small))
 assert.equal(saved().revision,'newer')
 await click('removePhoto:0')
 assert.equal(saved(),undefined)
})

test('a deleted draft stays deleted even if an older tab saves a legacy card',async t=>{
 const {id,records,exit,select,saved}=await workshop(t,card)
 records.delete('card:'+id)
 records.delete('summary:'+id)
 records.set('studio','different')
 await exit()
 assert.equal(saved(),undefined)
 assert.equal(records.get('studio'),'different')
 assert.match(select('#mkStorage').innerHTML,/another tab/)
})

test('deleting from a stale draft list must not delete a newer revision',async t=>{
 const other={id:crypto.randomUUID(),step:'photos',time:Date.now(),count:1,revision:'old'}
 const {records,click,navigate,select}=await workshop(t,{},other)
 await navigate('#create/photos')
 install(t,'confirm',()=>true)
 const updated={...other,count:2,revision:'new'}
 records.set('summary:'+other.id,updated)
 records.set('card:'+other.id,updated)
 await click('forget:'+other.id)
 assert.deepEqual(records.get('card:'+other.id),updated)
 assert.match(select('#mkStatus').textContent,/another tab/)
 await click('forget:'+other.id)
 assert.equal(records.has('card:'+other.id),false)
})

test('a failed revision remains visible on return to preview while the request is pending',async t=>{
 const {state,click,type,exit,navigate,saved,select}=await workshop(t,card)
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 type('change','Use blue ink');await click('send');await exit()
 const returning=navigate('#create/preview')
 await settle()
 response.resolve(new Response('offline',{status:503}))
 await returning
 assert.equal(saved().change,'Use blue ink')
 assert.deepEqual(saved().pages,card.pages)
 assert.match(select('#mkStatus').innerHTML,/Try again/)
})

test('a stale draft cannot spend an edit or send an older card to the writer',async t=>{
 const {id,records,state,select,type,click,saved}=await workshop(t,card)
 const newer={...saved(),revision:'newer',remaining:2}
 records.set('summary:'+id,{id,revision:'newer'})
 records.set('card:'+id,newer)
 state.respond=()=>Response.json(card)
 type('change','Use blue ink');await click('send')
 assert.deepEqual(state.requests,[])
 assert.deepEqual(saved(),newer)
 assert.match(select('#mkStorage').innerHTML,/another tab/)
 assert.equal(select('.composer textarea').readOnly,false)
})

test('an unreadable image in the middle of a batch does not drop the rest or waste a slot',async t=>{
 const {host,doc,navigate,saved,select}=await workshop(t)
 let closed=0,decoded=0
 install(t,'createImageBitmap',async file=>{
  if(file.bad)throw Error('decode failed')
  return {width:++decoded*100,height:200,close(){closed++}}
 })
 const make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(){}}),
  toDataURL:()=>decoded===1?original:small
 }
 await navigate('#create/photos')
 const good={type:'image/jpeg'}
 const add=async files=>{host.change({target:{id:'mkFiles',files}});await settle()}
 await add([good,{...good,bad:true},good])
 assert.deepEqual(saved().photos,[original,small])
 assert.deepEqual(saved().ratios,[.5,1])
 assert.match(select('#mkStatus').textContent,/2 of 3/)
 await add(new Array(11).fill(good))
 assert.equal(saved().photos.length,12)
 assert.equal(saved().ratios.length,12)
 assert.equal(closed,12)
 assert.match(select('#mkStatus').textContent,/12 photos/)
 assert.doesNotMatch(host.innerHTML,/Add photos/)
})

test('a banner wider than the writer accepts is rejected at import without losing other photos',async t=>{
 const {host,doc,state,select,saved}=await workshop(t,{step:'photos'})
 install(t,'createImageBitmap',async file=>({width:2000,height:file.height,close(){}}))
 const make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(){}}),
  toDataURL:()=>original
 }
 host.change({target:{id:'mkFiles',files:[{type:'image/png',height:10},{type:'image/jpeg',height:1000}]}})
 await settle()
 assert.deepEqual(saved().photos,[original])
 assert.deepEqual(saved().ratios,[2])
 assert.match(select('#mkStatus').textContent,/1 of 2/)
 assert.deepEqual(state.requests,[])
})

test('Back while feedback is saving cancels a pending switch to a new card',async t=>{
 const {id,records,state,host,navigate,type,saved}=await workshop(t,card)
 install(t,'history',{replaceState(_state,_title,hash){location.hash=hash}})
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 const fields={disabled:false},error={}
 const form={dataset:{},matches:q=>q==='.cardFeedback',querySelector:q=>q==='fieldset'?fields:error,
  elements:{rating:{value:'almost'},comment:{value:''}}}
 const sending=host.submit({target:form,preventDefault(){}})
 const opening=navigate('#create/new')
 await settle()
 await navigate('#create/preview')
 response.resolve(Response.json({ok:true}))
 await Promise.all([sending,opening])
 assert.equal(records.get('studio'),id)
 assert.match(host.innerHTML,/Apply change/)
 type('change','Use green ink')
 t.mock.timers.tick(300);await settle()
 assert.equal(saved().change,'Use green ink')
 assert.equal(saved().feedbackSent,true)
})

test('Save & exit waits for the entire selected batch before leaving the editor',async t=>{
 const {host,doc,navigate,saved,exit}=await workshop(t)
 const image=Promise.withResolvers()
 install(t,'createImageBitmap',async file=>file.pending?image.promise:{width:400,height:400,close(){}})
 const make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(){}}),
  toDataURL(){return this.width===400?original:small}
 }
 await navigate('#create/photos')
 host.change({target:{id:'mkFiles',files:[{type:'image/jpeg'},{type:'image/jpeg',pending:true}]}})
 await settle()
 const leaving=exit()
 await settle()
 assert.equal(host.hidden,false)
 image.resolve({width:200,height:400,close(){}})
 await leaving
 assert.equal(host.hidden,true)
 assert.deepEqual(saved().photos,[original,small])
 assert.deepEqual(saved().ratios,[1,.5])
})

test('design choices are disabled during a pending chat reply and available again afterwards',async t=>{
 const {host,doc,state,type,click,saved}=await workshop(t,{step:'chat',turns:['Who?','Mia'],question:'How should it look?'})
 const pending=Promise.withResolvers()
 const choice=host.innerHTML.match(/data-act="(template:[^"]+)"/)[1]
 const button={disabled:false}
 doc.querySelectorAll=key=>key==='#designTray button'?[button]:[]
 state.respond=()=>pending.promise
 type('prompt','Watercolour.');await click('send')
 assert.equal(button.disabled,true)
 pending.resolve(Response.json({question:'Any colours you like?'}));await settle()
 assert.match(host.innerHTML,/Any colours you like/)
 await click(choice)
 assert.ok(saved().template)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('a follow-up about a memory keeps the design panel out of the conversation',async t=>{
 const {host,state,click,type}=await workshop(t)
 state.respond=()=>Response.json({question:'What do you remember about the crossing?'})
 await click('begin')
 type('prompt','My sister and I on the ferry');await click('send')
 assert.match(host.innerHTML,/What do you remember about the crossing/)
 assert.match(host.innerHTML,/id="designTray">/)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('the design tray preserves the reply, makes no model call on tap and passes the final choice to the writer',async t=>{
 const {host,state,select,type,click,saved}=await workshop(t)
 const requests=[],response=Promise.withResolvers()
 state.respond=payload=>{
  requests.push(payload)
  if(requests.length===1)return Response.json({question:'What should the cover feel like?',showDesigns:true})
  if(requests.length===2)return Response.json({readyToWrite:true,plan:proposedPlan})
  return response.promise
 }
 await click('begin')
 assert.match(host.innerHTML,/id="designTray">/)
 type('prompt','For Mia, every Sunday at the lake');await click('send')
 assert.match(host.innerHTML,/id="designTray" open/)
 const options=[...host.innerHTML.matchAll(/data-act="template:([^"]+)"/g)].map(m=>m[1])
 const answer='Like the first, but draw the red umbrella instead of the sun'
 type('prompt',answer)
 await click('template:'+options[1]);await click('template:'+options[0])
 assert.equal(requests.length,1)
 assert.equal(select('.messageLine textarea').value,answer)
 assert.equal(saved().template.design.motif,'waves')
 await click('send')
 assert.match(host.innerHTML,/Does this <em>feel right/)
 assert.equal(requests.length,2)
 await click('approvePlan')
 assert.match(host.innerHTML,/cardBuilding/)
 assert.doesNotMatch(host.innerHTML,/class="messageLine"|data-act="finish"/)
 assert.equal(requests.length,3)
 assert.ok(requests[1].deferPhotos&&requests[2].finish)
 for(const request of requests.slice(1)){
  assert.equal(request.template.design.motif,'waves')
  assert.equal(request.messages.at(-1),answer)
  assert.equal(request.messages.length,4)
  assert.deepEqual(request.ratios,[])
 }
 response.resolve(Response.json({...card,letterArt:'M0 0 L12 23'}));await settle()
 assert.equal(saved().letterArt,'M0 0 L12 23')
})

test('approving the plan shows loading immediately and a failed write preserves the plan',async t=>{
 const {state,host,type,click,select}=await workshop(t)
 const response=Promise.withResolvers()
 state.respond=()=>response.promise
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 assert.match(host.innerHTML,/cardBuilding/)
 assert.match(host.innerHTML,/role="status"/)
 response.resolve(new Response(null,{status:503}));await settle()
 assert.doesNotMatch(host.innerHTML,/cardBuilding/)
 assert.match(host.innerHTML,/Wish Mia a happy birthday on the lake/)
 assert.match(select('#mkStatus').innerHTML,/data-act="approvePlan"/)
})

test('new card after preview opens an empty picker without confirming or overwriting its predecessor',async t=>{
 const {state,id,records,host,type,click,navigate,saved}=await workshop(t)
 install(t,'confirm',()=>assert.fail('Unexpected popup'))
 install(t,'history',{replaceState(_state,_title,hash){location.hash=hash}})
 state.respond=()=>Response.json(card)
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate');await navigate('#create/preview')
 await click('reset');await navigate(location.hash)
 assert.equal(location.hash,'#create/photos')
 assert.match(host.innerHTML,/Continue without photos/)
 assert.match(host.innerHTML,/Saved cards on this device \(1\)/)
 assert.doesNotMatch(host.innerHTML,/class="cardBuilding"|Apply change/)
 assert.deepEqual(saved().pages,card.pages)
 assert.notEqual(records.get('studio').id,id)
})

const stampPhoto='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=='
const newShopper=()=>({service:'live',account:{scope:'google:fixture'},price:199,firstFree:true})
const libraryShopper=()=>({...newShopper(),accountPreviews:true,resumable:true})
const prepaidShopper=firstFree=>({...libraryShopper(),prepay:true,firstFree})
const stripeURL='https://checkout.stripe.com/c/pay/fixture'
const creationTicket=({id,draft,firstFree})=>({id,draft,createdCard:false,
 state:firstFree?'free_ready':'pending',url:firstFree?undefined:stripeURL})
async function reviewCreation(t,firstFree=false){
 const store=prepaidShopper(firstFree)
 const studio=await workshop(t,{turns:['Who?','Mia']},undefined,store,{hash:'#create/chat'})
 const {host,click,select}=studio
 await click('begin')
 await click('finish')
 assert.match(host.innerHTML,/id="creationTerms" type="checkbox">/)
 assert.match(host.innerHTML,firstFree?/data-act="approvePlan" disabled>Create my free card/:/data-act="approvePlan" disabled>Continue to Stripe · CHF 1\.99/)
 const approve=async()=>{
  const target=Object.assign(select('#creationTerms'),{id:'creationTerms',checked:true})
  host.change({target})
  assert.equal(select('[data-act=approvePlan]').disabled,false)
  await click('approvePlan')
 }
 return {...studio,store,approve}
}

test('prepay requires explicit terms before a first free job and finishes the same creation without Stripe',async t=>{
 const {id,click,navigate,approve,state,saved,records,host}=await reviewCreation(t,true)
 await click('approvePlan')
 assert.deepEqual(state.requests,[])
 let quote,job,delivery
 state.respond=(body,path)=>{
  if(path==='/api/begin-creation'){quote=body;return Response.json(creationTicket(body))}
  if(path==='/api/studio'){job=body;return Response.json({pending:true,accountSaved:true},{status:202})}
  if(path==='/api/studio-job')return Response.json(body.ack?{ack:true}:{...card,accountSaved:true})
  if(path==='/api/finish-creation'){delivery=body;return Response.json({id:body.id})}
 }
 await approve()
 assert.deepEqual(quote,{id:quote.id,draft:id,firstFree:true,language:'en',expected:'live',expectedAmount:0,acceptTerms:true})
 assert.notEqual(quote.id,id)
 assert.equal(job.creationId,quote.id)
 assert.equal(job.draft,id)
 assert.deepEqual(job.confirmedPlan,proposedPlan)
 assert.equal(saved().creation.state,'free_ready')
 assert.equal(records.get('summary:'+id).creationId,quote.id)
 await navigate('#create/preview')
 assert.match(host.innerHTML,/data-act="deliver"/)
 assert.doesNotMatch(host.innerHTML,/data-act="checkout"/)
 await click('deliver')
 assert.deepEqual(state.requests,['/api/begin-creation','/api/studio','/api/studio-job','/api/studio-job','/api/finish-creation'])
 assert.equal(delivery.id,quote.id)
 assert.equal(delivery.draft,id)
 assert.equal(delivery.acceptTerms,true)
 assert.equal(delivery.card.name,card.name)
 assert.deepEqual(delivery.preview,{draft:id,job:job.job})
 assert.equal(saved().creation.state,'free')
 assert.equal(saved().order,quote.id)
 assert.equal(location.hash,'#order/'+quote.id)
 assert.equal(state.redirect,undefined)
})

test('prepay only resumes the paid draft on a funded Stripe return and permits retry without a new checkout',async t=>{
 let quote,snapshot
 await t.test('redirect only after saving the matching interview and price',async tab=>{
  const {id,state,approve,saved,records}=await reviewCreation(tab)
  state.respond=body=>{quote=body;return Response.json(creationTicket(body))}
  await approve()
  assert.deepEqual(state.requests,['/api/begin-creation'])
  assert.deepEqual(quote,{id:quote.id,draft:id,firstFree:false,language:'en',expected:'live',expectedAmount:199,acceptTerms:true})
  assert.equal(state.redirect,stripeURL)
  assert.equal(saved().creation.id,quote.id)
  assert.equal(saved().creation.state,'pending')
  assert.deepEqual(saved().plan,proposedPlan)
  snapshot=structuredClone(records)
 })
 if(!snapshot)return
 for(const [route,status] of [['cancel','pending'],['cancel','funded'],['purchase','pending'],['purchase','funded']]){
  await t.test(route+' with '+status,async tab=>{
   const records=structuredClone(snapshot),other=crypto.randomUUID(),jobs=[]
   records.set('studio',other)
   records.set('summary:'+other,{id:other,step:'chat'})
   records.set('card:'+other,{id:other,turns:['Who?','Someone else'],studio:true})
   let check
   const {state,saved,click,host}=await workshop(tab,{id:quote.draft},undefined,prepaidShopper(false),{
    hash:'#'+route+'/'+quote.id,records,respond(body,path){
     if(path==='/api/creation'){
      check=body
      return Response.json({...creationTicket(quote),state:status,url:status==='pending'?stripeURL:undefined})
     }
     if(path==='/api/studio'){jobs.push(body);return Response.json({pending:true},{status:202})}
     if(path==='/api/studio-job'&&jobs.length===1)return Response.json({code:'provider_timeout'},{status:504,headers:{'X-Dearly-Job':'complete'}})
     if(path==='/api/studio-job')return Response.json(body.ack?{ack:true}:card)
    }
   })
   assert.deepEqual(check,{id:quote.id})
   assert.equal(state.redirect,undefined)
   if(route==='cancel'||status==='pending'){
    tab.mock.timers.tick(30000);await settle()
    assert.deepEqual(state.requests,['/api/creation'])
    if(route==='purchase'){
     // Stripe can settle after the initial page load. Checking from the
     // pending view must unlock generation exactly once on this device.
     state.respond=(body,path)=>{
      if(path==='/api/creation')return Response.json({...quote,state:'funded',createdCard:false})
      if(path==='/api/studio'){jobs.push(body);return Response.json({pending:true},{status:202})}
      if(path==='/api/studio-job')return Response.json(body.ack?{ack:true}:card)
     }
     await click('refresh')
     assert.deepEqual(jobs.map(job=>job.creationId),[quote.id])
     assert.equal(saved().step,'preview')
     assert.ok(!state.requests.includes('/api/begin-creation'))
    }
    return
   }
   assert.deepEqual(state.requests,['/api/creation','/api/studio','/api/studio-job'])
   assert.equal(records.get('studio'),quote.draft)
   assert.equal(saved().creation.state,'funded')
   assert.match(host.innerHTML,/Already paid/)
   assert.doesNotMatch(host.innerHTML,/creationTerms|Continue to Stripe/)
   await click('approvePlan')
   assert.deepEqual(state.requests,['/api/creation','/api/studio','/api/studio-job','/api/studio','/api/studio-job','/api/studio-job'])
   assert.notEqual(jobs[0].job,jobs[1].job)
   for(const job of jobs){
    assert.equal(job.draft,quote.draft)
    assert.equal(job.creationId,quote.id)
    assert.deepEqual(job.messages,['Who?','Mia'])
    assert.deepEqual(job.confirmedPlan,proposedPlan)
   }
   assert.equal(saved().step,'preview')
  })
 }
})

test('prepay on a new device reopens the private copy and never asks to pay for it again',async t=>{
 const id=crypto.randomUUID(),draft=crypto.randomUUID(),job=crypto.randomUUID()
 const {state,host,navigate,click}=await workshop(t,{},undefined,prepaidShopper(false),{
  hash:'#purchase/'+id,respond:(body,path)=>{
   if(path==='/api/creation')return Response.json({id,draft,state:'funded',createdCard:true})
   if(path==='/api/previews')return Response.json({previews:[{draft,job,state:'ready'}]})
   if(path==='/api/preview')return Response.json({draft,job,photos:[],ratios:[],result:card,creation:{id,state:'funded'}})
   if(path==='/api/finish-creation'){
    assert.equal(body.id,id)
    assert.equal(body.draft,draft)
    return Response.json({id})
   }
  }
 })
 assert.equal(state.redirect,'#create/cloud/'+draft+'/'+job)
 await navigate(state.redirect)
 assert.match(host.innerHTML,/Paid. No further charge/)
 await click('deliver')
 assert.deepEqual(state.requests,['/api/creation','/api/previews','/api/preview','/api/finish-creation'])
 assert.equal(location.hash,'#order/'+id)
})

test('prepay on another device cannot accidentally pay for an unavailable interview',async t=>{
 const id=crypto.randomUUID(),draft=crypto.randomUUID()
 const {state,host}=await workshop(t,{turns:['Who?','Other']},undefined,prepaidShopper(false),{
  hash:'#purchase/'+id,respond:()=>Response.json({id,draft,state:'pending',url:stripeURL})
 })
 assert.match(host.innerHTML,/original draft/)
 assert.doesNotMatch(host.innerHTML,/checkout.stripe.com/)
 assert.deepEqual(state.requests,['/api/creation'])
})

test('prepay blocks checkout when the interview cannot be saved',async t=>{
 const {state,approve}=await reviewCreation(t)
 state.rejectWrites=true
 await approve()
 assert.deepEqual(state.requests,[])
 assert.equal(state.redirect,undefined)
})
test('prepay never sends a stale free quote on to paid checkout without fresh consent',async t=>{
 const {store,state,approve,host,saved,click}=await reviewCreation(t,true)
 state.respond=()=>{store.firstFree=false;return Response.json({error:'Already used'},{status:409})}
 await approve()
 assert.equal(saved().creation,undefined)
 assert.match(host.innerHTML,/data-act="approvePlan" disabled>Continue to Stripe · CHF 1\.99/)
 await click('approvePlan')
 assert.deepEqual(state.requests,['/api/begin-creation'])
 assert.equal(state.redirect,undefined)
})
test('prepay rejects checkout redirects to lookalike domains',async t=>{
 const {state,approve}=await reviewCreation(t)
 state.respond=body=>Response.json({...creationTicket(body),url:'https://checkout.stripe.com.example.org/'})
 await approve()
 assert.deepEqual(state.requests,['/api/begin-creation'])
 assert.equal(state.redirect,undefined)
})
test('prepay review ignores speech, preserves the consent checkbox and never starts checkout on its own',async t=>{
 const {host,click,state,saved,select}=await workshop(t,{channel:'talk'},undefined,prepaidShopper(false),{hash:'#create/chat'})
 const {emit,sessions,permissions}=installVoice(t,state)
 await click('begin')
 emit('conversation.item.input_audio_transcription.completed',{transcript:'For Mia.'})
 const done=readPlan(sessions[0])
 const plan=select('#voicePlan').innerHTML
 assert.match(plan,/id="creationTerms" type="checkbox">/)
 assert.match(plan,/data-act="approvePlan" disabled>Continue to Stripe/)
 assert.doesNotMatch(plan,/say yes/i)
 assert.equal(state.stopped,1)
 const terms=Object.assign(select('#creationTerms'),{id:'creationTerms',checked:true})
 host.change({target:terms})
 assert.equal(select('[data-act=approvePlan]').disabled,false)
 say(emit,'Yes, exactly.')
 done()
 say(emit,'Go ahead.','late')
 await settle()
 assert.deepEqual(saved().plan,proposedPlan)
 assert.equal(select('#voicePlan').innerHTML,plan)
 assert.equal(select('#creationTerms'),terms)
 assert.equal(select('#creationTerms').checked,true)
 assert.equal(saved().turns.length,2)
 assert.equal(saved().turns.at(-1),'For Mia.')
 assert.equal(permissions(),1)
 assert.equal(sessions[0].sent.filter(e=>e.type==='response.create'&&e.response.metadata?.review).length,1)
 assert.deepEqual(state.requests,['/api/realtime'])
})

test('only an accepted generation lets a sender leave, and the gallery entry opens the same editable card',async t=>{
 const stage=Promise.withResolvers(),poll=Promise.withResolvers()
 const {host,click,navigate,records,id,saved,state}=await photoWorkshop(t,{turns:['Who?','Mia'],secret:'tiny joke',gift:'ferry ride'},libraryShopper(),{hash:'#create/chat'})
 let start
 state.respond=(body,path)=>{
  if(path==='/api/studio'){start=body;return stage.promise}
  if(body.ack)return Response.json({ack:true})
  if(path==='/api/studio-job')return poll.promise
  throw Error('Unexpected request')
 }
 await click('begin')
 await click('reviewAndCreate')
 assert.match(host.innerHTML,/keep this tab open/)
 assert.doesNotMatch(host.innerHTML,/You can close/)
 assert.deepEqual(start.accountSave,{photos:[original],secret:'tiny joke',gift:'ferry ride'})
 assert.deepEqual(start.previews,[small])
 assert.equal(saved().pendingJob.uploading,true)
 stage.resolve(Response.json({pending:true,accountSaved:true},{status:202}))
 await settle()
 assert.equal(saved().pendingJob.accepted,true)
 assert.match(host.innerHTML,/You can close.*My cards/)
 assert.equal(records.get('summary:'+id).cloudJob,start.job)
 await navigate('#story')
 poll.resolve(Response.json({...card,accountSaved:true}))
 await settle()
 assert.equal(saved().cloudJob,start.job)
 assert.equal(saved().step,'preview')
 assert.equal(saved().pages[1].egg,'tiny joke')
 await navigate('#create/cloud/'+id+'/'+start.job)
 assert.equal(location.hash,'#create/preview')
 assert.equal(records.get('studio'),id)
 assert.deepEqual(saved().turns,['Who?','Mia'])
 assert.deepEqual(state.requests,['/api/studio','/api/studio-job','/api/studio-job'])
})
test('a sender can decline preview storage and a legacy edit does not silently upload resized photos',async t=>{
 for(const edit of [false,true])await t.test(edit?'legacy edit':'new generation',async sub=>{
  const {host,click,type,saved,state}=await photoWorkshop(sub,{turns:['Who?','Mia'],...(edit?{...card,step:'preview'}:{})},libraryShopper())
  let start
  state.respond=(body,path)=>{
   if(path==='/api/studio'){start=body;return Response.json({pending:true},{status:202})}
   return Response.json(body.ack?{ack:true}:card)
  }
  if(edit){
   assert.doesNotMatch(host.innerHTML,/id="keepPreview" checked/)
   type('change','Adjust the font')
   await click('send')
  }else{
   await click('begin')
   await click('finish')
   assert.match(host.innerHTML,/id="keepPreview" checked/)
   host.change({target:{id:'keepPreview',checked:false}})
   await click('approvePlan')
  }
  assert.ok(start.job)
  assert.equal(start.accountSave,undefined)
  assert.equal(saved().cloudJob,undefined)
  assert.equal(saved().step,'preview')
 })
})
test('cross-device pickup restores the generated preview without spending another call or starting checkout',async t=>{
 const draft=crypto.randomUUID(),job=crypto.randomUUID()
 const {navigate,host,state,records,id,click,select}=await photoWorkshop(t,{turns:['Who?','Somebody else']},libraryShopper(),{hash:'#story'})
 let checkout
 state.respond=(body,path,options)=>{
  if(path==='/api/checkout'){checkout=body;return Response.json({id:body.id})}
  assert.deepEqual(body,{draft,job})
  assert.equal(options.headers['X-Dearly-Account'],'google:fixture')
  return Response.json({draft,job,photos:[original],ratios:[1.5],secret:'Under the stamp',gift:'Dinner',
   result:{...card,remaining:2,frames:[{x:25,y:25,width:50,height:50}]}})
 }
 await navigate('#create/cloud/'+draft+'/'+job)
 assert.equal(location.hash,'#create/preview')
 assert.match(host.innerHTML,/2 changes/)
 assert.deepEqual(state.requests,['/api/preview'])
 const copy=records.get('card:'+records.get('studio'))
 assert.equal(copy.writerDraft,draft)
 assert.equal(copy.cloudJob,job)
 assert.deepEqual(copy.crops,[crop])
 assert.deepEqual(copy.turns,[])
 assert.equal(copy.pages[1].egg,'Under the stamp')
 assert.equal(copy.pages.at(-1).surprise,'Dinner')
 assert.equal(records.get('card:'+id).turns[1],'Somebody else')
 await click('checkout')
 assert.equal(checkout,undefined)
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.deepEqual(checkout.preview,{draft,job})
 assert.deepEqual(checkout.card.photos,[])
 assert.equal(checkout.card.turns,undefined)
})
test('a private preview remains readable when browser storage is blocked',async t=>{
 const draft=crypto.randomUUID(),job=crypto.randomUUID()
 const {host,state}=await workshop(t,{},undefined,libraryShopper(),{
  hash:'#create/cloud/'+draft+'/'+job,
  open:req=>req.onblocked(),
  respond:()=>Response.json({draft,job,result:card,photos:[],ratios:[]})
 })
 assert.match(host.innerHTML,/One last/)
 assert.match(host.innerHTML,/couldn’t save your draft/)
 assert.deepEqual(state.requests,['/api/preview'])
})
test('a device-only draft resumes by ID, preserving the previous active draft',async t=>{
 const second={...card,id:crypto.randomUUID(),studio:true,photos:[],step:'preview'}
 const {navigate,records,id,host,state}=await workshop(t,{turns:['Who?','Jo']},second,libraryShopper(),{hash:'#story'})
 await navigate('#create/saved/'+second.id)
 assert.equal(location.hash,'#create/preview')
 assert.match(host.innerHTML,/One last/)
 assert.equal(records.get('studio'),second.id)
 assert.equal(records.get('card:'+id).turns[1],'Jo')
 assert.deepEqual(state.requests,[])
})
test('an expired preview gives a way back to My cards and preserves the active draft',async t=>{
 const {navigate,records,id,host,state}=await workshop(t,{turns:['Who?','Jo']},undefined,libraryShopper(),{hash:'#story'})
 state.respond=()=>Response.json({error:'missing'},{status:404})
 await navigate('#create/cloud/'+crypto.randomUUID()+'/'+crypto.randomUUID())
 assert.match(host.innerHTML,/Card unavailable.*href="#account"/)
 assert.equal(records.get('studio'),id)
 assert.deepEqual(state.requests,['/api/preview'])
})
test('a private checkout opens only the test session after agreeing to upload the finished card',async t=>{
 let configURL,posted
 const {host,select,click,state}=await workshop(t,card,undefined,{},{
  search:'?stripe=test&lang=en',
  config(path){
   configURL=path
   return Response.json({public:true,ai:true,account:{scope:'google:tester'},service:'test',privateSandbox:true,price:199,firstFree:false})
  },
  respond(body){posted=body;return Response.json({url:'https://checkout.stripe.com/c/pay/test'})}
 })
 assert.equal(configURL,'/api/config?stripe=test')
 assert.match(host.innerHTML,/Only my signed-in test account/)
 assert.match(host.innerHTML,/Test Stripe checkout/)
 assert.doesNotMatch(host.innerHTML,/Pay CHF|Anyone with the link|Get my free card/)
 await click('checkout')
 assert.equal(posted,undefined)
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.equal(posted.expected,'test')
 assert.equal(posted.expectedAmount,199)
 assert.equal(posted.acceptTerms,true)
 assert.equal(posted.firstFree,false)
 assert.equal(state.redirect,'https://checkout.stripe.com/c/pay/test')
 assert.deepEqual(state.requests,['/api/checkout'])
})

test('a free delivery needs approval, never opens Stripe and can be reopened from its draft',async t=>{
 const {host,select,click,state,saved,navigate}=await workshop(t,card,undefined,newShopper())
 assert.match(host.innerHTML,/Get my free card/)
 assert.doesNotMatch(host.innerHTML,/Pay CHF|reaction:|imgflip/)
 await click('checkout')
 assert.deepEqual(state.requests,[])
 let payload
 state.respond=body=>{payload=body;return Response.json({id:body.id})}
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.equal(payload.firstFree,true)
 assert.equal(payload.acceptTerms,true)
 assert.equal(saved().freeDelivery,payload.id)
 assert.equal(location.hash,'#order/'+payload.id)
 await navigate('#create/preview')
 assert.match(host.innerHTML,/View my free card/)
 assert.deepEqual(state.requests,['/api/checkout'])
})

test('changing the stamp after free delivery links the original and requires new checkout consent',async t=>{
 const freeDelivery=crypto.randomUUID()
 const {host,select,click,state,saved,navigate,type}=await workshop(t,{...card,order:freeDelivery,freeDelivery},undefined,{...newShopper(),firstFree:false})
 assert.match(host.innerHTML,/View my free card/)
 const button=select('[data-act=openFree]')
 type('secret','For your eyes only')
 assert.ok(button.outerHTML.includes('href="#order/'+freeDelivery+'"'))
 assert.match(button.outerHTML,/data-act="checkout" disabled>Pay CHF 1\.99 with Stripe/)
 assert.doesNotMatch(button.outerHTML,/data-act="openFree"/)
 t.mock.timers.tick(250);await settle()
 assert.equal(saved().order,'')
 assert.equal(saved().freeDelivery,freeDelivery)
 assert.equal(saved().pages[1].egg,'For your eyes only')
 await navigate('#create/preview')
 assert.ok(host.innerHTML.includes(button.outerHTML))
 await click('checkout')
 assert.deepEqual(state.requests,[])
})

test('a stale free offer needs fresh consent and never retries as a paid checkout',async t=>{
 const store=newShopper()
 const {host,select,click,state,saved}=await workshop(t,card,undefined,store)
 state.respond=()=>{store.firstFree=false;return Response.json({error:'Already used'},{status:409})}
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.equal(location.hash,'#create/preview')
 assert.equal(saved().order,'')
 assert.deepEqual(state.requests,['/api/checkout'])
 assert.match(host.innerHTML,/data-act="checkout" disabled>Pay CHF 1\.99 with Stripe/)
 assert.match(select('#mkStatus').innerHTML,/haven’t been charged/)
})

test('the stamp loads memes only on demand and a failed gallery still allows uploads and retries',async t=>{
 const loads=[]
 install(t,'Image',class{set src(url){loads.push(url);this.onerror()}})
 const {host,select,click}=await workshop(t)
 const toggle=open=>host.toggle({target:{id:'stampExtras',isConnected:true,open}})
 await toggle(false)
 assert.deepEqual(loads,[])
 await toggle(true)
 assert.deepEqual(loads,memes.map(([file])=>'/reactions/'+file))
 let picked=false
 select('#stampFile').click=()=>{picked=true}
 await click('stampPick')
 assert.equal(picked,true)
 await toggle(false);await toggle(true)
 assert.equal(loads.length,2*memes.length)
})

test('switching memes embeds a full still, preserves the caption and never changes the album',async t=>{
 const {host,doc,state,click,type,saved,navigate}=await workshop(t,{photos:[original],ratios:[1.5]})
 const loads=[]
 install(t,'Image',class{naturalWidth=1200;naturalHeight=800;set src(url){loads.push(url);this.onload()}})
 const crops=[],make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(_image,...rect){crops.push(rect)}}),
  toDataURL:()=>stampPhoto
 }
 await host.toggle({target:{id:'stampExtras',isConnected:true,open:true}})
 await click('reaction:4acd7j.png')
 assert.equal(saved().stampReaction,'4acd7j.png')
 assert.equal(saved().stampPhoto,stampPhoto)
 type('secret','Caught you!')
 await click('reaction:1h7in3.jpg')
 assert.deepEqual(crops,[[0,0,720,480],[0,0,720,480]])
 assert.equal(loads.length,memes.length)
 assert.equal(saved().stampReaction,'1h7in3.jpg')
 assert.equal(saved().secret,'Caught you!')
 assert.deepEqual(saved().photos,[original])
 await navigate('#create/chat')
 assert.ok(host.innerHTML.includes('data-act="reaction:1h7in3.jpg" aria-pressed="true"'))
 await click('stampRemove')
 assert.equal(saved().stampReaction,undefined)
 assert.equal(saved().stampPhoto,undefined)
 assert.equal(saved().secret,'Caught you!')
 assert.deepEqual(saved().ratios,[1.5])
 assert.deepEqual(state.requests,[])
})

test('a stamp image alone keeps a draft and never enters the album or the interview',async t=>{
 const {host,doc,state,saved,click,type}=await workshop(t)
 let closed=false
 install(t,'createImageBitmap',async()=>({width:2000,height:1000,close(){closed=true}}))
 const make=doc.createElement
 doc.createElement=tag=>tag!=='canvas'?make(tag):{
  getContext:()=>({fillRect(){},drawImage(){}}),
  toDataURL(type){
   assert.equal(type,'image/jpeg')
   assert.equal(this.width,720)
   assert.equal(this.height,360)
   return stampPhoto
  }
 }
 host.change({target:{id:'stampFile',files:[{type:'image/png'}]}})
 await settle()
 assert.equal(closed,true)
 assert.equal(saved().stampPhoto,stampPhoto)
 assert.deepEqual(saved().photos,[])
 assert.deepEqual(saved().ratios,[])
 type('secret','Only on the stamp')
 const requests=[]
 state.respond=payload=>{requests.push(payload);return Response.json(card)}
 await click('begin');type('prompt','For Mia');await click('reviewAndCreate')
 assert.equal(requests.length,1)
 assert.deepEqual(requests[0].ratios,[])
 assert.ok(!JSON.stringify(requests).includes(stampPhoto))
 assert.ok(!JSON.stringify(requests).includes('Only on the stamp'))
 assert.equal(saved().stampPhoto,stampPhoto)
 assert.equal(saved().pages[1].egg,'Only on the stamp')
})

test('card edits preserve the stamp privately and removing it does not use a change',async t=>{
 const initial={...card,stampPhoto,secret:'Surprise!',pages:[card.pages[0],{...card.pages[1],egg:'Surprise!'}]}
 const {state,click,type,saved,navigate}=await photoWorkshop(t,initial)
 let edit
 state.respond=payload=>{edit=payload;return Response.json({...card,remaining:2})}
 type('change','Make the photo bigger');await click('send')
 assert.deepEqual(edit.previews,[small])
 assert.ok(!JSON.stringify(edit).includes(stampPhoto))
 assert.ok(!JSON.stringify(edit).includes('Surprise!'))
 assert.equal(saved().stampPhoto,stampPhoto)
 assert.equal(saved().pages[1].egg,'Surprise!')
 await navigate('#create/preview')
 await click('stampRemove')
 assert.equal(saved().stampPhoto,undefined)
 assert.equal(saved().pages[1].egg,'Surprise!')
 assert.equal(saved().remaining,2)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('a saved motion arrives in the revision brief after reload and is replaced by the edited cue',async t=>{
 const choreography={arrival:'drift',page:2,action:'trace',path:'M0 94 L160 15',mark:'',ink:'pine',durationMs:1470}
 const initial={...card,step:'preview',turns:['Who?','Mia'],choreography}
 const {state,click,type,saved}=await workshop(t,initial)
 let submitted
 const adjusted={...choreography,arrival:'drop',durationMs:810}
 state.respond=payload=>{
  submitted=payload.current
  return Response.json({...card,choreography:adjusted,remaining:2})
 }
 type('change','Make the arrival and the pen stroke quicker')
 await click('send')
 assert.deepEqual(submitted.choreography,choreography)
 assert.deepEqual(saved().choreography,adjusted)
})

test('reloading, revising and approving a scene preserves only the latest printable details',async t=>{
 const scene={paper:'#fcf1d9',ink:'#18233c',accent:'#982225',titleBox:{x:12,y:14,w:180,h:48},
  face:'italic',align:'left',photoBox:{x:10,y:68,w:270,h:122},edge:'plain',
  layers:[{plane:'front',d:'M 4 5 L 16 22',fill:'none',stroke:'#18233c',width:1}],
  labels:[],travel:'',behavior:'still',tab:'Pull here',aside:'Just us.'}
 const initial={...card,step:'preview',turns:['Who?','Mia'],scene:{...scene,draft:'private'}}
 const {state,click,type,saved,select}=await workshop(t,initial,undefined,newShopper())
 let submitted,approved
 const adjusted={...scene,face:'block',align:'right'}
 state.respond=payload=>{
  if(payload.current){
   submitted=payload.current
   return Response.json({...card,scene:{...adjusted,interview:'private'},remaining:2})
  }
  approved=payload.card
  return Response.json({id:payload.id})
 }
 type('change','Set the title in bold on the right.')
 await click('send')
 assert.deepEqual(submitted.scene,scene)
 assert.deepEqual(saved().scene,adjusted)
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.deepEqual(approved.scene,adjusted)
 assert.deepEqual(state.requests,['/api/studio','/api/checkout'])
})

test('a resumed HTML creation saves the document before acknowledging the job',async t=>{
 await reloadDuringJob(t,false,async({calls,reply,saved})=>{
  const direct={html:'<details><summary>Open</summary><img src="photo:1" alt="The cove">See you soon!</details>',css:'details{background:#e8fafa}'}
  reply.resolve(Response.json({...card,direct:{...direct,transcript:'private'}},{headers:{'X-Dearly-Job':'complete'}}))
  await settle()
  assert.ok(calls.at(-1).body.ack)
  assert.deepEqual(calls.at(-1).stored.direct,direct)
  assert.deepEqual(saved().direct,direct)
 })
})

test('a freehand draft survives restore, revision and approval without sending the private stamp to the writer',async t=>{
 const direct={html:'<details><summary>Open</summary>See you soon!</details>',css:'details{color:navy}'}
 const initial={...card,direct:{...direct,notes:'private'},step:'preview',turns:['Who?','Mia'],
  pages:[card.pages[0],{...card.pages[1],egg:'Private note',surprise:'Private gift'}]}
 const {state,click,type,saved,select}=await workshop(t,initial,undefined,newShopper())
 const adjusted={...direct,css:'details{color:green}'}
 let submitted,approved
 state.respond=payload=>{
  if(payload.current){
   submitted=payload
   return Response.json({...card,direct:{...adjusted,interview:'private'},remaining:2})
  }
  approved=payload.card
  return Response.json({id:payload.id})
 }
 type('change','Use green ink.')
 await click('send')
 assert.equal(submitted.format,'html-v1')
 assert.deepEqual(submitted.current.direct,direct)
 assert.doesNotMatch(JSON.stringify(submitted),/private/i)
 assert.deepEqual(saved().direct,adjusted)
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.deepEqual(approved.direct,adjusted)
 assert.equal(approved.pages[1].egg,'Private note')
 assert.equal(approved.pages[1].surprise,'Private gift')
})

test('a stale HTML reader drops an incompatible document and keeps the readable card after reload',async t=>{
 await reloadDuringJob(t,false,async({calls,reply,saved})=>{
  reply.resolve(Response.json({...card,direct:{html:'',css:''}},{headers:{'X-Dearly-Job':'complete'}}))
  await settle()
  assert.ok(calls.at(-1).body.ack)
  assert.equal(saved().direct,undefined)
  assert.equal(saved().pendingJob,undefined)
  assert.deepEqual(saved().pages,card.pages)
 })
})

test('a stale paid quote requires reviewing the new total even when the previous tab had consent',async t=>{
 const shop={...newShopper(),firstFree:false,price:1000}
 const {host,select,click,state,saved}=await workshop(t,card,undefined,shop)
 let sent
 state.respond=payload=>{sent=payload;shop.price=199;return Response.json({error:'Price changed'},{status:409})}
 select('#acceptTerms').checked=true
 await click('checkout')
 assert.equal(sent.expectedAmount,1000)
 assert.deepEqual(state.requests,['/api/checkout'])
 assert.equal(saved().order,'')
 assert.match(host.innerHTML,/data-act="checkout" disabled>Pay CHF 1\.99 with Stripe/)
 assert.match(select('#mkStatus').innerHTML,/review the price/)
 assert.equal(state.redirect,undefined)
})
test('recovering a paid order on another device does not require the draft database',async t=>{
 const id=crypto.randomUUID(),token=crypto.randomUUID()
 let opens=0
 const {host,state,click,navigate}=await workshop(t,card,undefined,newShopper(),{
  hash:'#order/'+id,open(req){opens++;req.onsuccess()},
  respond(body,path){
   if(path==='/api/order')return Response.json({state:'paid',amount:1000,service:'live',expires:Date.now()+86400000,token})
   return Response.json({...card,stationery:'postcard-v1',photos:[]})
  }
 })
 assert.equal(opens,0)
 assert.deepEqual(state.requests,['/api/order','/api/open'])
 assert.match(host.innerHTML,/Payment of CHF 10\.00 received/)
 assert.match(host.innerHTML,/Download interactive card/)
 await click('another')
 await navigate('#create/new')
 assert.equal(opens,1)
})
for(const kind of ['card','order'])test('expired '+kind+' links do not lead to an endless retry',async t=>{
 const {host}=await workshop(t,card,undefined,newShopper(),{hash:'#'+kind+'/'+crypto.randomUUID(),
  respond:()=>Response.json({error:'Unavailable'},{status:404})})
 assert.doesNotMatch(host.innerHTML,/data-act="refresh"/)
 assert.match(host.innerHTML,kind==='card'?/Ask the sender/:/before paying again/)
})

test('a pending order explains the earlier price without redirecting or endless polling',async t=>{
 const {host,state}=await workshop(t,card,undefined,{...newShopper(),firstFree:false},{
  hash:'#order/'+crypto.randomUUID(),respond:()=>Response.json({state:'pending',amount:1000,service:'live'})})
 assert.match(host.innerHTML,/earlier price/)
 assert.doesNotMatch(host.innerHTML,/Resume checkout/)
 t.mock.timers.tick(10000);await settle()
 assert.deepEqual(state.requests,['/api/order'])
})

test('old Google beta links can still be managed without creating free links after launch',async t=>{
 const shared={id:crypto.randomUUID(),key:'X'.repeat(43),expires:Date.now()+86400000}
 const {host}=await workshop(t,{...card,shared},undefined,{...newShopper(),firstFree:false})
 assert.match(host.innerHTML,/data-act="share:disable"/)
 assert.doesNotMatch(host.innerHTML,/data-act="share:create"/)
 assert.match(host.innerHTML,/Pay CHF 1\.99/)
})

test('reconnecting from an offline layout reviews the whole interview before requesting a card',async t=>{
 const store={ai:false}
 const initial={step:'chat',turns:['Who?','Mia'],question:'Where?',prompt:'On the ferry'}
 const {host,click,navigate,state,saved}=await workshop(t,initial,undefined,store,{hash:'#create/chat'})
 const writes=[]
 state.respond=payload=>{
  if(payload.previewOnly)return Response.json({...card,layoutOnly:true})
  writes.push(payload)
  return Response.json(card)
 }
 await click('layout');await navigate(location.hash)
 store.ai=true
 await click('reconnect');await click('reviewLayout')
 assert.equal(location.hash,'#create/chat')
 assert.deepEqual(saved().pages,[])
 assert.equal(saved().layoutOnly,false)
 assert.equal(saved().prompt,initial.prompt)
 assert.deepEqual(state.reviews[0].messages,[...initial.turns,initial.question,initial.prompt])
 assert.match(host.innerHTML,/Does this <em>feel right/)
 assert.deepEqual(writes,[])
 await click('approvePlan')
 assert.equal(writes.length,1)
 assert.deepEqual(writes[0].confirmedPlan,proposedPlan)
 assert.deepEqual(writes[0].messages,state.reviews[0].messages)
 assert.equal(writes[0].current,undefined)
})

test('returning from a layout preserves an existing plan without another interview request',async t=>{
 const initial={...card,step:'preview',layoutOnly:true,turns:['Who?','Mia'],plan:proposedPlan}
 const {host,click,state,saved}=await workshop(t,initial,undefined,{}, {hash:'#create/preview'})
 await click('reviewLayout')
 assert.equal(saved().step,'chat')
 assert.deepEqual(saved().plan,proposedPlan)
 assert.match(host.innerHTML,/blue ferry ticket/)
 assert.equal(state.reviews,undefined)
 assert.deepEqual(state.requests,[])
})

test('an expired legacy layout job requires review before submitting a replacement',async t=>{
 const pendingJob={id:crypto.randomUUID(),edit:false,compose:true,question:''}
 const initial={...card,step:'preview',layoutOnly:true,turns:['Who?','Mia'],pendingJob}
 const {id,click,select,state,saved}=await workshop(t,initial,undefined,{resumable:true},{
  hash:'#create/preview',respond:()=>Response.json({code:'job_expired'},{status:410})
 })
 assert.match(select('#mkStatus').innerHTML,/data-act="reviewLayout"/)
 assert.notEqual(saved().writerDraft,id)
 await click('reviewLayout')
 assert.deepEqual(state.requests,['/api/studio-job'])
 assert.equal(state.reviews[0].draft,saved().writerDraft)
 assert.deepEqual(saved().plan,proposedPlan)
})

test('editing a proposed design survives navigation and only the approved plan starts generation',async t=>{
 const {host,click,type,state,select,saved,navigate}=await workshop(t)
 let written
 state.respond=payload=>{written=payload;return Response.json(card)}
 await click('begin');type('prompt','Mia and the ferry');await click('finish')
 assert.equal(state.reviews.length,1)
 assert.equal(state.reviews[0].messages.at(-1),'Mia and the ferry')
 assert.equal(written,undefined)
 await click('editPlan')
 const change=value=>host.input({target:{dataset:{plan:'design'},value}})
 change('   ')
 assert.equal(select('[data-act=approvePlan]').disabled,true)
 await click('approvePlan')
 assert.equal(written,undefined)
 change('Use a gold ticket with a red boat.')
 assert.equal(select('[data-act=approvePlan]').disabled,false)
 t.mock.timers.tick(300);await settle()
 const corrected={...proposedPlan,design:'Use a gold ticket with a red boat.'}
 assert.deepEqual(saved().plan,corrected)
 await navigate('#story');await navigate('#create/chat')
 assert.match(host.innerHTML,/gold ticket/)
 assert.deepEqual(state.requests,[])
 await click('approvePlan')
 assert.deepEqual(written.confirmedPlan,corrected)
 assert.deepEqual(written.messages,state.reviews[0].messages)
 assert.equal(saved().editingPlan,undefined)
 assert.deepEqual(state.requests,['/api/studio'])
})

test('an incomplete plan cannot start generation and keeps the last answer',async t=>{
 const {host,click,type,state,saved}=await workshop(t)
 await click('begin');type('prompt','Mia and the ferry')
 state.reviewReply=()=>Response.json({readyToWrite:true,plan:{story:'Only half a plan.'}})
 await click('finish')
 assert.equal(saved().prompt,'Mia and the ferry')
 assert.equal(saved().plan,undefined)
 assert.doesNotMatch(host.innerHTML,/data-act="approvePlan"/)
 assert.deepEqual(state.requests,[])
})

test('the chat limit still allows a local review and explicit handoff with the last reply',async t=>{
 const {host,click,type,state,saved}=await workshop(t)
 await click('begin');type('prompt','Thank Mia for the ferry & the tea.')
 state.reviewReply=()=>Response.json({error:'Chat limit',code:'local_limit',chatLimit:true},{status:429})
 await click('finish')
 assert.match(host.innerHTML,/Chat limit reached/)
 assert.match(host.innerHTML,/ferry &amp; the tea/)
 assert.deepEqual(state.requests,[])
 let body
 state.respond=payload=>{body=payload;return Response.json(card)}
 await click('approvePlan')
 assert.equal(state.reviews.length,1)
 assert.equal(body.finish,true)
 assert.equal(body.messages.at(-1),'Thank Mia for the ferry & the tea.')
 assert.equal(saved().localReview,undefined)
})

test('the first caption waits for audio, then review stays visible through noise and can be edited directly',async t=>{
 const {host,click,state,select,saved}=await workshop(t,{channel:'talk'})
 const {emit,sessions}=installVoice(t,state)
 await click('begin')
 assert.doesNotMatch(host.innerHTML,/Who’s the card for/)
 emit('response.created',{response:{id:'greeting'}})
 emit('response.output_audio_transcript.done',{response_id:'greeting',transcript:'Who is it for?'})
 assert.equal(select('.voiceRoom h1').textContent,'')
 emit('output_audio_buffer.started',{response_id:'greeting'})
 assert.equal(select('.voiceRoom h1').textContent,'Who is it for?')
 emit('response.done',{response:{id:'greeting',status:'completed',output:[]}})
 emit('output_audio_buffer.stopped',{response_id:'greeting'})
 emit('conversation.item.input_audio_transcription.completed',{transcript:'For Mia.'})
 const done=readPlan(sessions[0])
 assert.match(select('#voicePlan').innerHTML,/blue ferry ticket/)
 assert.equal(select('.aura').disabled,true)
 assert.equal(select('.voiceDialogue').hidden,true)
 say(emit,'Change the name to Ana.')
 assert.match(select('#voicePlan').innerHTML,/blue ferry ticket/)
 assert.equal(select('.voiceDialogue').hidden,true)
 done()
 t.mock.timers.tick(500);await settle()
 assert.match(select('#voicePlan').innerHTML,/blue ferry ticket/)
 assert.doesNotMatch(JSON.stringify(saved()),/Change the name/)
 assert.deepEqual(saved().turns,['Who is it for?','For Mia.'])
 assert.deepEqual(state.requests,['/api/realtime'])
 let written
 state.respond=payload=>{written=payload;return Response.json(card)}
 await click('editPlan')
 host.input({target:{dataset:{plan:'story'},value:'Wish Ana a happy birthday on the lake.'}})
 await click('approvePlan')
 assert.match(written.confirmedPlan.story,/Ana/)
 assert.doesNotMatch(JSON.stringify(written),/Change the name/)
 assert.equal(saved().planNote,undefined)
})

for(const during of [true,false])test('only the change button reopens voice '+(during?'during':'after')+' plan playback with the same context',async t=>{
 const {host,click,state,select,saved}=await workshop(t,{channel:'talk',photos:[original],ratios:[1.5]})
 const {emit,sessions,permissions}=installVoice(t,state)
 await click('begin')
 const style=host.innerHTML.match(/data-act="template:([^"]+)"/)[1]
 await click('template:'+style)
 const selected=saved().template
 assert.ok(selected?.design)
 say(emit,'For Mia, on the ferry.','first')
 const done=readPlan(sessions[0])
 if(!during)done()
 await settle()
 const turns=saved().turns
 assert.equal(turns.at(-1),'For Mia, on the ferry.')
 assert.equal(permissions(),1)
 assert.equal(state.stopped,1)
 assert.match(select('#voicePlan').innerHTML,/data-act="revisePlan"/)
 await click('revisePlan')
 assert.equal(permissions(),2)
 assert.match(host.innerHTML,/class="voiceRoom"/)
 const context=sessionContext(sessions[1])
 assert.deepEqual(context.priorQuestionsAndAnswers,turns)
 assert.deepEqual(context.revisionPlan,proposedPlan)
 assert.deepEqual(context.styleHint,selected)
 assert.equal(context.photoCount,1)
 assert.equal(context.remainingQuestions,1)
 // Buffered events from the first connection cannot stop the reopened one.
 if(during)done()
 say(sessions[0].emit,'Wrong person.','old-session')
 say(emit,'Use the red ferry ticket instead.','revision')
 const changed={...proposedPlan,design:'Open with the red ferry ticket.'}
 readPlan(sessions[1],changed)()
 await settle()
 assert.equal(state.stopped,2)
 assert.deepEqual(saved().turns.slice(0,turns.length),turns)
 assert.equal(saved().turns.at(-1),'Use the red ferry ticket instead.')
 assert.deepEqual(saved().plan,changed)
 assert.match(select('#voicePlan').innerHTML,/red ferry ticket/)
 assert.doesNotMatch(JSON.stringify(saved()),/Wrong person/)
 assert.deepEqual(state.requests,['/api/realtime','/api/realtime'])
})

test('reloading a voice proposal does not replay it, but a change can resume the saved conversation',async t=>{
 let snapshot,id
 await t.test('save the proposal during playback',async tab=>{
  const first=await workshop(tab,{channel:'talk'})
  const {emit,sessions}=installVoice(tab,first.state)
  await first.click('begin')
  say(emit,'For Mia.')
  readPlan(sessions[0])
  await settle()
  assert.deepEqual(first.saved().plan,proposedPlan)
  snapshot=structuredClone(first.records);id=first.id
 })
 if(!snapshot)return
 await t.test('resume only on an explicit click',async tab=>{
  const {host,click,state,saved}=await workshop(tab,{id},undefined,{}, {hash:'#create/chat',records:snapshot})
  const {sessions,permissions}=installVoice(tab,state)
  assert.match(host.innerHTML,/blue ferry ticket/)
  assert.deepEqual(state.requests,[])
  const turns=saved().turns
  await click('revisePlan')
  assert.equal(permissions(),1)
  assert.deepEqual(sessionContext(sessions[0]).priorQuestionsAndAnswers,turns)
  assert.deepEqual(sessionContext(sessions[0]).revisionPlan,proposedPlan)
 })
})

test('a change after the last voice session continues in text with the original context',async t=>{
 const usage={cards:{remaining:2,limit:4},voice:{remaining:1,limit:5},resetAt:Date.now()+60000}
 const {host,click,state,saved,type}=await workshop(t,{channel:'talk'},undefined,{usage})
 state.afterVoice={...usage,voice:{remaining:0,limit:5}}
 const {emit,sessions,permissions}=installVoice(t,state)
 await click('begin')
 say(emit,'For Mia.')
 readPlan(sessions[0])()
 await settle()
 const turns=saved().turns
 await click('revisePlan')
 assert.equal(permissions(),1)
 assert.deepEqual(state.requests,['/api/realtime'])
 assert.match(host.innerHTML,/class="messageLine"/)
 assert.match(host.innerHTML,/For Mia\./)
 let revision
 const changed={...proposedPlan,design:'Use a red ferry ticket.'}
 state.respond=payload=>{revision=payload;return Response.json({readyToWrite:true,plan:changed})}
 type('prompt','Make the ticket red.')
 await click('send')
 assert.deepEqual(revision.messages.slice(0,turns.length),turns)
 assert.equal(revision.messages.at(-1),'Make the ticket red.')
 assert.deepEqual(revision.revisionPlan,proposedPlan)
 assert.equal(revision.confirmedPlan,undefined)
 assert.deepEqual(saved().plan,changed)
 assert.equal(saved().revisionPlan,undefined)
 assert.deepEqual(state.requests,['/api/realtime','/api/studio'])
})

// Resume directly from a saved job, before the tab has seen a single poll.
async function savedPickup(t,respond,{edit=false,age=0}={}){
 const job=crypto.randomUUID(),draft=crypto.randomUUID(),calls=[]
 const initial={...(edit?{...card,step:'preview',change:'Use blue ink'}:{step:'chat',plan:proposedPlan}),
  id:draft,turns:['Who?','Mia'],pendingJob:{id:job,edit,startedAt:Date.now()-age}}
 const screen=await workshop(t,initial,undefined,{resumable:true},{respond(body,path){
  calls.push({path,body})
  if(body.ack)return Response.json({ack:true})
  return respond(calls.length)
 }})
 return {...screen,calls,job,draft}
}

function assertPickup(calls,draft,job,ack=true){
 const poll={path:'/api/studio-job',body:{draft,job}}
 const expected=[poll,poll]
 if(ack)expected.push({path:poll.path,body:{draft,job,ack:true}})
 assert.deepEqual(calls,expected)
}

test('a truncated 200 after completion headers retries pickup and acknowledges the intact card',async t=>{
 const headers={'X-Dearly-Job':'complete'}
 const {calls,job,draft,saved}=await savedPickup(t,n=>n===1?
  new Response('{"pages":[',{headers}):Response.json(card,{headers}))
 assert.equal(saved().pendingJob.id,job)
 t.mock.timers.tick(1000);await settle()
 assertPickup(calls,draft,job)
 assert.deepEqual(saved().pages,card.pages)
 assert.ok(!saved().pendingJob)
})

test('a fresh edit can briefly look expired if reload raced the upload',async t=>{
 const {calls,job,draft,saved}=await savedPickup(t,n=>n===1?
  Response.json({code:'job_expired'},{status:410}):Response.json({...card,remaining:2}),{edit:true})
 assert.equal(saved().pendingJob.id,job)
 t.mock.timers.tick(2500);await settle()
 assertPickup(calls,draft,job)
 assert.equal(saved().remaining,2)
 assert.equal(saved().change,'')
})

test('an older expired edit fails immediately and a fresh expired edit gets only one recheck',async t=>{
 for(const age of [60000,0])await t.test('age '+age,async tab=>{
  const {calls,saved}=await savedPickup(tab,()=>Response.json({code:'job_expired'},{status:410}),{edit:true,age})
  if(!age){tab.mock.timers.tick(2500);await settle()}
  assert.equal(calls.length,age?1:2)
  assert.ok(!saved().pendingJob)
  assert.equal(saved().change,'Use blue ink')
 })
})

test('a disconnected edit submission checks for the same upload without sending it twice',async t=>{
 const {id,state,saved,type,click}=await workshop(t,card,undefined,{resumable:true})
 const calls=[]
 state.respond=(body,path)=>{
  if(path==='/api/studio')throw new TypeError('Failed to fetch')
  calls.push({path,body})
  if(body.ack)return Response.json({ack:true})
  if(calls.length===1)return Response.json({code:'job_expired'},{status:410})
  return Response.json({...card,remaining:2})
 }
 type('change','Use blue ink');await click('send')
 const job=saved().pendingJob.id
 t.mock.timers.tick(2500);await settle()
 assert.equal(state.requests.filter(path=>path==='/api/studio').length,1)
 assertPickup(calls,id,job)
 assert.equal(saved().remaining,2)
})

for(const outcome of ['pending','disconnected','still pending'])test('a sleeping tab makes one final pickup after waking with '+outcome,async t=>{
 let now=Date.now()
 t.mock.method(Date,'now',()=>now)
 const {calls,draft,job,saved}=await savedPickup(t,n=>{
  if(n===1){
   now+=520000
   if(outcome==='disconnected')throw new TypeError('Failed to fetch')
  }else if(outcome!=='still pending')return Response.json(card)
  return Response.json({pending:true},{status:202})
 })
 assertPickup(calls,draft,job,outcome!=='still pending')
 if(outcome==='still pending')assert.equal(saved().pendingJob.id,job)
 else assert.deepEqual(saved().pages,card.pages)
})

test('a confirmed edit submission reports an expired result without another poll',async t=>{
 const {state,saved,type,click,select}=await workshop(t,card,undefined,{resumable:true})
 state.respond=(_body,path)=>path==='/api/studio'?
  Response.json({pending:true},{status:202}):Response.json({code:'job_expired'},{status:410})
 type('change','Use blue ink');await click('send')
 assert.deepEqual(state.requests,['/api/studio','/api/studio-job'])
 assert.ok(!saved().pendingJob)
 assert.match(select('#mkStatus').innerHTML,/another edit/)
})

test('repeated incomplete 200 responses stop at the retry limit without losing the pickup ID',async t=>{
 const {calls,job,draft,saved}=await savedPickup(t,()=>new Response('{"pages":[',{headers:{'X-Dearly-Job':'complete'}}))
 for(const delay of [1000,2000,4000,10000]){
  t.mock.timers.tick(delay)
  await settle()
 }
 assert.deepEqual(calls,Array(4).fill({path:'/api/studio-job',body:{draft,job}}))
 assert.equal(saved().pendingJob.id,job)
})

test('network recovery picks up the saved job once without sending another generation',async t=>{
 let offline=true
 const {host,calls,draft,job,doc,online,saved}=await savedPickup(t,()=>{
  if(offline)throw new TypeError('Failed to fetch')
  return Response.json(card)
 })
 for(const delay of [1000,2000,4000]){t.mock.timers.tick(delay);await settle()}
 assert.match(host.innerHTML,/Reconnect/)
 assert.equal(saved().pendingJob.id,job)
 offline=false
 doc.hidden=true
 await online()
 assert.equal(calls.length,4)
 doc.hidden=false
 doc.visibilitychange()
 await online()
 await settle()
 assert.equal(calls.length,6)
 assert.deepEqual(calls[4],{path:'/api/studio-job',body:{draft,job}})
 assert.deepEqual(calls[5],{path:'/api/studio-job',body:{draft,job,ack:true}})
 assert.deepEqual(saved().pages,card.pages)
 assert.ok(!saved().pendingJob)
})

test('an online event after leaving the reconnect screen cannot reopen a draft',async t=>{
 const {calls,online,navigate,saved,job}=await savedPickup(t,()=>{throw new TypeError('Failed to fetch')})
 for(const delay of [1000,2000,4000]){t.mock.timers.tick(delay);await settle()}
 await navigate('#story')
 await online()
 assert.equal(calls.length,4)
 assert.equal(saved().pendingJob.id,job)
})
