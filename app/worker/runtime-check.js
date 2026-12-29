// Executed by workerd offline. Use the actual runtime Request constructor,
// including its compatibility flags, without making calls to external hosts.
import {inspectModels} from './readiness.js'
export default {
 async test(){
  const initial=globalThis.fetch
  let calls=0
  globalThis.fetch=async (url,options)=>{
   const request=new Request(url,options)
   if(request.redirect!=='manual'||request.headers.get('authorization')!=='Bearer fixture')throw Error('Unsafe request')
   calls++
   return new Response(null,{status:307,headers:{Location:'https://example.test/'}})
  }
  try{
   const result=await inspectModels({OPENAI_API_KEY:'fixture'})
   if(calls!==1||result.status!==307)throw Error('Worker could not safely send the model request')
  }finally{globalThis.fetch=initial}
 }
}
