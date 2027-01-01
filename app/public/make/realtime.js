import {voiceFailure} from './voice.js?v=18'
import {de} from './locale.js?v=1'
import {interviewBudget} from './interview-budget.js'
import {planFrom as cardPlan} from './plan.js'

const disconnected=de?'Die Verbindung wurde unterbrochen. Du kannst weiterschreiben.':'Voice disconnected. You can continue in writing.'
const takeTime=de?'Lass dir Zeit…':'Take your time…'
const listening=de?'Ich höre zu…':'Listening…'
const missedAnswer=de?'Ich habe deine Antwort nicht verstanden. Schreib sie auf oder sprich sie noch einmal ein.':'I missed that answer. You can add it in writing or try voice again.'
const replyDeadline=20000

function argumentsOf(call){
 try{return JSON.parse(call?.arguments)||{}}catch{return {}}
}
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
export function liveInterview({draft,question,turns,photos,styleHint=null,request,phase,onQuestion,onTurns,onFinish,onError,onReview,revisionPlan,waiting=false,onWait,lang=de?'de':'en',onStartup}){
 let ready=false
 let peer,channel,stream,audio,started=false,closed=false,ending=false,micActive=false,connecting,reply,deadline,drain,grace,disconnect
 let current=question,spoken=false,responding=false,responseId,ref,connectedAt,lastInput
 let caption,reviewing,reviewSequence=0,skippedAudio=false
 const played=new Set()
 const language=lang==='de'?'de':'en'
 const items=new Map(),history=[...turns],interruptedReplies=new Set()
 const initial=interviewBudget(turns)
 const revision=cardPlan(revisionPlan)
 // A sender-requested correction is one open turn, even after the normal
 // interview limit. Keep the whole history without starting a new interview.
 const remaining=revision?1:initial.remaining
 let atLimit=!remaining
 const signal=new AbortController()
 function say(event){
  if(closed)return
  try{channel.send(JSON.stringify(event))}catch{fail(disconnected,'voice_transport')}
 }
 function expectReply(){
  clearTimeout(reply)
  reply=setTimeout(()=>fail(de?'Das Sprachgespräch reagiert nicht. Prüfe deine Antworten und schreib weiter.':'Voice isn’t responding. Check your answers and continue in writing.',reviewing?'voice_review_timeout':'voice_reply_timeout'),replyDeadline)
 }
 function releaseMic(){
  stream?.getTracks().forEach(track=>{track.onended=null;track.stop()})
  stream=null
 }
 function close(){
  if(closed)return
  closed=true
  for(const timer of [connecting,reply,deadline,drain,grace,disconnect])clearTimeout(timer)
  signal.abort()
  releaseMic()
  if(audio){audio.pause();audio.srcObject=null}
  channel?.close();peer?.close()
 }
 function finishReview(){
  if(closed)return
  close()
  onFinish()
 }
 function fail(reason,stage='voice'){
  if(closed)return
  if(reviewing?.presented)return finishReview()
  close()
  // Keep later completed answers even if an earlier transcript never arrived.
  saveAnswers(true)
  const error=reason instanceof Error?reason:Error(reason)
  error.voiceStage=stage
  onError(error.message,error)
 }
 function flush(){
  if(!ending||closed||micActive||grace||disconnect)return
  for(const item of items.values())if(item.text===undefined)return
  if(lastInput&&!lastInput.text&&!lastInput.waited)return fail(missedAnswer,'voice_transcript')
  close();onFinish()
 }
 function finish(){
  if(closed||ending)return
  if(reviewing?.presented)return finishReview()
  ending=true
  clearTimeout(reply);clearTimeout(grace)
  stream?.getTracks().forEach(t=>t.enabled=false)
  if(audio)audio.muted=true
  phase('thinking',de?'Gleich fertig…':'Finishing…')
  // Let semantic VAD commit the last utterance, even when End was tapped mid-word.
  grace=setTimeout(()=>{grace=null;flush()},400)
  drain=setTimeout(()=>fail(de?'Deine letzte Antwort ist nicht angekommen. Prüfe den Verlauf und schreib den Rest.':'The last answer didn’t come through. Check the conversation and finish in writing.','voice_transcript'),10000)
 }
 function waitForSpeaker(){
  clearTimeout(reply)
  if(lastInput)lastInput.waited=true
  onWait?.();phase('listening',takeTime)
 }
 function acknowledge(call,output){
  if(call?.call_id)say({type:'conversation.item.create',item:{type:'function_call_output',call_id:call.call_id,output}})
 }
 function beginReview(plan){
  if(reviewing||closed||ending)return
  // Keep the last answer intact when End is tapped mid-word. Only the app
  // can request another response while outstanding captions are arriving.
  reviewing={plan,next:plan?'present':'plan',draining:!!grace}
  audio.muted=true
  if(skippedAudio)say({type:'output_audio_buffer.clear'})
  if(!plan||micActive||[...items.values()].some(item=>item.text===undefined)){
   say({type:'session.update',session:{type:'realtime',audio:{input:{turn_detection:{
    type:'semantic_vad',eagerness:'low',interrupt_response:false,create_response:false
   }}}}})
  }
  if(!micActive)expectReply()
  advanceReview()
 }
 function review(){
  if(closed||ending||reviewing)return
  if(!onReview||!ready)return finish()
  // End may be tapped just before the last speech_started arrives.
  interrupt(true)
  grace=setTimeout(()=>{grace=null;reviewing.draining=false;advanceReview()},400)
  beginReview()
 }
 function advanceReview(){
  if(!reviewing?.next||closed||ending||grace||micActive||disconnect)return
  for(const item of items.values())if(item.text===undefined)return
  if(!history.length||lastInput&&!lastInput.text&&!lastInput.waited)return finish()
  const kind=reviewing.next
  reviewing.next=null
  const key=String(++reviewSequence)
  reviewing.pending={kind,key}
  const response={metadata:{review:key},tool_choice:'none'}
  if(kind==='plan'){
   response.tool_choice={type:'function',name:'finish_interview'}
   response.instructions='The interview questions are over. Silently propose the complete story and design in the conversation language. Use the latest corrections and style choice, keep any exclusions and never invent facts or assume photo contents.'
   phase('thinking',de?'Ich überlege…':'Thinking…')
  }else{
   // From here the session is output-only. Release the actual capture
   // device before rendering. Late input events cannot revise the draft.
   reviewing.presented=true
   releaseMic()
   onReview({...reviewing.plan})
   say({type:'session.update',session:{type:'realtime',audio:{input:{turn_detection:null}}}})
   if(closed)return
   response.instructions='Read the two sentences of the latest proposed story and design exactly once, in their original language. No questions, labels, introduction or farewell. Do not ask for a reply. The sender will use buttons on screen.'
   audio.muted=false
  }
  expectReply()
  say({type:'response.create',response})
 }
 function reviewResult(response,calls){
  const active=reviewing.pending
  if(!active||active.key!==response.metadata?.review)return
  // response.done is generated before the end of actual audio playback.
  if(active.kind==='present')return
  reviewing.pending=null
  const call=calls.length===1&&calls[0]
  if(!call||call.name!=='finish_interview')return finish()
  reviewing.plan=cardPlan(argumentsOf(call))
  if(!reviewing.plan)return finish()
  acknowledge(call,JSON.stringify(reviewing.plan))
  reviewing.next='present'
  advanceReview()
 }
 function autoFinish(call){
  if(!lastInput||lastInput.waited||ending||micActive)return
  // The model's decision can precede the transcript. A placeholder is not
  // a final answer. Leave the mic open until we can tell the difference.
  if(lastInput.text===undefined){
   lastInput.pendingFinish={call}
   clearTimeout(reply)
   reply=setTimeout(()=>fail(missedAnswer,'voice_transcript'),10000)
  }else if((onReview&&!lastInput.text)||/^[.\s…]+$/u.test(lastInput.text))waitForSpeaker()
  else if(onReview)beginReview(cardPlan(argumentsOf(call)))
  else finish()
 }
 function capture(id){
  if(!items.has(id)){
   // Before playback begins, additional speech belongs to the interview.
   // Preserve it for recovery and discard the now outdated proposal.
   if(reviewing&&!reviewing.draining&&!reviewing.presented){
    reviewing.pending=null
    reviewing.plan=null
    reviewing.next='plan'
   }
   lastInput={question:current}
   items.set(id,lastInput)
   // VAD can trigger a spoken reply before the transcript reaches us. Count
   // the prompt now, keeping fragments of the same answer under one question.
   if(!atLimit&&!reviewing){
    const prompts=[...turns]
    for(const item of items.values())prompts.push(item.question,'')
    atLimit=!!revision||!interviewBudget(prompts).remaining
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
 // Captions can precede playback. Until both arrive, any continuation still
 // belongs to the prompt the sender actually heard.
 function presentQuestion(text){
  current=text
  onQuestion(text)
 }
 function receive(e){
  if(closed)return
  if(reviewing?.presented&&(e.type.startsWith('input_audio_buffer.')||e.type.startsWith('conversation.item.input_audio_transcription.')))return
  switch(e.type){
   case 'input_audio_buffer.speech_started':
    clearTimeout(reply)
    if(caption?.id)interruptedReplies.add(caption.id)
    caption=null
    spoken=false
    if(responding&&responseId)interruptedReplies.add(responseId)
    micActive=true;capture(e.item_id)
    if(!ending)phase('listening',listening)
    break
   case 'input_audio_buffer.speech_stopped':
   case 'input_audio_buffer.committed':
    micActive=false;capture(e.item_id)
    if(!ending&&(!reviewing||reviewing.next)){
     expectReply()
     phase('thinking',de?'Ich überlege…':'Thinking…')
     advanceReview()
    }
    flush()
    break
   case 'conversation.item.input_audio_transcription.completed':{
    const item=capture(e.item_id)
    if(item.text!==undefined)return
    item.text=e.transcript?.trim()||''
    const problem=saveAnswers()
    if(problem)return fail(problem)
    if(item===lastInput&&item.pendingFinish)autoFinish(item.pendingFinish.call)
    advanceReview()
    flush();break
   }
   case 'response.output_audio_transcript.done':
    if(!ending&&!micActive&&!atLimit&&!reviewing&&!interruptedReplies.has(e.response_id)&&e.transcript?.trim()){
     const text=e.transcript.trim().slice(0,600)
     const id=e.response_id??responseId
     if(id?played.has(id):spoken)presentQuestion(text)
     else caption={id,text}
    }
    break
   case 'output_audio_buffer.started':{
    const id=e.response_id??responseId
    if(ending||micActive||interruptedReplies.has(id))break
    if(reviewing){
     const active=reviewing.pending
     if(!active||active.id!==id||audio.muted)break
     active.started=true
     if(active.kind==='present'){
      clearTimeout(reply)
      reply=setTimeout(finishReview,60000)
      break
     }
    }else{
     if(atLimit){skippedAudio=true;break}
     if(id)played.add(id)
     if(caption&&caption.id===id){presentQuestion(caption.text);caption=null}
    }
    clearTimeout(reply)
    spoken=true
    phase('speaking',de?'Ich spreche…':'Speaking…')
    if(connectedAt!==undefined){
     const ms=Math.round(performance.now()-connectedAt)
     connectedAt=undefined
     try{onStartup?.(ms)}catch{}
    }
    break
   }
   case 'output_audio_buffer.cleared':
   case 'output_audio_buffer.stopped':
    skippedAudio=false
    if(reviewing){
     const active=reviewing.pending
     if(active?.kind==='present'&&active.id&&active.id===e.response_id)return finishReview()
     break
    }
    spoken=false
    if(!ending&&!atLimit)phase('listening',listening)
    break
   case 'response.created':
    responding=true;responseId=e.response?.id
    if(reviewing?.pending&&reviewing.pending.key===e.response?.metadata?.review)reviewing.pending.id=responseId
    break
   case 'response.done':
    if(!e.response?.id||e.response.id===responseId)responding=false
    if(interruptedReplies.has(e.response?.id))break
    if(e.response?.status==='failed')return fail(sessionFailure(e.response.status_details?.error,ref),'voice_provider')
    if(e.response?.status==='completed'&&!ending&&!micActive){
     const calls=e.response.output?.filter(o=>o.type==='function_call')||[]
     if(reviewing)return reviewResult(e.response,calls)
     const wait=calls.find(o=>o.name==='wait_for_user')
     const done=calls.find(o=>o.name==='finish_interview')
     if(wait){
      // Acknowledge the call without creating a response. VAD will wake the agent.
      acknowledge(wait,'Waiting silently.')
      if(!closed)waitForSpeaker()
     }else if(atLimit||done){
      if(onReview&&done){
       const plan=cardPlan(argumentsOf(done))
       acknowledge(done,plan?JSON.stringify(plan):'Please propose a short story and design.')
      }
      autoFinish(done)
     }
    }
    break
   case 'conversation.item.input_audio_transcription.failed':
    fail(missedAnswer,'voice_transcript')
    break
   case 'error':
    if(e.error?.code==='response_cancel_not_active')break
    fail(sessionFailure(e.error,ref),'voice_provider')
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
   if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return fail(de?'Dieser Browser unterstützt kein Sprachgespräch. Wechsel zum Schreiben oder nutze einen anderen Browser.':'This browser can’t start live voice. Try a browser with microphone support.','voice_connect')
   phase('waiting',de?'Mikrofon freigeben…':'Allow microphone access…')
   const preparing=RTCPeerConnection.prototype.addTransceiver?prepare().catch(()=>null):null
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(closed||ending){stream.getTracks().forEach(t=>t.stop());stream=null;return}
   // Exclude the permission prompt and deliberate silence on a resumed wait.
   if(!waiting&&!atLimit)connectedAt=performance.now()
   phase('waiting',de?'Verbindung wird aufgebaut…':'Connecting…')
   connecting=setTimeout(()=>fail(de?'Der Verbindungsaufbau dauert zu lange. Versuch es noch einmal oder schreib weiter.':'Voice took too long to connect. Try again or keep writing.','voice_connect'),replyDeadline)
   const track=stream.getAudioTracks()[0]
   track.onended=()=>fail(de?'Das Mikrofon ist aus. Prüfe deine Antworten und schreib weiter.':'The microphone stopped. Check your answers and continue in writing.','voice_microphone')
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
    audio.play().catch(()=>fail(de?'Erlaube die Audiowiedergabe auf dieser Seite und versuch es noch einmal.':'Allow audio playback for this page, then try voice again.','voice_playback'))
   }
   peer.onconnectionstatechange=()=>{
    if(closed)return
    clearTimeout(disconnect);disconnect=null
    if(peer.connectionState==='failed'||peer.connectionState==='closed')return fail(disconnected,'voice_transport')
    if(peer.connectionState==='disconnected')disconnect=setTimeout(()=>fail(disconnected,'voice_transport'),4000)
    else {flush();advanceReview()}
   }
   channel.onerror=channel.onclose=()=>fail(de?'Das Sprachgespräch ist beendet. Prüfe deine Antworten oder schreib weiter.':'The voice session ended. Review your answers or continue in writing.','voice_transport')
   channel.onmessage=event=>{try{receive(JSON.parse(event.data))}catch{fail(de?'Die Sprachantwort konnte nicht geladen werden. Du kannst weiterschreiben.':'Couldn’t read a voice reply. You can continue in writing.','voice_event')}}
   channel.onopen=()=>{
    if(closed||ending)return
    clearTimeout(connecting)
    deadline=setTimeout(()=>fail(de?'Die fünf Minuten für das Gespräch sind um. Prüfe vor dem Abschluss deine Antworten.':'This voice session reached five minutes. Review your answers before finishing.','voice_limit'),300000)
    phase('waiting',de?'Gleich geht’s los…':'Starting…')
    say({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',
     text:JSON.stringify({priorQuestionsAndAnswers:turns,remainingQuestions:remaining,photoCount:photos,currentQuestion:question,styleHint,revisionPlan:revision||undefined})}]}})
    ready=true
    if(atLimit&&onReview&&!waiting)beginReview()
    else if(waiting||atLimit)phase('listening',waiting?takeTime:listening)
    else{
     expectReply()
     say({type:'response.create',response:{instructions:revision?
      'Use the previous conversation and revisionPlan as context. Ask only what the sender wants to change in the conversation language. Do not repeat the proposal or restart the interview. Wait for their answer before proposing a revised plan.':
      language==='de'&&!turns.length?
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
    de?'Das Sprachgespräch konnte nicht starten. Schreib weiter oder versuch es noch einmal.':'Couldn’t connect live voice. You can continue in writing or try again.',
    error?.name==='NotAllowedError'?'voice_microphone':'voice_connect')
  }
 }
 function interrupt(includingSilent=false){
  if(reviewing?.presented||(!spoken&&!includingSilent)||closed||ending||channel.readyState!=='open')return
  if(responding||(includingSilent&&reviewing?.pending)){
   if(responding&&responseId)interruptedReplies.add(responseId)
   say({type:'response.cancel'})
  }
  if(reviewing)reviewing.pending=null
  if(spoken)say({type:'output_audio_buffer.clear'})
  spoken=false
  if(reviewing)phase('listening',listening)
 }
 // Lock the design when the sender is reading it.
 function setStyle(choice){
  if(closed||ending||reviewing?.presented)return
  styleHint=choice??null
  if(ready)say({type:'conversation.item.create',item:{type:'message',role:'user',content:[
   {type:'input_text',text:JSON.stringify({styleHint})}
  ]}})
  if(reviewing){
   interrupt(true)
   reviewing.plan=null
   reviewing.pending=null
   reviewing.next='plan'
   advanceReview()
  }
 }
 return {start,close,finish,review,interrupt,setStyle}
}
