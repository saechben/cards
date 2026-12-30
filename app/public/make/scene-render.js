// The same reader runs in a draft, at a private link and as a self-contained
// file. Only normalizeScene's small vocabulary enters SVG or style properties.
export function printScene(face,scene,title,photo,animate,staged=false,de=false){
 const {ink,paper,face:font,align,titleBox:box,photoBox,behavior}=scene
 const svg=(tag,attrs,parent)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
  parent?.append(node)
  return node
 }
 const plane=()=>svg('svg',{viewBox:'0 0 300 200',class:'printLayer','aria-hidden':'true',
  'stroke-linecap':'round','stroke-linejoin':'round'},face)
 function inkLayer(parent,which){
  for(const {plane,d,fill,stroke,width} of scene.layers)if(plane===which)
   svg('path',{d,fill,stroke,'stroke-width':width},parent)
 }
 face.classList.add('artPrint')
 face.style.backgroundColor=paper
 inkLayer(plane(),'back')
 if(photo){
  photo.classList.add('edge-'+scene.edge)
  const {x,y,w,h}=photoBox
  Object.assign(photo.style,{left:x/3+'%',top:y/2+'%',width:w/3+'%',height:h/2+'%'})
  face.append(photo)
 }
 const front=plane()
 inkLayer(front,'front')
 for(const {text,x,y,color} of scene.labels){
  const node=svg('text',{x,y,fill:color,'text-anchor':'middle','dominant-baseline':'central',
   'letter-spacing':'.6','font-size':Math.min(7,Math.min(x-2,298-x)*2/(.84*text.length)),
   'font-family':'DM, sans-serif','font-weight':'700'},front)
  node.textContent=text
 }
 const heading=document.createElement('div')
 heading.className='printHeadline face-'+font
 heading.textContent=title
 Object.assign(heading.style,{left:box.x/3+'%',top:box.y/2+'%',width:box.w/3+'%',height:box.h/2+'%',textAlign:align,color:ink})
 face.append(heading)
 // Fit the real font in its allotted rectangle. Container units keep the
 // result proportional when the sheet changes width during extraction.
 function fit(){
  let lo=2,hi=Math.min(32,box.h/2.65)
  const size=n=>{heading.style.fontSize=n+'cqw'}
  if(heading.clientWidth){
   for(let j=0;j<8;j++){
    const mid=(lo+hi)/2
    size(mid)
    if(heading.scrollHeight<=heading.clientHeight&&heading.scrollWidth<=heading.clientWidth)lo=mid
    else hi=mid
   }
  }else lo=Math.min(hi,box.w/Math.max(3,title.length*1.4))
  size(lo*.975)
 }
 fit()
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{
  if(!heading.isConnected)return
  fit()
  document.fonts?.ready.then(()=>{if(heading.isConnected)fit()})
 })
 if(!scene.travel)return
 const track=svg('path',{d:scene.travel,fill:'none',stroke:'none'},front)
 const actor=svg('g',{class:'printActor'},front)
 inkLayer(actor,'actor')
 const values=scene.travel.match(/\d+(?:\.\d+)?/g).map(Number)
 const position=(x,y,r=0)=>'translate('+(x-20)+'px,'+(y-20)+'px) rotate('+r+'deg)'
 actor.style.transformOrigin='20px 20px'
 actor.style.transform=position(...(animate&&behavior!=='still'?values.slice(0,2):values.slice(-2)))
 if(staged||!animate||behavior==='still'||!actor.animate||!track.getTotalLength)return
 const length=track.getTotalLength()
 if(length<=0)return
 // Distance along a curve, rather than raw Bézier t, keeps a cable taut.
 // A hanging load responds to acceleration. A rolling object turns by arc length.
 const points=[]
 const frames=Array.from({length:97},(_,i)=>{
  const t=i/96,progress=t*t*(3-2*t)
  const {x,y}=track.getPointAtLength(length*progress)
  points.push({x,y})
  const r=behavior==='swing'?Math.sin(t*5*Math.PI)*Math.sin(t*Math.PI)*5:
   behavior==='roll'?progress*length*180/(Math.PI*14)*(values.at(-2)<values[0]?-1:1):0
  return {transform:position(x,y,r)}
 })
 const duration=behavior==='roll'?1850:3700,delay=260
 const motion=actor.animate(frames,{duration,delay,fill:'both',easing:'linear'})
 // The drawing doubles as the handle. Reuse its sampled path for direct
 // manipulation without evaluating writer code or adding a second animation.
 front.setAttribute('aria-hidden','false')
 actor.setAttribute('role','button')
 actor.setAttribute('tabindex','0')
 actor.setAttribute('aria-label',de?'Illustration bewegen':'Move illustration')
 svg('rect',{x:0,y:0,width:40,height:40,rx:6,fill:'transparent'},actor)
 let drag,moved=false
 function send(){
  const back=motion.currentTime>delay+duration/2
  motion.playbackRate=back?-1:1
  motion.play()
 }
 actor.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){
   e.preventDefault()
   if(!e.repeat&&!drag)send()
  }
 }
 actor.onclick=e=>{
  e.stopPropagation()
  if(!moved||e.detail===0)send()
  moved=false
 }
 actor.onpointerdown=e=>{
  if(drag||e.button!==0)return
  const box=front.getBoundingClientRect()
  if(!box.width||!box.height)return
  actor.setPointerCapture(e.pointerId)
  motion.pause()
  moved=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,box}
 }
 actor.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  if(!moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return
  moved=true
  const {box}=drag
  const x=(e.clientX-box.left)*300/box.width,y=(e.clientY-box.top)*200/box.height
  let best=Infinity,index=0
  for(const [i,p] of points.entries()){
   const distance=(x-p.x)**2+(y-p.y)**2
   if(distance<best){best=distance;index=i}
  }
  motion.currentTime=delay+duration*index/(points.length-1)
 }
 actor.onpointerup=actor.onpointercancel=actor.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  if(e.type!=='pointerup')motion.play()
 }
}

export function printSlip(root,face,scene,still,drawing,closeLabel){
 const slip=document.createElement('button')
 slip.type='button';slip.className='printSlip'
 slip.setAttribute('aria-haspopup','dialog')
 slip.textContent=scene.tab
 face.append(slip)
 slip.onclick=()=>{
  const dialog=document.createElement('dialog'),ticket=document.createElement('div')
  const note=document.createElement('div'),back=document.createElement('button')
  dialog.className='ticketDesk'
  dialog.setAttribute('aria-label',scene.tab)
  ticket.className='paperTicket'
  if(drawing)ticket.append(drawing)
  note.textContent=scene.aside
  if(scene.aside.length>75)note.className='longAside'
  ticket.append(note)
  back.textContent=closeLabel;back.type='button';back.autofocus=true
  back.onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=()=>{dialog.remove();slip.focus({preventScroll:true})}
  dialog.append(ticket,back);root.append(dialog);dialog.showModal()
  if(still()||!ticket.animate)return
  const from=slip.getBoundingClientRect(),to=ticket.getBoundingClientRect()
  const x=from.left+from.width/2-to.left-to.width/2,y=from.top+from.height/2-to.top-to.height/2
  ticket.animate([
   {transform:'translate('+x+'px,'+y+'px) rotate(-8deg) scale(.24)',opacity:.2},
   {transform:'translateY(-3%) rotate(1deg) scale(1.02)',offset:.74,opacity:1},
   {transform:'rotate(-3deg)'}
  ],{duration:570,easing:'cubic-bezier(.17,.72,.24,1)'})
 }
}
