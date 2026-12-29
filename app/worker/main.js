import {WorkerEntrypoint,WorkflowEntrypoint} from 'cloudflare:workers'
import {inspectModels} from './readiness.js'
import {previewRequest} from './preview.js'
export {default} from './cloudflare.js'

// Only reachable via an authenticated Cloudflare service binding. The public
// HTTP entrypoint never dispatches into this interface.
export class StudioPreview extends WorkerEntrypoint {
 fetch(request){return previewRequest(request,this.env,this.ctx)}
}

// Cloudflare's authenticated Workflows API invokes this without an HTTP route.
export class ModelCheck extends WorkflowEntrypoint {
 async run(_event,step){
  // Wrangler interprets a property named "status" as a workflow state.
  // Keep the HTTP response code distinct from Cloudflare's own status.
  return step.do('Model availability',async()=>{
   const {status,...report}=await inspectModels(this.env)
   return {...report,httpStatus:status??0}
  })
 }
}
