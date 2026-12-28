import {getPlatformProxy} from 'wrangler'
import {fileURLToPath} from 'node:url'

export async function cloudStudio(){
 const proxy=await getPlatformProxy({configPath:fileURLToPath(new URL('./preview.json',import.meta.url)),persist:false,envFiles:[]})
 const studio=proxy.env.STUDIO
 try{
  const result=await studio.fetch('https://studio.invalid/api/config')
  if(!result.ok)throw Error('Cloudflare studio unavailable ('+result.status+'). Check your Wrangler login and private deployment.')
  const config=await result.json()
  if(!config.ai)throw Error('No writer configured on Cloudflare.')
  return {studio,config,close:()=>proxy.dispose()}
 }catch(e){await proxy.dispose();throw e}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {studio,close}=await cloudStudio()
 try{
  const r=await studio.fetch('https://studio.invalid/ready')
  if(!r.ok)throw Error('Private readiness check unavailable.')
  const {configured,status,chat,writer,voice}=await r.json()
  console.log('OpenAI model listing',{configured,status,chat,writer,voice})
  if(status!==200||!chat||!writer||!voice)process.exitCode=1
 }finally{await close()}
}
