// Push to talk. Always leave the transcript editable before sending it.
export function dictation({hosted,draft,onText,onState,onError}){
 let cancel=false,stream,stop,timer
 function release(){
  clearTimeout(timer)
  stream?.getTracks().forEach(track=>track.stop())
  if(!cancel)onState('')
 }
 function finish(text){
  if(cancel)return
  release()
  if(text?.trim())onText(text.trim())
  else onError('I didn’t catch anything. Try again or type your message.')
 }
 function fail(message){
  if(cancel)return
  release();cancel=true
  onError(message||'Microphone access failed. Allow microphone access or type instead.')
 }
 async function start(){
  try{
   if(hosted&&navigator.mediaDevices?.getUserMedia&&window.MediaRecorder){
    onState('Allow microphone access…')
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(cancel)return release()
    const mimeType=['audio/webm','audio/mp4','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t))
    if(!mimeType)return fail('Use keyboard dictation or type in this browser.')
    const recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:64000})
    const parts=[]
    recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    recorder.onerror=()=>fail()
    recorder.onstop=async()=>{
     clearTimeout(timer)
     stream.getTracks().forEach(track=>track.stop())
     if(cancel)return
     onState('Transcribing…')
     try{
      const res=await fetch('/api/voice?draft='+encodeURIComponent(draft),{method:'POST',body:new Blob(parts,{type:mimeType})})
      const r=await res.json()
      if(!res.ok)return fail(r.error)
      finish(r.text)
     }catch{fail('Couldn’t transcribe that. You can try again or type.')}
    }
    recorder.start()
    stop=()=>{if(recorder.state==='recording')recorder.stop()}
   }else{
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
    if(!Recognition)return fail('This browser has no speech recognition. Use keyboard dictation or type instead.')
    const listener=new Recognition()
    listener.lang=navigator.language;listener.continuous=true
    let transcript=''
    listener.onresult=e=>{transcript=Array.from(e.results,x=>x[0].transcript).join(' ')}
    listener.onerror=()=>fail('Speech recognition is unavailable. Try keyboard dictation or type instead.')
    listener.onend=()=>finish(transcript)
    listener.start();stop=()=>cancel?listener.abort():listener.stop()
   }
   timer=setTimeout(()=>stop(),90000);onState('Listening…')
  }catch{fail()}
 }
 return {start,stop:()=>stop?.(),cancel(){cancel=true;stop?.();release()}}
}
