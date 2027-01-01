import {runStudioJob} from './index.js'
import {observe,observePickup,supportRef} from './diagnostics.js'
import {stagePreview,finishPreview,activePreview} from './account-previews.js'

const pending=()=>Response.json({pending:true},{status:202})
const missing=()=>Response.json({code:'job_missing',error:'The card is no longer available for pickup.'},{status:410})
const tenMinutes=10*60000

// One private object per account, draft and generation ID. The Worker
// authenticates requests and validates optional account saves before dispatch.
// Interview text and model inputs stay in memory only.
export class StudioJob{
 constructor(ctx,env){
  this.ctx=ctx
  this.env=env
 }
 async fetch(request){
  const path=new URL(request.url).pathname
  if(path==='/api/studio'){
   const {owner,body}=await request.json()
   // Repeated POSTs wait for the same staging write, even if they arrive
   // while D1 is still allocating the private row.
   this.acceptance??=this.start(request,owner,body)
   const accepted=await this.acceptance
   if(accepted.status)return Response.json({error:accepted.error},{
    status:accepted.status,headers:{'X-Dearly-Job':'complete','Cache-Control':'private, no-store'}})
   return accepted.accountSaved?Response.json({pending:true,accountSaved:true},{status:202}):pending()
  }
  if(path==='/api/ack'){
   if(this.reply&&this.served)this.discard(Date.now()<this.expiresAt)
   return Response.json({ack:true})
  }
  if(this.acceptance&&!this.running)await this.acceptance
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
  // Deletion, delivery and replacement also invalidate a cached pickup.
  if(this.reply&&this.savedRow&&!await activePreview(this.env,this.savedRow))this.discard()
  if(!this.reply)return missing()
  const {text,status,headers}=this.reply
  this.served=true
  return new Response(text,{status,headers})
 }
 async alarm(){
  if(this.running)await this.running
 }
 async start(request,owner,{accountSave,...body}){
  let row
  if(accountSave){
   try{row=await stagePreview(this.env,owner,body)}
   catch{return {status:503,error:'We couldn’t save this job. Please try again.'}}
   if(!row)return {status:409,error:'Please wait for your other cards to finish.'}
   if(row.duplicate)return {accountSaved:true}
  }
  this.running=this.build(request,owner,body,row,accountSave)
  this.ctx.waitUntil(this.running)
  // Only the timestamp is durable. An alarm joins the in-flight work but
  // never submits a new generation.
  await this.ctx.storage.setAlarm(Date.now()+5000)
  return {accountSaved:!!row}
 }
 async build(request,owner,body,row,accountSave){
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
  let text=await response.text()
  if(row){
   const result=JSON.parse(text)
   const accountSaved=await finishPreview(this.env,row,accountSave,body.ratios,response.ok?result:null)
   if(accountSaved)this.savedRow=row
   text=JSON.stringify({...result,accountSaved})
  }
  this.reply={text,status:response.status,headers:[...response.headers]}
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
