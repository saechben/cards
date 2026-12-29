import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
import {connectVoice} from './realtime.js'
import {runVoiceCutoff} from './voice-cutoff.js'
import {liveInterview} from '../public/make/realtime.js'

test('only signed-in OpenAI drafts can negotiate audio, with limited sessions and no key in the response',async t=>{
 const env=services();await env.setup()
 const draft=crypto.randomUUID(),sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
 const connect=async(owner,offer=sdp,origin='https://local.test')=>worker.fetch(new Request('https://local.test/api/realtime',{
  method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({draft,offer,model:'other',instructions:'other'})
 }),env,{},owner)
 assert.equal((await connect('owner')).status,503)
 env.OPENAI_API_KEY='mock'
 assert.equal((await connect(null)).status,401)
 assert.equal((await connect('owner','invalid')).status,400)
 assert.equal((await connect('owner',sdp,'https://elsewhere.test')).status,403)
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,{body,headers})=>{
  calls++
  assert.equal(url,'https://api.openai.com/v1/realtime/calls')
  assert.equal(headers.Authorization,'Bearer mock')
  assert.equal(body.get('sdp'),sdp)
  const session=JSON.parse(body.get('session'))
  assert.equal(session.model,'gpt-realtime-1.5')
  assert.equal(session.audio.output.voice,'marin')
  assert.equal(session.audio.input.turn_detection.interrupt_response,true)
  assert.equal(session.tools[0].name,'finish_interview')
  assert.equal(session.tools[1].name,'wait_for_user')
  assert.equal(session.audio.input.turn_detection.eagerness,'low')
  assert.match(session.instructions,/Dear Memori/)
  assert.match(session.instructions,/wait silently/i)
  return calls===1?new Response('private failure',{status:403}):new Response(sdp)
 })
 const failed=await connect('owner')
 assert.equal(failed.status,502)
 assert.doesNotMatch(await failed.text(),/private failure|mock/)
 for(let i=0;i<2;i++)assert.deepEqual(await (await connect('owner')).json(),{answer:sdp})
 assert.equal((await connect('owner')).status,429)
 assert.equal(calls,3)
})
const callId='rtc_u1_123456'
const callsURL='https://api.openai.com/v1/realtime/calls'
const location='/v1/realtime/calls/'+callId
const answer='v=0\r\nm=audio'
const envKey={OPENAI_API_KEY:'fake-key'}

test('voice starts in the selected language without locking transcription or accepting custom instructions',async t=>{
 let session
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  session=JSON.parse(body.get('session'))
  return new Response(answer)
 })
 await connectVoice(envKey,'offer','anonymous','de')
 assert.match(session.instructions,/Start in German.*informal du/)
 assert.match(session.instructions,/prefer another language/)
 assert.equal(session.audio.input.transcription.language,undefined)
 await connectVoice(envKey,'offer','anonymous','de. Injected text')
 assert.match(session.instructions,/Start in English/)
 assert.doesNotMatch(session.instructions,/Injected/)
})

test('public and walkthrough voice require a durable cutoff before handing over SDP',async t=>{
 const scheduled=[]
 const binding={create:async request=>{scheduled.push(request);return {id:'scheduled'}}}
 const provider=t.mock.method(globalThis,'fetch',async()=>new Response(answer,{headers:{Location:location}}))
 for(const mode of ['public','walkthrough']){
  await assert.rejects(connectVoice({...envKey,DEARLY_MODE:mode},'offer','owner'),{status:502})
 }
 assert.equal(provider.mock.callCount(),0)
 for(const mode of ['public','walkthrough',undefined]){
  const env={...envKey,DEARLY_MODE:mode,VOICE_CUTOFF:binding}
  assert.deepEqual(await connectVoice(env,'private offer','private owner'),{answer})
  assert.deepEqual(scheduled.pop(),{params:{callId}})
 }
})

test('missing or unsafe voice locations never schedule or receive credentials',async t=>{
 const scheduled=[]
 const env={...envKey,VOICE_CUTOFF:{create:async p=>{scheduled.push(p);return {id:'invalid'}}}}
 const urls=[]
 let headers
 t.mock.method(globalThis,'fetch',async url=>{urls.push(url);return new Response(answer,{headers})})
 for(const value of [null,callId,'https://evil.test'+location,'https://api.openai.com@evil.test'+location,
  'http://api.openai.com'+location,location+'/../other',location+'%2Fmore',location+'?key=private',location+'#frag','/v1/realtime/calls/fake']){
  headers=value?{Location:value}:{}
  await assert.rejects(connectVoice(env,'offer','owner'),{status:502})
 }
 assert.deepEqual(scheduled,[])
 assert.ok(urls.every(url=>url===callsURL))
})

test('failed scheduling or invalid SDP triggers immediate hangup and no response data escapes',async t=>{
 const requests=[]
 let sdp=answer
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  requests.push({url,params})
  if(url===callsURL)return new Response(sdp,{headers:{Location:'https://api.openai.com'+location}})
  throw Error('private network error')
 })
 let attempts=0
 const env={...envKey,VOICE_CUTOFF:{create:async()=>{if(++attempts===1)throw Error('private schedule error')}}}
 for(const value of [answer,answer,'private malformed answer']){
  sdp=value
  await assert.rejects(connectVoice(env,'private offer','private owner'),{status:502,message:'The voice connection couldn’t be established.'})
  const {url,params}=requests[1]
  assert.equal(requests.length,2)
  assert.equal(url,callsURL+'/'+callId+'/hangup')
  assert.equal(params.method,'POST')
  assert.equal(params.redirect,'manual')
  assert.equal(params.body,undefined)
  requests.length=0
 }
 assert.equal(attempts,2)
})

test('voice cutoff sleeps through setup and interview, then retries safely and treats ended calls as complete',async t=>{
 const requests=[],steps=[]
 let response
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  requests.push({url,params})
  if(response instanceof Error)throw response
  return response
 })
 const step={
  sleep:async(name,delay)=>steps.push(delay),
  do:async(name,options,execute)=>{steps.push(options.retries);return execute()}
 }
 const run=id=>runVoiceCutoff(envKey,{payload:{callId:id}},step)
 await assert.rejects(run('../other'),/Invalid voice cutoff payload/)
 assert.equal(steps.length,0)
 assert.equal(requests.length,0)
 for(response of [new Response(null,{status:204}),new Response(null,{status:404}),new Response(null,{status:410}),
  Response.json({error:{code:'call_already_ended'}},{status:409})]){
  assert.equal(await run(callId),true)
  assert.deepEqual(steps.splice(0),['315 seconds',{limit:3,delay:'2 seconds',backoff:'exponential'}])
  const {url,params}=requests.pop()
  assert.equal(url,callsURL+'/'+callId+'/hangup')
  assert.equal(params.method,'POST')
  assert.equal(params.redirect,'manual')
  assert.deepEqual(params.headers,{Authorization:'Bearer fake-key'})
 }
 for(response of [new Response('private failure',{status:500}),new Error('private failure'),
  Response.redirect('https://evil.test'),Response.json({error:{code:'other'}},{status:409})]){
  await assert.rejects(run(callId),{message:'Could not end the voice call.'})
 }
})

function setup(t,waiting=false,lang='en'){
 t.mock.timers.enable({apis:['setTimeout']})
 function install(target,name,value){
  const before=Object.getOwnPropertyDescriptor(target,name)
  Object.defineProperty(target,name,{value,configurable:true})
  t.after(()=>before?Object.defineProperty(target,name,before):delete target[name])
 }
 const state={sent:[],closed:0,stopped:0,finished:0,errors:[],requests:0,times:[],offers:0}
 const ch={readyState:'open',send:x=>state.sent.push(JSON.parse(x)),close:()=>ch.onclose?.()}
 const track={stop:()=>state.stopped++}
 class Peer{
  createDataChannel(){state.peer=this;return ch}
  addTrack(track){state.added=track}
  async createOffer(){return {sdp:'offer'}}
  async setLocalDescription(){state.offers++}
  async setRemoteDescription(){ch.onopen()}
  close(){state.closed++}
 }
 install(globalThis,'window',{RTCPeerConnection:Peer});install(globalThis,'RTCPeerConnection',Peer)
 install(globalThis,'Audio',class{pause(){}})
 install(navigator,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})})
 const live=liveInterview({waiting,lang,draft:'id',turns:[],question:'Who?',photos:2,phase:()=>{},
  onStartup:ms=>state.times.push(ms),
  request:async(_,payload)=>{state.requests++;state.payload=payload;if(state.failure)throw state.failure;return {answer:'sdp',ref:state.ref}},onTurns:t=>state.turns=t,onQuestion:q=>state.question=q,
  onFinish:()=>state.finished++,onError:(message,error)=>state.errors.push({message,error})})
 t.after(()=>live.close())
 return {state,live,emit:(type,extras)=>ch.onmessage({data:JSON.stringify({type,...extras})})}
}
test('local audio offer overlaps permission and cannot start a call before microphone attachment',async t=>{
 const {live,state,emit}=setup(t,false,'de')
 const mic=Promise.withResolvers(),attachment=Promise.withResolvers()
 const stream=await navigator.mediaDevices.getUserMedia()
 navigator.mediaDevices.getUserMedia=()=>mic.promise
 RTCPeerConnection.prototype.addTransceiver=(kind,options)=>{
  state.init=[kind,options.direction]
  return {sender:{replaceTrack:track=>{state.attached=track;return attachment.promise}}}
 }
 assert.equal(state.offers,0)
 const starting=live.start()
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(state.init,['audio','sendrecv'])
 assert.equal(state.offers,1)
 assert.equal(state.requests,0)
 assert.equal(state.attached,undefined)
 mic.resolve(stream)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(state.attached,stream.getAudioTracks()[0])
 assert.equal(state.requests,0)
 attachment.resolve()
 await starting
 assert.equal(state.added,undefined)
 assert.equal(state.requests,1)
 assert.equal(state.payload.language,'de')
 assert.match(state.sent.at(-1).response.instructions,/German/)
 assert.deepEqual(state.times,[])
 emit('output_audio_buffer.started')
 emit('output_audio_buffer.stopped')
 emit('output_audio_buffer.started')
 assert.equal(state.times.length,1)
 assert.ok(Number.isInteger(state.times[0])&&state.times[0]>=0)
})
test('failed local track replacement falls back once without a second permission or paid call',async t=>{
 const {live,state}=setup(t)
 const mic=t.mock.method(navigator.mediaDevices,'getUserMedia')
 RTCPeerConnection.prototype.addTransceiver=()=>({sender:{replaceTrack:async()=>{throw Error('unsupported')}}})
 await live.start()
 assert.equal(state.offers,2)
 assert.equal(state.closed,1)
 assert.equal(mic.mock.callCount(),1)
 assert.ok(state.added)
 assert.equal(state.requests,1)
 assert.deepEqual(state.errors,[])
})
for(const cancel of [true,false]){
 test((cancel?'cancelling':'denying permission')+' during setup closes the prepared peer without calling the API',async t=>{
  const {live,state}=setup(t)
  const mic=Promise.withResolvers(),stream=await navigator.mediaDevices.getUserMedia()
  navigator.mediaDevices.getUserMedia=()=>mic.promise
  RTCPeerConnection.prototype.addTransceiver=()=>({sender:{replaceTrack:()=>state.attached=true}})
  const starting=live.start()
  if(cancel){live.close();mic.resolve(stream)}
  else mic.reject(new DOMException('private microphone details','NotAllowedError'))
  await starting
  assert.equal(state.closed,1)
  assert.equal(state.attached,undefined)
  assert.equal(state.requests,0)
  assert.equal(state.errors.length,cancel?0:1)
  assert.equal(state.stopped,cancel?1:0)
 })
}
test('speaker can interrupt and final captions are paired with the right questions even when delivered late',async t=>{
 const {live,state,emit}=setup(t);await live.start()
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create','response.create'])
 emit('output_audio_buffer.started')
 live.interrupt()
 assert.equal(state.sent.at(-1).type,'output_audio_buffer.clear')
 emit('input_audio_buffer.speech_started',{item_id:'a'})
 emit('input_audio_buffer.committed',{item_id:'a'})
 emit('response.output_audio_transcript.done',{transcript:'What style?'})
 emit('input_audio_buffer.speech_started',{item_id:'b'})
 emit('input_audio_buffer.committed',{item_id:'b'})
 emit('conversation.item.input_audio_transcription.completed',{item_id:'b',transcript:'Blue.'})
 emit('response.done',{response:{status:'completed',output:[{type:'function_call',name:'finish_interview'}]}})
 t.mock.timers.tick(500)
 assert.equal(state.finished,0)
 emit('conversation.item.input_audio_transcription.completed',{item_id:'a',transcript:'Mia.'})
 assert.deepEqual(state.turns,['Who?','Mia.','What style?','Blue.'])
 assert.equal(state.closed,1);assert.equal(state.stopped,1)
 assert.equal(state.finished,1);assert.deepEqual(state.errors,[])
})
test('manual finish waits for current audio and does not create twice',async t=>{
 const {live,state,emit}=setup(t);await live.start()
 emit('input_audio_buffer.speech_started',{item_id:'a'})
 live.finish();live.finish();t.mock.timers.tick(800)
 assert.equal(state.finished,0)
 emit('input_audio_buffer.speech_stopped',{item_id:'a'})
 emit('conversation.item.input_audio_transcription.completed',{item_id:'a',transcript:'All done.'})
 assert.deepEqual(state.turns,['Who?','All done.'])
 assert.equal(state.finished,1);assert.equal(state.stopped,1)
})
test('network loss releases the microphone and preserves completed replies',async t=>{
 const {live,state,emit}=setup(t);await live.start()
 emit('conversation.item.input_audio_transcription.completed',{item_id:'a',transcript:'Mia.'})
 emit('error',{})
 assert.equal(state.stopped,1);assert.equal(state.closed,1)
 assert.equal(state.finished,0);assert.equal(state.errors.length,1)
 assert.deepEqual(state.turns,['Who?','Mia.'])
})

test('thinking aloud keeps the mic open without prompting or finishing after five turns',async t=>{
 const {live,state,emit}=setup(t);await live.start()
 for(let n=0;n<6;n++)emit('conversation.item.input_audio_transcription.completed',{item_id:String(n),transcript:n===5?'I have to think about this for a second.':'Hmm.'})
 emit('response.done',{response:{status:'completed',output:[{type:'function_call',name:'wait_for_user',call_id:'pause'}]}})
 t.mock.timers.tick(10000)
 assert.equal(state.closed,0)
 assert.equal(state.question,undefined)
 assert.equal(state.finished,0)
 assert.equal(state.sent.at(-1).item.call_id,'pause')
 assert.equal(state.sent.filter(e=>e.type==='response.create').length,1)
 emit('conversation.item.input_audio_transcription.completed',{item_id:'more',transcript:'It was a picnic.'})
 assert.deepEqual(state.turns.slice(-2),['Who?','It was a picnic.'])
})

test('resuming a paused conversation in voice leaves the floor with the sender',async t=>{
 const {live,state,emit}=setup(t,true)
 await live.start()
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create'])
 assert.equal(state.finished,0)
 emit('output_audio_buffer.started')
 assert.deepEqual(state.times,[])
})

for(const [status,code,copy] of [[401,undefined,/sign in/i],[429,'local_limit',/limit/],[503,'provider_quota',/AI limit/]]){
 test('live interview reports a safe '+status+' error and closes the microphone without reconnecting',async t=>{
  const {live,state}=setup(t)
  state.failure=Object.assign(Error('private connection details'),{status,code,ref:status===429?'bad reference':'012345abcdef'})
  await live.start();t.mock.timers.tick(300000)
  assert.equal(state.errors.length,1)
  const {message,error}=state.errors[0]
  assert.equal(error.status,status)
  assert.equal(error.ref,status===429?undefined:'012345abcdef')
  assert.equal(error.code,code)
  assert.equal(message,error.message)
  assert.match(message,copy);assert.doesNotMatch(message,/private/)
  assert.equal(state.requests,1);assert.equal(state.finished,0)
  assert.equal(state.stopped,1);assert.equal(state.closed,1)
 })
}
test('interruption keeps later completed answers even with a missing transcript',async t=>{
 const {live,state,emit}=setup(t);await live.start()
 emit('input_audio_buffer.committed',{item_id:'a'})
 emit('response.output_audio_transcript.done',{transcript:'What style?'})
 emit('conversation.item.input_audio_transcription.completed',{item_id:'b',transcript:'Blue.'})
 emit('response.done',{response:{status:'failed',status_details:{error:{type:'insufficient_quota',message:'private details'}}}})
 emit('error',{error:{message:'private follow-up'}})
 t.mock.timers.tick(300000)
 assert.deepEqual(state.turns,['What style?','Blue.'])
 assert.equal(state.errors.length,1)
 assert.equal(state.errors[0].error.code,'provider_quota')
 assert.doesNotMatch(state.errors[0].message,/private/)
 assert.equal(state.requests,1);assert.equal(state.finished,0)
 assert.equal(state.stopped,1);assert.equal(state.closed,1)
})
test('a disconnect while finishing cannot generate a card from an interrupted interview',async t=>{
 const {live,state}=setup(t);await live.start()
 live.finish()
 state.peer.connectionState='disconnected';state.peer.onconnectionstatechange()
 t.mock.timers.tick(5000)
 assert.equal(state.errors.length,1)
 assert.equal(state.requests,1);assert.equal(state.finished,0)
 assert.equal(state.stopped,1);assert.equal(state.closed,1)
})

for(const code of ['api_key_spend_limit_exceeded','credit_balance_exhausted','project_spend_limit_exceeded']){
 test('a live '+code+' error keeps only the handshake reference',async t=>{
  const {live,state,emit}=setup(t)
  state.ref='012345abcdef';await live.start()
  emit('error',{error:{code,ref:'aaaaaaaaaaaa',message:'private data'}})
  const {error,message}=state.errors[0]
  assert.equal(error.code,'provider_quota')
  assert.equal(error.status,503)
  assert.equal(error.ref,state.ref)
  assert.doesNotMatch(message,/private|aaaaaaaaaaaa|012345abcdef/)
  assert.equal(state.requests,1);assert.equal(state.finished,0)
 })
}

test('design taps update a live interview silently, including before connection and after clearing a choice',async t=>{
 const {state,live,emit}=setup(t,false,'de')
 const example={theme:'sea',design:{motif:'waves'}}
 live.setStyle(example)
 await live.start()
 const content=e=>JSON.parse(e.item.content[0].text)
 assert.deepEqual(content(state.sent[0]).styleHint,example)
 emit('output_audio_buffer.started')
 live.setStyle({theme:'pine'})
 assert.deepEqual(content(state.sent.at(-1)),{styleHint:{theme:'pine'}})
 live.setStyle(undefined)
 assert.deepEqual(content(state.sent.at(-1)),{styleHint:null})
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create','response.create','conversation.item.create','conversation.item.create'])
 assert.equal(state.turns,undefined)
 assert.equal(state.stopped,0)
 live.finish();live.setStyle(example)
 assert.equal(state.sent.length,4)
})
