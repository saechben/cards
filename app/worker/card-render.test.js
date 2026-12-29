import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {standalone} from '../public/make/card.js'

// Exercise the actual offline script, which has no imports or browser globals
// beyond the DOM. A static text assertion would miss a misplaced dependency.
function readCard(design,artwork,reverse){
 function element(tag){
  const node={tag,className:'',children:[],dataset:{},style:{setProperty(key,value){this[key]=value}},
   setAttribute(key,value){this[key==='class'?'className':key]=value},
   replaceChildren(...items){this.children=items},
   prepend(...items){this.children.unshift(...items)},
   append(...items){this.children.push(...items)},
   get lastElementChild(){return this.children.at(-1)},
   get firstElementChild(){return this.children[0]},
   querySelectorAll(selector){
    return this.children.flatMap(n=>[...(n.classList.contains(selector.slice(1))?[n]:[]),...n.querySelectorAll(selector)])
   },
   querySelector(selector){return this.querySelectorAll(selector)[0]},
   getAnimations(){return []},contains(){return false},
   animate(){throw Error('Reduced motion must skip animations')}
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
  {type:'cover',html:'{{title}}{{1}}',title:'Lavender',text:'',pics:[0]},
  reverse||{type:'note',html:'{{text}}',text:'The sky over the lake.',pics:[],effect:'none'},
  {type:'album',html:'{{1}}{{2}}',pics:[1,2],captions:['Dawn','Dusk']},
  {type:'end',html:'{{text}}',text:'Bis bald',pics:[],effect:'none'}
 ]
 const delivery={name:'Nina',language:'de',stationery:'postcard-v1',design,artwork,pages,photos:['a','b','c']}
 const html=standalone(delivery,[],'','')
 runInNewContext(html.split('<script>')[1].split('</script>')[0],{document,matchMedia:()=>({matches:true})})
 return host
}

test('standalone cards carry their own cover illustration, albums and text-only pages',async()=>{
 const art='M 10.5 18 Q 70 0 124 12 L 122 22 Z'
 for(const [cover,album] of [['print','strip'],['split','stack'],['poster','story']]){
  const host=readCard({cover,album,motif:'waves',turn:'fold'},art)
  const next=host.querySelector('.advance')
  assert.equal(next.textContent,'Umschlag öffnen')
  assert.notEqual(host.querySelector('.paperDrawing').firstElementChild.d,art)
  await next.onclick()
  assert.equal(host.querySelector('.paperDrawing').firstElementChild.d,art)
  assert.ok(host.querySelector('.front-'+cover))
  assert.equal(host.querySelector('.printPhoto').firstElementChild.src,'a')
  next.onclick()
  assert.ok(host.querySelector('.postalAddress'))
  next.onclick()
  const group=host.querySelector('.collection-'+album).querySelector('.printGroup')
  assert.deepEqual(group.children.map(photo=>photo.lastElementChild.textContent),['Dawn','Dusk'])
  next.onclick()
  assert.equal(host.querySelector('.storyLeaf').querySelector('.setText').textContent,'Bis bald')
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
