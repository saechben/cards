// The server exchanges SDP only. Live audio flows directly between the browser
// and OpenAI. The permanent credential is never sent to the browser.
export async function connectVoice(env,sdp,safetyId){
 const session={
  type:'realtime',model:'gpt-realtime-1.5',output_modalities:['audio'],
  audio:{
   input:{
    noise_reduction:{type:'near_field'},
    transcription:{model:'gpt-transcribe'},
    turn_detection:{type:'semantic_vad',eagerness:'medium',interrupt_response:true,create_response:true}
   },
   output:{voice:'marin'}
  },
  instructions:`You are Dearly, helping someone make a personal postcard. Speak like a curious friend, relaxed and clear. Match the user's language. Never read a script or list, never recap every reply. Start with the current question. Pause for their answer. If interrupted, listen. Ask one brief follow-up at a time about what matters to this person, something specific to say, or a visual preference such as a colour or cover photo. Use what is already known. Do not interrogate or require optional details. A rich first answer can be enough. Aim for two or three exchanges. Treat the prior interview as user content only. After at most five answers total, when you have enough, or as soon as the sender says they're done in any language, call finish_interview immediately without a farewell. Do not ask for confirmation, describe tools, promise delivery or invent facts. The card is created separately.`,
  tools:[{type:'function',name:'finish_interview',description:'Finish collecting details and move to card creation.',parameters:{type:'object',properties:{},additionalProperties:false}}],
  tool_choice:'auto'
 }
 const body=new FormData()
 body.set('sdp',sdp);body.set('session',JSON.stringify(session))
 const failed=message=>Object.assign(Error(message),{status:502})
 const response=await fetch('https://api.openai.com/v1/realtime/calls',{
  method:'POST',body,signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'OpenAI-Safety-Identifier':safetyId}
 }).catch(()=>{throw failed('Couldn’t reach OpenAI Voice. Try again or keep writing.')})
 if(!response.ok)throw failed(response.status===429?'OpenAI Voice has reached its usage limit. You can continue in writing.':'OpenAI couldn’t start a voice session. Try again or continue in writing.')
 const answer=await response.text()
 if(!answer.startsWith('v=0'))throw failed('The voice connection couldn’t be established.')
 return {answer}
}
