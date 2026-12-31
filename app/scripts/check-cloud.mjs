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
export function reportResult(report,generate,log=console){
 if(generate){
  const chat=report?.generation?.chat===true,writer=report?.generation?.writer===true
  log.log('OpenAI generation chat='+chat+' writer='+writer)
  return chat&&writer
 }
 if(typeof report?.configured!=='boolean')throw Error('No model report received from Cloudflare.')
 const {configured,httpStatus:status,chat,writer,voice,transcription,reason}=report
 const http=Number.isInteger(status)?status:0
 const models=[chat,writer,voice,transcription]
 if(configured&&http===403&&reason==='model-read-denied'&&models.every(flag=>flag===undefined)){
  log.warn('::warning::OpenAI model inventory unavailable. Missing api.model.read permission. Model access remains unverified.')
  return true
 }
 if(['request-type','timeout','transport','invalid-response','region-denied','insufficient-permissions','forbidden'].includes(reason)){
  log.log('OpenAI check failed: '+reason)
 }
 log.log('OpenAI configured='+configured+' status='+http+' chat='+(chat===true)+' writer='+(writer===true)+
  ' voice='+(voice===true)+' transcription='+(transcription===true))
 return configured&&http===200&&!reason&&models.every(flag=>flag===true)
}
export function reportWebhook(report,log=console){
 const flags=['configured','created','expired','received','cleaned']
 log.log('Stripe expiry check '+flags.map(key=>key+'='+(report?.[key]===true)).join(' '))
 return flags.every(key=>report?.[key]===true)
}
export function triggerArgs(args,env=process.env){
 if(!args.length)return []
 if(args.length===1&&args[0]==='--generate'){
  if(env.CI||env.GITHUB_ACTIONS)throw Error('Generation checks are manual only.')
  return ['{"generate":true}']
 }
 if(args.length===1&&args[0]==='--verify-live-webhook'){
  if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||
   env.VERIFY_LIVE_WEBHOOK!=='true'||env.GITHUB_RUN_ATTEMPT!=='1'||!/^\d+$/.test(env.GITHUB_RUN_ID))
   throw Error('Live webhook checks require an explicit manual dispatch on main.')
  // A repeated trigger for this dispatch must not create another session.
  return ['{"verifyLiveWebhook":true}','--id','stripe-expiry-'+env.GITHUB_RUN_ID]
 }
 throw Error('Usage: npm run check:cloud [-- --generate]')
}
async function check(args){
 const params=triggerArgs(args)
 const generate=args[0]==='--generate',webhook=args[0]==='--verify-live-webhook'
 // Allow time for the new Workflow version to propagate on deployment.
 if(process.env.GITHUB_ACTIONS&&!webhook)await delay(10000)
 const {id}=await wrangler('trigger',workflow,...params)
 if(typeof id!=='string'||!id)throw Error('Cloudflare did not return a workflow instance ID.')
 for(let i=0;i<(generate?70:webhook?35:12);i++){
  await delay(2000)
  const instance=await wrangler('instances','describe',workflow,id)
  if(['queued','running','waiting','waitingForPause'].includes(instance.status))continue
  if(instance.status!=='complete')throw Error('The check did not complete on Cloudflare.')
  const record=instance.output
  const report=typeof record==='string'?JSON.parse(record):record
  if(!(webhook?reportWebhook(report):reportResult(report,generate)))process.exitCode=1
  return
 }
 throw Error('Timed out waiting for the Cloudflare check.')
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 check(process.argv.slice(2)).catch(error=>{console.error(error instanceof SyntaxError?'Invalid check output.':error.message);process.exitCode=1})
}
