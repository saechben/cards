import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
function home(lang,observer){
 const elements=new Map()
 const node=()=>({dataset:{},style:{setProperty(){}},children:[],
  scrollIntoView(options){this.scrollTarget=options.block},addEventListener(){},setAttribute(key,value){this[key]=value},
  append(...items){this.children.push(...items)},insertAdjacentHTML(){},querySelector:select})
 function select(key){
  if(!elements.has(key))elements.set(key,node())
  return elements.get(key)
 }
 const heading={dataset:{de:'Zu viel für'},textContent:'Too much'}
 const document={documentElement:{lang},querySelector:select,createElement:node,
  querySelectorAll:key=>key==='[data-de]'?[heading]:[],
  body:node(),fonts:{load:()=>Promise.resolve()},addEventListener(){}}
 const context={document,location:{hash:'#films'},innerHeight:900,history:{},window:node(),
  matchMedia:()=>({matches:true}),IntersectionObserver:observer||class{},addEventListener(){},scrollTo(){}}
 if(observer){
  context.window.IntersectionObserver=observer
  select('.delivery').classList={toggle(name,on){this[name]=on}}
  select('.pauseFlight').getAttribute=function(name){return this[name]}
  select('.pauseFlight').setAttribute('aria-pressed','false')
 }
 runInNewContext(source('app.js'),context)
 return {document,select,heading,context}
}

test('flight resumes on return without overriding a visitor’s pause',()=>{
 let view
 const {select}=home('de',class{
  constructor(callback){this.callback=callback}
  observe(){view=isIntersecting=>this.callback([{isIntersecting}])}
 })
 const pause=select('.pauseFlight'),flight=select('.delivery').classList
 assert.equal(flight.atRest,false)
 view(false)
 assert.equal(flight.atRest,true)
 view(true)
 assert.equal(flight.atRest,false)
 pause.onclick()
 assert.equal(flight.atRest,true)
 view(false)
 view(true)
 assert.equal(flight.atRest,true)
 pause.onclick()
 assert.equal(flight.atRest,false)
})

test('homepage applies the selected language to the hero, navigation and short films',()=>{
 const html=source('index.html')
 assert.doesNotMatch(html,/Beispiel öffnen|Open a sample/)
 assert.match(html,/href="#gallery" data-de="Beispiele"/)
 assert.ok(html.includes('src="/language.js?v=3"')&&html.indexOf('/language.js')<html.indexOf('app.js'))
 for(const lang of ['de','en']){
  assert.ok(html.includes('href="?lang='+lang+'"'))
  const {heading,select,document}=home(lang)
  assert.equal(select('#screenings').scrollTarget,'start')
  assert.equal(heading.textContent,lang==='de'?'Zu viel für':'Too much')
  assert.equal(select('.languages a[lang="'+lang+'"]')['aria-current'],'true')
  assert.equal(document.title,lang==='de'?'Dear Memori — Karten entdecken':'Dear Memori — Explore cards')
  assert.ok(select('#screenings').innerHTML.includes(lang==='de'?'Abspielen':'Play'))
 }
})

test('private fragments opt out of discovery before rendering and public navigation restores defaults',()=>{
 let tag
 const callbacks={}
 const location={hash:'#card/example',search:'',protocol:'https:'}
 const document={documentElement:{},head:{append(el){tag=el}},querySelector:()=>tag,
  createElement:()=>({dataset:{},remove(){tag=undefined}})}
 runInNewContext(source('language.js'),{document,location,navigator:{languages:['en']},URLSearchParams,
  addEventListener:(name,fn)=>{callbacks[name]=fn}})
 assert.equal(tag.name,'robots')
 assert.match(tag.content,/noindex/)
 for(const hash of ['#story','#order/abc','#gallery','#create/photos','#films','#account','#profile','#login','#purchase/abc','#cancel/abc']){
  location.hash=hash
  callbacks.hashchange()
  assert.equal(!!tag,/^#(order|create|account|profile|login|purchase|cancel)/.test(hash))
 }
})

test('German gallery translates controls and tags while preserving the original card title and filter key',async()=>{
 const {context,select}=home('de')
 const story=Object.freeze({id:'demo',slot:0,occasion:'Travel',tone:'Funny',title:'A long summer',seconds:42})
 await runInNewContext(source('gallery/reader.js'),{...context,sampleCatalog:Promise.resolve(),stories:[story]})
 const [cover,info,actions]=select('.shelf').children[0].children
 assert.equal(select('.shelf').children[0].dataset.tone,'Funny')
 assert.equal(cover['aria-label'],'A long summer öffnen')
 assert.equal(info.children[0].textContent,'Reise · Lustig')
 assert.equal(info.children[1].textContent,story.title)
 assert.equal(actions.children[1].textContent,'Karte öffnen')
})

test('a language link overrides a remembered choice, then browser preferences and English fallback',()=>{
 function chosen(languages,search='',cookie=''){
  const document={documentElement:{},cookie}
  runInNewContext(source('language.js'),{document,location:{search,protocol:'https:'},navigator:{languages},URLSearchParams})
  return [document.documentElement.lang,document.cookie]
 }
 assert.equal(chosen(['fr-CH','de-CH','en'])[0],'de')
 assert.equal(chosen(['en-GB','de-DE'])[0],'en')
 assert.equal(chosen(['es-ES'])[0],'en')
 assert.equal(chosen(['de'],'','dm-lang=en')[0],'en')
 const [lang,cookie]=chosen(['de'],'?lang=en','dm-lang=de')
 assert.equal(lang,'en')
 assert.match(cookie,/^dm-lang=en;.*Secure$/)
})
