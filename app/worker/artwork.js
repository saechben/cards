// A private pen drawing bounded by its printed frame. No markup, text, URL,
// relative commands, transforms, or external resources can pass through.
export function inkDrawing(value,width=160,height=80){
 if(typeof value!=='string'||value.length>1400||!/^M[MLQCZ0-9.,\s]+$/.test(value))return ''
 const arity={M:2,L:2,Q:4,C:6,Z:0}
 const parts=value.replace(/([MLQCZ])/g,' $1 ').trim().split(/[\s,]+/)
 let segment=false
 for(let i=0;i<parts.length;){
  const command=parts[i++]
  if(!Object.hasOwn(arity,command))return ''
  for(let n=0;n<arity[command];n++){
   const token=parts[i++]
   if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(token)||Number(token)>(n%2?height:width))return ''
  }
  if(['C','L','Q'].includes(command))segment=true
 }
 // The page grammar accepts spaces in path data, while the writer may
 // split a sketch over several lines. Canonicalize after validating bounds.
 return segment?value.replace(/\s+/g,' ').trim():''
}
