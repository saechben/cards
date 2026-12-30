// Input has passed normalizeChoreography. This function travels with offline
// cards. Only the two real paper faces and ephemeral ink move during a turn.
export function contextTurn(leaf,front,reverse,cue,back,animations){
 const {action,path,mark,ink,durationMs}=cue
 const colour={ink:'#302121',paper:'#fff8e2',sea:'#176495',pine:'#155443',rose:'#b0212a',sun:'#ffbc3d'}[ink]
 const stroke=ink==='paper'||ink==='sun'?'#39271c':'#fffae9'
 const svg=(tag,attrs,parent)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value)
  parent?.append(node)
  return node
 }
 const move=(node,frames,easing='linear')=>animations.push(node.animate(frames,{
  duration:durationMs,direction:back?'reverse':'normal',fill:'both',easing
 }))
 // For an understated turn, lift the free edge first. The card changes
 // hands over its centre and settles without a bounce or a drawn layer.
 if(action==='turn'){
  const width=leaf.clientWidth
  for(const [side,node] of [front,reverse].entries()){
   move(node,Array.from({length:73},(_,j)=>{
    const t=j/72
    const turn=t*t*(3-2*t)
    const arc=Math.sin(Math.PI*turn)
    const tilt=Math.sin(Math.PI*2*turn)
    // Keep the low edge above the desk. The perspective distance is
    // three sheet widths, so compensate as the sheet nears the viewer.
    const lift=.51*width*arc
    const scale=1-.19*arc
    const angle=(side-turn)*180
    return {
     transform:'translate3d('+(-4.3*tilt)+'%,'+(-3.1*arc)+'%,'+lift+'px) rotateZ('+(-3.4*arc)+'deg) rotateY('+angle+'deg) scale('+scale+')',
     filter:'brightness('+(1-.25*arc+.045*tilt)+')',
     boxShadow:'0 '+(3+17*arc)+'px '+(8+24*arc)+'px rgb(52 31 16 / '+(.21-.11*arc)+')'
    }
   }))
  }
  return true
 }
 if(action==='none')return false
 const overlay=svg('svg',{viewBox:'0 0 160 100',preserveAspectRatio:'none','aria-hidden':'true',
  fill:'none','stroke-linejoin':'round','stroke-linecap':'round',class:'turnInk'})
 Object.assign(overlay.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'3',pointerEvents:'none',overflow:'hidden'})
 const contour=svg('path',{d:path},overlay)
 if(typeof contour.getTotalLength!=='function'||typeof contour.getPointAtLength!=='function')return
 const length=contour.getTotalLength()
 if(!Number.isFinite(length)||length<1)return
 const point=t=>contour.getPointAtLength(length*t)
 const start=point(0),finish=point(1)
 const smooth=t=>t*t*(3-2*t)
 const span=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)))
 const frames=f=>Array.from({length:65},(_,i)=>f(i/64))
 const frontHeight=front.offsetHeight,reverseHeight=reverse.offsetHeight
 const line=(d,paint,w,opacity=1,parent=overlay)=>svg('path',{d,stroke:paint,'stroke-width':w,opacity},parent)
 if(action==='wash'){
  // Sample the contour once. Translating this polygon preserves the curls
  // drawn by the writer. Two complementary cuts also work at unequal heights.
  if(typeof CSS==='undefined'||!CSS.supports('clip-path','polygon(0 0,100% 0,0 100%)'))return
  const height=Math.max(frontHeight,reverseHeight)
  if(!height)return
  // Use one physical coordinate system even when the reverse is taller.
  // Map that contour back to each face instead of stretching it twice.
  overlay.style.height=height+'px'
  overlay.style.top='calc(50% - '+height/2+'px)'
  const rim=frames(point)
  const min=Math.min(...rim.map(p=>p.x)),max=Math.max(...rim.map(p=>p.x))
  const offsets=[-max-5,165-min]
  const tide='cubic-bezier(.36,.03,.20,1)'
  for(const [side,node] of [front,reverse].entries()){
   const x=side?'0%':'100%'
   const ratio=height/Math.max(1,node.offsetHeight)
   const points=rim.map(p=>({x:p.x,y:(50+(p.y-50)*ratio).toFixed(2)}))
   move(node,offsets.map(dx=>({
    clipPath:'polygon('+x+' 0%,'+points.map(p=>((p.x+dx+(side?1:0))*.625).toFixed(2)+'% '+p.y+'%').join(',')+','+x+' 100%)'
   })),tide)
   // Clip the animated edge to the current width and height of the stock.
   // The static study already has equally sized paper on both sides.
   if(!side&&frontHeight!==reverseHeight){
    const sheet={overflow:'hidden',backgroundColor:'var(--paper)',boxShadow:'var(--shadow)'}
    move(leaf,[sheet,sheet])
   }
  }
  const foam=svg('g',{},overlay)
  line(path,stroke,7,.13,foam)
  line(path,colour,3.8,.47,foam)
  line(path,colour,1.3,1,foam)
  const crest=line(path,'#fffdf4',.52,.9,foam)
  crest.setAttribute('transform','translate(1 0)')
  const lace=line(path,colour,.56,.78,foam)
  lace.setAttribute('stroke-dasharray','2.1 1 .15 1.4')
  lace.setAttribute('transform','translate(-3.1 0)')
  move(foam,offsets.map(dx=>({transform:'translateX('+dx+'px)'})),tide)
 }else{
  // Paper cut-out on a travelling pen line. Preserve the mark's proportions
  // even when a short landscape photograph turns into a long portrait note.
  const carry=action==='carry'
  const hand=t=>smooth(span(t,.015,.83))
  const trail=svg('g',{},overlay)
  const border=line(path,stroke,carry?1.18:1.55,.8,trail)
  const centre=line(path,colour,carry?.65:.86,1,trail)
  for(const pen of [border,centre]){
   pen.setAttribute('stroke-dasharray',length+' '+length)
   move(pen,frames(t=>({strokeDashoffset:String((1-hand(t))*length)})))
  }
  move(trail,[{opacity:0},{opacity:carry?.65:1,offset:.12},{opacity:carry?.55:1,offset:.55},{opacity:0,offset:.93},{opacity:0}])
  const traveller=svg('g',{},overlay)
  if(carry){
   const cut=svg('g',{transform:'translate(-16 -16)'},traveller)
   cut.style.filter='drop-shadow(0 1.2px 1.2px #24150e52)'
   line(mark,stroke,4.7,1,cut)
   line(mark,colour,2,1,cut)
  }else{
   svg('circle',{r:1.7,fill:colour,stroke,'stroke-width':.62},traveller)
  }
  const unit=leaf.clientWidth*.625
  move(traveller,frames(t=>{
   const u=hand(t),p=point(u),a=point(Math.max(0,u-.022)),b=point(Math.min(1,u+.022))
   const bank=carry?Math.max(-18,Math.min(18,Math.atan2(b.y-a.y,Math.abs(b.x-a.x))*15)):0
   const size=(carry?.61:1)*(.6+.4*smooth(span(t,0,.14)))*(1-.7*smooth(span(t,.80,.95)))
   const scale=unit/Math.max(1,frontHeight+(reverseHeight-frontHeight)*smooth(t))
   return {transform:'translate('+p.x+'px,'+p.y+'px) scale('+size+','+size*scale+') rotate('+bank+'deg)',
    opacity:span(t,0,.08)*(1-span(t,.81,.94))}
  }))
  const drift=cue.arrival==='drift',sign=finish.x<start.x?-1:1
  const axis=drift?'X':'Y'
  for(const [side,node] of [front,reverse].entries())move(node,frames(t=>{
   const u=smooth(span(t,carry?.32:.46,1)),arc=Math.sin(u*Math.PI)
   const angle=(u-side)*180*sign
   return {transform:'translate('+sign*arc*3+'%,'+(-4*arc)+'%) rotateZ('+(-sign*4*arc)+'deg) rotate'+axis+'('+angle+'deg) scale('+(1-.095*arc)+')',
    filter:'brightness('+(1-.34*arc)+')',boxShadow:'0 '+(6+arc*14)+'px '+(10+arc*23)+'px #21120961'}
  }))
 }
 leaf.prepend(overlay)
 return true
}
