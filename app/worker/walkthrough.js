import {authConfigured,authRoute,accountFor,googleConfigured,previewPasswordEnabled} from './auth.js'
import app from './index.js'
import {requestLanguage} from '../public/make/locale.js'
import {googleButton} from '../public/make/google-button.js'
import {memes} from '../public/make/memes.js'
import {providerFetch} from './provider-fetch.js'
import {notificationSources,sandboxBilling,price,currency} from './payments.js'
import {checkoutMode} from './storefront.js'
import {supportEmail} from './contact.js'
import {sampleType} from './samples.js'

// The separate recipient reader is handled before this invitation gate.
const gateAssets=new Set(['/make/google-sign-in.png','/media/fraunces-800-normal.woff2',
 '/media/dm-sans-400-normal.woff2','/media/instrument-serif-400-italic.woff2'])
// Visitor mode opens the product tour, never the invitation-only studio or account API.
const landingFiles=new Set(['/','/index.html','/language.js','/app.js','/style.css','/paper.js',
 '/media/courier.webp','/media/flight.webp','/media/paper-grain.webp'])
function landingFile(path){
 return landingFiles.has(path)||sampleType(path.slice(1))||
  /^\/(?:gallery|make)\/[a-z0-9-]+\.(?:js|css)$/.test(path)||
  /^\/media\/[a-z0-9-]+\.woff2$/.test(path)
}
const allowedAPIs=new Set(['/api/config','/api/templates','/api/studio','/api/studio-job','/api/realtime','/api/voice','/api/diagnostic','/api/feedback','/api/share','/api/revoke'])
const billingAPIs=new Set(['/api/checkout','/api/order','/api/orders','/api/open','/api/delete'])
const translate=lang=>(english,german)=>lang==='de'?german:english
function signIn(env,request){
 const lang=requestLanguage(request),t=translate(lang)
 const password=previewPasswordEnabled(env)
 const google=googleConfigured(env)
 const form=`<form method="post" action="/auth/preview">
<label for="password">${t('Preview password','Passwort für die Vorschau')}</label>
<input id="password" name="password" type="password" required maxlength="256" autocomplete="current-password" placeholder="${t('From your invitation','Aus deiner Einladung')}">
<p id="password-error" role="alert" tabindex="-1">${t('That password didn’t work. Check your invitation and try again.','Das Passwort stimmt nicht. Schau in deiner Einladung nach und versuch es noch einmal.')}</p>
<button type="submit">${t('Open the preview','Vorschau öffnen')} <span aria-hidden="true">→</span></button>
</form>`
 const googleLink=`<p id="login-error" role="alert">${t('We couldn’t sign you in. Try the Google account that received the invitation.','Die Anmeldung hat nicht geklappt. Versuch es mit dem Google-Konto, an das wir die Einladung geschickt haben.')}</p>
${password?'<div class="divider">'+t('Invited Google accounts','Eingeladene Google-Konten')+'</div>':'<p>'+t('Sign in with the Google account on your invitation to explore the private preview.','Melde dich für die private Vorschau mit dem Google-Konto aus deiner Einladung an.')+'</p>'}
<a href="/auth/login">${googleButton(lang==='de')}</a>`
 // Keep Origin available to the password POST while suppressing cross-site referrers.
 return invitation(request,200,password?{'Referrer-Policy':'same-origin'}:{},
  '<em>'+t('By invitation only','Nur auf Einladung')+'</em>'+(password?form:'')+(google?googleLink:''))
}
function invitation(request,status,headers,signInContent){
 const lang=requestLanguage(request),t=translate(lang)
 const {pathname,searchParams}=new URL(request.url)
 if(request.method==='GET'&&pathname==='/'&&searchParams.get('lang')===lang)
  headers['Set-Cookie']='dm-lang='+lang+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure'
 const message=status===429?t('Too many sign-in attempts. Please wait a minute before trying again.','Zu viele Anmeldeversuche. Bitte warte eine Minute und versuch es dann noch einmal.'):
  status<500?t('Open the preview from the home page and use the sign-in details on your invitation.','Öffne die Vorschau über die Startseite und melde dich mit den Angaben aus deiner Einladung an.'):
  t('We couldn’t open the preview just now. Give it a moment, then try again.','Wir konnten die Vorschau gerade nicht öffnen. Versuch es bitte gleich noch einmal.')
 const content=signInContent??`<em>${status===429?t('Just a moment','Einen Moment bitte'):status<500?t('Let’s start here','Zurück zum Anfang'):t('A little delay','Es dauert etwas länger')}</em>
<p>${message}</p><a class="retry" href="/">${status>=500?t('Try again from home','Auf der Startseite erneut versuchen'):t('Back to home','Zur Startseite')}</a>`
 const languageLink=(id,label)=>`<a href="/?${searchParams.get('signin')==='1'?'signin=1&amp;':''}lang=${id}" lang="${id}" hreflang="${id}" aria-label="${label}"${lang===id?' aria-current="true"':''}>${id.toUpperCase()}</a>`
 return new Response(`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${t('Private preview','Private Vorschau')} · Dear Memori</title>
<style>
@font-face{font-family:Fraunces;src:url(/media/fraunces-800-normal.woff2);font-weight:800;font-display:swap}
@font-face{font-family:DM;src:url(/media/dm-sans-400-normal.woff2);font-display:swap}
@font-face{font-family:Instrument;src:url(/media/instrument-serif-400-italic.woff2);font-style:italic;font-display:swap}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;background:#fffcf5;color:#251f1f;text-align:center;font:16px/1.5 DM,sans-serif}
main{padding:60px 24px 42px;box-sizing:border-box;max-width:100%;min-width:0}main>svg{width:64px;transform:rotate(-9deg)}
nav{position:absolute;top:10px;right:clamp(10px,2.4vw,36px);color:#917c6c;font-size:13px}
nav a{padding:12px;color:#705f57;text-decoration:none}nav a:hover,nav [aria-current]{color:#b1241e;text-decoration:underline;text-underline-offset:4px}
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
</style></head><body><nav aria-label="${t('Language','Sprache')}">${languageLink('en','English')}<span aria-hidden="true">/</span>${languageLink('de','Deutsch')}</nav><main>
<svg viewBox="0 0 74 52" fill="none" stroke="#c62b22" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true">
<rect x="2" y="2" width="70" height="48" rx="4"/><path d="m3 4 34 27L71 4M4 48l25-23m41 23L45 25"/>
<path d="M37 39C16 26 31 16 37 24C43 16 58 26 37 39" fill="#c62b22" stroke="#fffcf5"/></svg>
<h1>Dear Memori</h1>${content}
</main></body></html>`,{status,headers:{...headers,'Content-Language':lang,'Content-Type':'text/html; charset=utf-8'}})
}

// Send only the catalog filename. Never forward a browser request or follow redirects.
async function reaction(file){
 if(!memes.some(([name])=>name===file))return new Response(null,{status:404})
 const type=file.endsWith('.png')?'image/png':'image/jpeg',max=2*1024*1024
 const unavailable=()=>new Response(null,{status:502})
 try{
  const image=await providerFetch('https://i.imgflip.com/'+file,{signal:AbortSignal.timeout(8000)})
  if(image.status!==200||image.headers.get('Content-Type')?.split(';')[0]!==type||
     Number(image.headers.get('Content-Length'))>max)return unavailable()
  let size=0
  const chunks=[]
  for await(const chunk of image.body||[]){
   size+=chunk.byteLength
   if(size>max)return unavailable()
   chunks.push(chunk)
  }
  const blob=new Blob(chunks,{type})
  const signature=type==='image/png'?[137,80,78,71,13,10,26,10]:[255,216,255]
  const head=new Uint8Array(await blob.slice(0,8).arrayBuffer())
  if(!signature.every((byte,i)=>head[i]===byte))return unavailable()
  return new Response(blob,{headers:{'Content-Type':type}})
 }catch{return unavailable()}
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
 if(navigation&&(page||signInPost))return invitation(request,response.status,headers)
 if(pathname.startsWith('/auth/'))return response
 return new Response(null,{status:response.status,headers})
}
export async function walkthrough(request,env,ctx){
 const {origin,protocol,pathname,searchParams}=new URL(request.url)
 const reject=status=>new Response(null,{status})
 if(origin!==env.APP_ORIGIN||protocol!=='https:')return reject(404)
 // Stripe sends no browser session or Origin. Verify its signature and
 // event mode in the same handler that serves the public storefront.
 if(pathname==='/api/stripe-hook'&&request.method==='POST'&&notificationSources(env).length)return app.fetch(request,env,ctx)
 if(!authConfigured(env))return reject(503)
 if(pathname.startsWith('/auth/'))return authRoute(request,env)
 if(request.method!=='GET'&&request.headers.get('Origin')!==origin)return reject(403)
 if(gateAssets.has(pathname)&&request.method==='GET')return env.ASSETS.fetch(request)
 const account=await accountFor(request,env)
 if(!account){
  if(env.PUBLIC_PREVIEW==='yes'&&request.method==='GET'&&searchParams.get('signin')!=='1'){
   if(pathname==='/api/config')return Response.json({
    public:true,publicPreview:true,account:null,ai:false,service:'walkthrough',
    firstFree:false,offerEnabled:false,price,currency,supportEmail:supportEmail(env)
   })
   if(landingFile(pathname))return app.fetch(request,env,ctx)
  }
  if(pathname.startsWith('/api/'))return Response.json({error:'Sign in to continue.'},{status:401})
  return pathname==='/'&&request.method==='GET'?signIn(env,request):reject(401)
 }
 if(billingAPIs.has(pathname)||pathname==='/api/config'&&searchParams.get('stripe')==='test'){
  const billing=sandboxBilling(env)
  if(billing&&account.id.startsWith('google:')&&account.email.toLowerCase()===env.STRIPE_TESTER_EMAIL.trim().toLowerCase()){
   if(billingAPIs.has(pathname))return app.fetch(request,billing,ctx,account.id,account)
   if(checkoutMode(billing)==='test')return app.fetch(request,env,ctx,account.id,{...account,privateSandbox:true})
  }
 }
 if(pathname.startsWith('/api/')&&!allowedAPIs.has(pathname))return reject(404)
 if(pathname.startsWith('/reactions/'))return request.method==='GET'?reaction(pathname.slice('/reactions/'.length)):reject(405)
 return app.fetch(request,env,ctx,account.id,account)
}
