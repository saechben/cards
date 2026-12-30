import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeChoreography} from '../public/make/choreography.js'
import {recipientCard,sealCard,unsealCard} from '../public/make/shared.js'
import {snapshot} from './storefront.js'
import {templateFor} from './templates.js'

const cue={arrival:'drift',page:2,action:'carry',path:'M 0 94 Q 50 80 100 50 L 160 4',
 mark:'M 16 0 L 32 32 L 0 32 Z M12 14 C9 16 15 19 17 20',ink:'rose',durationMs:1340}
const wash={...cue,action:'wash',path:'M80 0 Q40 33 80 55 C100 77 120 84 80 100',mark:''}
const blank={arrival:'drop',page:0,action:'none',path:'',mark:'',durationMs:1000,ink:'ink'}
const turn={...blank,arrival:'drift',page:2,action:'turn',durationMs:1500}
const style={theme:'sea',motion:'auto',lettering:'hand',design:{cover:'print',turn:'flip',motif:'none',album:'stack'}}
const card={...style,name:'A.',title:'Up the hill',stationery:'postcard-v1',photos:[],
 pages:[{type:'cover',title:'Up the hill',text:'',pics:[]},{type:'end',title:'',text:'Remember?',pics:[]}]}

test('motion plans accept one bounded sketch, pen stroke, reveal or an unembellished arrival',()=>{
 for(const item of [cue,wash,blank,{...cue,page:14,action:'trace',mark:'',durationMs:650},{...cue,arrival:'none',durationMs:1800}]){
  assert.deepEqual(normalizeChoreography({...item,comment:'private'},14),item)
 }
 assert.deepEqual(normalizeChoreography({...cue,arrival:'drop',action:'none'},2),blank)
})

test('a bare paper turn keeps its timing and destination and accepts no drawing',()=>{
 for(const item of [turn,{...turn,arrival:'none',durationMs:650},{...turn,arrival:'drop',page:3,durationMs:1800}]){
  assert.deepEqual(normalizeChoreography({...item,comment:'private'},3),item)
 }
 for(const invalid of [{arrival:'spin'},{page:1},{page:3},{durationMs:649},{durationMs:1801},{durationMs:'1500'},
  {path:cue.path},{mark:cue.mark},{ink:'rose'},{path:null},{mark:undefined}]){
  assert.equal(normalizeChoreography({...turn,...invalid},2),undefined)
 }
})

test('malformed paths, invalid page targets and out-of-frame drawings do not reach the reader',()=>{
 for(const bad of [
  {arrival:'fall'},{page:1},{page:3},{page:1.9},{action:'run'},{ink:'#ff0'},
  {durationMs:649},{durationMs:1801},{durationMs:'999'},{durationMs:1234.5},
  {path:''},{path:'M0 0'},{path:'M 0 0 Z'},{path:'M0 0 L1 2 M2 3 L4 5'},
  {path:'M0 0 Q20 30 40'},{path:'M0 0 L161 99'},{path:'M0 0 L99 101'},{path:'M0 0 L-1 0'},
  {path:'M0 0 L3 2.5'},{path:'M0 0 L1 1 Z'},{path:'M0 0 '+('L2 2 '.repeat(100))},
  {mark:'M1 2 L33 2'},{mark:'M1 2 L2 33'},{mark:'M0 0 Q1 2 3 4<script>'},{mark:''},{mark:['M1 2 L3 4']},
  {...wash,path:'M80 2 L80 100'},{...wash,path:'M80 0 L80 98'},
  {...wash,path:'M80 0 C75 60 105 0 80 100'},{...wash,path:'M80 0 Q130 50 80 100'}
 ]){
  assert.equal(normalizeChoreography({...cue,...bad},2),undefined,JSON.stringify(bad))
 }
})

test('only the final motion reaches encrypted links and paid snapshots, never reusable styles',async()=>{
 for(const choreography of [cue,turn]){
  const input={...card,choreography:{...choreography,interview:'private',script:'untrusted'}}
  const {body,key}=await sealCard(input)
  const recipient=await unsealCard(body,key)
  for(const copy of [recipient,snapshot(input)])assert.deepEqual(copy.choreography,choreography)
  assert.deepEqual(templateFor(input),style)
 }
 for(const choreography of [undefined,null,'broken',[],{...cue,mark:'<path/>'},{...turn,path:cue.path}]){
  const legacy={...card,choreography}
  assert.deepEqual(recipientCard(legacy),recipientCard(card))
  assert.deepEqual(snapshot(legacy),snapshot(card))
 }
})

test('scene layers and an optional reveal survive both deliveries without expanding reusable styles',async()=>{
 const line={plane:'front',d:'M 4 5 L 16 22',fill:'none',stroke:'#18233c',width:1}
 const scene={paper:'#fcf1d9',ink:'#18233c',accent:'#982225',titleBox:{x:12,y:14,w:180,h:48},
  face:'italic',align:'left',photoBox:{x:10,y:68,w:270,h:122},edge:'plain',
  layers:[line,{...line,plane:'actor'}],labels:[{x:80,y:8,color:'#18233c',text:'Up we go'}],
  travel:'M 20 148 Q 85 80 265 52',behavior:'glide',tab:'Pull here',aside:'Just us.'}
 const input={...card,choreography:cue,scene:{...scene,interview:'private',script:'untrusted',
  layers:[{...line,notes:'private'},scene.layers[1],{...line,d:'<script>'}],
  titleBox:{...scene.titleBox,secret:'private'}}}
 const {body,key}=await sealCard(input)
 for(const copy of [await unsealCard(body,key),snapshot(input)]){
  assert.deepEqual(copy.scene,scene)
  assert.deepEqual(copy.choreography,cue)
  assert.doesNotMatch(JSON.stringify(copy),/private|untrusted|<script>/)
 }
 assert.deepEqual(templateFor(input),style)
 for(const bad of [null,'malformed',[],{...scene,titleBox:{x:280,y:0,w:200,h:10}}]){
  assert.deepEqual(snapshot({...card,scene:bad}),snapshot(card))
  assert.deepEqual(recipientCard({...card,scene:bad}),recipientCard(card))
 }
})

test('freehand documents keep original photo numbering and only approved content across both delivery paths',async()=>{
 const direct={html:'<main><img src="photo:2" alt="The cake"><details><summary>Open</summary><img src="photo:1" alt="The forks">For two.</details></main>',css:'main{background:#ffeadb}'}
 const photos=['data:image/jpeg;base64,/9j/AAAA','data:image/jpeg;base64,/9j/ABBB']
 const pages=card.pages.map((p,i)=>({...p,pics:[1-i],...(i?{egg:'A cherry',surprise:'A fork'}:{})}))
 const input={...card,photos,pages,direct:{...direct,transcript:'private',draft:'private'},interview:'private'}
 const {body,key}=await sealCard(input)
 for(const copy of [recipientCard(input),await unsealCard(body,key),snapshot(input)]){
  assert.deepEqual(copy.direct,direct)
  assert.deepEqual(copy.photos,photos)
  assert.deepEqual(copy.pages,pages)
  assert.doesNotMatch(JSON.stringify(copy),/private/)
 }
 assert.equal(templateFor(input),undefined)
 assert.equal(templateFor({...input,design:undefined}),undefined)
 for(const bad of [{...direct,html:direct.html.replace('photo:2','photo:1')},null,{html:'',css:''}]){
  assert.throws(()=>recipientCard({...input,direct:bad}),{status:422})
  assert.throws(()=>snapshot({...input,direct:bad}),{status:422})
 }
})
