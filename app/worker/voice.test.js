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
 const voice=dictation({service:'local',automatic:true,draft:'sample',onState:s=>states.push(s),onText:text=>answer=text,onError:assert.fail})
 await voice.start()
 t.mock.timers.tick(500)
 assert.equal(voice.heard(),true)
 volume=0
 t.mock.timers.tick(800);assert.equal(uploads,0)
 t.mock.timers.tick(300)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(uploads,1)
 assert.equal(answer,'For N')
 assert.deepEqual(states,['Allow microphone access…','Listening…','Transcribing…',''])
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
