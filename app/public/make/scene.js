// A 300 × 200 print. Keep only bounded geometry, type choices and plain
// copy. This same function is embedded in downloads and runs on uploads.
export function normalizeScene(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return
 const colour=v=>typeof v==='string'&&/^#[a-fA-F0-9]{6}$/.test(v)
 const paint=v=>colour(v)||v==='none'
 const range=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
 const label=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v)
 const box=(v,minW,minH)=>{
  if(!v)return
  const {x,y,w,h}=v
  if(range(x,0,300)&&range(y,0,200)&&range(w,minW,300-x)&&range(h,minH,200-y))return {x,y,w,h}
 }
 const path=(d,actor=false,travel=false)=>{
  if(typeof d!=='string'||d.length>(travel?300:840)||!/^M[MLQCZ0-9.,\s]+$/.test(d))return
  const args=d.replace(/([MLQCZ])/g,' $1 ').trim().split(/[\s,]+/)
  const n={M:2,L:2,Q:4,C:6,Z:0}
  let stroke=false
  for(let i=0;i<args.length;){
   const op=args[i++]
   if(!Object.hasOwn(n,op)||(travel&&(op==='Z'||op==='M'&&i!==1)))return
   for(let j=0;j<n[op];j++){
    const token=args[i++]
    if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(token)||+token>(actor?40:j%2?200:300))return
   }
   if(op!=='M'&&op!=='Z')stroke=true
  }
  if(stroke)return d.replace(/\s+/g,' ').trim()
 }
 const {paper,ink,accent,face,align,edge,behavior,tab,aside}=input
 const titleBox=box(input.titleBox,52,15)
 if(!titleBox||!colour(ink)||!colour(paper)||ink.toLowerCase()===paper.toLowerCase()||!colour(accent))return
 const out={paper,ink,accent,titleBox,face:['italic','serif','block','hand'].includes(face)?face:'serif',
  align:['left','right','center'].includes(align)?align:'left',photoBox:box(input.photoBox,40,30)||null,
  edge:['plain','arch','round','print'].includes(edge)?edge:'plain',layers:[],labels:[],
  behavior:'still',travel:'',tab:'',aside:''}
 if(Array.isArray(input.layers)){
  for(const item of input.layers.slice(0,16)){
   if(!item)continue
   const {plane,fill,stroke,width}=item
   if(!['back','front','actor'].includes(plane)||!paint(fill)||!paint(stroke)||!range(width,0,8))continue
   const d=path(item.d,plane==='actor')
   if(d)out.layers.push({plane,d,fill,stroke,width})
  }
 }
 if(Array.isArray(input.labels)){
  for(const item of input.labels.slice(0,3)){
   if(!item)continue
   const {text,x,y,color}=item
   if(label(text,32)&&range(x,16,284)&&range(y,6,194)&&colour(color))out.labels.push({text,x,y,color})
  }
 }
 const route=path(input.travel,false,true)
 if(route&&out.layers.some(l=>l.plane==='actor')){
  out.travel=route
  if(['glide','swing','roll'].includes(behavior))out.behavior=behavior
 }
 if(label(tab,32)&&label(aside,150)){
  out.tab=tab;out.aside=aside
 }
 return out
}
