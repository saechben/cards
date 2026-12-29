import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../public/gallery/reader.js',import.meta.url),'utf8')

async function openReader(lang='en',{blockAutoplay=false}={}){
 const elements=new Map()
 function select(key){
  if(!elements.has(key))elements.set(key,node())
  return elements.get(key)
 }
 function node(tag){
  return {
   children:[],dataset:{},style:{setProperty(){}},classList:{add(){},remove(){}},
   querySelector:select,getAnimations:()=>[],insertAdjacentHTML(){},
   setAttribute(key,value){this[key]=value},
   addEventListener(name,fn){this['on'+name]=fn},
   showModal(){this.open=true;this.querySelector('.dismiss').focus()},
   close(){this.open=false},
   append(...items){for(const item of items)item.parent=this;this.children.push(...items)},
   remove(){this.parent.children=this.parent.children.filter(c=>c!==this)},
   removeAttribute(name){delete this[name]},
   ...(tag==='video'?{
    currentTime:0,paused:true,load(){},
    async play(){
     if(blockAutoplay){blockAutoplay=false;throw Object.assign(Error(),{name:'NotAllowedError'})}
     this.paused=false;this.onplay?.()
    },
    pause(){this.paused=true}
   }:{}),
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
 const document={documentElement:{lang},createElement:node,querySelector:select,querySelectorAll:()=>[]}
 const story={id:'sample',title:'Trip',slot:0,seconds:70,durations:Array(7).fill(10),text:Array(7).fill('Sample'),captions:['Beach','Sunset']}
 await runInNewContext(source,{document,stories:[story],sampleCatalog:Promise.resolve(),location:{hash:''},
  matchMedia:()=>({matches:true}),window:node(),Image:class{}})
 select('.shelf').firstElementChild.firstElementChild.onclick()
 const arrow=key=>select('#reader').onkeydown({key,preventDefault(){}})
 return {document,arrow,dots:select('.leafDots'),spots:select('#spots'),next:select('#nextLeaf'),back:select('#prevLeaf'),
  reader:select('#reader'),zoom:select('#detailView'),showText:select('#showText'),switcher:select('#switchView'),
  playback:select('#playback'),hint:select('#filmStatus'),watch:select('.shelf').firstElementChild.children[2].firstElementChild}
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

test('a queued close event cannot clear a newly reopened reader or leave an old video playing',async()=>{
 const {reader,playback,watch}=await openReader()
 reader.close();reader.onclose()
 watch.onclick()
 const old=playback.firstElementChild
 reader.close()
 // The browser dispatches the close event asynchronously.
 watch.onclick()
 reader.onclose()
 assert.equal(old.paused,true)
 assert.equal(playback.children.length,1)
 assert.notEqual(playback.firstElementChild,old)
 assert.equal(playback.firstElementChild.paused,false)
 reader.close();reader.onclose()
 assert.equal(playback.children.length,0)
})

test('German watch from here follows the film after scrubbing back from the end',async()=>{
 const {dots,switcher,playback,arrow,showText,zoom}=await openReader('de')
 dots.children[4].onclick()
 assert.equal(switcher.textContent,'Ab hier ansehen')
 switcher.onclick()
 const film=playback.firstElementChild
 assert.equal(film.currentTime,40.86)
 showText.onclick()
 assert.equal(film.paused,true)
 zoom.close()
 await film.play()
 film.currentTime=70;film.ended=true;film.onended()
 assert.equal(switcher.textContent,'Letzte Seite lesen')
 film.currentTime=23;film.ended=false;film.onseeked?.()
 assert.equal(switcher.textContent,'Diese Seite öffnen')
 switcher.onclick()
 assert.equal(dots.children[2]['aria-current'],'step')
 arrow('ArrowRight')
 assert.equal(dots.children[3]['aria-current'],'step')
})

test('starting the film manually clears the autoplay prompt',async()=>{
 const {switcher,playback,hint}=await openReader('en',{blockAutoplay:true})
 switcher.onclick()
 await Promise.resolve()
 assert.match(hint.textContent,/play control/)
 await playback.firstElementChild.play()
 assert.equal(hint.textContent,'')
})

test('a failed video offers the readable card and cannot overwrite the next view',async()=>{
 const {switcher,playback,hint,dots}=await openReader()
 switcher.onclick()
 const film=playback.firstElementChild
 film.currentTime=13;film.onerror?.()
 assert.match(hint.textContent,/open this page/i)
 switcher.onclick()
 assert.equal(dots.children[1]['aria-current'],'step')
 film.onerror?.()
 assert.equal(hint.textContent,'')
})
