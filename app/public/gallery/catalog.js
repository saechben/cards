// Download data, never executable code, from the sample store.
const stories=[]
const sampleCatalog=fetch('/gallery/stories.json',{signal:AbortSignal.timeout(6000)})
 .then(async response=>{
  if(!response.ok)throw Error('Missing gallery')
  const rows=await response.json()
  const labels=['title','tone','occasion','deck','label','extra']
  const ids=new Set()
  for(const s of rows){
   if(!/^[a-z0-9-]{1,48}$/.test(s.id)||ids.has(s.id)||!Number.isInteger(s.slot)||s.slot<0||s.slot>3||
      !labels.every(k=>typeof s[k]==='string')||!Array.isArray(s.text)||s.text.length!==7||
      !Array.isArray(s.captions)||s.captions.length!==4||!Array.isArray(s.durations)||s.durations.length!==7||
      !s.durations.every(d=>Number.isFinite(d)&&d>0))throw Error('Invalid sample catalog')
   ids.add(s.id)
   s.seconds=s.durations.reduce((a,b)=>a+b,0)
  }
  stories.push(...rows)
 }).catch(()=>{
  document.body.classList.add('noSamples')
  document.querySelector('.shelf').textContent='The sample collection is unavailable. You can still create your own card.'
 })
