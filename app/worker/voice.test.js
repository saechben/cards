import test from 'node:test'
import assert from 'node:assert/strict'
import {dictation,speak} from '../public/make/voice.js'

function install(t,key,value,target=globalThis){
 const previous=Object.getOwnPropertyDescriptor(target,key)
 Object.defineProperty(target,key,{value,configurable:true})
 t.after(()=>previous?Object.defineProperty(target,key,previous):delete target[key])
}
test('spoken prompts wait for the voice and cancelled prompts never start listening',t=>{
 let utterance,starts=0
 install(t,'window',{speechSynthesis:{speak:u=>{utterance=u},cancel:()=>utterance.onend()}})
 install(t,'SpeechSynthesisUtterance',class{})
 speak('Wie soll die Karte aussehen?',()=>starts++)
 assert.equal(utterance.lang,'de-DE')
 assert.equal(starts,0)
 utterance.onend();utterance.onerror()
 assert.equal(starts,1)
 const cancel=speak('Who is it for?',()=>starts++)
 cancel();utterance.onend()
 assert.equal(starts,1)
})
test('silence submits recorded audio once without SpeechRecognition and releases the mic before upload',async t=>{
 t.mock.timers.enable({apis:['setInterval','Date']})
 let volume=.08,uploads=0,released=0,answer
 class Recorder{
  static isTypeSupported(s){return s==='audio/webm'}
  start(){this.state='recording'}
  stop(){
   this.state='inactive'
   this.ondataavailable({data:new Blob(['mock'])})
   this.onstop()
  }
 }
 class Meter{
  resume(){return Promise.resolve()}
  close(){return Promise.resolve()}
  createMediaStreamSource(){return {connect(){}}}
  createAnalyser(){return {getFloatTimeDomainData:a=>a.fill(volume)}}
 }
 install(t,'MediaRecorder',Recorder);install(t,'AudioContext',Meter)
 install(t,'window',{MediaRecorder:Recorder,AudioContext:Meter})
 install(t,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[{stop(){released++}}]})},navigator)
 install(t,'fetch',async(url,{body})=>{
  uploads++;assert.equal(released,1)
  assert.equal(body.type,'audio/webm')
  assert.equal(url,'/api/voice?draft=sample')
  return Response.json({text:'For N'})
 })
 const states=[]
 const voice=dictation({service:'local',automatic:true,draft:'sample',onState:(s,listening=false)=>states.push([s,listening]),onText:text=>answer=text,onError:assert.fail})
 await voice.start()
 t.mock.timers.tick(500)
 assert.equal(voice.heard(),true)
 volume=0
 t.mock.timers.tick(800);assert.equal(uploads,0)
 t.mock.timers.tick(300)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(uploads,1)
 assert.equal(answer,'For N')
 assert.deepEqual(states,[['Allow microphone access…',false],['Listening…',true],['Transcribing…',false],['',false]])
})
test('switching to text while waiting for permission releases the late stream',async t=>{
 let released=false
 install(t,'window',{MediaRecorder:true})
 install(t,'MediaRecorder',{isTypeSupported:()=>true})
 install(t,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[{stop(){released=true}}]})},navigator)
 const voice=dictation({service:'hosted',onState:()=>{},onError:assert.fail,onText:assert.fail})
 const pending=voice.start()
 voice.cancel();await pending
 assert.ok(released)
})
test('local questions play the prepared audio and cancelled playback does not open a microphone',t=>{
 let audio,starts=0
 install(t,'Audio',class{
  constructor(src){audio=this;this.src=src}
  play(){return Promise.resolve()}
  pause(){}
 })
 speak('Who?',()=>starts++,'opening')
 assert.equal(audio.src,'/local-voice/opening.wav')
 audio.onended()
 assert.equal(starts,1)
 const stop=speak('Style?',()=>starts++,'style')
 stop();audio.onended()
 assert.equal(starts,1)
})

function hostedNote(t,respond){
 const state={uploads:0,released:0,errors:[],text:[],states:[]}
 const track={stop(){state.released++}}
 class Recorder{
  static isTypeSupported(){return true}
  start(){this.state='recording'}
  stop(){
   this.state='inactive'
   this.ondataavailable({data:new Blob(['mock audio'])})
   state.done=this.onstop()
  }
 }
 install(t,'MediaRecorder',Recorder)
 install(t,'window',{MediaRecorder:Recorder})
 install(t,'mediaDevices',{getUserMedia:async()=>({getTracks:()=>[track]})},navigator)
 install(t,'fetch',async(url,{signal})=>{
  state.uploads++;state.signal=signal
  return respond(signal)
 })
 const voice=dictation({service:'hosted',draft:'sample',onState:s=>state.states.push(s),
  onText:text=>state.text.push(text),onError:(message,error)=>state.errors.push({message,error})})
 t.after(()=>voice.cancel())
 return {state,voice,track}
}
for(const [status,code,copy] of [
 [401,undefined,/sign in/i],[429,'local_limit',/limit/],[429,'provider_rate_limit',/busy/],
 [503,'provider_quota',/AI limit/],[504,'provider_timeout',/too long/],[502,'unknown',/unavailable/]
]){
 test('dictation reports a safe '+status+' error for '+(code||'a non-JSON sign-in response')+' without retrying',async t=>{
  const headers={'X-Dearly-Ref':status===502?'bad reference':'012345abcdef'}
  const {voice,state}=hostedNote(t,()=>code?Response.json({error:'private data',code,ref:'aaaaaaaaaaaa'},{status,headers}):
   new Response('<html>private data</html>',{status,headers}))
  await voice.start();voice.stop();await state.done
  assert.equal(state.errors.length,1)
  const {message,error}=state.errors[0]
  assert.equal(error.status,status)
  assert.equal(error.ref,status===502?undefined:'012345abcdef')
  assert.equal(error.code,code==='unknown'?undefined:code)
  assert.equal(message,error.message)
  assert.match(message,copy)
  assert.doesNotMatch(message,/private|html/)
  assert.equal(state.uploads,1);assert.equal(state.released,1)
  assert.equal(state.states.at(-1),'')
  assert.deepEqual(state.text,[])
 })
}
test('cancelling while recording discards audio and releases the mic without uploading',async t=>{
 const {voice,state}=hostedNote(t,assert.fail)
 await voice.start();voice.cancel();voice.cancel();await state.done
 assert.equal(state.uploads,0);assert.equal(state.released,1)
 assert.deepEqual(state.errors,[]);assert.deepEqual(state.text,[])
})
test('cancelling while transcribing ignores a late reply',async t=>{
 const pending=Promise.withResolvers()
 const {voice,state}=hostedNote(t,()=>pending.promise)
 await voice.start();voice.stop();voice.cancel()
 assert.equal(state.signal.aborted,true)
 pending.resolve(Response.json({text:'late text'}));await state.done
 assert.equal(state.uploads,1);assert.equal(state.released,1)
 assert.deepEqual(state.errors,[]);assert.deepEqual(state.text,[])
})
test('transcription times out once and does not send more audio',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const {voice,state}=hostedNote(t,signal=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('private error')))))
 await voice.start();voice.stop()
 t.mock.timers.tick(60000)
 await state.done
 assert.equal(state.uploads,1);assert.equal(state.errors.length,1)
 assert.equal(state.errors[0].error.status,504)
 assert.match(state.errors[0].message,/too long/)
 assert.equal(state.states.at(-1),'')
})
