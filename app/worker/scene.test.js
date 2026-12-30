import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {normalizeScene} from '../public/make/scene.js'
import {standalone} from '../public/make/card.js'

const line={plane:'back',d:'M 0 0 L 300 200',fill:'none',stroke:'#18233c',width:1}
const actor={...line,plane:'actor',d:'M 0 0 L 40 40 L 0 40 Z',fill:'#982225'}
const caption={text:'Tickets for two',color:'#18233c',x:200,y:15}
const scene={paper:'#fcf1d9',ink:'#18233c',accent:'#982225',
 titleBox:{x:12,y:14,w:180,h:48},face:'italic',align:'left',
 photoBox:{x:12,y:68,w:270,h:122},edge:'arch',
 layers:[line,{...line,plane:'front'},actor],labels:[caption],
 travel:'M 20 100 L 280 100',behavior:'swing',tab:'Pull here',aside:'Just us.'}

test('scene normalization is idempotent and removes unrelated data from every layer',()=>{
 const extra={interview:'private',script:'ignored'}
 const cleaned=normalizeScene({...scene,...extra,
  photoBox:{...scene.photoBox,...extra},titleBox:{...scene.titleBox,...extra},
  layers:scene.layers.map(item=>({...item,...extra})),labels:[{...caption,...extra}]})
 assert.deepEqual(cleaned,scene)
 assert.deepEqual(normalizeScene(cleaned),scene)
 const busy=normalizeScene({...scene,layers:Array(20).fill(line),labels:Array(9).fill(caption)})
 assert.equal(busy.layers.length,16)
 assert.equal(busy.labels.length,3)
})

test('invalid paper or title falls back to stationery, while an invalid extra is discarded locally',()=>{
 for(const bad of [null,undefined,[],'classic',{...scene,ink:scene.paper.toUpperCase()},
  {...scene,accent:'red'},{...scene,paper:'url(external)'},
  ...[{x:-1},{x:121},{h:14},{w:51},{w:'100'},{y:Infinity},{y:153}].map(box=>({...scene,titleBox:{...scene.titleBox,...box}}))])
  assert.equal(normalizeScene(bad),undefined)
 const clean=normalizeScene({...scene,face:'unknown',align:'top',edge:'sticker',
  photoBox:{...scene.photoBox,w:289},tab:'<script>',labels:[{...caption,x:300},{...caption,text:'<img>'},caption]})
 assert.deepEqual(clean,{...scene,face:'serif',align:'left',edge:'plain',photoBox:null,tab:'',aside:''})
 for(const bad of [{tab:' '.repeat(5)},{tab:'x'.repeat(33)},{aside:'x'.repeat(151)},{aside:'a\nb'}]){
  const {tab,aside}=normalizeScene({...scene,...bad})
  assert.equal(tab+aside,'')
 }
})

test('drawing bounds distinguish paper, actor and continuous travel paths',()=>{
 for(const invalid of [{d:'M0 0'},{d:'M0 0 L301 3'},{d:'M0 0 Q1 201 2 3'},
  {d:'M0 0 C5 6 7 8'},{d:'M0 0 L1 2"/>'},{d:'M0 0 L2.333 4'},
  {d:'M0 0'+' L1 1'.repeat(180)},{stroke:'url(#pen)'},{fill:'pink'},{width:9},{plane:'other'}])
  assert.deepEqual(normalizeScene({...scene,layers:[{...line,...invalid},line]}).layers,[line])
 const cleaned=normalizeScene({...scene,layers:[{...actor,d:'M0 0 L40 41'},line]})
 assert.deepEqual(cleaned.layers,[line])
 assert.equal(cleaned.travel,'')
 assert.equal(cleaned.behavior,'still')
 for(const travel of ['M0 0 L3 4 Z','M0 0 M2 3 L4 5','M 0 -3 L 20 20','M0 0'+' L1 2'.repeat(61)]){
  const result=normalizeScene({...scene,travel})
  assert.equal(result.behavior,'still')
  assert.equal(result.travel,'')
 }
 const path='M 0 0\n Q 1.25 2 3 4 C 10 18 42 100 300 200'
 assert.equal(normalizeScene({...scene,travel:path}).travel,path.replace('\n',''))
})

// Run the actual exported script with only the DOM surface the card uses.
// The single straight test track has a known 260-unit arc length.
function download(input,{reduce=true,photo=true,motion='auto'}={}){
 const animations=[]
 function element(tag){
  const node={tag,className:'',children:[],dataset:{},isConnected:true,
   style:{setProperty(k,v){this[k]=v}},
   setAttribute(k,v){this[k==='class'?'className':k]=v},
   append(...items){this.children.push(...items);for(const n of items)n.parent=this},
   replaceChildren(...items){this.children=[];this.append(...items)},
   remove(){this.parent.children=this.parent.children.filter(n=>n!==this)},
   replaceWith(other){this.parent.children[this.parent.children.indexOf(this)]=other;other.parent=this.parent},
   get childNodes(){return this.children},
   get firstElementChild(){return this.children[0]},
   get lastElementChild(){return this.children.at(-1)},
   querySelectorAll(q){
    return this.children.flatMap(n=>[...(q===n.tag||q.startsWith('.')&&n.classList.contains(q.slice(1))?[n]:[]),...n.querySelectorAll(q)])
   },
   querySelector(q){return this.querySelectorAll(q)[0]},
   contains(){return false},getAnimations(){return []},
   showModal(){this.open=true},close(){this.open=false;this.onclose()},focus(){this.focused=true},
   animate(frames,timing){
    assert.ok(!reduce,'Reduced motion requested')
    const handle={finished:Promise.resolve(),cancel(){},pause(){this.paused=true},play(){this.paused=false}}
    animations.push({node:this,frames,timing,handle})
    return handle
   }
  }
  node.classList={
   add(...names){node.className+=' '+names.join(' ')},
   contains(name){return node.className.split(' ').includes(name)},
   remove(name){node.className=node.className.split(' ').filter(k=>k!==name).join(' ')}
  }
  if(tag==='path'){
   node.getTotalLength=()=>260
   node.getPointAtLength=distance=>({x:20+distance,y:100})
  }
  return node
 }
 const host=element('main')
 const document={querySelector:()=>host,createElement:element,createElementNS:(_,tag)=>element(tag)}
 const pages=[
  {type:'cover',title:'Last lift',text:'',html:photo?'{{title}}{{1}}':'{{title}}',pics:photo?[0]:[]},
  {type:'end',title:'',text:'Same time tomorrow?',html:'{{text}}',pics:[],effect:'none'}
 ]
 const card={stationery:'postcard-v1',scene:input,design:{cover:'print'},name:'N',language:'en',
  photos:photo?['fixture']:[],pages,motion}
 const html=standalone(card,[],'','')
 runInNewContext(html.split('<script>')[1].split('</script>')[0],{document,matchMedia:()=>({matches:reduce})})
 return {host,animations,next:host.querySelector('.advance')}
}

test('downloaded scenes render a photograph between the ink planes, a headline and a separate discovery',async()=>{
 const {host,next}=download(scene)
 await next.onclick()
 const cover=host.querySelector('.artPrint')
 const photo=cover.querySelector('.printPhoto'),title=cover.querySelector('.printHeadline')
 assert.equal(title.textContent,'Last lift')
 assert.ok(title.classList.contains('face-italic'))
 assert.equal(title.style.left,'4%')
 assert.equal(title.style.top,'7%')
 assert.equal(photo.firstElementChild.src,'fixture')
 assert.ok(photo.classList.contains('edge-arch'))
 assert.equal(photo.style.width,'90%')
 assert.equal(photo.style.height,'61%')
 const [back,front]=cover.querySelectorAll('.printLayer')
 assert.ok(cover.children.indexOf(back)<cover.children.indexOf(photo))
 assert.ok(cover.children.indexOf(photo)<cover.children.indexOf(front))
 assert.equal(front.querySelector('text').textContent,caption.text)
 assert.equal(front.querySelector('.printActor').firstElementChild.d,actor.d)
 next.onclick()
 assert.equal(host.querySelector('.setText').textContent,'Same time tomorrow?')
 const slip=host.querySelector('.printSlip')
 assert.equal(slip.textContent,scene.tab)
 slip.onclick()
 assert.equal(host.querySelector('.paperTicket').lastElementChild.textContent,scene.aside)
 host.querySelector('.ticketDesk').lastElementChild.onclick()
 assert.ok(!host.querySelector('.ticketDesk'))
 assert.ok(slip.focused)
})

test('a scene without photo geometry keeps an illustration or falls back to the existing photo cover',async()=>{
 for(const photo of [false,true]){
  const {host,next}=download({...scene,photoBox:null},{photo})
  await next.onclick()
  assert.equal(!!host.querySelector('.artPrint'),!photo)
  if(photo)assert.equal(host.querySelector('.front-print').querySelector('img').src,'fixture')
  else assert.equal(host.querySelector('.printHeadline').textContent,'Last lift')
 }
})

test('the envelope stages the first actor pose and photo geometry until the print settles',async()=>{
 const {host,next,animations}=download(scene,{reduce:false})
 const opening=next.onclick()
 const insert=host.querySelector('.insert')
 const pose=insert.querySelector('.printActor').style.transform
 const photo=insert.querySelector('.printPhoto')
 assert.equal(photo.tag,'span')
 assert.equal(animations.length,0)
 await opening
 const settled=host.querySelector('.artPrint')
 const motion=animations.find(a=>a.node===settled.querySelector('.printActor'))
 assert.equal(pose,motion.frames[0].transform)
 for(const field of ['left','top','width','height'])
  assert.equal(photo.style[field],settled.querySelector('.printPhoto').style[field])
})

test('actors follow the authored route once, with distinct glide, rolling and suspended motion',async()=>{
 for(const behavior of ['glide','roll','swing']){
  const {next,animations}=download({...scene,behavior},{reduce:false})
  await next.onclick()
  const actors=animations.filter(a=>a.node.classList.contains('printActor'))
  assert.equal(actors.length,1)
  const {frames}=actors[0]
  assert.match(frames[0].transform,/translate\(0px,80px\)/)
  assert.match(frames.at(-1).transform,/translate\(260px,80px\)/)
  const angles=Array.from(frames,f=>Number(f.transform.match(/rotate\(([^)]+)deg\)/)[1]))
  assert.ok(angles.every(Number.isFinite))
  if(behavior==='glide')assert.ok(angles.every(angle=>angle===0))
  if(behavior==='roll')assert.ok(angles.at(-1)>360)
  if(behavior==='swing')assert.ok(Math.max(...angles)>0&&Math.min(...angles)<0)
 }
})

test('the moving drawing can be dragged on its path, tapped or operated by keyboard without turning the page',async()=>{
 const {host,next,animations}=download(scene,{reduce:false})
 await next.onclick()
 const node=host.querySelector('.printActor')
 const {handle,timing}=animations.find(a=>a.node===node)
 assert.equal(node.role,'button')
 node.parent.getBoundingClientRect=()=>({left:30,top:60,width:600,height:400})
 node.setPointerCapture=id=>assert.equal(id,1)
 const start={pointerId:1,button:0,clientX:590,clientY:260}
 node.onpointerdown(start)
 assert.ok(handle.paused)
 node.onpointermove({...start,clientX:330,clientY:95})
 assert.equal(handle.currentTime,timing.delay+timing.duration/2)
 node.onpointerup({...start,type:'pointerup'})
 let stopped=false
 node.onclick({detail:1,stopPropagation(){stopped=true}})
 assert.ok(stopped&&handle.paused)
 node.onclick({detail:1,stopPropagation(){}})
 assert.equal(handle.playbackRate,1)
 assert.equal(handle.paused,false)
 handle.currentTime=timing.delay+timing.duration
 node.onkeydown({key:'Enter',preventDefault(){}})
 assert.equal(handle.playbackRate,-1)
 assert.ok(host.querySelector('.artPrint'))
})

test('reduced motion, static actors and fade leave the artwork visible without animating it',async()=>{
 for(const [behavior,motion,reduce] of [['roll','auto',true],['still','auto',false],['glide','fade',false],['swing','still',false]]){
  const {host,next,animations}=download({...scene,behavior},{motion,reduce})
  await next.onclick()
  const actor=host.querySelector('.printActor')
  assert.equal(actor.role,undefined)
  assert.match(actor.style.transform,/translate\(260px,80px\)/)
  assert.ok(!animations.some(a=>a.node===actor))
 }
})
