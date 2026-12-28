// Shared by the browser and the operator's pre-upload check.
export function readStories(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Missing stories')
 const labels=['title','tone','occasion','deck','label','extra']
 const ids=new Set()
 const strings=(list,n)=>Array.isArray(list)&&list.length===n&&list.every(v=>typeof v==='string')
 return rows.map(s=>{
  if(!s||typeof s.id!=='string'||!/^[a-z0-9-]{1,48}$/.test(s.id)||ids.has(s.id)||
     !Number.isInteger(s.slot)||s.slot<0||s.slot>3||!labels.every(k=>typeof s[k]==='string')||
     !strings(s.text,7)||!strings(s.captions,4)||!Array.isArray(s.durations)||s.durations.length!==7||
     !s.durations.every(d=>Number.isFinite(d)&&d>0))throw Error('Invalid sample catalog')
  ids.add(s.id)
  return {...s,seconds:s.durations.reduce((a,b)=>a+b,0)}
 })
}
