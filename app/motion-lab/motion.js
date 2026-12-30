import {makePlayer,paint,paper} from './paper.js'
import {mountStamp} from './stamp.js'
import {mountPairs} from './pairs.js'
import {scenes} from './sequence.js'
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
const theme=$('#mode'),variants=[...$('#variants').children]
const scrub=$('#scrub'),toggle=$('#toggle'),speed=$('#speed'),clips=[...$('#chapters').children]
const segments=[...$('#rail').children]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let width=desk.getBoundingClientRect().width
let current=0,elapsed=0,rate=1,playing=false,frame=0,then=0,stopAt=0,chapter=-1
const active=()=>scenes[current]||scenes[1]
const end=()=>active().marks[4]
const clipOf=t=>Math.max(0,Math.min(3,active().marks.findLastIndex(mark=>mark<=t)))
function render(t){
 elapsed=Math.min(end(),Math.max(0,t))
 const i=clipOf(elapsed),times=active().marks
 // A common cue starts each chapter. Shorter gestures settle and wait
 // instead of slowing down to match the longest animation.
 if(current===3){
  studies.forEach((player,j)=>{
   const m=scenes[j].marks
   paint(player,j,Math.min(m[i+1],m[i]+elapsed-times[i]),width)
  })
 }else paint(solo,current,elapsed,width)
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

paper()
render(0)
Promise.all([document.fonts.ready,...Array.from(document.images,img=>img.decode().catch(()=>{}))]).then(()=>location.hash==='#compare'?choose(3):choose(0,true))
