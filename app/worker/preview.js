import app from './index.js'
import {engine} from './engine.js'

// A developer can run the local page against the deployed studio without ever
// downloading an API key. Never expose orders, auth, billing or R2 this way.
export async function previewRequest(request,env,ctx){
 const path=new URL(request.url).pathname
 if(env.DEARLY_MODE==='public')return new Response('Preview disabled',{status:403})
 if(path==='/ready'&&request.method==='GET'){
  const active=engine.provider(env)
  if(active?.name!=='OpenAI')return Response.json({configured:false})
  try{
   const r=await fetch('https://api.openai.com/v1/models',{
    headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},signal:AbortSignal.timeout(10000),redirect:'error'
   })
   const ids=new Set(r.ok?(await r.json()).data.map(model=>model.id):[])
   return Response.json({configured:true,status:r.status,chat:ids.has(active.model),
    writer:ids.has(env.DEARLY_CREATIVE_MODEL||'gpt-6.3-astra'),voice:ids.has('gpt-realtime-1.5')})
  }catch{return Response.json({configured:true,status:503})}
 }
 const valid=path==='/api/config'?request.method==='GET':
  ['/api/studio','/api/voice','/api/realtime'].includes(path)&&request.method==='POST'
 if(!valid)return new Response('Not found',{status:404})
 const {DB,OPENAI_API_KEY,DEARLY_MODEL,DEARLY_CREATIVE_MODEL,SUPPORT_EMAIL}=env
 return app.fetch(request,{DB,OPENAI_API_KEY,DEARLY_MODEL,DEARLY_CREATIVE_MODEL,SUPPORT_EMAIL},ctx,'studio-preview')
}
