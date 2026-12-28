// Shared by the Worker, editor and offline reader. Parse a small HTML dialect
// into layout instructions. Never inject provider markup or evaluate scripts.
export function paperLayout(html) {
 const fail=()=>{throw Object.assign(Error('Use supported layout tags, styles and placeholders.'),{status:422})}
 if(typeof html!=='string'||html.length>5800)fail()
 const properties=new Set(('display flex flex-direction flex-wrap align-items align-self justify-content gap grid-template-columns grid-column grid-row width min-width max-width min-height aspect-ratio margin margin-top margin-bottom padding padding-top padding-bottom border border-top border-bottom border-left border-right border-radius outline outline-offset background background-color box-shadow color font-family font-size font-style font-weight line-height letter-spacing text-align text-transform text-decoration transform transform-origin').split(' '))
 function styles(raw) {
  const out=[]
  for(const entry of raw.split(';')){
   if(!entry.trim())continue
   const [key,value,...more]=entry.split(':').map(s=>s.trim())
   if(!properties.has(key)||!value||more.length||value.length>240||!/^[a-z0-9#.,% ()+-]+$/i.test(value))fail()
   for(const [,fn] of value.matchAll(/([a-z0-9-]+) *\(/gi)){
    if(!['var','min','max','clamp','calc','rgb','rgba','linear-gradient','radial-gradient','rotate','translate','translateX','translateY','repeat','minmax'].includes(fn))fail()
   }
   if(key==='display'&&!['block','grid','flex','inline-block'].includes(value))fail()
   // The writer sometimes joins the bundled family and its fallback with a space.
   const font=key==='font-family'&&/^(Instrument|DM|Hand)(?:[ ,]+(?:serif|sans|sans-serif|cursive|handwriting))?$/i.exec(value)
   if(font){
    const family=font[1].toLowerCase()
    out.push([key,family==='instrument'?'Instrument, serif':family==='dm'?'DM, sans-serif':'Hand, cursive'])
   }else out.push([key,value])
  }
  return out
 }
 const root={children:[]}, stack=[root], slots=[]
 const pattern=/\s+|<div(?: style="([^"]*)")?>|<\/div>|\{\{(title|text|[1-4])\}\}|<path d="([Mm][MmZzLlHhVvCcSsQqTtAaEe0-9., +\-]*)"\s*\/>/gy
 let n=0
 while(pattern.lastIndex<html.length){
  const m=pattern.exec(html)
  if(!m||++n>160||stack.length>10)fail()
  const parent=stack.at(-1)
  if(m[0].startsWith('<div')){
   const node={style:styles(m[1]||''),children:[]}
   parent.children.push(node);stack.push(node)
  }else if(m[0]==='</div>'){
   if(stack.length===1)fail()
   stack.pop()
  }else if(m[2]){
   if(slots.includes(m[2]))fail()
   slots.push(m[2]);parent.children.push({slot:m[2]})
  }else if(m[3])parent.children.push({path:m[3]})
 }
 if(stack.length!==1)fail()
 return {nodes:root.children,slots}
}
