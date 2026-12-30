// Only this read is retried. Never repeat a paid generation POST on a
// disconnected response. The server holds a poll for at most ten seconds.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
// A reloaded tab may be resuming a full HTML build with a 480s writing budget.
export const studioWaitMs=510000
export async function collectJob(request,draft,job){
 const until=Date.now()+studioWaitMs
 let failures=0,missing=0
 while(Date.now()<until){
  try{
   const result=await request('studio-job',{draft,job},AbortSignal.timeout(22000))
   if(!result.pending)return result
   failures=0
  }catch(error){
   // A reload can race the upload. Check once more before offering a retry.
   if(error.code==='job_missing'&&!missing++){await wait(2500);continue}
   if(!error.disconnected||++failures>3)throw error
   await wait(error.status===429?10000:1000*2**(failures-1))
  }
 }
 throw Object.assign(Error('Connection interrupted'),{disconnected:true})
}
