import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {standalone} from '../public/make/card.js'

// Exercise the actual offline script, which has no imports or browser globals
// beyond the DOM. A static text assertion would miss a misplaced dependency.
function readCard(design,artwork,reverse,{name='Nina',front,stampPhoto,choreography,animations,language='de'}={}){
 function element(tag){
  const node={tag,className:'',children:[],dataset:{},style:{setProperty(key,value){this[key]=value}},
   setAttribute(key,value){this[key==='class'?'className':key]=value},
   replaceChildren(...items){this.children=[];this.append(...items)},
   prepend(...items){this.children.unshift(...items);for(const n of items)n.parent=this},
   append(...items){this.children.push(...items);for(const n of items)n.parent=this},
   remove(){this.parent.children=this.parent.children.filter(n=>n!==this)},
   showModal(){this.open=true},
   close(){this.open=false;this.onclose()},
   focus(){this.focused=true},
   get lastElementChild(){return this.children.at(-1)},
   get firstElementChild(){return this.children[0]},
   querySelectorAll(selector){
    return this.children.flatMap(n=>[...(n.classList.contains(selector.slice(1))?[n]:[]),...n.querySelectorAll(selector)])
   },
   querySelector(selector){return this.querySelectorAll(selector)[0]},
   getAnimations(){return []},contains(){return false},
   isConnected:true,clientWidth:360,offsetWidth:360,offsetHeight:240,
   animate(frames,timing){
    if(!animations)throw Error('Reduced motion must skip animations')
    animations.push({node:this,frames,timing})
    return {finished:Promise.resolve(),cancel(){}}
   }
  }
  node.classList={
   add(...names){node.className+=' '+names.join(' ')},
   contains(name){return node.className.split(' ').includes(name)},
   remove(name){node.className=node.className.split(' ').filter(k=>k!==name).join(' ')}
  }
  return node
 }
 const host=element('main')
 const document={querySelector:()=>host,createElement:element,createElementNS:(_,tag)=>element(tag)}
 const pages=[
  front||{type:'cover',html:'{{title}}{{1}}',title:'Lavender',text:'',pics:[0]},
  reverse||{type:'note',html:'{{text}}',text:'The sky over the lake.',pics:[],effect:'none'},
  {type:'album',html:'{{1}}{{2}}',pics:[1,2],captions:['Dawn','Dusk']},
  {type:'end',html:'{{text}}',text:'Bis bald',pics:[],effect:'none'}
 ]
 const delivery={name,language,motion:'auto',choreography,stationery:'postcard-v1',design,artwork,pages,stampPhoto,photos:['a','b','c']}
 const html=standalone(delivery,[],'','')
 runInNewContext(html.split('<script>')[1].split('</script>')[0],{document,matchMedia:()=>({matches:!animations})})
 return host
}

test('standalone cards carry their own cover illustration, albums and text-only pages',async()=>{
 const art='M 10.5 18 Q 70 0 124 12 L 122 22 Z'
 for(const [cover,album] of [['print','strip'],['split','stack'],['poster','story']]){
  const host=readCard({cover,album,motif:'waves',turn:'fold'},art)
  const next=host.querySelector('.advance')
  assert.equal(next.textContent,'Umschlag öffnen')
  assert.equal(host.querySelector('.wax').textContent,'N')
  assert.notEqual(host.querySelector('.paperDrawing').firstElementChild.d,art)
  await next.onclick()
  assert.equal(host.querySelector('.paperDrawing').firstElementChild.d,art)
  assert.ok(host.querySelector('.front-'+cover))
  assert.equal(host.querySelector('.printPhoto').firstElementChild.src,'a')
  next.onclick()
  assert.equal(host.querySelector('.imprint').querySelector('.paperDrawing').firstElementChild.d,art)
  next.onclick()
  const group=host.querySelector('.collection-'+album).querySelector('.printGroup')
  assert.deepEqual(group.children.map(photo=>photo.lastElementChild.textContent),['Dawn','Dusk'])
  next.onclick()
  assert.equal(host.querySelector('.storyLeaf').querySelector('.setText').textContent,'Bis bald')
  assert.equal(host.querySelector('.storyLeaf').querySelector('.paperDrawing').firstElementChild.d,art)
 }
})

test('type-only covers and stamps use a safe initial and the hidden note remains optional',async()=>{
 const front={type:'cover',title:'Vierundzwanzig Stunden in der Stadt, in der wir uns zum ersten Mal begegnet sind',html:'{{title}}',text:'',pics:[]}
 const reverse={type:'note',html:'{{text}}',text:'Erinnerst du dich?',pics:[],egg:'Am Hintereingang.',effect:'none'}
 for(const [cover,name,mark] of [['print','«élise»','É'],['poster','dich','✦'],['split','🌿 美','美']]){
  const host=readCard({cover,motif:'none'},'',reverse,{front,name})
  const next=host.querySelector('.advance')
  assert.equal(host.querySelector('.wax').textContent,mark)
  await next.onclick()
  const sheet=host.querySelector('.letterpress')
  assert.ok(sheet.classList.contains('front-'+cover))
  assert.ok(sheet.classList.contains('fine'))
  assert.equal(sheet.querySelector('.setTitle').textContent,front.title)
  assert.equal(sheet.querySelector('.headpiece').textContent,mark)
  assert.equal(sheet.querySelector('.paperDrawing'),undefined)
  next.onclick()
  const stamp=host.querySelector('.imprint'),ps=host.querySelector('.postscript')
  assert.equal(stamp.querySelector('.stampType').textContent,mark)
  assert.equal(stamp.tag,'button')
  assert.equal(ps.hidden,true)
  stamp.onclick()
  assert.equal(ps.hidden,false)
  assert.equal(ps.textContent,reverse.egg)
  stamp.onclick()
  assert.equal(ps.hidden,true)
 }
})

test('without a cover photo, the panel uses the actual illustration ahead of the stock motif',async()=>{
 const artwork='M 10 5 L 79 24 Q 35 50 25 40 Z'
 const front={type:'cover',title:'Deine Serviettenskizze',html:'{{title}}',text:'',pics:[]}
 const host=readCard({cover:'poster',motif:'route'},artwork,undefined,{front})
 await host.querySelector('.advance').onclick()
 assert.equal(host.querySelector('.inkPanel').firstElementChild.firstElementChild.d,artwork)
 assert.equal(host.querySelector('.headpiece'),undefined)
 assert.equal(host.querySelector('.printPhoto'),undefined)
})

test('the offline stamp opens a private print with an optional caption and returns to the letter',async()=>{
 const stampPhoto='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=='
 for(const [language,egg,label] of [['de','<b>Nur für dich</b>','Zurück zur Karte'],['en','','Back to card']]){
  const reverse={type:'note',html:'{{text}}',text:'Hi',effect:'none',pics:[],egg}
  const host=readCard(undefined,'',reverse,{stampPhoto,language})
  const next=host.querySelector('.advance')
  await next.onclick();next.onclick()
  const stamp=host.querySelector('.imprint')
  assert.equal(stamp.tag,'button')
  assert.equal(stamp['aria-haspopup'],'dialog')
  assert.equal(host.querySelector('.postscript'),undefined)
  assert.equal(host.querySelector('.stampImage'),undefined)
  for(let turn=0;turn<2;turn++){
   stamp.onclick()
   const popup=host.querySelector('.stampReveal')
   assert.equal(popup.open,true)
   assert.equal(popup.querySelector('.stampImage').src,stampPhoto)
   assert.equal(popup.querySelector('.stampCaption')?.textContent,egg||undefined)
   const back=popup.querySelector('.stampBack')
   assert.equal(back.textContent,label)
   if(turn===0)back.onclick()
   else popup.close()
   assert.equal(host.querySelector('.stampReveal'),undefined)
   assert.equal(host.querySelector('.imprint'),stamp)
   assert.equal(stamp.focused,true)
  }
 }
})

test('empty stamps and remote or oversized pictures have no photo trigger',async()=>{
 for(const stampPhoto of [undefined,'https://example.test/hidden.jpg','data:image/jpeg;base64,/9j/'+'A'.repeat(400000)]){
  const host=readCard(undefined,'',undefined,{stampPhoto})
  const next=host.querySelector('.advance')
  await next.onclick();next.onclick()
  const stamp=host.querySelector('.imprint')
  assert.equal(stamp.tag,'div')
  assert.equal(stamp['aria-hidden'],'true')
  assert.equal(stamp['aria-haspopup'],undefined)
 }
})

test('legacy cards retain their original cover and unsupported artwork never becomes a path',async()=>{
 for(const style of [undefined,{motif:'none',cover:'print'}]){
  const host=readCard(style,style?'M 1 1"><script>not a drawing</script>':'')
  await host.querySelector('.advance').onclick()
  assert.equal(host.querySelector('.paperDrawing'),undefined)
  assert.equal(!!host.querySelector('.editionCover'),!!style)
 }
})

test('the compiled margin sketch appears on the reverse of a standalone card',async t=>{
 const {engine}=await import('./engine.js')
 const {prepareStudio,designStudio}=await import('./studio.js')
 const letterArt='M 8 20 Q 52 52 90 18 Q 53 60 8 20 Z'
 const record={name:'Nina',sign:'',question:'',language:'de',theme:'pine',title:'Kaffeepause',
  hello:'Nina,',letter:'Ich nehm den nächsten Umweg mit dir.',letterArt,coverPhoto:0,albums:[],finale:''}
 t.mock.method(engine,'complete',async()=>({raw:JSON.stringify(record),usage:{input:1,output:1}}))
 const input=prepareStudio({messages:['Eine Kaffeepause für Nina.'],language:'de',ratios:[],finish:true})
 const card=await designStudio({OPENAI_API_KEY:'mock'},input,async()=>{})
 const host=readCard(undefined,'',card.pages[1])
 const next=host.querySelector('.advance')
 await next.onclick()
 next.onclick()
 const sheet=host.querySelector('.composition')
 const [heading]=sheet.children
 const svg=heading.lastElementChild.firstElementChild
 assert.equal(svg.tag,'svg')
 assert.equal(svg.viewBox,'0 0 100 60')
 assert.equal(svg.firstElementChild.d,letterArt)
 assert.equal(sheet.querySelector('.setTitle').textContent,record.hello)
 assert.equal(sheet.querySelector('.setText').textContent,record.letter)
})

const quiet={arrival:'drift',page:2,action:'turn',ink:'ink',durationMs:1500,path:'',mark:''}
test('downloaded quiet cards move both faces for the authored time, and can turn back',async()=>{
 const animations=[]
 const host=readCard({cover:'print',turn:'slide',motif:'none'},'',undefined,{choreography:quiet,animations})
 await host.querySelector('.advance').onclick()
 for(const [button,direction] of [['.advance','normal'],['.rewind','reverse']]){
  animations.length=0
  host.querySelector(button).onclick()
  const faces=animations.filter(({node})=>node.classList.contains('paperFace'))
  assert.equal(faces.length,2)
  assert.ok(!host.querySelector('.turnInk'))
  for(const {frames,timing} of faces){
   assert.equal(timing.duration,quiet.durationMs)
   assert.equal(timing.direction,direction)
   // A generic flip could inherit the timing but would not lift off the desk.
   const middle=frames[Math.floor(frames.length/2)]
   assert.match(middle.transform,/translate3d\([^,]+,[^,]+,[1-9][\d.]*px\)/)
   assert.notEqual(middle.boxShadow,frames[0].boxShadow)
   assert.ok(frames.every(frame=>!frame.transform.includes('NaN')))
  }
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(host.querySelectorAll('.paperFace').length,1)
  assert.ok(!host.querySelector('.inTransit'))
 }
})

test('reduced motion skips the landing and custom turns in downloaded cards',async()=>{
 const trace={arrival:'drift',page:3,action:'trace',ink:'sea',durationMs:1220,path:'M 10 90 Q 85 11 133 25',mark:''}
 for(const choreography of [trace,quiet]){
  const host=readCard({cover:'print',turn:'flip',album:'stack',motif:'none'},'',undefined,{choreography})
  const next=host.querySelector('.advance')
  await next.onclick()
  next.onclick()
  next.onclick()
  assert.ok(host.querySelector('.collection-stack'))
  assert.ok(!host.querySelector('.turnInk'))
  host.querySelector('.rewind').onclick()
  assert.equal(host.querySelector('.setText').textContent,'The sky over the lake.')
 }
})
