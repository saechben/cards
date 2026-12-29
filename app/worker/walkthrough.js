import {authConfigured,authRoute,accountFor,googleConfigured,previewPasswordEnabled} from './auth.js'
import app from './index.js'

// No gallery data, account details, scripts or project configuration before sign-in.
const gateAssets=new Set(['/make/google-sign-in.png','/media/fraunces-800-normal.woff2',
 '/media/dm-sans-400-normal.woff2','/media/instrument-serif-400-italic.woff2'])
const allowedAPIs=new Set(['/api/config','/api/studio','/api/realtime','/api/voice','/api/diagnostic'])
function signIn(env){
 const password=previewPasswordEnabled(env)
 const google=googleConfigured(env)
 const form=`<form method="post" action="/auth/preview">
<label for="password">Preview password</label>
<input id="password" name="password" type="password" required maxlength="256" autocomplete="current-password" placeholder="From your invitation">
<p id="password-error" role="alert" tabindex="-1">That password didn’t work. Check your invitation and try again.</p>
<button type="submit">Open the preview <span aria-hidden="true">→</span></button>
</form>`
 const googleLink=`<p id="login-error" role="alert">We couldn’t sign you in. Try the Google account that received the invitation.</p>
${password?'<div class="divider">Invited Google accounts</div>':'<p>Sign in with the Google account on your invitation to explore the private preview.</p>'}
<a href="/auth/login"><img alt="Sign in with Google" src="/make/google-sign-in.png" width="180" height="40"></a>`
 // Keep Origin available to the password POST while suppressing cross-site referrers.
 return invitation(200,password?{'Referrer-Policy':'same-origin'}:{},
  '<em>By invitation only</em>'+(password?form:'')+(google?googleLink:''))
}
function invitation(status,headers,signInContent){
 const message=status===429?'Too many sign-in attempts. Please wait a minute before trying again.':
  status<500?'Open the preview from the home page and use the sign-in details on your invitation.':
  'We couldn’t open the preview just now. Give it a moment, then try again.'
 const content=signInContent??`<em>${status===429?'Just a moment':status<500?'Let’s start here':'A little delay'}</em>
<p>${message}</p><a class="retry" href="/">${status>=500?'Try again from home':'Back to home'}</a>`
 return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Private preview · Dear Memori</title>
<style>
@font-face{font-family:Fraunces;src:url(/media/fraunces-800-normal.woff2);font-weight:800;font-display:swap}
@font-face{font-family:DM;src:url(/media/dm-sans-400-normal.woff2);font-display:swap}
@font-face{font-family:Instrument;src:url(/media/instrument-serif-400-italic.woff2);font-style:italic;font-display:swap}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;background:#fffcf5;color:#251f1f;text-align:center;font:16px/1.5 DM,sans-serif}
main{padding:42px 24px;box-sizing:border-box;max-width:100%;min-width:0}svg{width:64px;transform:rotate(-9deg)}
h1{font:800 clamp(40px,10vw,66px)/1.1 Fraunces,Georgia,serif;letter-spacing:-.065em;margin:20px auto 8px}
p{margin:0 auto 30px;max-width:31ch}em{font:italic 32px/1.2 Instrument,Georgia,serif;color:#b1241e;display:block;margin-bottom:16px}
a{display:inline-flex;border-radius:32px}:focus-visible{outline:3px solid #3459a3;outline-offset:4px}
.retry,button{background:#b1241e;color:white;padding:12px 24px;text-decoration:none}
form,.divider{width:min(310px,100%);margin:26px auto 0;text-align:left}
label{font-size:14px;font-weight:bold}
input,button{display:block;font:inherit;width:100%;box-sizing:border-box}
input{border:1px solid #bdae9e;border-radius:12px;background:white;margin-top:6px;padding:12px 16px}
button{border:0;border-radius:32px;margin-top:14px;cursor:pointer}button:hover,.retry:hover{background:#901b18}
button span{margin-left:6px}.divider{display:flex;align-items:center;gap:12px;color:#705f57;font-size:13px;margin-bottom:16px}
.divider:before,.divider:after{content:'';flex:1;background:#dfd3c7;height:1px}
[role=alert]{display:none}[role=alert]:target{display:block;color:#a4231c}#login-error:target+p{display:none}
#password-error{font-size:14px;margin:8px 0 0}
</style></head><body><main>
<svg viewBox="0 0 74 52" fill="none" stroke="#c62b22" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true">
<rect x="2" y="2" width="70" height="48" rx="4"/><path d="m3 4 34 27L71 4M4 48l25-23m41 23L45 25"/>
<path d="M37 39C16 26 31 16 37 24C43 16 58 26 37 39" fill="#c62b22" stroke="#fffcf5"/></svg>
<h1>Dear Memori</h1>${content}
</main></body></html>`,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}

// Only known page navigations may receive HTML. Never reuse an OAuth URL,
// error body or upstream headers in a recovery page.
export function previewFailure(request,response){
 const {pathname}=new URL(request.url)
 if(pathname.startsWith('/api/'))return response
 const retry=response.headers.get('Retry-After')
 const headers=retry?{'Retry-After':retry}:{}
 const destination=request.headers.get('Sec-Fetch-Dest'),accept=request.headers.get('Accept')
 const navigation=destination==='document'||!destination&&(!accept||accept==='*/*'||accept.includes('text/html'))
 const page=request.method==='GET'&&['/','/index.html','/auth/login','/auth/callback'].includes(pathname)
 const signInPost=request.method==='POST'&&pathname==='/auth/preview'
 if(navigation&&(page||signInPost))return invitation(response.status,headers)
 if(pathname.startsWith('/auth/'))return response
 return new Response(null,{status:response.status,headers})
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
  return pathname==='/'&&request.method==='GET'?signIn(env):reject(401)
 }
 if(pathname.startsWith('/api/')&&!allowedAPIs.has(pathname))return reject(404)
 return app.fetch(request,env,ctx,account.id,account)
}
