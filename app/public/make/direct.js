// The writer owns the composition. The reader owns the document, fonts,
// private images and execution boundary. Validate again after decryption.
export function validateDirect(value,photoCount){
 const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{status:422})}
 const {html,css}=value||{}
 check(Number.isInteger(photoCount)&&photoCount>=0&&photoCount<=12,'Check the photo count.')
 check(typeof html==='string'&&html.trim()&&html.length<=64000&&typeof css==='string'&&css.trim()&&css.length<=48000,'Supply an HTML body fragment and its CSS.')
 const cleanStyle=s=>{
  const style=s.replace(/\/\*[\s\S]*?\*\//g,'')
  check(!/[<\\\0]|@(?:import|font-face|namespace|document|charset)\b|(?:https?:|data:|blob:|javascript:|image-set\s*\(|expression\s*\()/i.test(style),'Use local styles and the supplied fonts only.')
  check(!/url\s*\(/i.test(style.replace(/url\(\s*(["']?)#[\w-]+\1\s*\)/gi,'')),'Use url(#id) only.')
 }
 cleanStyle(css)
 const tags=new Set(('main section article aside nav header footer figure figcaption div span p h1 h2 h3 h4 h5 h6 em strong small i b u s mark sup sub blockquote cite time br hr img input label details summary button dialog ol ul li dl dt dd address output abbr wbr '+
  'svg path g rect circle ellipse line polyline polygon text tspan defs pattern clippath mask lineargradient radialgradient stop use title desc symbol filter feturbulence fecolormatrix feblend fegaussianblur feoffset femerge femergenode fedropshadow').split(' '))
 const attrs=new Set(('id class style lang dir role hidden inert tabindex title for type checked name value alt src loading decoding open popover popovertarget popovertargetaction '+
  'xmlns viewbox preserveaspectratio href xlink:href xmlns:xlink d x y dx dy x1 x2 y1 y2 cx cy r rx ry fx fy fr width height fill stroke fill-opacity stroke-opacity fill-rule clip-rule stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity transform transform-origin pathlength points vector-effect paint-order clip-path clippathunits mask maskunits maskcontentunits filter color shape-rendering '+
  'gradientunits gradienttransform spreadmethod offset stop-color stop-opacity patternunits patterncontentunits patterntransform text-anchor font font-family font-weight font-style font-size textlength lengthadjust letter-spacing dominant-baseline alignment-baseline word-spacing text-decoration rotate '+
  'in in2 result mode basefrequency numoctaves stitchtiles seed values stddeviation flood-color flood-opacity color-interpolation-filters').split(' '))
 const empty=new Set(['br','hr','input','img','wbr'])
 const ids=new Set(),photos=new Set(),stack=[],switches=[],labels=new Set(),popovers=new Set(),buttons=[]
 const token=/<(\/?)([A-Za-z][\w-]*)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))?)*)\s*(\/?)>/y
 const attr=/\s+([\w:.-]+)(?:\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'))?/g
 let cursor=0,count=0,summary=false
 while((cursor=html.indexOf('<',cursor))!==-1){
  token.lastIndex=cursor
  const m=token.exec(html)
  check(m,'Check HTML syntax. Quote all attribute values and escape literal < signs.')
  cursor=token.lastIndex
  const tag=m[2].toLowerCase()
  check(tags.has(tag)&&++count<=3000,'Use only supported text, illustration and control elements.')
  if(m[1]){
   check(!m[3].trim()&&!m[4]&&stack.pop()===tag,'Match all opening and closing tags.')
   continue
  }
  const inSvg=stack.includes('svg')||tag==='svg'
  if(tag==='title')check(inSvg,'Put title elements only inside SVG.')
  if(!empty.has(tag)){
   check(!m[4]||inSvg,'Close non-void HTML tags explicitly.')
   if(!m[4])stack.push(tag)
   check(stack.length<=60,'Use a shallower document.')
  }
  const a=Object.create(null)
  for(const [,name,v,w] of m[3].matchAll(attr)){
   const k=name.toLowerCase(),s=v??w??''
   check((attrs.has(k)||/^(aria|data)-[a-z][\w-]*$/.test(k))&&!Object.hasOwn(a,k),'Remove unsupported or duplicate attributes.')
   if(k==='src')check(tag==='img'&&/^photo:([1-9]|1[0-2])$/.test(s),'Use src="photo:1" for the first image, and so on.')
   if(k==='href'||k==='xlink:href')check(tag==='use'&&/^#[\w-]+$/.test(s),'Only use local SVG references.')
   if(k==='style'||['mask','clip-path','fill','stroke','filter'].includes(k))cleanStyle(s)
   if(k==='id'){
    check(/^[\w-]+$/.test(s)&&!ids.has(s),'Use unique simple IDs.')
    ids.add(s)
   }
   a[k]=s
  }
  if(tag==='img'){
   const n=Number(a.src?.slice(6))
   check(n>=1&&n<=photoCount&&!photos.has(n),'Use each numbered photo exactly once.')
   photos.add(n)
  }
  if(tag==='input'){
   check(['checkbox','radio'].includes(a.type)&&a.id,'Provide a checkbox or radio with an id.')
   switches.push(a.id)
  }
  if(tag==='label'&&a.for)labels.add(a.for)
  if(tag==='summary'&&stack.includes('details'))summary=true
  if(tag==='button'){
   check(a.popovertarget,'Buttons must open or close a popover.')
   buttons.push(a.popovertarget)
  }
  if(a.id&&Object.hasOwn(a,'popover'))popovers.add(a.id)
 }
 check(!stack.length,'Close all HTML elements.')
 check(photos.size===photoCount,'Include every supplied photograph exactly once.')
 check(buttons.every(id=>popovers.has(id))&&switches.every(id=>labels.has(id))&&[...labels].every(id=>switches.includes(id)),'Connect all controls to their targets.')
 check(summary||buttons.length||switches.length&&/:checked\b/.test(css),'Include a working interaction to open or explore the card.')
 return {html,css}
}

export function directText({html,css}){
 const copy=[html.replace(/<[^>]*>/g,' ')]
 for(const m of html.matchAll(/\b(?:alt|aria-label|title)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))copy.push(m[1]??m[2])
 for(const m of css.matchAll(/\bcontent\s*:\s*(?:"([^"]+)"|'([^']+)')/gi))copy.push(m[1]??m[2])
 return copy.join(' ').replace(/&#(x[\da-f]+|\d+);/gi,(_,code)=>{
  const n=code[0].toLowerCase()==='x'?parseInt(code.slice(1),16):Number(code)
  return n<=0x10ffff?String.fromCodePoint(n):' '
 }).replace(/&(?:nbsp|apos|quot|amp|lt|gt|rsquo|lsquo|rdquo|ldquo|hellip);/gi,' ').replace(/\s+/g,' ').trim()
}
