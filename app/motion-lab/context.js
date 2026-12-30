import {makePlayer,paint,paper} from './paper.js'
import {scenes} from './sequence.js'
import {contextTurn} from '../public/make/context-turn.js'

const $=s=>document.querySelector(s)
const {cards,pictures}=JSON.parse($('#data').textContent)
const captions={
 ridge:['That red cabin was our entire first date.','A small ink gondola follows the angle of the real cable as the card turns. The pylon reappears in the margin.'],
 shore:['I’d like my terrible Saturday alarm back.','The shore in the photograph gives the page turn its shape. The two boards turn up again beside the letter.'],
 bake:['We both tried to catch the last cherry…','One little cherry comes loose, falls and bounces twice. A splatter of cream signs off the joke.'],
 quiet:['We just sat out there on those two boards in silence.','The envelope drifts down. The photograph lifts and turns slowly in the light, leaving the water undisturbed.']
}
const desk=$('.plane'),player=makePlayer(desk)
const {sheet,front,back,insert,pageShade}=player
player.custom=true
const stories=Array.from($('#stories').children),clips=Array.from($('#chapters').children)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const toggle=$('#toggle'),scrub=$('#scrub'),touch=$('#touch'),speed=$('#speed'),dialog=$('#dialog')
let id,card,index,marks,rate=1,now=0,playing=false,last=0,frame,turnTimes=[],width=0
const still=()=>reduced.matches||card.motion==='still'
const chooseNext=n=>select(stories[(stories.findIndex(s=>s.dataset.id===id)+n+stories.length)%stories.length].dataset.id)
paper()
function measure(){
 width=desk.offsetWidth
 const letter=$('.back p')
 letter.style.fontSize=''
 const start=parseFloat(getComputedStyle(letter).fontSize)
 for(let j=1;letter.offsetHeight>width*.535&&j<=35;j++)letter.style.fontSize=(start*(1-j/100))+'px'
}
function select(next,first=false){
 stop()
 for(const a of turnTimes)a.cancel()
 turnTimes=[]
 sheet.querySelector('.turnInk')?.remove()
 id=next;card=cards[id]
 const cue=card.choreography
 index=cue?.arrival==='drift'?1:0
 const [start,open,turn]=scenes[index].marks
 const end=turn+(cue?.durationMs||900)/1000
 marks=[start,open,turn,end,end+1.6]
 document.body.dataset.story=id
 for(const button of stories)button.setAttribute('aria-pressed',String(button.dataset.id===id))
 if(!first&&location.protocol!=='file:')history.replaceState(null,'','#'+id)
 const to='For '+card.name
 $('.outside span').textContent=to
 $('.address span').textContent=to
 $('.stamp-print img').src=pictures[card.photo]
 $('.drawing path').setAttribute('d',card.letterArt||'')
 $('.back p').textContent=(card.hello?card.hello+'\n':'')+card.text+'\n'
 const sign=document.createElement('span')
 sign.textContent=card.sign;$('.back p').append(sign)
 front.querySelector('img').src=pictures[card.photo]
 front.querySelector('.caption').textContent=card.title
 insert.replaceChildren(front.cloneNode(true))
 $('#quote').textContent='“'+captions[id][0]+'”'
 $('#other').hidden=card.photo!=='shore'
 $('#other').textContent=id==='shore'?'Same photo · Compare with Thank you →':'Same photo · Compare with Homecoming →'
 const detail=cue?' · '+(index?'B · Drift':'A · Drop')+' · '+cue.durationMs/1000+' s':' · Still'
 $('#dialog h1').textContent=card.title
 $('#dialog blockquote').textContent='“'+card.story+'”'
 $('#choice').textContent=captions[id][1]+detail
 $('#live').textContent=card.title+'. '+captions[id][1]
 clips[0].textContent=still()?'Envelope':index?'B · Drift':'A · Drop'
 clips[1].textContent=still()?'Front':'Opening'
 clips[2].textContent=still()?'Turn over':'Transition'
 speed.disabled=still()
 // Build once on visible faces so sampled paths use real dimensions.
 player.sheet.hidden=false
 measure()
 if(!still()){
  front.hidden=back.hidden=false
  const duration=(end-turn)*1000
  if(card.motion==='fade'){
   for(const [side,node] of [front,back].entries())turnTimes.push(node.animate(
    [{opacity:1-side},{opacity:side}],{duration,fill:'both',easing:'ease-in-out'}))
  }else if(!cue||!contextTurn(sheet,front,back,cue,false,turnTimes)){
   contextTurn(sheet,front,back,{action:'turn',durationMs:duration},false,turnTimes)
  }
  for(const a of turnTimes){a.pause();a.currentTime=0}
 }
 render(turn)
 if(!first&&!still())play(turn)
}
function render(time){
 now=Math.max(0,Math.min(time,marks[4]))
 pageShade.style.translate=''
 pageShade.style.scale=''
 let t=Math.min(now,marks[2])
 if(still())t=now<marks[1]?marks[1]:marks[2]
 paint(player,index,t,width)
 const phase=Math.min(1,Math.max(0,(now-marks[2])/(marks[3]-marks[2])))
 for(const a of turnTimes)a.currentTime=phase*(marks[3]-marks[2])*1000
 const moving=turnTimes.length>0
 const reversed=phase>=.5
 if(still()){
  player.mail.style.transform='none';player.envShade.style.transform='none'
  sheet.style.transform='none';pageShade.style.transform='none'
 }
 front.hidden=!moving&&reversed;back.hidden=!moving&&!reversed
 front.setAttribute('aria-hidden',String(reversed));back.setAttribute('aria-hidden',String(!reversed))
 const action=card.choreography?.action
 if(moving&&phase>0&&phase<1&&action!=='wash'&&card.motion!=='fade'){
  const plain=!action||action==='turn'||action==='none'
  const lift=Math.sin(Math.PI*(plain?phase*phase*(3-2*phase):Math.min(1,Math.max(0,(phase-.32)/.68))))
  pageShade.style.opacity=String(.255-.17*lift)
  pageShade.style.filter='blur('+(width*(.021+.075*lift))+'px)'
  if(plain){
   pageShade.style.translate=(width*.035*lift)+'px '+(width*.055*lift)+'px'
   pageShade.style.scale=(1-.84*lift)+' 1'
  }
 }
 const step=Math.min(3,marks.findLastIndex(m=>now>=m))
 const progress=step+(now-marks[step])/(marks[step+1]-marks[step])
 clips.forEach((b,j)=>{
  b.setAttribute('aria-current',String(step===j))
  $('#rail').children[j].style.setProperty('--part',Math.min(100,Math.max(0,(progress-j)*100))+'%')
 })
 scrub.value=Math.round(progress*1000)
 scrub.setAttribute('aria-valuetext',clips[step].textContent+' '+Math.round((progress-step)*100)+'%')
 status()
}
function status(){
 const replay=now>=marks[3]
 const label=playing?'Pause':still()?(replay?'Show front':'Show letter'):replay?'Replay transition':'Play'
 toggle.setAttribute('aria-label',label)
 touch.setAttribute('aria-label',label)
 $('#toggle use').setAttribute('href',playing?'#pause':replay?'#again':'#play')
}
function stop(){
 playing=false;cancelAnimationFrame(frame)
 if(marks)status()
}
function tick(t){
 if(t<last){frame=requestAnimationFrame(tick);return}
 now+=(t-last)*rate/1000;last=t
 render(now)
 if(now>=marks[4])stop()
 else frame=requestAnimationFrame(tick)
}
function play(from){
 stop()
 if(still()){render(from<marks[2]?marks[2]:marks[3]);return}
 playing=true;render(from)
 // Let the reader register the cover. Rewinding into the opening instead
 // would bring the departing envelope back behind the photo on replay.
 last=performance.now()+(from===marks[2]?360:0)
 frame=requestAnimationFrame(tick)
}
function togglePlay(){
 if(playing)return stop()
 if(still()){render(now>=marks[3]?marks[2]:marks[3]);return}
 play(now>=marks[3]?marks[2]:now)
}
for(const button of stories){
 button.querySelector('img').src=pictures[cards[button.dataset.id].photo]
 button.onclick=()=>select(button.dataset.id)
}
clips.forEach((button,j)=>button.onclick=()=>{
 stop()
 if(still()||j===3)render(still()?[0,marks[2],marks[3],marks[3]][j]:marks[4])
 else play(marks[j])
})
touch.onclick=toggle.onclick=togglePlay
$('#other').onclick=()=>select(id==='shore'?'quiet':'shore')
$('#restart').onclick=()=>{stop();if(still())render(marks[2]);else play(0)}
$('#brief').onclick=()=>{stop();dialog.showModal()}
$('#close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
speed.onclick=()=>{rate=rate===1?.5:1;speed.textContent=rate+'×';speed.setAttribute('aria-label',rate===1?'Switch to half speed':'Switch to full speed')}
scrub.oninput=()=>{
 stop()
 const value=scrub.valueAsNumber/1000,j=Math.min(3,Math.floor(value))
 render(marks[j]+(value-j)*(marks[j+1]-marks[j]))
}
window.addEventListener('keydown',e=>{
 if(dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.target===scrub)return
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();chooseNext(e.key==='ArrowRight'?1:-1)}
 if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();togglePlay()}
})
window.addEventListener('resize',()=>{measure();render(now)})
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
reduced.onchange=()=>select(id,true)
select(Object.hasOwn(cards,location.hash.slice(1))?location.hash.slice(1):'ridge',true)
document.fonts.ready.then(()=>{measure();render(now)})
