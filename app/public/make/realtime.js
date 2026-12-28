// Audio stays on WebRTC. The data channel carries captions and turn boundaries.
// Input transcripts can arrive *after* the assistant's next question. Associate
// each with the question at speech start and flush in microphone order.
export function liveInterview({draft,question,turns,photos,request,phase,onQuestion,onTurns,onFinish,onError,waiting=false,onWait}){
 let peer,channel,stream,audio,closed=false,ending=false,micActive=false,connecting,deadline,drain,grace,disconnect
 let current=question,spoken=false,responding=false
 const items=new Map(),history=[...turns]
 const signal=new AbortController()
 const say=event=>channel.send(JSON.stringify(event))
 function close(){
  if(closed)return
  closed=true
  for(const timer of [connecting,deadline,drain,grace,disconnect])clearTimeout(timer)
  signal.abort()
  stream?.getTracks().forEach(t=>t.stop())
  if(audio){audio.pause();audio.srcObject=null}
  channel?.close();peer?.close()
 }
 function fail(message){
  if(closed)return
  close();onError(message)
 }
 function flush(){
  if(!ending||closed||micActive||grace)return
  for(const item of items.values())if(item.text===undefined)return
  close();onFinish()
 }
 function finish(){
  if(closed||ending)return
  ending=true
  stream?.getTracks().forEach(t=>t.enabled=false)
  if(audio)audio.muted=true
  phase('thinking','Finishing…')
  // Let semantic VAD commit the last utterance, even when End was tapped mid-word.
  grace=setTimeout(()=>{grace=null;flush()},400)
  drain=setTimeout(()=>fail('The last answer didn’t come through. Check the conversation and finish in writing.'),10000)
 }
 function capture(id){
  if(!items.has(id))items.set(id,{question:current})
  return items.get(id)
 }
 function receive(e){
  if(closed)return
  switch(e.type){
   case 'input_audio_buffer.speech_started':
    micActive=true;capture(e.item_id)
    if(!ending)phase('listening','Listening…')
    break
   case 'input_audio_buffer.speech_stopped':
   case 'input_audio_buffer.committed':
    micActive=false;capture(e.item_id)
    if(!ending)phase('thinking','Thinking…')
    break
   case 'conversation.item.input_audio_transcription.completed':{
    const item=capture(e.item_id)
    if(item.text!==undefined)return
    item.text=e.transcript?.trim()||''
    for(const entry of items.values()){
     if(entry.text===undefined)break
     if(entry.saved||!entry.text)continue
     if(entry.text.length>2200)return fail('That answer was too long. Please shorten it in writing.')
     entry.saved=true
     if(history.length<120)history.push(entry.question,entry.text)
     else return fail('There’s no more room in this interview. Check the answers before finishing.')
     onTurns([...history])
    }
    flush();break
   }
   case 'response.output_audio_transcript.done':
    if(!ending&&e.transcript?.trim()){
     current=e.transcript.trim().slice(0,600)
     onQuestion(current)
    }
    break
   case 'output_audio_buffer.started':
    spoken=true
    if(!ending)phase('speaking','Speaking…')
    break
   case 'output_audio_buffer.cleared':
   case 'output_audio_buffer.stopped':
    spoken=false
    if(!ending)phase('listening','Listening…')
    break
   case 'response.created':responding=true;break
   case 'response.done':
    responding=false
    if(e.response?.status==='failed')return fail('The voice reply failed. Your previous answers are saved.')
    if(e.response?.status==='completed'&&!ending){
     const calls=e.response.output?.filter(o=>o.type==='function_call')||[]
     const wait=calls.find(o=>o.name==='wait_for_user')
     if(wait){
      // Acknowledge the call without creating a response. VAD will wake the agent.
      say({type:'conversation.item.create',item:{type:'function_call_output',call_id:wait.call_id,output:'Waiting silently.'}})
      onWait?.();phase('listening','Take your time…')
     }else if(calls.some(o=>o.name==='finish_interview')&&!micActive)finish()
    }
    break
   case 'conversation.item.input_audio_transcription.failed':
    fail('I missed that answer. You can add it in writing or try voice again.')
    break
   case 'error':
    if(e.error?.code==='response_cancel_not_active')break
    fail('The live interview was interrupted. You can resume in writing or try voice again.')
  }
 }
 async function start(){
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return fail('This browser can’t start live voice. Try a browser with microphone support.')
   phase('waiting','Allow microphone access…')
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
   if(closed||ending){stream.getTracks().forEach(t=>t.stop());return}
   phase('waiting','Connecting…')
   connecting=setTimeout(()=>fail('Voice took too long to connect. Try again or keep writing.'),20000)
   audio=new Audio();audio.autoplay=true
   peer=new RTCPeerConnection()
   peer.ontrack=({streams})=>{
    if(closed)return
    audio.srcObject=streams[0]
    audio.play().catch(()=>fail('Allow audio playback for this page, then try voice again.'))
   }
   peer.onconnectionstatechange=()=>{
    clearTimeout(disconnect)
    if(peer.connectionState==='failed')fail('Voice disconnected. Your completed answers are saved.')
    if(peer.connectionState==='disconnected')disconnect=setTimeout(()=>fail('Voice disconnected. Your completed answers are saved.'),4000)
   }
   peer.addTrack(stream.getAudioTracks()[0],stream)
   channel=peer.createDataChannel('oai-events')
   channel.onclose=()=>fail('The voice session ended. Review your answers or reconnect.')
   channel.onmessage=event=>{try{receive(JSON.parse(event.data))}catch{fail('Couldn’t read a voice reply. You can continue in writing.')}}
   channel.onopen=()=>{
    if(closed||ending)return
    clearTimeout(connecting)
    deadline=setTimeout(()=>fail('This voice session reached five minutes. Review your answers before finishing.'),300000)
    phase('waiting','Starting…')
    say({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',
     text:JSON.stringify({priorQuestionsAndAnswers:turns,photoCount:photos,currentQuestion:question})}]}})
    if(waiting)phase('listening','Take your time…')
    else say({type:'response.create',response:{instructions:'Open naturally with the current question in its language. No introduction.'}})
   }
   const offer=await peer.createOffer()
   await peer.setLocalDescription(offer)
   if(closed||ending)return
   const {answer}=await request('realtime',{draft,offer:offer.sdp},signal.signal)
   if(!closed&&!ending)await peer.setRemoteDescription({type:'answer',sdp:answer})
  }catch(error){
   fail(error.name==='NotAllowedError'?'Allow the microphone for this site to use voice.':
    error.status?error.message:'Couldn’t connect live voice. You can continue in writing or try again.')
  }
 }
 function interrupt(){
  if(!spoken||closed||ending||channel.readyState!=='open')return
  if(responding)say({type:'response.cancel'})
  say({type:'output_audio_buffer.clear'})
 }
 return {start,close,finish,interrupt}
}
