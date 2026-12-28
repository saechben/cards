import {WorkerEntrypoint} from 'cloudflare:workers'
import {previewRequest} from './preview.js'
export {default} from './cloudflare.js'

// Only reachable via an authenticated Cloudflare service binding. The public
// HTTP entrypoint never dispatches into this interface.
export class StudioPreview extends WorkerEntrypoint {
 fetch(request){return previewRequest(request,this.env,this.ctx)}
}
