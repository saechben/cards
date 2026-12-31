import assert from 'node:assert/strict'
import test from 'node:test'
import entry from './cloudflare.js'
import worker from './index.js'
import {sampleType,serveSample} from './samples.js'

test('private front door covers static assets, sample media and API',async()=>{
 for(const path of ['/','/media/fan.webp','/gallery/cake/watch.mp4','/api/config','/api/assist']){
  const req=new Request('https://example.test'+path)
  assert.equal((await entry.fetch(req,{},{})).status,403)
 }
})
test('sample store is read-only and disjoint from order and application paths',async()=>{
 for(const path of ['cards/a','gallery/cake/../order','gallery/sample/app.js','media/config.json','gallery/test/7.webp','gallery/stories.js'])assert.equal(sampleType(path),null)
 const req=new Request('https://example.test/gallery/cake/1.webp')
 const env={SAMPLES:{get:async name=>{assert.equal(name,'v1/gallery/cake/1.webp');return {size:3,httpEtag:'"v1"',body:'one'}}}}
 const response=await worker.fetch(req,env,{},'owner')
 assert.equal(response.headers.get('content-type'),'image/webp')
 assert.equal(await response.text(),'one')
 assert.equal((await worker.fetch(new Request(req,{method:'POST'}),env,{},'owner')).status,405)
})
test('video seeking, HEAD and cache validation',async()=>{
 const path='gallery/stars/watch.mp4',url='https://example.test/'+path
 const info={size:12,httpEtag:'"abc"'}
 const store={head:async()=>info,get:async(key,opts)=>{
  assert.equal(key,'v1/'+path)
  if(opts.range.has('range'))return {...info,range:{offset:2,length:3},body:'abc'}
  return {...info,range:{offset:0,length:12},body:'012345678901'}
 }}
 const serve=opts=>serveSample(new Request(url,opts),store,path)
 const full=await serve()
 assert.equal(full.status,200)
 assert.equal(full.headers.has('Content-Range'),false)
 const response=await serve({headers:{range:'bytes=2-4'}})
 assert.equal(response.status,206)
 assert.equal(response.headers.get('Content-Range'),'bytes 2-4/12')
 assert.equal(await response.text(),'abc')
 assert.equal((await serve({method:'HEAD'})).headers.get('Content-Length'),'12')
 assert.equal((await serve({headers:{'if-none-match':'"abc"'}})).status,304)
})
test('a database-only installation cannot accept orders or expose storage',async()=>{
 const get=(path,method='GET')=>worker.fetch(new Request('https://example.test/'+path,{method}),{}, {},'owner')
 const config=await (await get('api/config')).json()
 assert.equal(config.service,'disabled')
 for(const action of ['checkout','order','delete','open','stripe-hook']){
  assert.equal((await get('api/'+action,'POST')).status,503)
 }
 assert.equal((await get('gallery/stories.json')).status,503)
})

import {readStories} from '../public/gallery/schema.js'
test('the uploader and browser reject incomplete or ambiguous stories',()=>{
 const story={id:'a',slot:1,title:'T',tone:'T',occasion:'O',deck:'D',label:'L',extra:'',
  text:Array(7).fill('page'),durations:Array(7).fill(2),captions:Array(4).fill('photo')}
 assert.equal(readStories([story])[0].seconds,14)
 for(const rows of [[],[story,story],[{...story,id:'../cards'}],[{...story,text:[]}],[{...story,extra:null}],[{...story,durations:Array(7).fill(-1)}]]){
  assert.throws(()=>readStories(rows))
 }
})
