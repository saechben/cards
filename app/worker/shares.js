import {reserve,requireOriginal} from './budget.js'
import {requestLanguage} from '../public/make/locale.js'

const idPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const key=id=>'shares/'+id
const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const readerAssets=new Set(['/make/card.css','/make/card.js','/make/layout.js','/make/shared.js','/make/receive.js','/make/receive.css',
 '/make/choreography.js','/make/context-turn.js','/make/arrivals.js','/make/scene.js','/make/scene-render.js',
 '/make/direct.js','/make/direct-reader.js',
 '/media/instrument-serif-400-normal.woff2','/media/instrument-serif-400-italic.woff2','/media/dm-sans-400-normal.woff2',
 '/media/dm-sans-700-normal.woff2','/media/caveat-600-normal.woff2','/media/fraunces-800-normal.woff2'])

// Limit streamed bodies too. Content-Length may be absent.
async function bytes(request,max){
 if(Number(request.headers.get('Content-Length'))>max)return
 let size=0
 const chunks=[]
 for await(const chunk of request.body||[]){
  size+=chunk.byteLength
  if(size>max)return
  chunks.push(chunk)
 }
 const result=new Uint8Array(size)
 let offset=0
 for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
 return result
}
async function readId(request){
 const data=await bytes(request,36)
 const id=data?.length===36&&new TextDecoder().decode(data)
 return id&&idPattern.test(id)?id:null
}
async function limit(env,key){
 if(!env.CREATOR_LIMITER)return fail(503)
 if(!(await env.CREATOR_LIMITER.limit({key})).success)return fail(429)
}

// No account, editor, analytics, or access to the sender's browser storage.
// Keep existing links readable if the invitation beta switches to paid mode.
export async function reader(request,env){
 const {origin,protocol,pathname}=new URL(request.url)
 if(!['walkthrough','public'].includes(env.DEARLY_MODE)||origin!==env.APP_ORIGIN||protocol!=='https:')return
 if(request.method==='GET'){
  if(readerAssets.has(pathname))return env.ASSETS.fetch(request)
  if(pathname!=='/card')return
  const lang=requestLanguage(request)
  return new Response(`<!doctype html><html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${lang==='de'?'Eine Karte für dich':'A card for you'} · Dear Memori</title>
<link rel="stylesheet" href="/make/card.css?v=21"><link rel="stylesheet" href="/make/receive.css?v=1">
<script type="module" src="/make/receive.js?v=5"></script></head>
<body><main><p role="status">${lang==='de'?'Deine Karte wird geladen …':'Getting your card…'}</p></main></body></html>`,
   {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})
 }
 if(pathname!=='/api/shared')return
 if(request.method!=='POST')return fail(405)
 if(request.headers.get('Origin')!==origin)return fail(403)
 const limited=await limit(env,'reader:'+(request.headers.get('CF-Connecting-IP')||'unknown'))
 if(limited)return limited
 const id=await readId(request)
 if(!id||!await sql(env,'SELECT 1 FROM creator_shares WHERE id=? AND expires>?',id,Date.now()).first())return fail(404)
 const file=await env.BUCKET.get(key(id))
 return file?new Response(file.body,{headers:{'Cache-Control':'no-store','Content-Type':'application/octet-stream'}}):fail(404)
}

// Called only after login and the editor's account-scope check.
export async function manageShare(request,env,owner,action){
 // A returning Google sender can still revoke a beta copy after cutover.
 // Public mode never issues new free links or grants access to guest sessions.
 const revokeExisting=action==='revoke'&&env.DEARLY_MODE==='public'&&owner?.startsWith('google:')
 if(!owner||env.DEARLY_MODE!=='walkthrough'&&!revokeExisting)return fail(404)
 if(request.headers.get('Origin')!==env.APP_ORIGIN)return fail(403)
 const limited=await limit(env,action+':'+owner)
 if(limited)return limited
 if(action==='revoke'){
  const id=await readId(request)
  if(!id)return fail(400)
  const row=await sql(env,'UPDATE creator_shares SET expires=0 WHERE id=? AND owner=? RETURNING id',id,owner).first()
  // Block reads immediately. The scheduled job retries failed object deletions.
  if(row)await remove(env,id).catch(()=>{})
  return Response.json({ok:true})
 }
 const draft=request.headers.get('X-Dearly-Draft')
 if(!idPattern.test(draft))return fail(400)
 if(request.headers.get('Content-Type')!=='application/octet-stream')return fail(415)
 await requireOriginal(env,owner,draft)
 const body=await bytes(request,12500000)
 if(!body)return fail(413)
 if(body.length<32)return fail(400)
 await reserve(env,owner,new Date().toISOString().slice(0,10),'share',10,'Daily link limit reached.')
 const id=crypto.randomUUID(),expires=Date.now()+30*86400000
 // Record the expiry first so even an interrupted upload is covered by cleanup.
 await sql(env,'INSERT INTO creator_shares(id,owner,expires) VALUES (?,?,?)',id,owner,expires).run()
 await env.BUCKET.put(key(id),body)
 return Response.json({id,expires})
}
async function remove(env,id){
 await env.BUCKET.delete(key(id))
 await sql(env,'DELETE FROM creator_shares WHERE id=? AND expires<=?',id,Date.now()).run()
}
export async function cleanupShares(env){
 if(!env.BUCKET||!env.DB)return
 const {results}=await sql(env,'SELECT id FROM creator_shares WHERE expires<=? ORDER BY expires LIMIT 12',Date.now()).all()
 await Promise.allSettled(results.map(row=>remove(env,row.id)))
}
