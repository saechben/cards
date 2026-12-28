// One spoken turn. Request a fresh stream for each answer and release it
// before transcription so that prompts and thinking time are never recorded.
export function dictation({service,draft,scope,automatic=false,onText,onState,onError,onLevel=()=>{}}){
 let cancelled=false,stream,stop,timer,meter,context,controller,heard=false,processing=false
 function release(){
  clearTimeout(timer);clearInterval(meter)
  stream?.getTracks().forEach(track=>track.stop());stream=null
  context?.close().catch(()=>{});context=null
 }
 function finish(text){
  if(cancelled)return
  if(!text?.trim())return fail('I didn’t catch that. Tap to try again.')
  release();cancelled=true;onState('');onText(text.trim())
 }
 function fail(message){
  if(cancelled)return
  release();cancelled=true;onState('')
  onError(message||'Allow microphone access for this site, or switch to writing.')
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
  try{
   if(service!=='browser'){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return fail('This browser can’t access the microphone. Open in a browser with microphone support or switch to writing.')
    onState('Allow microphone access…')
    const mimeType=['audio/webm','audio/mp4','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t))
    if(!mimeType)return fail('This browser cannot record a supported audio format. Switch to writing.')
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
    if(cancelled)return release()
    if(automatic&&window.AudioContext){
     try{context=new AudioContext();context.resume().catch(()=>{})}catch{}
    }
    const recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:64000})
    const parts=[]
    recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    recorder.onerror=()=>fail('The recording stopped. Tap to try again.')
    recorder.onstop=async()=>{
     release()
     if(cancelled)return
     if(!parts.length)return fail('No audio captured. Check the microphone and try again.')
     onState('Transcribing…')
     controller=new AbortController()
     try{
      const res=await fetch('/api/voice?draft='+encodeURIComponent(draft),{method:'POST',headers:scope?{'X-Dearly-Account':scope}:{},body:new Blob(parts,{type:mimeType}),signal:controller.signal})
      const r=await res.json()
      if(!res.ok)return fail(r.error)
      finish(r.text)
     }catch{fail(service==='local'?'Can’t reach the local speech server. Restart the preview, then try again.':'Couldn’t transcribe that. Tap to try again or switch to writing.')}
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
    if(!Recognition)return fail('Recording isn’t available in this browser. You can continue in writing.')
    const listener=new Recognition()
    listener.lang=navigator.language;listener.continuous=!automatic
    let transcript=''
    listener.onresult=e=>{transcript=Array.from(e.results,x=>x[0].transcript).join(' ');heard=!!transcript.trim()}
    listener.onerror=e=>fail(e.error==='not-allowed'?undefined:'Couldn’t hear you. Check the mic or switch to writing.')
    listener.onend=()=>finish(transcript)
    listener.start();stop=()=>cancelled?listener.abort():listener.stop()
   }
   timer=setTimeout(()=>stop(),90000);onState('Listening…')
  }catch(e){fail(e.name==='NotFoundError'?'No microphone found. Connect one or switch to writing.':undefined)}
 }
 return {start,stop:()=>stop?.(),heard:()=>heard,processing:()=>processing,cancel(){cancelled=true;controller?.abort();stop?.();release()}}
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
  utterance.lang=/\b(was|karte|oder|möchtest|wie|für|dir|deine)\b/i.test(question)?'de-DE':'en-US'
  utterance.rate=.98
  utterance.onend=utterance.onerror=finish
  timer=setTimeout(()=>{synth.cancel();finish()},Math.max(8000,question.length*95))
  synth.speak(utterance)
 }catch{queueMicrotask(finish)}
 return ()=>{ended=true;clearTimeout(timer);synth?.cancel()}
}
