import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'

const card={name:'Mia',sign:'Jo',theme:'pine',remaining:3,layoutOnly:false,
 pages:[{type:'cover',title:'Birthday',text:'',pics:[]},{type:'end',title:'',text:'See you soon!',pics:[]}]}
function install(t,key,value,target=globalThis){
 const previous=Object.getOwnPropertyDescriptor(target,key)
 Object.defineProperty(target,key,{value,configurable:true})
 t.after(()=>previous?Object.defineProperty(target,key,previous):delete target[key])
}

// Exercise the real event handlers and imported modules. Only the browser APIs
// are fakes. Clone writes so mutating a draft in memory cannot pass a save test.
async function workshop(t,initial={}){
 t.mock.timers.enable({apis:['setTimeout']})
 const id=crypto.randomUUID()
 const state={requests:[],stopped:0}
 const records=new Map([['studio',id],['card:'+id,{id,studio:true,...initial}]])
 function read(value){
  const req={result:structuredClone(value)}
  queueMicrotask(()=>req.onsuccess())
  return req
 }
 const db={transaction(){
  const writes=[]
  const store={get:k=>read(records.get(k)),getAll:()=>read([]),
   put:(value,key)=>{const copy=structuredClone(value);writes.push(()=>records.set(key,copy))},
   delete:key=>writes.push(()=>records.delete(key))}
  const tx={objectStore:()=>store}
  queueMicrotask(()=>{
   if(state.rejectWrites&&writes.length)return tx.onabort()
   for(const write of writes)write()
   tx.oncomplete?.()
  })
  return tx
 }}
 install(t,'indexedDB',{open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}})
 install(t,'IDBKeyRange',{bound(){}})
 const node=()=>({dataset:{},style:{},value:'',classList:{add(){},remove(){},toggle(){}},
  append(){},focus(){},scrollIntoView(){},setAttribute(){},removeAttribute(){},replaceChildren(){},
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
 // The gallery may still be loading when a sender starts an interview.
 install(t,'scrollTo',()=>{});install(t,'stories',[]);install(t,'sampleCatalog',new Promise(()=>{}))
 const location=new URL('https://preview.test/#create/'+(initial.pages?'preview':'chat'))
 location.replace=path=>{state.redirect=path}
 install(t,'location',location)
 class Recorder{
  static isTypeSupported(){return true}
  start(){this.state='recording';state.recording=true}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'])});this.onstop()}
 }
 win.MediaRecorder=Recorder
 install(t,'MediaRecorder',Recorder)
 install(t,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[{stop(){state.stopped++}}]})},navigator)
 t.mock.method(globalThis,'fetch',async(path,options)=>{
  if(path==='/api/config')return Response.json({public:true,service:'walkthrough',ai:true,writer:{name:'OpenAI'},
   account:{scope:'guest:test',name:'Guest',email:''},speech:'hosted',realtime:true})
  if(path==='/api/diagnostic')return new Response(null,{status:204})
  state.requests.push(path)
  if(path==='/api/studio'||path==='/api/feedback')return state.respond(JSON.parse(options.body))
  throw Error('Unexpected request')
 })
 await import('../public/make/walk.js?test='+id)
 await settle()
 async function click(act){
  assert.ok(html.includes('data-act="'+act+'"'),'Missing '+act+' button')
  const target={dataset:{act},closest:key=>key.startsWith('button')?target:null}
  await host.click({target});await settle()
 }
 function type(field,value){
  const target=select(field==='prompt'?'.messageLine textarea':'.composer textarea')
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
 return {state,host,doc,select,click,type,navigate,exit,saved:()=>records.get('card:'+id)}
}

test('Save & exit during generation keeps the finished card in the original draft without reopening the editor',async t=>{
 const {state,host,click,type,exit,saved}=await workshop(t)
 const pending=Promise.withResolvers()
 state.respond=()=>pending.promise
 await click('begin');type('prompt','For Mia');await click('finish')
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
 await click('begin');type('prompt','For Mia');await click('finish')
 assert.equal(attempts.length,1)
 assert.equal(saved().prompt,'For Mia')
 assert.deepEqual(saved().turns,[])
 assert.match(host.innerHTML,/For Mia/)
 assert.match(select('#mkStatus').innerHTML,/data-act="finish"/)
 await click('finish')
 assert.equal(attempts.length,2)
 assert.deepEqual(attempts[1].messages,attempts[0].messages)
 assert.equal(attempts[1].draft,attempts[0].draft)
 assert.deepEqual(saved().pages,card.pages)
 assert.equal(saved().prompt,'')
})

const original='data:image/jpeg;base64,/9j/QUJDREVGR0g='
const small='data:image/jpeg;base64,/9j/QQ==',crop='data:image/jpeg;base64,/9j/QUJD'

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

async function photoWorkshop(t,initial){
 const studio=await workshop(t,{photos:[original],ratios:[1.5],sharePreviews:false,...initial})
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

test('an automatic interview finish sends a small preview only when writing the card',async t=>{
 const {state,click,type,saved}=await photoWorkshop(t)
 const requests=[]
 state.respond=payload=>{
  requests.push(payload)
  return Response.json(requests.length===1?{readyToWrite:true}:{...card,frames:[{x:25,y:25,width:50,height:50}]})
 }
 await click('begin');type('prompt','For Mia');await click('send')
 assert.equal(requests.length,2)
 const [chat,write]=requests
 assert.equal(chat.deferPhotos,true)
 assert.equal(chat.previews,undefined)
 assert.equal(write.finish,true)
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
 await click('begin');type('prompt','For Mia');await click('send');await click('finish')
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
 await click('begin');type('prompt','For Mia');await click('finish')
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
