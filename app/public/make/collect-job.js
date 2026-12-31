// Only this read is retried. Never repeat a paid generation POST on a
// disconnected response. The server holds a poll for at most ten seconds.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
// A reloaded tab may be resuming a full HTML build with a 480s writing budget.
export const studioWaitMs=510000
export async function collectJob(request,draft,job,unconfirmed){
 const poll=()=>request('studio-job',{draft,job},AbortSignal.timeout(22000))
 let lastPoll=Date.now(),failures=0,canRace=!!unconfirmed
 const until=lastPoll+studioWaitMs
 while(Date.now()<until){
  lastPoll=Date.now()
  try{
   const result=await poll()
   if(!result.pending)return result
   failures=0;canRace=false
  }catch(error){
   // Reload can race the upload. A missing edit looks expired because the
   // draft already has a finished original. Recheck once during upload only.
   if(canRace&&error.status===410){
    const age=Date.now()-unconfirmed.startedAt
    if(error.code==='job_missing'||error.code==='job_expired'&&unconfirmed.edit&&age>=0&&age<30000){
     canRace=false
     await wait(2500)
     continue
    }
   }
   if(!error.disconnected)throw error
   if(Date.now()>=until)break
   if(++failures>3)throw error
   await wait(error.status===429?10000:1000*2**(failures-1))
  }
 }
 // A suspended tab can wake past the deadline with a stale pending response
 // or an aborted fetch. Allow one pickup after a gap longer than the 22s
 // request timeout plus the longest backoff. Never restart the polling loop.
 if(Date.now()-lastPoll>45000){
  const result=await poll()
  if(!result.pending)return result
 }
 throw Object.assign(Error('Connection interrupted'),{disconnected:true})
}
