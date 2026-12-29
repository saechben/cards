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
  return step.do('Model availability',()=>inspectModels(this.env))
 }
}
