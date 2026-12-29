import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../public/gallery/reader.js',import.meta.url),'utf8')

async function openReader(){
 const elements=new Map()
 function select(key){
  if(!elements.has(key))elements.set(key,node())
  return elements.get(key)
 }
 function node(){
  return {
   children:[],dataset:{},style:{setProperty(){}},classList:{remove(){}},
   querySelector:select,getAnimations:()=>[],insertAdjacentHTML(){},
   setAttribute(key,value){this[key]=value},
   addEventListener(name,fn){this['on'+name]=fn},
   showModal(){this.querySelector('.dismiss').focus()},
   append(...items){this.children.push(...items)},
   get firstElementChild(){return this.children[0]},
   contains(item){return this.children.includes(item)},
   focus(){if(!this.disabled)document.activeElement=this},
   set disabled(value){
    if(value&&document.activeElement===this)document.activeElement=null
    this.isDisabled=value
   },
   get disabled(){return this.isDisabled},
   replaceChildren(...items){
    if(this.contains(document.activeElement))document.activeElement=null
    this.children=items
   }
  }
 }
 const document={documentElement:{lang:'en'},createElement:node,querySelector:select,querySelectorAll:()=>[]}
 const story={id:'sample',title:'Trip',slot:0,seconds:60,text:[],captions:['Beach','Sunset']}
 await runInNewContext(source,{document,stories:[story],sampleCatalog:Promise.resolve(),location:{hash:''},
  matchMedia:()=>({matches:true}),window:node(),Image:class{}})
 select('.shelf').firstElementChild.firstElementChild.onclick()
 const arrow=key=>select('#reader').onkeydown({key,preventDefault(){}})
 return {document,arrow,dots:select('.leafDots'),spots:select('#spots'),next:select('#nextLeaf'),back:select('#prevLeaf')}
}

test('reader keeps keyboard focus on the current dot across consecutive page turns',async()=>{
 const {document,arrow,dots}=await openReader()
 assert.ok(!dots.contains(document.activeElement))
 dots.children[1].focus()
 dots.children[1].onclick()
 assert.equal(document.activeElement,dots.children[1])
 for(const page of [2,3]){
  arrow('ArrowRight')
  assert.equal(document.activeElement,dots.children[page])
 }
})

test('reader restores focus when page hotspots change or Back becomes disabled',async()=>{
 const {document,arrow,spots,next,back}=await openReader()
 spots.firstElementChild.focus()
 spots.firstElementChild.onclick()
 assert.equal(document.activeElement,spots.firstElementChild)
 back.focus()
 arrow('ArrowLeft')
 assert.equal(back.disabled,true)
 assert.equal(document.activeElement,next)
 for(let i=0;i<4;i++)arrow('ArrowRight')
 assert.equal(document.activeElement,next)
 spots.firstElementChild.focus()
 arrow('ArrowRight')
 assert.equal(document.activeElement,spots.firstElementChild)
 assert.equal(document.activeElement.className,'photo')
 arrow('ArrowRight')
 assert.equal(document.activeElement,spots.firstElementChild)
 assert.equal(document.activeElement.className,'petal')
})
