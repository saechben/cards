import {seal} from './wax.js'
import {mountStamp} from './stamp.js'
import {mountPairs} from './pairs.js'
import {sample,scenes} from './sequence.js'
const $=sel=>document.querySelector(sel)
const desk=$('.plane'),group=$('#group'),arena=$('#arena'),hint=$('#hint'),touch=$('#touch')
const studies=scenes.map((scene,index)=>{
 const button=document.createElement('button')
 const plane=desk.cloneNode(true)
 plane.setAttribute('aria-hidden','true')
 button.className='study'
 button.setAttribute('aria-label','View '+scene.name+' on its own')
 button.innerHTML='<strong><i>'+String.fromCharCode(65+index)+'</i>'+scene.name+'</strong>'
 const viewport=document.createElement('span')
 viewport.className='stageCrop'
 viewport.append(plane);button.prepend(viewport);group.append(button)
 button.onclick=()=>choose(index)
 return makePlayer(plane)
})
const solo=makePlayer(desk)
function makePlayer(plane){
 const find=selector=>plane.querySelector(selector)
 const mail=find('.mail'),sheet=find('.sheet'),flap=find('.flap')
 const insert=find('.insert'),wax=find('.wax')
 const figures=[...plane.querySelectorAll('.print')],photoPile=find('.photos')
 const envShade=find('.envShade'),pageShade=find('.shadow')
 const front=sheet.querySelector('.front'),back=sheet.querySelector('.back')
 insert.append(front.cloneNode(true))
 insert.setAttribute('aria-hidden','true')
 wax.append(seal())
 const foldShadow=document.createElement('div')
 foldShadow.className='flapShadow'
 flap.before(foldShadow)
 return {mail,sheet,flap,insert,wax,figures,photoPile,envShade,pageShade,front,back,foldShadow}
}
const theme=$('#mode'),variants=[...$('#variants').children]
const scrub=$('#scrub'),toggle=$('#toggle'),speed=$('#speed'),clips=[...$('#chapters').children]
const segments=[...$('#rail').children]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let width=desk.getBoundingClientRect().width
let current=0,elapsed=0,rate=1,playing=false,frame=0,then=0,stopAt=0,chapter=-1
const active=()=>scenes[current]||scenes[1]
const end=()=>active().marks[4]
const clipOf=t=>Math.max(0,Math.min(3,active().marks.findLastIndex(mark=>mark<=t)))
function transform(node,p,arrival=false){
 const yaw=' rotateY('+p.ry+'deg)',pitch=' rotateX('+p.rx+'deg)'
 node.style.transform='translate3d('+p.x*width+'px,'+p.y*width+'px,'+p.z*width+'px) rotateZ('+p.rz+'deg)'+(arrival?yaw+pitch:pitch+yaw)+' scale('+(p.scale??1)+')'
}
function shade(node,p){
 const h=Math.min(.59,p.z),tilt=Math.cos(p.ry*Math.PI/180)
 const sx=Math.max(.035,Math.abs(tilt))*(p.scale??1)
 const sy=Math.max(.045,Math.abs(Math.cos(p.rx*Math.PI/180)))*(p.scale??1)
 node.style.transform='translate('+((p.x+.009+h*.21)*width)+'px,'+((p.y+.019+h*.53)*width)+'px) rotate('+p.rz+'deg) scale('+sx+','+sy+')'
 node.style.filter='blur('+(width*(.021+.147*h))+'px)'
 node.style.opacity=String(.255/(1+5*h))
}
function paint(player,index,time){
 const {mail,sheet,flap,insert,wax,figures,photoPile,envShade,pageShade,front,back,foldShadow}=player
 const s=sample(index,time)
 back.style.transform=index===1?'rotateX(180deg)':'rotateY(180deg)'
 mail.hidden=envShade.hidden=!s.envelopeVisible
 if(s.envelopeVisible){
  transform(mail,s.env,true);shade(envShade,s.env)
  if(s.fade!==1)envShade.style.opacity=Number(envShade.style.opacity)*s.fade
  mail.style.opacity=s.fade
  // Positive rotation lifts the lower lip toward the eye.
  flap.style.transform='perspective('+2.7*width+'px) rotateX('+s.flap+'deg)'
  flap.style.zIndex=s.flap>90?'0':'3'
  foldShadow.style.opacity=Math.max(0,1-s.flap/72)
  foldShadow.style.transform='translateY(.58cqw) scaleY('+Math.max(.05,Math.cos(s.flap*Math.PI/180))+')'
  wax.style.transform='translateY(-50%) translateZ(1px) scale('+(1+.055*Math.sin(Math.PI*s.seal))+') rotate('+(-6+8*s.seal)+'deg)'
  insert.style.transform='translateY('+(-98.25*s.pull)+'%) scale(.94)'
  insert.hidden=s.cleared
 }
 sheet.hidden=pageShade.hidden=!s.cleared
 if(s.cleared){
  transform(sheet,s.card);shade(pageShade,s.card)
  const lit=Math.sin(Math.PI*s.flip)
  front.style.filter=back.style.filter=lit>.001?'brightness('+(1-.32*lit)+')':''
  back.setAttribute('aria-hidden',s.flip<.5);front.setAttribute('aria-hidden',s.flip>=.5)
 }
 photoPile.hidden=!s.showPhotos
 if(s.showPhotos)s.prints.forEach((p,j)=>{
  const photo=figures[j]
  transform(photo,p)
  const h=p.z
  photo.style.boxShadow='.08cqw .19cqw .07cqw #a99073,'+(.35+h*14)+'cqw '+(.75+h*31)+'cqw '+(1.45+h*13)+'cqw rgb(62 36 11 / '+(.24-h*.35)+')'
 })
}
function render(t){
 elapsed=Math.min(end(),Math.max(0,t))
 const i=clipOf(elapsed),times=active().marks
 // A common cue starts each chapter. Shorter gestures settle and wait
 // instead of slowing down to match the longest animation.
 if(current===3){
  studies.forEach((player,j)=>{
   const m=scenes[j].marks
   paint(player,j,Math.min(m[i+1],m[i]+elapsed-times[i]))
  })
 }else paint(solo,current,elapsed)
 const progress=i+(elapsed-times[i])/(times[i+1]-times[i])
 scrub.value=String(progress*1000)
 scrub.setAttribute('aria-valuetext',clips[i].textContent+' '+Math.round((progress-i)*100)+'%')
 segments.forEach((part,j)=>part.style.setProperty('--part',Math.min(100,Math.max(0,(progress-j)*100))+'%'))
 if(i!==chapter){
  chapter=i
  clips.forEach((el,j)=>el.setAttribute('aria-current',j===i))
 }
 const ready=Math.abs(elapsed-times[1])<.001&&!playing
 hint.classList.toggle('show',ready)
 hint.hidden=!ready
 touch.setAttribute('aria-label',playing?'Pause preview':ready?'Open envelope':elapsed>=end()?'Replay card':'Continue preview')
}
function ui(){
 toggle.setAttribute('aria-label',playing?'Pause':elapsed>=end()?'Replay':'Play')
 toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play')
}
function stop(){
 cancelAnimationFrame(frame);playing=false
 render(elapsed);ui()
}
function tick(now){
 const delta=Math.max(0,Math.min((now-then)/1000,.08))
 then=now
 render(Math.min(stopAt,elapsed+delta*rate))
 if(elapsed+.00001>=stopAt){
  stop()
  $('#live').textContent=(current===3?'Comparison':active().name)+' · '+clips[Math.max(0,clipOf(elapsed-.001))].textContent+' complete.'
  return
 }
 frame=requestAnimationFrame(tick)
}
function play(from=0,to=end()){
 cancelAnimationFrame(frame)
 playing=true;stopAt=to;then=performance.now()
 render(from);ui()
 frame=requestAnimationFrame(tick)
}
function move(){
 if(playing)return stop()
 if(elapsed>=end())return play()
 play(elapsed)
}
function jump(j){
 if(reduced.matches){stop();render(active().marks[j+1]);ui();return}
 play(active().marks[j],active().marks[j+1])
}
function choose(j,initial=false){
 current=j;chapter=-1
 arena.hidden=j===3;group.hidden=j!==3
 measure()
 $('#live').textContent=''
 variants.forEach((el,k)=>el.setAttribute('aria-pressed',j===k))
 if(reduced.matches){stop();render(active().marks[1]);ui()}
 else play(0,initial?active().marks[1]:end())
}
variants.forEach((el,j)=>el.onclick=()=>choose(j))
clips.forEach((el,j)=>el.onclick=()=>jump(j))
touch.onclick=()=>{
 if(!playing&&reduced.matches){jump(elapsed>=end()?0:clipOf(elapsed));return}
 move()
}
toggle.onclick=move
$('#restart').onclick=()=>play()
speed.onclick=()=>{
 rate=rate===1?.5:1
 speed.textContent=rate+'×'
 speed.setAttribute('aria-label',rate===1?'Switch to half speed':'Switch to normal speed')
}
scrub.onpointerdown=()=>{if(playing)stop()}
scrub.oninput=()=>{
 const position=Number(scrub.value)/1000,j=Math.min(3,Math.floor(position)),m=active().marks
 if(playing)stop()
 render(m[j]+(position-j)*(m[j+1]-m[j]));ui()
}
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!$('#waiting').hidden||e.target===scrub)return
 if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();move()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  e.preventDefault();choose((current+(e.key==='ArrowRight'?1:2))%3)
 }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop()})
reduced.addEventListener('change',()=>{if(reduced.matches)jump(0)})
let craft=false
theme.onclick=()=>{
 const show=$('#waiting').hidden
 if(show)stop()
 $('#viewer').hidden=$('#variants').hidden=show;$('#waiting').hidden=!show
 theme.querySelector('use').setAttribute('href',show?'#back':'#clock')
 theme.querySelector('span').textContent=show?'Card motion':'While you wait'
 if(show&&!craft){
  mountStamp($('#craft'),{onPlace:changePrint})
  mountPairs($('#pairs'))
  craft=true
 }
 if(!show)resize()
}
let stamped=false
function activity(match){
 $('#game-title').innerHTML=match?'Find the <em>pairs.</em>':'A stamp for <em>Mia.</em>'
 $('#make').setAttribute('aria-pressed',!match)
 $('#match').setAttribute('aria-pressed',match)
 $('#craft').hidden=match
 $('#pairs').hidden=!match
 $('#guide').hidden=stamped&&!match
 $('#seeStamp').hidden=match||!stamped
 $('#guide').textContent=match?'Turn over two stamps at a time.':'Pick an illustration and ink for the sample card.'
}
$('#make').onclick=()=>activity(false)
$('#match').onclick=()=>activity(true)
const defaultPrint=$('.stamp-print').innerHTML
function changePrint(print){
 stamped=!!print
 for(const holder of document.querySelectorAll('.stamp-print')){
  if(!print)holder.innerHTML=defaultPrint
  else{
   const {art,dark,mid,sky,sun}=print
   holder.innerHTML='<svg viewBox="0 0 126 148" style="--dark:'+dark+';--mid:'+mid+';--sky:'+sky+';--sun:'+sun+';--paper:#fff6dd;color:'+dark+'"><rect width="126" height="148" fill="'+sky+'"/><g fill="'+dark+'">'+art+'</g><path fill="'+dark+'" d="M0 128H126V148H0Z"/><text x="63" y="143" text-anchor="middle" fill="#fff6dd" font-family="Georgia,serif" font-size="14" letter-spacing="2">MEMORI</text></svg>'
  }
 }
 activity(false)
}
$('#seeStamp').onclick=()=>{
 theme.click()
 if(current===3)choose(0)
 jump(2)
 toggle.focus({preventScroll:true})
}
function measure(){
 const node=current===3?group.querySelector('.plane'):desk
 width=node.offsetWidth||width
}
function resize(){measure();render(elapsed)}
const watcher=new ResizeObserver(resize)
watcher.observe(desk);watcher.observe(group.querySelector('.plane'))

// Grain and out-of-focus leaves are fixed on the table, independent from
// the moving paper. Render once to keep per-frame work on the compositor.
function paper(){
 let seed=76254
 const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 const tile=document.createElement('canvas'),p=tile.getContext('2d')
 tile.width=tile.height=280
 const grain=p.createImageData(280,280)
 for(let i=0;i<grain.data.length;i+=4){
  const v=rand()*255
  grain.data[i]=grain.data[i+1]=grain.data[i+2]=v
  grain.data[i+3]=28
 }
 p.putImageData(grain,0,0)
 document.documentElement.style.setProperty('--grain','url('+tile.toDataURL()+')')
 const tree=$('#garden'),c=tree.getContext('2d')
 tree.width=1520;tree.height=980
 function branch(x,y,angle,l,n){
  const ex=x+l*Math.cos(angle),ey=y+l*Math.sin(angle)
  c.beginPath();c.moveTo(x,y)
  c.quadraticCurveTo(x+(ex-x)*.43-6,y+(ey-y)*.57,ex,ey)
  c.lineWidth=1.2*n+2;c.strokeStyle='#7d684ec5';c.stroke()
  if(n>0){
   branch(ex,ey,angle-.2+rand()*.65,l*.74,n-1)
   branch(x+.67*(ex-x),y+.67*(ey-y),angle-.85+rand()*.2,l*.7,n-1)
  }
  if(n<3){
   for(let j=0;j<3;j++){
    c.save();c.translate(ex,ey);c.rotate(angle+j*1.35-1)
    c.scale(.44+rand()*.79,.28+rand()*.45)
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(23,-47,66,-28,131,-2)
    c.bezierCurveTo(80,21,33,45,0,0)
    c.fillStyle='rgba(102,88,60,'+(.32+rand()*.6)+')';c.fill();c.restore()
   }
  }
 }
 branch(-135,580,-.9,190,4)
 branch(93,-98,1.08,113,3)
 c.translate(1520,980);c.rotate(Math.PI)
 branch(-127,418,-.76,176,4)
}
paper()
render(0)
Promise.all([document.fonts.ready,...Array.from(document.images,img=>img.decode().catch(()=>{}))]).then(()=>location.hash==='#compare'?choose(3):choose(0,true))
