import {WorkerEntrypoint,WorkflowEntrypoint} from 'cloudflare:workers'
import {runVoiceCutoff} from './voice-cutoff.js'
import {checkGeneration,inspectModels} from './readiness.js'
import {checkLiveWebhook} from './payments.js'
import {previewRequest} from './preview.js'
export {default} from './cloudflare.js'
export {StudioJob} from './studio-job.js'

// Only reachable via an authenticated Cloudflare service binding. The public
// HTTP entrypoint never dispatches into this interface.
export class StudioPreview extends WorkerEntrypoint {
 fetch(request){return previewRequest(request,this.env,this.ctx)}
}

// Cloudflare's authenticated Workflows API invokes this without an HTTP route.
export class ModelCheck extends WorkflowEntrypoint {
 async run(event,step){
  if(event.payload?.verifyLiveWebhook===true){
   if(Object.keys(event.payload).length!==1||!/^stripe-expiry-\d+$/.test(event.instanceId))throw Error('Invalid diagnostic request.')
   return step.do('Unpaid live Stripe expiry',{retries:{limit:0,delay:'1 second'},timeout:'90 seconds'},
    ()=>checkLiveWebhook(this.env))
  }
  if(event.payload?.generate===true){
   return step.do('Private generation check',{retries:{limit:0,delay:'1 second'}},
    async()=>({generation:await checkGeneration(this.env)}))
  }
  // Wrangler interprets a property named "status" as a workflow state.
  // Keep the HTTP response code distinct from Cloudflare's own status.
  return step.do('Model availability',async()=>{
   const {status,...report}=await inspectModels(this.env)
   return {...report,httpStatus:status??0}
  })
 }
}

export class VoiceCutoff extends WorkflowEntrypoint {
 async run(event,step){return runVoiceCutoff(this.env,event,step)}
}
