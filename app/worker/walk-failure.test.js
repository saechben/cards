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
 install(t,'scrollTo',()=>{});install(t,'stories',[]);install(t,'sampleCatalog',Promise.resolve())
 const location=new URL('https://preview.test/#create/'+(initial.pages?'preview':'chat'))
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
  if(path==='/api/studio')return state.respond(JSON.parse(options.body))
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
 async function exit(){
  const link={href:'https://preview.test/#story'}
  let prevented=false
  await host.click({target:{closest:key=>key.includes('#story')?link:null},preventDefault(){prevented=true}})
  if(!prevented)location.href=link.href
  if(location.hash==='#story')for(const fn of listeners.get('hashchange'))await fn()
  await settle()
 }
 return {state,host,doc,select,click,type,exit,saved:()=>records.get('card:'+id)}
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
