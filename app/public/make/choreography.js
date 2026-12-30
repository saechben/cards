// One optional accent per card. This runs at the writer, recipient and checkout
// boundaries, and may be embedded verbatim in an offline card. A bad accent
// should never prevent the rest of a card from opening.
export function normalizeChoreography(value,pageCount){
 if(!value||typeof value!=='object'||Array.isArray(value))return
 const {arrival,page,action,path,mark,ink,durationMs}=value
 if(!['drop','drift','none'].includes(arrival))return
 if(action==='none')return {arrival,page:0,action,path:'',mark:'',ink:'ink',durationMs:1000}
 if(!Number.isInteger(pageCount)||!Number.isInteger(page)||page<2||page>pageCount)return
 if(!Number.isInteger(durationMs)||durationMs<650||durationMs>1800)return
 // A timed paper turn needs a real destination, but no drawing.
 if(action==='turn'){
  if(path!==''||mark!==''||ink!=='ink')return
  return {arrival,page,action,path,mark,ink,durationMs}
 }
 if(!['carry','trace','wash'].includes(action)||!['sea','pine','rose','sun','paper','ink'].includes(ink))return

 // A single continuous trajectory or an independent 32x32 pen drawing.
 // Explicit absolute commands keep every control point inside the frame.
 function valid(d,drawing){
  if(typeof d!=='string'||d.length>480||!/^M[MLQCZ0-9 \t\r\n]+$/.test(d))return false
  const arity={M:1,L:1,Q:2,C:3,Z:0}
  const tokens=d.replace(/([MLQCZ])/g,' $1 ').trim().split(/\s+/)
  const wash=!drawing&&action==='wash'
  let lastY,hasStroke=false
  for(let i=0;i<tokens.length;){
   const op=tokens[i++]
   if(!Object.hasOwn(arity,op))return false
   if(!drawing&&(op==='Z'||(op==='M'&&i!==1)))return false
   if(op==='Z'&&!hasStroke)return false
   for(let j=0;j<arity[op];j++){
    const a=tokens[i++],b=tokens[i++]
    if(!/^\d{1,3}$/.test(a)||!/^\d{1,3}$/.test(b))return false
    const x=Number(a),y=Number(b)
    if(x>(drawing?32:160)||y>(drawing?32:100))return false
    if(wash&&(x<40||x>120||(lastY===undefined?y!==0:y<lastY)))return false
    lastY=y
   }
   if(op==='L'||op==='Q'||op==='C')hasStroke=true
  }
  return hasStroke&&(!wash||lastY===100)
 }
 if(!valid(path,false)||!(action==='carry'?valid(mark,true):mark===''))return
 return {arrival,page,action,path,mark,ink,durationMs}
}
