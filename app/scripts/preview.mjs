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
