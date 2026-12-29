import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {services} from '../dev.mjs'
import entry from './cloudflare.js'

const origin='https://postcard.example'
async function setup(){
 const env=Object.assign(services(),{APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',
  PREVIEW_PASSWORD_HASH:createHash('sha256').update('fixture').digest('hex'),AUTH_LIMITER:{limit:async()=>({success:true})}})
 await env.setup()
 const dispatch=(path,options)=>entry.fetch(new Request(origin+path,options),env,{})
 const login=await dispatch('/auth/preview',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password:'fixture'})})
 const cookie=login.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
 return (file,method='GET',signedIn=true)=>dispatch('/reactions/'+file,{
  method,headers:{Origin:origin,cookie:signedIn?cookie:'',Authorization:'private',Referer:origin+'/private'}})
}

test('only signed-in GETs can load catalog reactions and no browser or upstream metadata passes through',async t=>{
 const request=await setup()
 const png=Uint8Array.of(137,80,78,71,13,10,26,10)
 const upstream=t.mock.method(globalThis,'fetch',async()=>new Response(png,{headers:{'Content-Type':'image/png','Set-Cookie':'third-party=1'}}))
 assert.equal((await request('4acd7j.png','GET',false)).status,401)
 assert.equal((await request('4acd7j.png','POST')).status,405)
 for(const path of ['other.jpg','%2Fexample.org/4acd7j.png','4acd7j.png/extra'])assert.equal((await request(path)).status,404)
 assert.equal(upstream.mock.callCount(),0)
 const image=await request('4acd7j.png?private=value')
 assert.equal(image.headers.get('Content-Type'),'image/png')
 assert.equal(image.headers.get('Set-Cookie'),null)
 assert.deepEqual(new Uint8Array(await image.arrayBuffer()),png)
 const [url,options]=upstream.mock.calls[0].arguments
 assert.equal(url,'https://i.imgflip.com/4acd7j.png')
 assert.equal(options.redirect,'manual')
 assert.ok(options.signal)
 assert.deepEqual([...new Headers(options.headers)],[])
})

test('redirects, bad images, oversized streams and provider failures return empty errors',async t=>{
 const request=await setup()
 const jpg=data=>new Response(data,{headers:{'Content-Type':'image/jpeg'}})
 const queue=[Response.redirect('https://example.test/'),new Response('private'),jpg('private'),jpg(new Uint8Array(2097153))]
 const upstream=t.mock.method(globalThis,'fetch',async()=>{if(!queue.length)throw Error('private');return queue.shift()})
 for(let i=0;i<5;i++){
  const result=await request('1h7in3.jpg')
  assert.equal(result.status,502)
  assert.equal(await result.text(),'')
 }
 assert.equal(upstream.mock.callCount(),5)
})
