import {aiRequest,ProviderError} from './provider-fetch.js'
import {conversationRules} from './interview.js'
import {planLength} from '../public/make/plan.js'
import {hangUpVoice,voiceCallId} from './voice-cutoff.js'
// The server exchanges SDP only. Live audio flows directly between the browser
// and OpenAI. The permanent credential is never sent to the browser.
export async function connectVoice(env,sdp,safetyId,language='en'){
 const cutoff=env.VOICE_CUTOFF!==undefined||['public','walkthrough'].includes(env.DEARLY_MODE)
 const unavailable=()=>Object.assign(new ProviderError(),{message:'The voice connection couldn’t be established.'})
 if(cutoff&&typeof env.VOICE_CUTOFF?.create!=='function')throw unavailable()
 const session={
  type:'realtime',model:'gpt-realtime-1.5',output_modalities:['audio'],
  audio:{
   input:{
    noise_reduction:{type:'near_field'},
    transcription:{model:'gpt-transcribe'},
    turn_detection:{type:'semantic_vad',eagerness:'low',interrupt_response:true,create_response:true}
   },
   output:{voice:'marin'}
  },
  instructions:conversationRules+`
${language==='de'?'Start in German. Use informal du.':'Start in English.'} Follow the sender if they prefer another language or resume in a different one. The requested language of the finished card may differ from the conversation.
Speak like a relaxed friend. If interrupted, listen. A styleHint update on its own is a tap. Remember it silently and let them keep speaking. Never treat a tap as a spoken answer or a reason to finish.
At connection, remainingQuestions includes the current unanswered prompt. Call wait_for_user without any speech when they need time, even at the last question. Only continue once they speak again.
If revisionPlan is supplied, ask only what the sender wants changed. Wait for their correction, then use the previous story, design and conversation to update the plan.
When ready or once the final prompt has an answer, silently call finish_interview with a short proposed story and design in the conversation language. This ends the questions, never approves the card. The app will request a single spoken review separately. Read it once without asking for confirmation. The sender will decide on screen with the microphone off. Do not speak a farewell, claim to have made the card or treat a request to finish as approval.`,
  tools:[
   {type:'function',name:'finish_interview',description:'End the questions and propose a plan for review. Respect the latest corrections and exclusions. Write two short, conversational sentences ready to say aloud, without headings or a question. Never while the sender is thinking.',parameters:{
    type:'object',properties:{
     story:{type:'string',maxLength:planLength,description:'What the card will tell or express. Anchor it in a real detail the sender gave, without inventing any facts.'},
     design:{type:'string',maxLength:planLength,description:'A concrete visual direction that fits their story, style and photo choices. Never assume photo contents.'}
    },required:['story','design'],additionalProperties:false
   }},
   {type:'function',name:'wait_for_user',description:'Silently give the speaker the floor, including requests to pause, incomplete thoughts or background noise.',parameters:{type:'object',properties:{},additionalProperties:false}}
  ],
  tool_choice:'auto'
 }
 const body=new FormData()
 body.set('sdp',sdp);body.set('session',JSON.stringify(session))
 const response=await aiRequest('https://api.openai.com/v1/realtime/calls',{
  method:'POST',body,signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'OpenAI-Safety-Identifier':safetyId}
 },'realtime')
 const callId=cutoff?voiceCallId(response.headers.get('Location')):null
 if(cutoff&&!callId)throw unavailable()
 try{
  const answer=await response.text()
  if(!answer.startsWith('v=0'))throw unavailable()
  if(callId){
   const instance=await env.VOICE_CUTOFF.create({params:{callId}})
   if(!instance?.id)throw unavailable()
  }
  return {answer}
 }catch{
  if(callId)await hangUpVoice(env,callId).catch(()=>{})
  throw unavailable()
 }
}
