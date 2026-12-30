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
