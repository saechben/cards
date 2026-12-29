import {de} from './locale.js?v=1'

// Only pass known error codes, HTTP status and locally written copy to the UI.
// Responses may contain a provider message or an HTML sign-in page.
export function voiceFailure(status,code,ref){
 const known=['local_limit','provider_quota','provider_rate_limit','provider_timeout','provider_unavailable']
 let message=de?'Die Sprachfunktion ist gerade nicht verfügbar. Du kannst weiterschreiben.':'Voice is temporarily unavailable. You can continue in writing.'
 if(status===401)message=de?'Deine Sitzung ist abgelaufen. Melde dich erneut an.':'Your session has ended. Sign in again to continue.'
 else if(code==='provider_quota')message=de?'Das KI-Limit des Studios ist erreicht. Versuch es später noch einmal.':'The studio has reached its AI limit. Try again later.'
 else if(code==='local_limit')message=de?'Du hast dein Limit für die Sprachfunktion erreicht. Du kannst weiterschreiben.':'You’ve reached a voice limit. You can continue in writing.'
 else if(code==='provider_rate_limit'||status===429)message=de?'Die Sprachfunktion ist gerade ausgelastet. Schreib weiter oder versuch es später noch einmal.':'Voice is busy right now. You can continue in writing or try again later.'
 else if(code==='provider_timeout'||status===408||status===504)message=de?'Die Sprachantwort hat zu lange gedauert. Du kannst weiterschreiben.':'Voice took too long to respond. You can continue in writing.'
 else if(status===413||status===422)message=de?'Nimm eine kürzere Nachricht auf oder tippe deine Änderung ein.':'Try a shorter voice note or type your change.'
 else if(status===415)message=de?'Dieses Audioformat wird nicht unterstützt. Tippe deine Änderung ein.':'This audio format isn’t supported. You can type your change instead.'
 const error=Error(message)
 if(Number.isInteger(status)&&status>=400&&status<=599)error.status=status
 if(known.includes(code))error.code=code
 if(typeof ref==='string'&&/^[a-f0-9]{12}$/.test(ref))error.ref=ref
 return error
}

// One spoken turn. Request a fresh stream for each answer and release it
// before transcription so that prompts and thinking time are never recorded.
export function dictation({service,draft,scope,automatic=false,onText,onState,onError,onLevel=()=>{}}){
 let started=false,cancelled=false,stream,stop,timer,meter,context,controller,heard=false,processing=false
 function release(){
  clearTimeout(timer);clearInterval(meter)
  stream?.getTracks().forEach(track=>track.stop());stream=null
  context?.close().catch(()=>{});context=null
 }
 function finish(text){
  if(cancelled)return
  if(!text?.trim())return fail(de?'Das habe ich nicht verstanden. Tippe für einen neuen Versuch.':'I didn’t catch that. Tap to try again.')
  release();cancelled=true;onState('');onText(text.trim())
 }
 function fail(reason){
  if(cancelled)return
  cancelled=true;release();onState('')
  const error=reason instanceof Error?reason:Error(reason||(de?'Erlaube den Mikrofonzugriff oder wechsle zum Schreiben.':'Allow microphone access for this site, or switch to writing.'))
  onError(error.message,error)
 }
 function monitor(recorder){
  if(!automatic||!context)return
  const analyser=context.createAnalyser()
  analyser.fftSize=1024
  context.createMediaStreamSource(stream).connect(analyser)
  const buffer=new Float32Array(analyser.fftSize)
  let speech=0,last=0
  meter=setInterval(()=>{
   analyser.getFloatTimeDomainData(buffer)
   let sum=0
   for(const v of buffer)sum+=v*v
   const level=Math.sqrt(sum/buffer.length)
   onLevel(Math.min(1,level*10))
   if(level>.018){
    last=Date.now();speech++
    if(speech>=4)heard=true
   }
   if(heard&&Date.now()-last>950&&recorder.state==='recording')stop()
  },55)
 }
 async function start(){
  if(started||cancelled)return
  started=true
  try{
   if(service!=='browser'){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return fail(de?'Dieser Browser kann nicht auf dein Mikrofon zugreifen. Nutze einen anderen Browser oder schreib weiter.':'This browser can’t access the microphone. Open in a browser with microphone support or switch to writing.')
    onState(de?'Mikrofon freigeben…':'Allow microphone access…')
    const mimeType=['audio/webm','audio/mp4','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t))
    if(!mimeType)return fail(de?'Dieser Browser kann kein passendes Audioformat aufnehmen. Wechsle zum Schreiben.':'This browser cannot record a supported audio format. Switch to writing.')
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
    if(cancelled)return release()
    if(automatic&&window.AudioContext){
     try{context=new AudioContext();context.resume().catch(()=>{})}catch{}
    }
    const recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:64000})
    const parts=[]
    for(const track of stream.getTracks())track.onended=()=>fail(de?'Das Mikrofon ist aus. Nimm die Änderung erneut auf oder tippe sie ein.':'The microphone stopped. Record again or type your change.')
    recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    recorder.onerror=()=>fail(de?'Die Aufnahme wurde unterbrochen. Tippe für einen neuen Versuch.':'The recording stopped. Tap to try again.')
    recorder.onstop=async()=>{
     release()
     if(cancelled)return
     if(!parts.length)return fail(de?'Es wurde kein Ton aufgenommen. Prüfe dein Mikrofon und versuch es noch einmal.':'No audio captured. Check the microphone and try again.')
     onState(de?'Ich schreibe mit…':'Transcribing…')
     controller=new AbortController()
     timer=setTimeout(()=>{controller.abort();fail(voiceFailure(504,'provider_timeout'))},55000)
     try{
      const res=await fetch('/api/voice?draft='+encodeURIComponent(draft),{method:'POST',headers:scope?{'X-Dearly-Account':scope}:{},body:new Blob(parts,{type:mimeType}),signal:controller.signal})
      if(cancelled)return
      const ref=res.headers?.get?.('X-Dearly-Ref')
      if(res.status===401)return fail(voiceFailure(401,undefined,ref))
      const r=await res.json().catch(()=>null)
      if(!res.ok)return fail(voiceFailure(res.status,r?.code,ref))
      if(typeof r?.text!=='string')return fail(voiceFailure(502,'provider_unavailable',ref))
      finish(r.text)
     }catch{
      if(service==='local')fail(de?'Der lokale Sprachdienst ist nicht erreichbar. Starte die Vorschau neu und versuch es noch einmal.':'Can’t reach the local speech server. Restart the preview, then try again.')
      else fail(de?'Die Aufnahme konnte nicht in Text umgewandelt werden. Versuch es noch einmal oder schreib weiter.':'Couldn’t transcribe that. Tap to try again or switch to writing.')
     }
    }
    stop=()=>{
     if(recorder.state==='recording'){
      processing=true;recorder.stop();clearInterval(meter)
     }
    }
    recorder.start()
    monitor(recorder)
   }else{
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
    if(!Recognition)return fail(de?'Dieser Browser unterstützt keine Aufnahme. Du kannst weiterschreiben.':'Recording isn’t available in this browser. You can continue in writing.')
    const listener=new Recognition()
    listener.lang=de?'de-DE':'en-US';listener.continuous=!automatic
    let transcript=''
    listener.onresult=e=>{transcript=Array.from(e.results,x=>x[0].transcript).join(' ');heard=!!transcript.trim()}
    listener.onerror=e=>fail(e.error==='not-allowed'?undefined:
     de?'Ich konnte dich nicht hören. Prüfe dein Mikrofon oder wechsle zum Schreiben.':'Couldn’t hear you. Check the mic or switch to writing.')
    listener.onend=()=>finish(transcript)
    listener.start();stop=()=>cancelled?listener.abort():listener.stop()
   }
   timer=setTimeout(()=>stop(),90000);onState(de?'Ich höre zu…':'Listening…',true)
  }catch(e){fail(e.name==='NotFoundError'?(de?'Kein Mikrofon gefunden. Schliesse eins an oder schreib weiter.':'No microphone found. Connect one or switch to writing.'):undefined)}
 }
 return {start,stop:()=>stop?.(),heard:()=>heard,processing:()=>processing,cancel(){
  if(cancelled)return
  cancelled=true;controller?.abort()
  try{stop?.()}finally{release()}
 }}
}

// Speak the question before opening the microphone. Keep the written question
// available even when the OS has no matching voice or audio is blocked.
export function speak(question,ready,clip){
 if(clip){
  const audio=new Audio('/local-voice/'+clip+'.wav')
  let stopped=false,cancelFallback
  const stop=()=>{stopped=true;audio.pause();cancelFallback?.()}
  function fallback(){
   if(stopped||cancelFallback)return
   cancelFallback=speak(question,ready)
  }
  audio.onended=()=>{if(!stopped){stopped=true;ready()}}
  audio.onerror=fallback
  audio.play().catch(fallback)
  return stop
 }
 let ended=false,timer,utterance
 const synth=window.speechSynthesis
 function finish(){
  if(ended)return
  ended=true;clearTimeout(timer);ready()
 }
 try{
  utterance=new SpeechSynthesisUtterance(question)
  utterance.lang=de||/\b(karte|oder|möchtest|wie|für|dir|deine)\b/i.test(question)?'de-DE':'en-US'
  utterance.rate=.98
  utterance.onend=utterance.onerror=finish
  timer=setTimeout(()=>{synth.cancel();finish()},Math.max(8000,question.length*95))
  synth.speak(utterance)
 }catch{queueMicrotask(finish)}
 return ()=>{ended=true;clearTimeout(timer);synth?.cancel()}
}
