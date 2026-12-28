import http from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {existsSync} from 'node:fs'
import {parseEnv} from 'node:util'
import prompts from './scripts/voice-prompts.json' with {type:'json'}
import {DatabaseSync} from 'node:sqlite'
import {sampleType,sampleVersion} from './worker/samples.js'
import worker from './worker/index.js'
import {localSpeech} from './scripts/local-speech.mjs'
export function services(){
 const db=new DatabaseSync(':memory:')
 db.exec('PRAGMA foreign_keys=ON')
 const data=new Map()
 return {
  DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)}}}}},
  BUCKET:{put:async(k,v)=>data.set(k,v),get:async k=>data.has(k)?{body:data.get(k)}:null,delete:async k=>data.delete(k)},
  setup:async()=>db.exec(await readFile('drizzle/0000_creator.sql','utf8'))
 }
}
if(process.argv[1]?.endsWith('/dev.mjs')){
 const env=services();await env.setup()
 const live=process.argv.includes('--live')
 const keys=existsSync('.dev.vars')?parseEnv(await readFile('.dev.vars','utf8')):{}
 if(live||keys.OPENAI_API_KEY){
  env.OPENAI_API_KEY=keys.OPENAI_API_KEY||process.env.OPENAI_API_KEY
  if(!env.OPENAI_API_KEY)throw Error('Live design requires OPENAI_API_KEY in this shell or .dev.vars.')
  env.DEARLY_CREATIVE_MODEL=process.env.DEARLY_CREATIVE_MODEL
 }else{
  env.localTranscribe=localSpeech()
  if(Object.keys(prompts).every(key=>existsSync('.openai/questions/'+key+'.wav')))env.localPrompts=prompts
 }
 const samples=path.resolve(process.env.DEARLY_SAMPLE_DIR||'../../dearly-samples')
 env.SAMPLES={async get(key){
  if(key!==sampleVersion+'/gallery/stories.json')return null
  const data=await readFile(path.resolve(samples,key))
  return {size:data.length,json:()=>JSON.parse(data.toString('utf8'))}
 }}
 http.createServer(async(req,res)=>{
  try{
   const host=req.headers.host
   if(!['127.0.0.1:8350','localhost:8350'].includes(host)){res.writeHead(403);res.end();return}
   const origin='http://'+host
   const url=new URL(req.url,origin)
   if(url.origin!==origin){res.writeHead(403);res.end();return}
   const clip=/^\/local-voice\/([a-z]+)\.wav$/.exec(url.pathname)
   if(clip&&env.localPrompts&&Object.hasOwn(prompts,clip[1])){
    const file=await readFile('.openai/questions/'+clip[1]+'.wav')
    res.writeHead(200,{'Content-Type':'audio/wav','Cache-Control':'private, max-age=3600'})
    res.end(file);return
   }
   if(url.pathname.startsWith('/api/')){
    const parts=[]
    let bytes=0
    for await(const chunk of req){
     bytes+=chunk.length
     if(bytes>(url.pathname==='/api/voice'?3145728:12500000)){res.writeHead(413);res.end();return}
     parts.push(chunk)
    }
    const request=new Request(url,{method:req.method,headers:req.headers,body:parts.length?Buffer.concat(parts):undefined})
    const response=await worker.fetch(request,env,{waitUntil:p=>p.catch(console.error)},'local-demo')
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return
   }
   const sample=url.pathname.slice(1),type=sampleType(sample)
   if(type){
    const file=path.resolve(samples,sampleVersion,sample)
    const data=await readFile(file)
    res.setHeader('Content-Type',type)
    res.setHeader('Content-Length',data.length)
    res.end(data);return
   }
   const file=path.resolve('public','.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
   if(!file.startsWith(path.resolve('public')+'/'))throw Error()
   const data=await readFile(file)
   const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4'}
   res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store')
   res.end(data)
  }catch{res.writeHead(404);res.end()}
 }).listen(8350,'127.0.0.1',()=>console.log('http://127.0.0.1:8350'))
}
