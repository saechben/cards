import test from 'node:test'
import assert from 'node:assert/strict'
import {services} from '../dev.mjs'
import worker from './index.js'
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
function setup(t,waiting=false){
 t.mock.timers.enable({apis:['setTimeout']})
 function install(target,name,value){
  const before=Object.getOwnPropertyDescriptor(target,name)
  Object.defineProperty(target,name,{value,configurable:true})
  t.after(()=>before?Object.defineProperty(target,name,before):delete target[name])
 }
 const state={sent:[],closed:0,stopped:0,finished:0,errors:[]}
 const ch={readyState:'open',send:x=>state.sent.push(JSON.parse(x)),close:()=>ch.onclose()}
 const track={stop:()=>state.stopped++}
 class Peer{
  createDataChannel(){return ch}
  addTrack(){}
  async createOffer(){return {sdp:'offer'}}
  async setLocalDescription(){}
  async setRemoteDescription(){ch.onopen()}
  close(){state.closed++}
 }
 install(globalThis,'window',{RTCPeerConnection:Peer});install(globalThis,'RTCPeerConnection',Peer)
 install(globalThis,'Audio',class{pause(){}})
 install(navigator,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})})
 const live=liveInterview({waiting,draft:'id',turns:[],question:'Who?',photos:2,phase:()=>{},
  request:async()=>({answer:'sdp'}),onTurns:t=>state.turns=t,onQuestion:q=>state.question=q,
  onFinish:()=>state.finished++,onError:m=>state.errors.push(m)})
 t.after(()=>live.close())
 return {state,live,emit:(type,extras)=>ch.onmessage({data:JSON.stringify({type,...extras})})}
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
 const {live,state}=setup(t,true)
 await live.start()
 assert.deepEqual(state.sent.map(e=>e.type),['conversation.item.create'])
 assert.equal(state.finished,0)
})
