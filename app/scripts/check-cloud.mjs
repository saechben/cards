import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const run=promisify(execFile)
const workflow='dearmemori-model-check'
async function wrangler(...args){
 try{
  const {stdout}=await run(fileURLToPath(new URL('../node_modules/.bin/wrangler',import.meta.url)),
   ['workflows',...args,'--json'],{timeout:25000,env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}})
  return JSON.parse(stdout)
 }catch(e){
  const code=e.stderr?.match(/\[code: (\d+)\]/)?.[1]
  throw Error('Could not '+args[0]+' via Cloudflare Workflows'+(code?' (code '+code+')':'')+'. Check the deployed workflow and Wrangler permissions.')
 }
}
async function check(){
 // Allow time for the new Workflow version to propagate on deployment.
 if(process.env.GITHUB_ACTIONS)await delay(10000)
 const {id}=await wrangler('trigger',workflow)
 if(typeof id!=='string'||!id)throw Error('Cloudflare did not return a workflow instance ID.')
 for(let i=0;i<12;i++){
  await delay(2000)
  const instance=await wrangler('instances','describe',workflow,id)
  if(['queued','running','waiting','waitingForPause'].includes(instance.status))continue
  if(instance.status!=='complete')throw Error('The model check did not complete on Cloudflare.')
  const record=instance.output
  const report=typeof record==='string'?JSON.parse(record):record
  if(typeof report?.configured!=='boolean')throw Error('No model report received from Cloudflare.')
  const {configured,httpStatus:status,chat,writer,voice,transcription,reason}=report
  const http=Number.isInteger(status)?status:0
  if(['request-type','timeout','transport','invalid-response'].includes(reason))console.log('OpenAI check failed: '+reason)
  console.log('OpenAI configured='+configured+' status='+http+' chat='+(chat===true)+' writer='+(writer===true)+
   ' voice='+(voice===true)+' transcription='+(transcription===true))
  if(http!==200||![chat,writer,voice,transcription].every(flag=>flag===true))process.exitCode=1
  return
 }
 throw Error('Timed out waiting for Cloudflare to check the model list.')
}
check().catch(error=>{console.error(error instanceof SyntaxError?'Invalid model check output.':error.message);process.exitCode=1})
