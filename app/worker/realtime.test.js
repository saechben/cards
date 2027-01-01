import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
import {connectVoice} from './realtime.js'
import {runVoiceCutoff} from './voice-cutoff.js'
import {liveInterview} from '../public/make/realtime.js'
import {engine} from './engine.js'
import {prepareStudio,designStudio} from './studio.js'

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
  assert.deepEqual(session.tools[0].parameters.required,['story','design'])
  assert.match(session.instructions,/spoken review/)
  assert.equal(session.tools[1].name,'wait_for_user')
  assert.equal(session.audio.input.turn_detection.eagerness,'low')
  assert.match(session.instructions,/Dear Memori/)
  assert.match(session.instructions,/wait silently/i)
  assert.match(session.instructions,/remainingQuestions/)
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

function setup(t,waiting=false,lang='en',turns=[],review=false,revisionPlan){
 t.mock.timers.enable({apis:['setTimeout']})
 function install(target,name,value){
  const before=Object.getOwnPropertyDescriptor(target,name)
  Object.defineProperty(target,name,{value,configurable:true})
  t.after(()=>before?Object.defineProperty(target,name,before):delete target[name])
 }
 const state={sent:[],closed:0,stopped:0,finished:0,errors:[],requests:0,times:[],offers:0,reviews:[],phases:[]}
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
 install(globalThis,'Audio',class{constructor(){state.audio=this}pause(){}})
 install(navigator,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})})
 const live=liveInterview({waiting,lang,draft:'id',turns,revisionPlan,question:revisionPlan?'What should change?':'Who?',photos:2,
  phase:phase=>{state.phase=phase;state.phases.push(phase)},onWait:()=>state.waiting=true,
  onStartup:ms=>state.times.push(ms),
  request:async(_,payload)=>{state.requests++;state.payload=payload;if(state.failure)throw state.failure;return {answer:'sdp',ref:state.ref}},onTurns:t=>state.turns=t,onQuestion:q=>state.question=q,
  onReview:review?plan=>{state.stoppedAtReview=state.stopped;state.reviews.push(plan)}:undefined,
  onFinish:plan=>{state.finished++;state.approved=plan},onError:(message,error)=>state.errors.push({message,error})})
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
 emit('output_audio_buffer.started')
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
 emit('output_audio_buffer.started')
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

const prior=['For what?','A reunion.','What happened?','Missed a bus.','What tone?','Dry.','Cover?','The ticket.']
const decision=(id,name)=>({response:{id,status:'completed',output:name?[{type:'function_call',name,call_id:id+'-call'}]:[]}})
const transcript='conversation.item.input_audio_transcription.completed'

test('a caption that beats playback stays hidden until that question actually starts',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit('response.created',{response:{id:'intro'}})
 emit('response.output_audio_transcript.done',{response_id:'intro',transcript:'Who is the card for?'})
 assert.equal(state.question,undefined)
 emit('output_audio_buffer.started',{response_id:'intro'})
 assert.equal(state.question,'Who is the card for?')
})

test('continuing before a captioned follow-up plays keeps both fragments under the last audible prompt',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit('output_audio_buffer.started',{response_id:'first'})
 emit('response.output_audio_transcript.done',{response_id:'first',transcript:'Who is it for?'})
 emit('output_audio_buffer.stopped',{response_id:'first'})
 emit(transcript,{item_id:'a',transcript:'My sister.'})
 emit('response.created',{response:{id:'next'}})
 emit('response.output_audio_transcript.done',{response_id:'next',transcript:'What colours?'})
 emit('response.done',decision('next'))
 emit('input_audio_buffer.speech_started',{item_id:'b'})
 emit('input_audio_buffer.committed',{item_id:'b'})
 emit('output_audio_buffer.started',{response_id:'next'})
 emit(transcript,{item_id:'b',transcript:'Her name is Bea.'})
 assert.equal(state.question,'Who is it for?')
 assert.deepEqual(state.turns,['Who is it for?','My sister.','Who is it for?','Her name is Bea.'])
})

const proposal={story:'I’ll tell Bea about the surprise picnic.',design:'I’ll use green lettering and a gingham cover.'}
async function reviewSession(t,turns=[],revisionPlan){
 const {live,state,emit}=setup(t,false,'en',turns,true,revisionPlan)
 await live.start()
 const reply=(id,text)=>{
  emit('input_audio_buffer.speech_started',{item_id:id})
  emit('input_audio_buffer.committed',{item_id:id})
  if(text!==undefined)emit(transcript,{item_id:id,transcript:text})
 }
 const latest=()=>state.sent.at(-1).response
 const respond=(name,args,metadata=latest()?.metadata)=>{
  const response={id:'reply-'+(metadata?.review||'initial'),metadata}
  emit('response.created',{response})
  emit('response.done',{response:{...response,status:'completed',output:[{type:'function_call',name,call_id:response.id,arguments:JSON.stringify(args)}]}})
 }
 const play=(complete=true,during)=>{
  const {metadata,tool_choice}=latest()
  assert.equal(tool_choice,'none')
  assert.equal(state.audio.muted,false)
  const id='play-'+metadata.review
  emit('response.created',{response:{id,metadata}})
  const plan=state.reviews.at(-1)
  emit('response.output_audio_transcript.done',{response_id:id,transcript:plan.story+' '+plan.design})
  emit('output_audio_buffer.started',{response_id:id})
  during?.(id)
  emit('response.done',{response:{id,metadata,status:'completed',output:[]}})
  if(complete)emit('output_audio_buffer.stopped',{response_id:id})
  return id
 }
 return {live,state,emit,reply,respond,latest,play}
}

function assertReadOnly(state,plan=proposal){
 assert.deepEqual(state.reviews,[plan])
 assert.equal(state.stoppedAtReview,1)
 assert.equal(state.stopped,1)
 assert.equal(state.approved,undefined)
 assert.deepEqual(state.errors,[])
 assert.equal(state.sent.filter(e=>e.response?.metadata?.review&&e.response.tool_choice==='none').length,1)
}
function assertFinishedReview(state,plan){
 assertReadOnly(state,plan)
 assert.equal(state.closed,1)
 assert.equal(state.finished,1)
}

test('readback waits for every answer, stops microphone and VAD before playback, then closes after audio drains',async t=>{
 const {state,emit,reply,respond,latest,play}=await reviewSession(t)
 reply('a')
 reply('b','The surprise picnic.')
 respond('finish_interview',proposal)
 assert.equal(state.turns,undefined)
 assert.equal(state.sent.some(e=>e.response?.metadata?.review),false)
 assert.deepEqual(state.reviews,[])
 emit(transcript,{item_id:'a',transcript:'For Bea.'})
 assert.deepEqual(state.turns,['Who?','For Bea.','Who?','The surprise picnic.'])
 assert.equal(state.sent.findLast(e=>e.type==='session.update').session.audio.input.turn_detection,null)
 assert.equal(latest().tool_choice,'none')
 assert.match(latest().instructions,/no questions|do not ask|never ask/i)
 assert.doesNotMatch(latest().instructions,/stop and listen|ask if they/i)
 assertReadOnly(state)
 const id=play(false)
 assert.equal(state.question,undefined)
 assert.equal(state.finished,0)
 assert.equal(state.closed,0)
 emit('output_audio_buffer.stopped',{response_id:'previous'})
 assert.equal(state.finished,0)
 emit('output_audio_buffer.stopped',{response_id:id})
 assertFinishedReview(state)
 emit('output_audio_buffer.stopped',{response_id:id})
 t.mock.timers.tick(310000)
 assertFinishedReview(state)
})

test('manual End drains pending speech, then requests one proposal and releases the mic',async t=>{
 const {state,live,emit,respond,latest,play}=await reviewSession(t)
 emit('input_audio_buffer.speech_started',{item_id:'last'})
 live.review();live.review()
 t.mock.timers.tick(800)
 emit(transcript,{item_id:'last',transcript:'For Bea.'})
 assert.equal(state.sent.at(-1).type,'session.update')
 emit('input_audio_buffer.committed',{item_id:'last'})
 assert.equal(latest().tool_choice.name,'finish_interview')
 respond('finish_interview',proposal)
 assertReadOnly(state)
 play()
 assertFinishedReview(state)
 assert.deepEqual(state.turns,['Who?','For Bea.'])
})

test('speech and interruption before, during and after readback never hide the plan, approve or reopen the interview',async t=>{
 const {state,live,emit,reply,respond,play}=await reviewSession(t)
 reply('answer','For Bea.')
 respond('finish_interview',proposal)
 assertReadOnly(state)
 const sent=state.sent.length,phases=state.phases.length
 reply('noise','Sorry, what?')
 emit('conversation.item.input_audio_transcription.failed',{item_id:'noise'})
 const id=play(false,()=>{
  live.interrupt()
  reply('correct','Use red, not green.')
  live.setStyle({theme:'sea'})
 })
 assert.equal(state.finished,0)
 reply('yes','Ja, genau so!')
 emit('input_audio_buffer.speech_stopped',{item_id:'yes'})
 emit('output_audio_buffer.stopped',{response_id:id})
 reply('late','Please end the interview.')
 assert.deepEqual(state.turns,['Who?','For Bea.'])
 assert.equal(state.phases.slice(phases).includes('listening'),false)
 assert.equal(state.sent.length,sent)
 assertFinishedReview(state)
})

test('provider disconnect after plan presentation finishes silently with the proposal still visible',async t=>{
 const {state,reply,respond,emit}=await reviewSession(t)
 reply('answer','For Bea.')
 respond('finish_interview',proposal)
 emit('error',{error:{message:'offline'}})
 assertFinishedReview(state)
 assert.deepEqual(state.turns,['Who?','For Bea.'])
})

for(const started of [false,true]){
 test('missing audio '+(started?'stop':'start')+' has a bounded fallback and cannot restart the microphone',async t=>{
  const {state,reply,respond,play}=await reviewSession(t)
  reply('answer','For Bea.')
  respond('finish_interview',proposal)
  if(started)play(false)
  t.mock.timers.tick(61000)
  assertFinishedReview(state)
 })
}

test('closing playback for a revision ignores delayed audio and speech from the old session',async t=>{
 const {state,live,reply,respond,emit,play}=await reviewSession(t)
 reply('answer','For Bea.')
 respond('finish_interview',proposal)
 const id=play(false)
 live.close()
 emit('output_audio_buffer.stopped',{response_id:id})
 reply('old','Please change that.')
 t.mock.timers.tick(310000)
 assertReadOnly(state)
 assert.deepEqual(state.turns,['Who?','For Bea.'])
 assert.equal(state.closed,1)
 assert.equal(state.finished,0)
})

test('a late detail during transcript drain survives a disconnect before the summary is presented',async t=>{
 const {state,reply,respond,emit}=await reviewSession(t)
 reply('answer')
 reply('last','For Bea.')
 respond('finish_interview',proposal)
 reply('correct','Sorry, I meant Ana.')
 emit('error',{error:{message:'offline'}})
 assert.deepEqual(state.turns,['Who?','For Bea.','Who?','Sorry, I meant Ana.'])
 assert.equal(state.approved,undefined)
 assert.deepEqual(state.reviews,[])
})

test('the fifth answer can pause, then triggers audible review even if the automatic reply was a sixth question',async t=>{
 const {state,emit,reply,respond,latest,play}=await reviewSession(t,prior)
 reply('thinking')
 emit('response.done',decision('attempt','finish_interview'))
 emit(transcript,{item_id:'thinking',transcript:'…'})
 t.mock.timers.tick(25000)
 assert.equal(state.waiting,true)
 reply('final')
 assert.equal(state.audio.muted,true)
 emit('response.done',decision('sixth'))
 assert.equal(state.sent.some(e=>e.type==='session.update'),false)
 emit(transcript,{item_id:'final',transcript:'For Bea.'})
 assert.equal(latest().tool_choice.name,'finish_interview')
 respond('finish_interview',proposal)
 play()
 assert.equal(state.question,undefined)
 assertFinishedReview(state)
})

for(const story of ['<b>Invalid</b>','A'.repeat(361)]){
 test('plans with '+(story.length>360?'too much text':'markup')+' can only fall back to unconfirmed review',async t=>{
  const {state,reply,respond,latest}=await reviewSession(t)
  reply('answer','For Bea.')
  respond('finish_interview',{})
  assert.equal(latest().tool_choice.name,'finish_interview')
  respond('finish_interview',{...proposal,story})
  t.mock.timers.tick(500)
  assert.equal(state.finished,1)
  assert.equal(state.approved,undefined)
  assert.deepEqual(state.reviews,[])
 })
}

for(const turns of [['Who?','For Bea.'],[...prior,'Who?','For Bea.']]){
 test('explicit revision keeps the plan and all previous answers '+(turns.length===10?'at the question limit':'before the limit'),async t=>{
  const {state,reply,respond,play}=await reviewSession(t,turns,proposal)
  const context=JSON.parse(state.sent[0].item.content[0].text)
  assert.deepEqual(context.priorQuestionsAndAnswers,turns)
  assert.deepEqual(context.revisionPlan,proposal)
  assert.equal(context.photoCount,2)
  assert.equal(context.remainingQuestions,1)
  assert.match(state.sent.at(-1).response.instructions,/change/i)
  assert.equal(state.stopped,0)
  assert.deepEqual(state.reviews,[])
  assert.equal(state.sent.some(e=>e.response?.tool_choice?.name==='finish_interview'),false)
  const change='Use yellow lettering instead.'
  reply('correction',change)
  assert.deepEqual(state.turns,[...turns,'What should change?',change])
  const revised={...proposal,design:'I’ll use yellow lettering and a gingham cover.'}
  respond('finish_interview',revised)
  assertReadOnly(state,revised)
  play()
  assertFinishedReview(state,revised)
 })
}

test('resuming a full interview proposes a plan immediately, unless the sender asked to wait',async t=>{
 const full=[...prior,'Who?','Bea.']
 const {state,latest,respond,play}=await reviewSession(t,full)
 assert.equal(latest().tool_choice.name,'finish_interview')
 respond('finish_interview',proposal)
 play()
 assertFinishedReview(state)
})

test('a paused full interview first leaves the floor with the sender',async t=>{
 const {state,live}=setup(t,true,'en',[...prior,'Who?','Bea.'],true)
 await live.start()
 assert.equal(state.phase,'listening')
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create'])
})

test('a fifth answer may pause and resume, while a sixth question is never shown or played',async t=>{
 const {live,state,emit}=setup(t,false,'en',prior)
 await live.start()
 assert.equal(JSON.parse(state.sent[0].item.content[0].text).remainingQuestions,1)
 emit('input_audio_buffer.speech_started',{item_id:'pause'})
 emit('input_audio_buffer.committed',{item_id:'pause'})
 emit(transcript,{item_id:'pause',transcript:'Give me a second.'})
 emit('response.done',decision('wait','wait_for_user'))
 live.setStyle({theme:'sea'})
 t.mock.timers.tick(25000)
 assert.equal(state.waiting,true)
 assert.equal(state.finished,0)
 assert.equal(state.closed,0)
 emit('input_audio_buffer.speech_started',{item_id:'answer'})
 emit('input_audio_buffer.committed',{item_id:'answer'})
 emit('response.created',{response:{id:'last'}})
 emit('output_audio_buffer.started')
 assert.equal(state.audio.muted,true)
 assert.notEqual(state.phase,'speaking')
 emit('response.output_audio_transcript.done',{response_id:'last',transcript:'How should I sign it?'})
 emit('response.done',decision('last'))
 t.mock.timers.tick(500)
 assert.equal(state.question,undefined)
 assert.equal(state.finished,0)
 emit(transcript,{item_id:'answer',transcript:'Bea. Sea colours, but no boats.'})
 assert.deepEqual(state.turns,[...prior,'Who?','Give me a second.','Who?','Bea. Sea colours, but no boats.'])
 t.mock.timers.tick(500)
 assert.equal(state.finished,1)
 assert.equal(state.errors.length,0)
})

test('a late ellipsis on the fifth question needs an answer even if the agent tries to finish',async t=>{
 const {live,state,emit}=setup(t,false,'en',prior)
 await live.start()
 emit('input_audio_buffer.committed',{item_id:'pause'})
 emit('response.done',decision('attempt','finish_interview'))
 t.mock.timers.tick(600)
 emit(transcript,{item_id:'pause',transcript:'…'})
 live.setStyle({theme:'pine'})
 t.mock.timers.tick(25000)
 assert.equal(state.finished,0)
 assert.equal(state.waiting,true)
 assert.equal(state.closed,0)
 emit('input_audio_buffer.committed',{item_id:'answer'})
 emit(transcript,{item_id:'answer',transcript:'For Bea, after all.'})
 emit('response.done',decision('ready','finish_interview'))
 t.mock.timers.tick(500)
 assert.equal(state.finished,1)
 assert.equal(state.turns.at(-1),'For Bea, after all.')
})

test('resuming a full interview does not ask a sixth question and accepts a correction',async t=>{
 const turns=[...prior,'Who?','Bea.']
 const {live,state,emit}=setup(t,false,'en',turns)
 await live.start()
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create'])
 assert.equal(state.phase,'listening')
 emit(transcript,{item_id:'extra',transcript:'Actually, spell it Béa.'})
 emit('response.done',decision('last','finish_interview'))
 t.mock.timers.tick(500)
 assert.equal(state.finished,1)
 assert.deepEqual(state.turns,[...turns,'Who?','Actually, spell it Béa.'])
})

test('a delayed finish or caption from an interrupted reply cannot consume a new correction',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit(transcript,{item_id:'a',transcript:'Mia.'})
 emit('response.created',{response:{id:'old'}})
 emit('output_audio_buffer.started')
 live.interrupt()
 emit('output_audio_buffer.cleared')
 emit('input_audio_buffer.speech_started',{item_id:'b'})
 emit('input_audio_buffer.committed',{item_id:'b'})
 emit(transcript,{item_id:'b',transcript:'Wait, Maya.'})
 emit('response.output_audio_transcript.done',{response_id:'old',transcript:'Any…'})
 emit('response.done',decision('old','finish_interview'))
 t.mock.timers.tick(600)
 assert.equal(state.finished,0)
 assert.equal(state.question,undefined)
 emit('response.created',{response:{id:'new'}})
 emit('response.output_audio_transcript.done',{response_id:'new',transcript:'What should it look like?'})
 emit('output_audio_buffer.started',{response_id:'new'})
 emit('response.done',decision('new'))
 emit(transcript,{item_id:'c',transcript:'A ticket stub.'})
 live.finish()
 t.mock.timers.tick(500)
 assert.deepEqual(state.turns,['Who?','Mia.','Who?','Wait, Maya.','What should it look like?','A ticket stub.'])
 assert.equal(state.finished,1)
})

test('the last caption can arrive before the speech boundary without a ten second false timeout',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit('input_audio_buffer.speech_started',{item_id:'a'})
 live.finish()
 t.mock.timers.tick(600)
 emit(transcript,{item_id:'a',transcript:'Alles Liebe von uns beiden.'})
 emit('input_audio_buffer.committed',{item_id:'a'})
 assert.equal(state.finished,1)
 t.mock.timers.tick(10000)
 assert.deepEqual(state.errors,[])
})

test('empty final speech does not silently generate an incomplete card',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit(transcript,{item_id:'a',transcript:'Mia.'})
 emit('input_audio_buffer.speech_started',{item_id:'b'})
 live.finish()
 emit('input_audio_buffer.speech_stopped',{item_id:'b'})
 emit(transcript,{item_id:'b',transcript:'  '})
 t.mock.timers.tick(10000)
 assert.equal(state.finished,0)
 assert.deepEqual(state.turns,['Who?','Mia.'])
 assert.equal(state.errors.length,1)
 assert.match(state.errors[0].message,/answer/i)
})

test('a missing last transcript times out into writing with completed answers intact',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit(transcript,{item_id:'a',transcript:'Mia.'})
 emit('input_audio_buffer.committed',{item_id:'b'})
 live.finish()
 t.mock.timers.tick(10000)
 assert.equal(state.finished,0)
 assert.equal(state.stopped,1)
 assert.deepEqual(state.turns,['Who?','Mia.'])
 assert.equal(state.errors.length,1)
})

test('one continuous voice interview ends at five distinct questions despite fragmented answers and taps',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 const questions=['Who?','What happened?','Why did it matter?','Which picture?','What should change?']
 const replies=['Bea.','We got lost.','That’s where we met.','Number two.','Keep the route but lose the stamp.']
 const expected=[]
 for(const [i,q] of questions.entries()){
  emit('output_audio_buffer.started')
  emit('response.output_audio_transcript.done',{transcript:q})
  emit('output_audio_buffer.stopped')
  assert.equal(state.question,q)
  assert.equal(state.audio.muted,false)
  live.setStyle({theme:'pine'})
  if(i===2){
   emit(transcript,{item_id:'fragment',transcript:'Well…'})
   expected.push(q,'Well…')
  }
  emit('input_audio_buffer.committed',{item_id:String(i)})
  emit(transcript,{item_id:String(i),transcript:replies[i]})
  expected.push(q,replies[i])
  emit('response.done',decision(String(i)))
 }
 t.mock.timers.tick(1000)
 assert.equal(state.finished,1)
 assert.deepEqual(state.turns,expected)
 assert.deepEqual(state.errors,[])
})

test('talking over a reply retires it even without pressing the interrupt button',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 emit('response.created',{response:{id:'initial'}})
 emit('output_audio_buffer.started')
 emit('input_audio_buffer.speech_started',{item_id:'a'})
 emit('input_audio_buffer.committed',{item_id:'a'})
 emit(transcript,{item_id:'a',transcript:'It’s for Bea.'})
 emit('response.created',{response:{id:'current'}})
 emit('response.done',decision('initial','finish_interview'))
 t.mock.timers.tick(500)
 assert.equal(state.closed,0)
 emit('response.done',decision('current','wait_for_user'))
 t.mock.timers.tick(25000)
 assert.equal(state.waiting,true)
 assert.deepEqual(state.errors,[])
})

for(const first of [true,false]){
 test('a stalled '+(first?'opening':'follow-up')+' releases the mic once and preserves every completed answer',async t=>{
  const {live,state,emit}=setup(t)
  await live.start()
  if(!first){
   emit('output_audio_buffer.started')
   emit('output_audio_buffer.stopped')
   t.mock.timers.tick(25000)
   assert.equal(state.closed,0)
   emit('input_audio_buffer.speech_started',{item_id:'a'})
   t.mock.timers.tick(25000)
   assert.equal(state.closed,0)
   emit('input_audio_buffer.committed',{item_id:'a'})
   emit(transcript,{item_id:'a',transcript:'A postcard for Bea.'})
  }
  t.mock.timers.tick(19999)
  assert.equal(state.closed,0)
  t.mock.timers.tick(300000)
  assert.equal(state.stopped,1)
  assert.equal(state.closed,1)
  assert.equal(state.finished,0)
  assert.equal(state.errors.length,1)
  assert.match(state.errors[0].message,/responding/)
  if(!first)assert.deepEqual(state.turns,['Who?','A postcard for Bea.'])
 })
}

test('a deliberate pause still has the five minute session cutoff and no shorter response timeout',async t=>{
 const {live,state}=setup(t,true)
 await live.start()
 t.mock.timers.tick(299999)
 assert.equal(state.closed,0)
 t.mock.timers.tick(1)
 assert.equal(state.errors.length,1)
 assert.match(state.errors[0].message,/five minutes/)
 assert.equal(state.stopped,1)
})

test('long stories keep the original prompt, stay within the writer’s message size and preserve emoji',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 const story='a'.repeat(2199)+'🧭'+'b'.repeat(15)+' On the way home.'
 emit(transcript,{item_id:'a',transcript:story})
 live.finish()
 t.mock.timers.tick(500)
 assert.equal(state.finished,1)
 assert.ok(state.turns.every(s=>s.length<=2200&&s.isWellFormed()))
 assert.deepEqual(state.turns.filter((_,i)=>!(i%2)),['Who?','Who?'])
 assert.equal(state.turns.filter((_,i)=>i%2).join(''),story)
})

test('the serialized conversation limit includes repeated prompts and escaping',async t=>{
 const {live,state,emit}=setup(t)
 await live.start()
 for(let i=0;i<6;i++)emit(transcript,{item_id:String(i),transcript:'"'.repeat(2100)})
 assert.equal(state.errors.length,1)
 assert.equal(state.finished,0)
 assert.equal(state.turns.length,10)
 assert.ok(JSON.stringify([state.turns,null]).length<=24000)
})

test('voice handoff preserves corrections, photos and the last design without turning taps into dialogue',async t=>{
 const {live,state,emit}=setup(t,false,'de')
 const choice={theme:'pine',lettering:'hand',motion:'fade',design:{motif:'botanical',cover:'print',album:'stack',turn:'fade'}}
 const conversation=[
  {question:'Für wen ist die Karte?',answer:'Für Bea. Unser Lieblingsweg ist der falsche Abzweig am See.'},
  {question:'Welches Bild kommt vorne drauf?',answer:'Bild eins. Nein, das zweite. Kein Boot. Text auf Englisch.'}
 ]
 await live.start()
 for(const [index,line] of conversation.entries()){
  emit('response.output_audio_transcript.done',{transcript:line.question})
  emit('output_audio_buffer.started')
  emit('output_audio_buffer.stopped')
  emit('input_audio_buffer.committed',{item_id:String(index)})
  live.setStyle(index===0?{theme:'sea'}:choice)
 }
 emit(transcript,{item_id:'1',transcript:conversation[1].answer})
 emit('response.done',decision('done','finish_interview'))
 t.mock.timers.tick(500)
 assert.equal(state.finished,0)
 emit(transcript,{item_id:'0',transcript:conversation[0].answer})
 assert.equal(state.finished,1)
 const input=prepareStudio({messages:state.turns,language:'de',template:choice,interview:true,finish:true,ratios:[1.5,0.8]})
 // Inspect the writer request at the model boundary without a paid generation.
 const stop=Error('end of simulation')
 const complete=t.mock.method(engine,'complete',async()=>{throw stop})
 await assert.rejects(designStudio(envKey,input,async()=>{}),stop)
 assert.equal(complete.mock.callCount(),1)
 const writer=complete.mock.calls[0].arguments[2]
 assert.deepEqual(writer.interviewContext,conversation)
 assert.deepEqual(writer.styleHint,choice)
 assert.equal(writer.interfaceLanguage,'de')
 assert.deepEqual(writer.photos,[{number:1,widthOverHeight:1.5},{number:2,widthOverHeight:0.8}])
 assert.equal(writer.canAsk,false)
})
