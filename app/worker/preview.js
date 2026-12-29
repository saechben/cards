import app from './index.js'
import {inspectModels} from './readiness.js'

// A developer can run the local page against the deployed studio without ever
// downloading an API key. Never expose orders, auth, billing or R2 this way.
export async function previewRequest(request,env,ctx){
 const path=new URL(request.url).pathname
 if(['public','walkthrough'].includes(env.DEARLY_MODE))return new Response('Preview disabled',{status:403})
 if(path==='/ready'&&request.method==='GET'){
  return Response.json(await inspectModels(env))
 }
 const valid=path==='/api/config'?request.method==='GET':
  ['/api/studio','/api/voice','/api/realtime'].includes(path)&&request.method==='POST'
 if(!valid)return new Response('Not found',{status:404})
 const {DB,OPENAI_API_KEY,DEARLY_MODEL,DEARLY_CREATIVE_MODEL,SUPPORT_EMAIL,VOICE_CUTOFF}=env
 return app.fetch(request,{DB,OPENAI_API_KEY,DEARLY_MODEL,DEARLY_CREATIVE_MODEL,SUPPORT_EMAIL,VOICE_CUTOFF},ctx,'studio-preview')
}
