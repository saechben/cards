import {providerFetch} from './provider-fetch.js'

const validCallId=value=>typeof value==='string'&&/^rtc_[A-Za-z0-9_-]{1,128}$/.test(value)

// Only keep the documented WebRTC ID. Never follow a provider-supplied URL.
export function voiceCallId(location){
 const id=location?.match(/^(?:https:\/\/api\.openai\.com)?\/v1\/realtime\/calls\/(.+)$/)?.[1]
 return validCallId(id)?id:null
}

export async function hangUpVoice(env,callId){
 if(!validCallId(callId)||!env.OPENAI_API_KEY)throw Error('Invalid voice cutoff configuration.')
 try{
  const response=await providerFetch('https://api.openai.com/v1/realtime/calls/'+callId+'/hangup',{
   method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},signal:AbortSignal.timeout(5000)
  })
  if(response.ok||response.status===404||response.status===410)return true
  if([400,409].includes(response.status)){
   const code=(await response.json())?.error?.code
   if(['call_already_ended','call_already_hung_up','call_not_found'].includes(code))return true
  }
 }catch{
  // Only a fixed message may be stored in workflow retry diagnostics.
 }
 throw Error('Could not end the voice call.')
}

export async function runVoiceCutoff(env,event,step){
 const callId=event.payload?.callId
 if(!validCallId(callId))throw Error('Invalid voice cutoff payload.')
 // Five minutes for the interview and 15 seconds for WebRTC setup.
 await step.sleep('Voice interview limit','315 seconds')
 return step.do('End voice interview',{retries:{limit:3,delay:'2 seconds',backoff:'exponential'}},
  ()=>hangUpVoice(env,callId))
}
