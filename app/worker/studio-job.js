import {runStudioJob} from './index.js'
import {observe,observePickup,supportRef} from './diagnostics.js'

const pending=()=>Response.json({pending:true},{status:202})
const missing=()=>Response.json({code:'job_missing',error:'The card is no longer available for pickup.'},{status:410})
const tenMinutes=10*60000

// One private object per account, draft and generation ID. No object storage,
// queues or Workflow history receive interview text, previews or card contents.
// The Worker authenticates and rate-limits each call before selecting the stub.
export class StudioJob{
 constructor(ctx,env){
  this.ctx=ctx
  this.env=env
 }
 async fetch(request){
  const path=new URL(request.url).pathname
  if(path==='/api/studio'){
   const {owner,body}=await request.json()
   // Nothing awaits between checking and claiming this generation.
   if(!this.running){
    this.running=this.build(request,owner,body)
    this.ctx.waitUntil(this.running)
    // A single alarm joins the in-flight work during longer disconnects.
    // Only its timestamp is durable. It can never submit a new generation.
    await this.ctx.storage.setAlarm(Date.now()+5000)
   }
   return pending()
  }
  if(path==='/api/ack'){
   if(this.reply&&this.served)this.discard(Date.now()<this.expiresAt)
   return Response.json({ack:true})
  }
  if(path!=='/api/poll'||!this.running)return missing()
  if(!this.finished){
   // Short waits outlive neither a slow mobile connection nor the proxy's
   // response deadline. Dropping this reader cannot cancel the writer.
   let timer
   try{
    await Promise.race([this.running,new Promise(resolve=>{timer=setTimeout(resolve,10000)})])
   }finally{clearTimeout(timer)}
   if(!this.finished)return pending()
  }
  // Enforce the deadline on reads as well, even if a timer is delayed.
  if(this.reply&&Date.now()>=this.expiresAt)this.discard()
  if(!this.reply)return missing()
  const {text,status,headers}=this.reply
  this.served=true
  return new Response(text,{status,headers})
 }
 async alarm(){
  if(this.running)await this.running
 }
 async build(request,owner,body){
  const start=Date.now()
  let response
  try{
   response=await runStudioJob(request,this.env,owner,body)
  }catch{
   response=Response.json({error:'Please try again.'},{status:503})
  }
  const ref=supportRef()
  observe(request,response,start,ref)
  response.headers.set('X-Dearly-Job','complete')
  this.reply={text:await response.text(),status:response.status,headers:[...response.headers]}
  this.finished=true
  this.readyAt=Date.now()
  if(response.ok)this.ref=ref
  // Only clients with the updated privacy notice request the longer window.
  // Generation time and subsequent polls never use up or extend that window.
  this.expiresAt=this.readyAt+(response.ok&&body.pickupMinutes===30?3:1)*tenMinutes
  this.expireLater()
 }
 expireLater(){
  // A single pending I/O operation only protects an idle Durable Object for
  // 15 minutes. Keep timer intervals shorter and use one absolute deadline.
  const left=this.expiresAt-Date.now()
  if(left<=0)return this.discard()
  this.expiry=left<=tenMinutes?setTimeout(()=>this.discard(),left):setTimeout(()=>this.expireLater(),tenMinutes)
  this.expiry.unref?.()
 }
 discard(saved=false){
  clearTimeout(this.expiry)
  this.reply=null
  if(this.ref)observePickup(this.ref,this.readyAt,this.served,saved)
  this.ref=null
 }
}
