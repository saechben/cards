import {runStudioJob} from './index.js'
import {observe} from './diagnostics.js'

const pending=()=>Response.json({pending:true},{status:202})
const missing=()=>Response.json({code:'job_missing',error:'The card is no longer available for pickup.'},{status:410})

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
   if(this.reply)this.discard()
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
  if(!this.reply)return missing()
  const {text,status,headers}=this.reply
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
  observe(request,response,start)
  response.headers.set('X-Dearly-Job','complete')
  this.reply={text:await response.text(),status:response.status,headers:[...response.headers]}
  this.finished=true
  this.expireLater()
 }
 expireLater(){
  // Only retain the result in memory until the browser commits it locally.
  this.expiry=setTimeout(()=>this.discard(),600000)
  this.expiry.unref?.()
 }
 discard(){
  clearTimeout(this.expiry)
  this.reply=null
 }
}
