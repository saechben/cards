import test from 'node:test'
import assert from 'node:assert/strict'
import {applyRevision} from './revision.js'

const crop={x:10,y:15,width:70,height:60}
const whole={x:0,y:0,width:100,height:100}
const current={
 name:'Nia',sign:'',language:'en',title:'Rain and sun',letter:'Again and again.',
 direct:{html:'<h1>Rain and sun</h1>\n<p>Again and again.</p>',css:'p { color: red }'},
 frames:[crop,null,crop]
}
const edit=(field,before,after)=>({field,before,after})
const color=edit('css','red','navy')
function reject(delta,card=current){
 assert.throws(()=>applyRevision(card,delta),{status:422})
}

test('out-of-order replacements use original positions and preserve literal text',()=>{
 const original=structuredClone(current)
 const changes=[
  edit('html','sun','Rain'),color,edit('html','Rain','Sunshine'),
  edit('html','</h1>','!</h1>'),edit('html','<p>','<p>$& $1 ')
 ]
 const record=applyRevision(current,{changes,framing:[]})
 assert.deepEqual(record,{
  name:'Nia',sign:'',language:'en',title:'Rain and sun',letter:'Again and again.',
  html:'<h1>Sunshine and Rain!</h1>\n<p>$& $1 Again and again.</p>',css:'p { color: navy }',framing:[]
 })
 assert.deepEqual(current,original)
})

test('metadata edits include adding and removing a signature',()=>{
 const changes=[edit('sign','','Jo'),edit('language','en','fr'),edit('name','Nia','Léa'),
  edit('title','Rain and sun','Soleil'),edit('letter','Again and again.','Encore.')]
 assert.deepEqual(applyRevision(current,{changes,framing:[]}),{
  ...current.direct,name:'Léa',sign:'Jo',language:'fr',title:'Soleil',letter:'Encore.',framing:[]
 })
 const cleared=applyRevision({...current,sign:'Jo'},{changes:[edit('sign','Jo','')],framing:[]})
 assert.equal(cleared.sign,'')
 reject({changes:[edit('sign','','Jo'),edit('sign','','J')],framing:[]})
 reject({changes:[edit('name','','Jo')],framing:[]})
 for(const field of ['html','css']){
  reject({changes:[edit(field,'','fill')],framing:[]},{...current,direct:{...current.direct,[field]:''}})
 }
})

test('repeated, missing, cascading and overlapping anchors reject the entire patch',()=>{
 const original=structuredClone(current)
 for(const changes of [
  [edit('html',' and ',' or ')],
  [edit('title','rain','Sun')],
  [edit('title','sun','moon'),edit('title','moon','stars')],
  [edit('title','and sun','alone'),edit('title','Rain and','Snow or')],
  [edit('title','sun','moon'),edit('title','sun','stars')]
 ])reject({changes:[color,...changes],framing:[]})
 reject({changes:[edit('title','aa','b')],framing:[]},{...current,title:'aaa'})
 assert.deepEqual(current,original)
})

test('malformed cards, deltas and unknown fields fail with a recoverable error',()=>{
 for(const card of [null,{...current,direct:null},{...current,title:'x'.repeat(91)},{...current,frames:Array(13).fill(null)}]){
  reject({changes:[color],framing:[]},card)
 }
 for(const delta of [null,{},{changes:[color]},{changes:{},framing:[]},{changes:[color],framing:null}])reject(delta)
 for(const change of [null,edit('constructor','x','y'),edit('__proto__','x','y'),
  edit('frames','x','y'),edit('title',null,'new'),edit('title','Rain',123)]){
  reject({changes:[color,change],framing:[]})
 }
})

test('crop-only edits can reset and crop by photo number while omitting untouched photos',()=>{
 const framing=[{number:2,x:75,y:0,width:25,height:25},{number:1,...whole}]
 const original=structuredClone(current)
 const record=applyRevision(current,{changes:[],framing})
 assert.deepEqual(record.framing,framing)
 assert.deepEqual(current,original)
})

test('duplicate, out-of-range and unusable crops invalidate even a valid text change',()=>{
 const box={number:2,...crop}
 reject({changes:[color],framing:[null]})
 reject({changes:[color],framing:[box,{...box,x:5}]})
 for(const invalid of [{number:0},{number:4},{number:1.5},{number:'1'},{x:-1},{width:24},
  {y:41},{height:NaN},{width:'70'},{...whole,x:1}]){
  reject({changes:[color],framing:[{...box,...invalid}]})
 }
})

test('empty patches, identical replacements, cancelling edits and unchanged crops are no-ops',()=>{
 reject({changes:[],framing:[]})
 reject({changes:[color,edit('title','Rain','Rain')],framing:[]})
 reject({changes:[edit('title','Rain','Rai'),edit('title',' and','n and')],framing:[]})
 reject({changes:[],framing:[{number:1,...crop},{number:2,...whole}]})
})

test('64 changes are allowed, and 65 are rejected even when all anchors are unique',()=>{
 const changes=Array.from({length:65},(_,i)=>edit('letter','['+i+']','!'))
 const card={...current,letter:changes.map(c=>c.before).join('')}
 assert.equal(applyRevision(card,{changes:changes.slice(0,64),framing:[]}).letter,'!'.repeat(64)+'[64]')
 reject({changes,framing:[]},card)
})

test('field limits apply to the reconstructed value across multiple replacements',()=>{
 for(const [field,limit] of Object.entries({name:55,sign:80,language:2,title:90,letter:520,html:64000,css:48000})){
  const card=field in current.direct?{...current,direct:{...current.direct,[field]:'ab'}}:{...current,[field]:'ab'}
  const changes=[edit(field,'a','x'.repeat(limit-1)),edit(field,'b','y')]
  assert.equal(applyRevision(card,{changes,framing:[]})[field].length,limit)
  reject({changes:[changes[0],edit(field,'b','yz')],framing:[]},card)
 }
})
