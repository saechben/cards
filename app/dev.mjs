import http from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import {existsSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {sampleType,sampleVersion} from './worker/samples.js'
import worker from './worker/index.js'
export function services(){
 const db=new DatabaseSync(':memory:')
 db.exec('PRAGMA foreign_keys=ON')
 const data=new Map()
 return {
  DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)}}}}},
  BUCKET:{put:async(k,v)=>data.set(k,v),get:async k=>data.has(k)?{body:data.get(k)}:null,delete:async k=>data.delete(k)},
  setup:async()=>{
   for(const name of (await readdir('drizzle')).filter(name=>name.endsWith('.sql')).sort()){
    db.exec(await readFile('drizzle/'+name,'utf8'))
   }
  }
 }
}
if(process.argv[1]?.endsWith('/dev.mjs')){
 const env=services();await env.setup()
 const live=process.argv.includes('--live')
 async function refreshWriter(){
  const keys=existsSync('.dev.vars')?parseEnv(await readFile('.dev.vars','utf8')):{}
  env.OPENAI_API_KEY=keys.OPENAI_API_KEY||(live?process.env.OPENAI_API_KEY:undefined)
  env.SUPPORT_EMAIL=keys.SUPPORT_EMAIL||process.env.SUPPORT_EMAIL
  env.DEARLY_CREATIVE_MODEL=process.env.DEARLY_CREATIVE_MODEL
 }
 await refreshWriter()
 if(live&&!env.OPENAI_API_KEY)throw Error('Live design requires OPENAI_API_KEY in this shell or .dev.vars.')
 const cloud=process.argv.includes('--cloud')?await (await import('./scripts/preview.mjs')).cloudStudio():null
 if(cloud){
  console.log('Private Cloudflare studio connected. AI calls use the project API budget.')
  process.once('SIGINT',async()=>{await cloud.close();process.exit(0)})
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
   if(url.pathname==='/api/config')await refreshWriter()
   if(url.pathname.startsWith('/api/')){
    const parts=[]
    let bytes=0
    for await(const chunk of req){
     bytes+=chunk.length
     if(bytes>(url.pathname==='/api/voice'?3145728:12500000)){res.writeHead(413);res.end();return}
     parts.push(chunk)
    }
    const request=new Request(url,{method:req.method,headers:req.headers,body:parts.length?Buffer.concat(parts):undefined})
    let response
    if(cloud&&['/api/studio','/api/realtime','/api/voice'].includes(url.pathname)){
     if(req.method!=='POST'||req.headers.origin!==origin){res.writeHead(403);res.end();return}
     // Deliberately forward only the validated studio request. No cookies,
     // local configuration or provider authentication travel from the browser.
     const remote=await cloud.studio.fetch('https://studio.invalid'+url.pathname+url.search,{
      method:'POST',headers:{'Content-Type':req.headers['content-type']||''},body:Buffer.concat(parts)
     })
     if(!remote.headers.get('content-type')?.includes('application/json'))throw Error()
     response=new Response(await remote.arrayBuffer(),{status:remote.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
    }else if(cloud&&url.pathname==='/api/config'){
     response=Response.json({...cloud.config,service:'demo'},{headers:{'Cache-Control':'no-store'}})
    }else response=await worker.fetch(request,env,{waitUntil:p=>p.catch(console.error)},'local-demo')
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return
   }
   const sample=url.pathname.slice(1),type=sampleType(sample)
   if(type){
    const file=path.resolve(samples,sampleVersion,sample)
    let data=await readFile(file)
    res.setHeader('Content-Type',type)
    // Browsers need byte ranges to seek into a gallery film before it has loaded.
    if(type==='video/mp4'){
     res.setHeader('Accept-Ranges','bytes')
     const range=req.method==='GET'&&/^bytes=(\d*)-(\d*)$/i.exec(req.headers.range||'')
     if(range&&(range[1]||range[2])){
      const size=data.length
      const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]))
      const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1
      if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
      res.statusCode=206
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
      data=data.subarray(start,end+1)
     }
    }
    res.setHeader('Content-Length',data.length)
    res.end(data);return
   }
   const file=path.resolve('public','.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
   if(!file.startsWith(path.resolve('public')+'/'))throw Error()
   const data=await readFile(file)
   const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4'}
   res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store')
   res.end(data)
  }catch{res.writeHead(404);res.end()}
 }).listen(8350,'127.0.0.1',()=>console.log('http://127.0.0.1:8350'))
}
