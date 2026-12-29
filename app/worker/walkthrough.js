import {authConfigured,authRoute,accountFor} from './auth.js'
import app from './index.js'

// No gallery data, account details, scripts or project configuration before sign-in.
const gateAssets=new Set(['/make/google-sign-in.png','/media/fraunces-800-normal.woff2',
 '/media/dm-sans-400-normal.woff2','/media/instrument-serif-400-italic.woff2'])
const allowedAPIs=new Set(['/api/config','/api/studio','/api/realtime','/api/voice'])
function invitation(){
 return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Private preview · Dear Memori</title>
<style>
@font-face{font-family:Fraunces;src:url(/media/fraunces-800-normal.woff2);font-weight:800;font-display:swap}
@font-face{font-family:DM;src:url(/media/dm-sans-400-normal.woff2);font-display:swap}
@font-face{font-family:Instrument;src:url(/media/instrument-serif-400-italic.woff2);font-style:italic;font-display:swap}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;background:#fffcf5;color:#251f1f;text-align:center;font:16px/1.5 DM,sans-serif}
main{padding:42px 24px}svg{width:64px;transform:rotate(-9deg)}
h1{font:800 clamp(40px,10vw,66px)/1.1 Fraunces,Georgia,serif;letter-spacing:-.065em;margin:20px auto 8px}
p{margin:0 auto 30px;max-width:31ch}em{font:italic 32px/1.2 Instrument,Georgia,serif;color:#b1241e;display:block;margin-bottom:16px}
a{display:inline-flex;border-radius:32px}a:focus-visible{outline:3px solid #3459a3;outline-offset:4px}
#login-error{display:none}#login-error:target{display:block;color:#a4231c}#login-error:target+p{display:none}
</style></head><body><main>
<svg viewBox="0 0 74 52" fill="none" stroke="#c62b22" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true">
<rect x="2" y="2" width="70" height="48" rx="4"/><path d="m3 4 34 27L71 4M4 48l25-23m41 23L45 25"/>
<path d="M37 39C16 26 31 16 37 24C43 16 58 26 37 39" fill="#c62b22" stroke="#fffcf5"/></svg>
<h1>Dear Memori</h1><em>A private preview</em>
<p id="login-error">We couldn’t sign you in. Try the Google account that received the invitation.</p>
<p>Sign in with the Google account on your invitation.</p>
<a href="/auth/login"><img alt="Sign in with Google" src="/make/google-sign-in.png" width="180" height="40"></a>
</main></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8'}})
}
export async function walkthrough(request,env,ctx){
 const {origin,protocol,pathname}=new URL(request.url)
 const reject=status=>new Response(null,{status})
 if(origin!==env.APP_ORIGIN||protocol!=='https:')return reject(404)
 if(!authConfigured(env))return reject(503)
 if(pathname.startsWith('/auth/'))return authRoute(request,env)
 if(request.method!=='GET'&&request.headers.get('Origin')!==origin)return reject(403)
 if(gateAssets.has(pathname)&&request.method==='GET')return env.ASSETS.fetch(request)
 const account=await accountFor(request,env)
 if(!account){
  if(pathname.startsWith('/api/'))return Response.json({error:'Sign in to continue.'},{status:401})
  return pathname==='/'&&request.method==='GET'?invitation():reject(401)
 }
 if(pathname.startsWith('/api/')&&!allowedAPIs.has(pathname))return reject(404)
 return app.fetch(request,env,ctx,account.id,account)
}
