import {voiceFailure} from './voice.js?v=18'
import {de} from './locale.js?v=1'
import {interviewBudget} from './interview-budget.js'

const disconnected=de?'Die Verbindung wurde unterbrochen. Du kannst weiterschreiben.':'Voice disconnected. You can continue in writing.'
const takeTime=de?'Lass dir Zeit…':'Take your time…'
const listening=de?'Ich höre zu…':'Listening…'
const missedAnswer=de?'Ich habe deine Antwort nicht verstanden. Schreib sie auf oder sprich sie noch einmal ein.':'I missed that answer. You can add it in writing or try voice again.'
const replyDeadline=20000

// A single long story may exceed the writer's per-message limit. Keep the
// pieces under the same prompt so they count as one answer after a restart.
function answerTurns(question,text){
 const result=[]
 while(text.length>2200){
  let end=text.lastIndexOf(' ',2200)
  if(end<1100)end=/[\uD800-\uDBFF]/.test(text[2199])?2199:2200
  result.push(question,text.slice(0,end).trimEnd())
  text=text.slice(end).trimStart()
 }
 result.push(question,text)
 return result
}

function sessionFailure(error,ref){
 const has=code=>error?.code===code||error?.type===code
 if(['insufficient_quota','billing_hard_limit_reached','usage_limit_reached','api_key_spend_limit_exceeded',
  'credit_balance_exhausted','project_spend_limit_exceeded'].some(has))return voiceFailure(503,'provider_quota',ref)
 if(has('rate_limit_exceeded')||has('rate_limit_error'))return voiceFailure(429,'provider_rate_limit',ref)
 const interrupted=voiceFailure(502,'provider_unavailable',ref)
 interrupted.message=de?'Die Verbindung wurde unterbrochen. Prüfe deine Antworten und schreib weiter.':'Voice was interrupted. Check your answers and continue in writing.'
 return interrupted
}

// Audio stays on WebRTC. The data channel carries captions and turn boundaries.
// Input transcripts can arrive *after* the assistant's next question. Associate
// each with the question at speech start and flush in microphone order.
export function liveInterview({draft,question,turns,photos,styleHint=null,request,phase,onQuestion,onTurns,onFinish,onError,waiting=false,onWait,lang=de?'de':'en',onStartup}){
 let ready=false
 let peer,channel,stream,audio,started=false,closed=false,ending=false,micActive=false,connecting,reply,deadline,drain,grace,disconnect
 let current=question,spoken=false,responding=false,responseId,ref,connectedAt,lastInput
 const language=lang==='de'?'de':'en'
 const items=new Map(),history=[...turns],interruptedReplies=new Set()
 const initial=interviewBudget(turns)
 let atLimit=!initial.remaining
 const signal=new AbortController()
 function say(event){
  if(closed)return
  try{channel.send(JSON.stringify(event))}catch{fail(disconnected)}
 }
 function expectReply(){
  clearTimeout(reply)
  reply=setTimeout(()=>fail(de?'Das Sprachgespräch reagiert nicht. Prüfe deine Antworten und schreib weiter.':'Voice isn’t responding. Check your answers and continue in writing.'),replyDeadline)
 }
 function close(){
  if(closed)return
  closed=true
  for(const timer of [connecting,reply,deadline,drain,grace,disconnect])clearTimeout(timer)
  signal.abort()
  stream?.getTracks().forEach(t=>t.stop())
  if(audio){audio.pause();audio.srcObject=null}
  channel?.close();peer?.close()
 }
 function fail(reason){
  if(closed)return
  close()
  // Keep later completed answers even if an earlier transcript never arrived.
  saveAnswers(true)
  const error=reason instanceof Error?reason:Error(reason)
  onError(error.message,error)
 }
 function flush(){
  if(!ending||closed||micActive||grace||disconnect)return
  for(const item of items.values())if(item.text===undefined)return
  if(lastInput&&!lastInput.text&&!lastInput.waited)return fail(missedAnswer)
  close();onFinish()
 }
 function finish(){
  if(closed||ending)return
  ending=true
  clearTimeout(reply)
  stream?.getTracks().forEach(t=>t.enabled=false)
  if(audio)audio.muted=true
  phase('thinking',de?'Gleich fertig…':'Finishing…')
  // Let semantic VAD commit the last utterance, even when End was tapped mid-word.
  grace=setTimeout(()=>{grace=null;flush()},400)
  drain=setTimeout(()=>fail(de?'Deine letzte Antwort ist nicht angekommen. Prüfe den Verlauf und schreib den Rest.':'The last answer didn’t come through. Check the conversation and finish in writing.'),10000)
 }
 function waitForSpeaker(){
  clearTimeout(reply)
  if(lastInput)lastInput.waited=true
  onWait?.();phase('listening',takeTime)
 }
 function autoFinish(){
  if(!lastInput||lastInput.waited||ending||micActive)return
  // The model's decision can precede the transcript. A placeholder is not
  // a final answer. Leave the mic open until we can tell the difference.
  if(lastInput.text===undefined){
   lastInput.pendingFinish=true
   clearTimeout(reply)
   reply=setTimeout(()=>fail(missedAnswer),10000)
  }else if(/^[.\s…]+$/u.test(lastInput.text))waitForSpeaker()
  else finish()
 }
 function capture(id){
  if(!items.has(id)){
   lastInput={question:current}
   items.set(id,lastInput)
   // VAD can trigger a spoken reply before the transcript reaches us. Count
   // the prompt now, keeping fragments of the same answer under one question.
   if(!atLimit){
    const prompts=[...turns]
    for(const item of items.values())prompts.push(item.question,'')
    atLimit=!interviewBudget(prompts).remaining
    if(atLimit&&audio)audio.muted=true
   }
  }
  return items.get(id)
 }
 function saveAnswers(interrupted=false){
  for(const entry of items.values()){
   if(entry.text===undefined&&!interrupted)break
   if(entry.saved||!entry.text)continue
   const parts=answerTurns(entry.question,entry.text)
   if(history.length+parts.length>120||JSON.stringify([[...history,...parts],null]).length>24000){
    if(interrupted)continue
    return de?'Das Gespräch hat die maximale Länge erreicht. Prüfe vor dem Abschluss deine Antworten.':'There’s no more room in this interview. Check the answers before finishing.'
   }
   entry.saved=true
   history.push(...parts)
   onTurns([...history])
  }
 }
 function receive(e){
  if(closed)return
  switch(e.type){
   case 'input_audio_buffer.speech_started':
    clearTimeout(reply)
    if(responding&&responseId)interruptedReplies.add(responseId)
    micActive=true;capture(e.item_id)
    if(!ending)phase('listening',listening)
    break
   case 'input_audio_buffer.speech_stopped':
   case 'input_audio_buffer.committed':
    micActive=false;capture(e.item_id)
    if(!ending){
     expectReply()
     phase('thinking',de?'Ich überlege…':'Thinking…')
    }
    flush()
    break
   case 'conversation.item.input_audio_transcription.completed':{
    const item=capture(e.item_id)
    if(item.text!==undefined)return
    item.text=e.transcript?.trim()||''
    const problem=saveAnswers()
    if(problem)return fail(problem)
    if(item===lastInput&&item.pendingFinish)autoFinish()
    flush();break
   }
   case 'response.output_audio_transcript.done':
    if(!ending&&!micActive&&!atLimit&&!interruptedReplies.has(e.response_id)&&e.transcript?.trim()){
     current=e.transcript.trim().slice(0,600)
     onQuestion(current)
    }
    break
   case 'output_audio_buffer.started':
    if(atLimit||micActive||interruptedReplies.has(e.response_id))break
    clearTimeout(reply)
    spoken=true
    if(!ending)phase('speaking',de?'Ich spreche…':'Speaking…')
    if(!ending&&connectedAt!==undefined){
     const ms=Math.round(performance.now()-connectedAt)
     connectedAt=undefined
     try{onStartup?.(ms)}catch{}
    }
    break
   case 'output_audio_buffer.cleared':
   case 'output_audio_buffer.stopped':
    spoken=false
    if(!ending&&!atLimit)phase('listening',listening)
    break
   case 'response.created':responding=true;responseId=e.response?.id;break
   case 'response.done':
    if(!e.response?.id||e.response.id===responseId)responding=false
    if(interruptedReplies.has(e.response?.id))break
    if(e.response?.status==='failed')return fail(sessionFailure(e.response.status_details?.error,ref))
    if(e.response?.status==='completed'&&!ending&&!micActive){
     const calls=e.response.output?.filter(o=>o.type==='function_call')||[]
     const wait=calls.find(o=>o.name==='wait_for_user')
     if(wait){
      // Acknowledge the call without creating a response. VAD will wake the agent.
      say({type:'conversation.item.create',item:{type:'function_call_output',call_id:wait.call_id,output:'Waiting silently.'}})
      if(!closed)waitForSpeaker()
     }else if(atLimit||calls.some(o=>o.name==='finish_interview'))autoFinish()
    }
    break
   case 'conversation.item.input_audio_transcription.failed':
    fail(missedAnswer)
    break
   case 'error':
    if(e.error?.code==='response_cancel_not_active')break
    fail(sessionFailure(e.error,ref))
  }
 }
 // Prepare the local SDP while the browser opens the microphone. No audio
 // or network request leaves the browser until a real track is attached.
 async function prepare(track){
  const pc=peer=new RTCPeerConnection()
  let sender
  if(track)pc.addTrack(track,stream)
  else sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender
  channel=pc.createDataChannel('oai-events')
  const offer=await pc.createOffer()
  if(!closed&&!ending)await pc.setLocalDescription(offer)
  return {offer,sender}
 }
 async function start(){
  if(started||closed||ending)return
  started=true
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return fail(de?'Dieser Browser unterstützt kein Sprachgespräch. Wechsel zum Schreiben oder nutze einen anderen Browser.':'This browser can’t start live voice. Try a browser with microphone support.')
   phase('waiting',de?'Mikrofon freigeben…':'Allow microphone access…')
   const preparing=RTCPeerConnection.prototype.addTransceiver?prepare().catch(()=>null):null
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(closed||ending){stream.getTracks().forEach(t=>t.stop());stream=null;return}
   // Exclude the permission prompt and deliberate silence on a resumed wait.
   if(!waiting&&!atLimit)connectedAt=performance.now()
   phase('waiting',de?'Verbindung wird aufgebaut…':'Connecting…')
   connecting=setTimeout(()=>fail(de?'Der Verbindungsaufbau dauert zu lange. Versuch es noch einmal oder schreib weiter.':'Voice took too long to connect. Try again or keep writing.'),replyDeadline)
   const track=stream.getAudioTracks()[0]
   track.onended=()=>fail(de?'Das Mikrofon ist aus. Prüfe deine Antworten und schreib weiter.':'The microphone stopped. Check your answers and continue in writing.')
   let prepared=await preparing
   if(closed||ending)return
   if(prepared){
    try{await prepared.sender.replaceTrack(track)}catch{prepared=null}
    if(closed||ending)return
   }
   if(!prepared){
    // Older browsers may support only the original addTrack path.
    peer?.close();channel=null
    prepared=await prepare(track)
    if(closed||ending)return
   }
   audio=new Audio();audio.autoplay=true;audio.muted=atLimit
   peer.ontrack=({streams,track})=>{
    if(closed)return
    audio.srcObject=streams[0]||new MediaStream([track])
    audio.play().catch(()=>fail(de?'Erlaube die Audiowiedergabe auf dieser Seite und versuch es noch einmal.':'Allow audio playback for this page, then try voice again.'))
   }
   peer.onconnectionstatechange=()=>{
    if(closed)return
    clearTimeout(disconnect);disconnect=null
    if(peer.connectionState==='failed'||peer.connectionState==='closed')return fail(disconnected)
    if(peer.connectionState==='disconnected')disconnect=setTimeout(()=>fail(disconnected),4000)
    else flush()
   }
   channel.onerror=channel.onclose=()=>fail(de?'Das Sprachgespräch ist beendet. Prüfe deine Antworten oder schreib weiter.':'The voice session ended. Review your answers or continue in writing.')
   channel.onmessage=event=>{try{receive(JSON.parse(event.data))}catch{fail(de?'Die Sprachantwort konnte nicht geladen werden. Du kannst weiterschreiben.':'Couldn’t read a voice reply. You can continue in writing.')}}
   channel.onopen=()=>{
    if(closed||ending)return
    clearTimeout(connecting)
    deadline=setTimeout(()=>fail(de?'Die fünf Minuten für das Gespräch sind um. Prüfe vor dem Abschluss deine Antworten.':'This voice session reached five minutes. Review your answers before finishing.'),300000)
    phase('waiting',de?'Gleich geht’s los…':'Starting…')
    say({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',
     text:JSON.stringify({priorQuestionsAndAnswers:turns,remainingQuestions:initial.remaining,photoCount:photos,currentQuestion:question,styleHint})}]}})
    ready=true
    if(waiting||atLimit)phase('listening',waiting?takeTime:listening)
    else{
     expectReply()
     say({type:'response.create',response:{instructions:language==='de'&&!turns.length?
      'Ask the current question in natural German using informal du. No introduction.':
      'Open naturally with the current question in its language. No introduction.'}})
    }
   }
   const result=await request('realtime',{draft,offer:prepared.offer.sdp,language},signal.signal)
   // Only the app's handshake can supply a reference, never a data channel event.
   ref=result.ref
   if(!closed&&!ending)await peer.setRemoteDescription({type:'answer',sdp:result.answer})
  }catch(error){
   fail(error?.status?voiceFailure(error.status,error.code,error.ref):
    error?.name==='NotAllowedError'?(de?'Erlaube dieser Seite den Zugriff auf dein Mikrofon.':'Allow the microphone for this site to use voice.'):
    de?'Das Sprachgespräch konnte nicht starten. Schreib weiter oder versuch es noch einmal.':'Couldn’t connect live voice. You can continue in writing or try again.')
  }
 }
 function interrupt(){
  if(!spoken||closed||ending||channel.readyState!=='open')return
  if(responding){
   if(responseId)interruptedReplies.add(responseId)
   say({type:'response.cancel'})
  }
  say({type:'output_audio_buffer.clear'})
 }
 // A tap updates context without interrupting the speaker or adding a
 // fabricated answer to the transcript. During setup the initial item carries it.
 function setStyle(choice){
  if(closed||ending)return
  styleHint=choice??null
  if(ready)say({type:'conversation.item.create',item:{type:'message',role:'user',content:[
   {type:'input_text',text:JSON.stringify({styleHint})}
  ]}})
 }
 return {start,close,finish,interrupt,setStyle}
}
