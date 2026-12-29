import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,createHmac} from 'node:crypto'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'

const origin='https://cards.example'
async function setup(mode){
 const calls=[]
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:mode,GOOGLE_CLIENT_ID:'example',GOOGLE_CLIENT_SECRET:'fixture',
  STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',
  AUTH_LIMITER:{async limit(input){calls.push(input);return {success:false}}}
 })
 await env.setup()
 const request=(path,options={})=>worker.fetch(new Request(origin+path,options),env,{})
 return {env,calls,request}
}

for(const mode of ['public','walkthrough']){
 test(mode+' limits sign-in and callback before touching D1, sharing only the edge IP',async t=>{
  const {env,calls,request}=await setup(mode)
  const db=t.mock.method(env.DB,'prepare')
  const headers={'CF-Connecting-IP':'192.0.2.3','X-Forwarded-For':'198.51.100.1',cookie:'__Host-dearly-login='+'a'.repeat(43)}
  for(const path of ['/auth/login','/auth/callback?code=private-code&state='+'b'.repeat(43)]){
   const response=await request(path,{headers})
   assert.equal(response.status,429)
   assert.equal(response.headers.get('retry-after'),'60')
   assert.match(response.headers.get('cache-control'),/no-store/)
   assert.equal(response.headers.get('referrer-policy'),'no-referrer')
   if(mode==='walkthrough')assert.match(response.headers.get('x-robots-tag'),/noindex/)
   assert.doesNotMatch(await response.text(),/private-code|192\.0\.2\.3/)
  }
  assert.equal(db.mock.callCount(),0)
  assert.deepEqual(calls,[{key:'192.0.2.3'},{key:'192.0.2.3'}])
 })
 test(mode+' uses one fallback when the edge IP is absent and permits unbound local previews',async()=>{
  const {env,calls,request}=await setup(mode)
  await request('/auth/login',{headers:{'X-Forwarded-For':'192.0.2.2'}})
  await request('/auth/callback',{headers:{'X-Real-IP':'192.0.2.3'}})
  assert.deepEqual(calls,[{key:'unknown'},{key:'unknown'}])
  env.AUTH_LIMITER.limit=async()=>({success:true})
  assert.equal((await request('/auth/login')).status,303)
  delete env.AUTH_LIMITER
  assert.equal((await request('/auth/login')).status,303)
 })
 test(mode+' leaves logout and delivery routes on their existing access checks',async()=>{
  const {calls,request,env}=await setup(mode)
  const headers={Origin:origin,'Content-Type':'application/json'}
  assert.equal((await request('/auth/logout',{method:'POST',headers})).status,200)
  const body=JSON.stringify({type:'checkout.session.completed',livemode:false,data:{object:{}}})
  const ts=Math.floor(Date.now()/1000)
  const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(ts+'.'+body).digest('hex')
  const hook=await request('/api/stripe-hook',{method:'POST',headers:{...headers,'Stripe-Signature':'t='+ts+',v1='+mac},body})
  assert.equal(hook.status,mode==='public'?200:401)
  const open=await request('/api/open',{method:'POST',headers,body:JSON.stringify({token:crypto.randomUUID()})})
  assert.equal(open.status,mode==='public'?404:401)
  assert.deepEqual(calls,[])
 })
}

function privatePreview(response,status,referrer='no-referrer'){
 assert.equal(response.status,status)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow')
 assert.equal(response.headers.get('referrer-policy'),referrer)
 assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/)
}
async function previewPage(response,status,referrer){
 privatePreview(response,status,referrer)
 assert.match(response.headers.get('content-type'),/^text\/html/)
 const html=await response.text()
 assert.match(html,/<meta name="robots" content="noindex, nofollow">/)
 assert.match(html,/<h1>Dear Memori<\/h1>/)
 assert.doesNotMatch(html,/<script|fixture|private-code|\/auth\/callback|internal detail/)
 if(status>=400)assert.match(html,/href="\/"/)
 return html
}

test('the private preview explains who can sign in without exposing the app',async()=>{
 const {request}=await setup('walkthrough')
 const html=await previewPage(await request('/'),200)
 assert.match(html,/By invitation only/)
 assert.match(html,/Sign in with Google/)
 assert.match(html,/href="\/auth\/login"/)
 assert.doesNotMatch(html,/<form/)
})
const postPassword=request=>request('/auth/preview',{
 method:'POST',headers:{Origin:origin,'CF-Connecting-IP':'192.0.2.3','X-Forwarded-For':'198.51.100.1','Sec-Fetch-Dest':'document'},
 body:new URLSearchParams({password:'private-code'})
})
test('the password invitation offers Google second only when configured',async()=>{
 const {env,request}=await setup('walkthrough')
 env.PREVIEW_PASSWORD_HASH='a'.repeat(64)
 const page=await request('/')
 assert.match(page.headers.get('content-security-policy'),/form-action 'self'/)
 const html=await previewPage(page,200,'same-origin')
 assert.match(html,/<form method="post" action="\/auth\/preview">[\s\S]+<\/form>[\s\S]+Sign in with Google/)
 assert.match(html,/name="password" type="password" required maxlength="256"/)
 assert.match(html,/id="password-error" role="alert"/)
 assert.ok(!html.includes(env.PREVIEW_PASSWORD_HASH))
 delete env.GOOGLE_CLIENT_SECRET
 const passwordOnly=await previewPage(await request('/'),200,'same-origin')
 assert.match(passwordOnly,/<form/)
 assert.doesNotMatch(passwordOnly,/Sign in with Google|\/auth\/login/)
})
test('password submissions fail closed before D1 and retain the Google fallback without a limiter',async t=>{
 const {env,request,calls}=await setup('walkthrough')
 env.PREVIEW_PASSWORD_HASH='a'.repeat(64)
 const db=t.mock.method(env.DB,'prepare')
 const limited=await postPassword(request)
 assert.equal(limited.headers.get('retry-after'),'60')
 assert.doesNotMatch(await previewPage(limited,429),/<form|192\.0\.2\.3/)
 assert.deepEqual(calls,[{key:'192.0.2.3'}])
 env.AUTH_LIMITER.limit=async()=>{throw Error('internal detail')}
 await previewPage(await postPassword(request),503)
 delete env.AUTH_LIMITER
 await previewPage(await postPassword(request),503)
 const fallback=await previewPage(await request('/'),200)
 assert.match(fallback,/Sign in with Google/)
 assert.doesNotMatch(fallback,/<form/)
 assert.equal(db.mock.callCount(),0)
})
test('wrong passwords redirect to the invitation without echoing the entry or issuing a cookie',async()=>{
 const {env,request}=await setup('walkthrough')
 env.PREVIEW_PASSWORD_HASH='a'.repeat(64)
 env.AUTH_LIMITER.limit=async()=>({success:true})
 const redirect=await postPassword(request)
 privatePreview(redirect,303)
 assert.equal(redirect.headers.get('location'),origin+'/#password-error')
 assert.equal(redirect.headers.get('set-cookie'),null)
 assert.equal(await redirect.text(),'')
})
test('a guest can access their preview with a private scope, never orders or checkout',async()=>{
 const {env,request}=await setup('walkthrough')
 env.PREVIEW_PASSWORD_HASH=createHash('sha256').update('private-code').digest('hex')
 env.AUTH_LIMITER.limit=async()=>({success:true})
 const login=await postPassword(request)
 privatePreview(login,303)
 assert.equal(login.headers.get('location'),origin+'/')
 const cookie=login.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')
 const config=await request('/api/config',{headers:{cookie}})
 privatePreview(config,200)
 const {account}=await config.json()
 assert.match(account.scope,/^guest:[\w-]{43}$/)
 assert.ok(!cookie.includes(account.scope.slice(6)))
 const headers={cookie,Origin:origin,'X-Dearly-Account':account.scope}
 for(const path of ['/api/checkout','/api/orders','/api/open']){
  privatePreview(await request(path,{method:'POST',headers}),404)
 }
})
test('unavailable sign-in and throttled callbacks return safe, actionable preview pages',async()=>{
 const {env,request}=await setup('walkthrough')
 const callback=await request('/auth/callback?code=private-code',{headers:{'Sec-Fetch-Dest':'document'}})
 assert.equal(callback.headers.get('retry-after'),'60')
 assert.match(await previewPage(callback,429),/wait a minute/)
 env.AUTH_LIMITER.limit=async()=>{throw Error('internal detail')}
 await previewPage(await request('/auth/login'),503)
 delete env.AUTH_LIMITER
 delete env.GOOGLE_CLIENT_SECRET
 await previewPage(await request('/'),503)
 await previewPage(await request('/auth/login'),503)
 const json=await request('/auth/login',{headers:{Accept:'application/json'}})
 privatePreview(json,503)
 assert.doesNotMatch(json.headers.get('content-type')||'',/html/)
})
test('database exceptions retain privacy headers, with HTML only for page requests',async()=>{
 const {env,request}=await setup('walkthrough')
 const headers={cookie:'__Host-dearly-session='+'a'.repeat(43)}
 env.DB.prepare=()=>{throw Error('internal detail')}
 await previewPage(await request('/',{headers}),503)
 for(const path of ['/api/config','/make/walk.js']){
  const response=await request(path,{headers})
  privatePreview(response,503)
  assert.doesNotMatch(response.headers.get('content-type')||'',/html/)
  assert.doesNotMatch(await response.text(),/internal detail|<html/)
 }
})
test('preview asset failures do not expose upstream content or turn assets into HTML',async()=>{
 const {env,request}=await setup('walkthrough')
 env.ASSETS={fetch:async()=>new Response('<html>internal detail</html>',{status:502,headers:{'Content-Type':'text/html','Retry-After':'12'}})}
 const logo=await request('/make/google-sign-in.png')
 privatePreview(logo,502)
 assert.equal(await logo.text(),'')
 assert.equal(logo.headers.get('retry-after'),'12')
 env.TESTER_EMAILS='tester@example.com'
 env.DB.prepare=()=>({bind:()=>({first:async()=>({id:'tester',email:env.TESTER_EMAILS})})})
 const page=await request('/',{headers:{cookie:'__Host-dearly-session='+'a'.repeat(43)}})
 await previewPage(page,502)
 assert.equal(page.headers.get('retry-after'),'12')
})

test('the German invitation remembers an explicit language and keeps login credentials separate',async()=>{
 const {env,request}=await setup('walkthrough')
 env.PREVIEW_PASSWORD_HASH=createHash('sha256').update('private-code').digest('hex')
 const page=await request('/?lang=de',{headers:{'Accept-Language':'en-GB',cookie:'dm-lang=en'}})
 const html=await previewPage(page,200,'same-origin')
 assert.equal(page.headers.get('Content-Language'),'de')
 assert.deepEqual(page.headers.getSetCookie(),['dm-lang=de; Path=/; Max-Age=31536000; SameSite=Lax; Secure'])
 assert.match(html,/<html lang="de">/)
 assert.match(html,/Nur auf Einladung/)
 assert.match(html,/Passwort für die Vorschau/)
 assert.match(html,/Vorschau öffnen/)
 assert.match(html,/Mit Google anmelden/)
 assert.match(html,/href="\/\?lang=en"/)
 assert.match(html,/href="\/\?lang=de"[^>]+aria-current="true"/)
 assert.doesNotMatch(html,/Sign in with Google|Open the preview|Preview password/)
 const headers={cookie:'dm-lang=de','Accept-Language':'en'}
 const remembered=await request('/',{headers})
 assert.equal(remembered.headers.get('set-cookie'),null)
 assert.match(await remembered.text(),/Vorschau öffnen/)
 const english=await request('/?lang=en',{headers})
 assert.match(await english.text(),/Open the preview/)
 assert.match(english.headers.get('set-cookie'),/^dm-lang=en;/)
 const unsupported=await request('/?lang=xx',{headers:{'Accept-Language':'de-CH, en;q=0.8'}})
 assert.match(await unsupported.text(),/Vorschau öffnen/)
 assert.equal(unsupported.headers.get('set-cookie'),null)
 env.AUTH_LIMITER.limit=async()=>({success:true})
 const signedIn=await request('/auth/preview',{method:'POST',headers:{...headers,Origin:origin},
  body:new URLSearchParams({password:'private-code'})})
 privatePreview(signedIn,303)
 assert.ok(signedIn.headers.getSetCookie().some(c=>c.startsWith('__Host-dearly-session=')))
 for(const cookie of signedIn.headers.getSetCookie()){
  assert.match(cookie,/HttpOnly/)
  assert.doesNotMatch(cookie,/dm-lang/)
 }
})

test('translated recovery pages keep retry hints and never echo a callback or password',async()=>{
 const {env,request}=await setup('walkthrough')
 const headers={'Accept-Language':'de-CH','Sec-Fetch-Dest':'document'}
 const callback=await request('/auth/callback?code=private-code',{headers})
 assert.equal(callback.headers.get('retry-after'),'60')
 assert.match(await previewPage(callback,429),/warte eine Minute/)
 env.AUTH_LIMITER.limit=async()=>{throw Error('internal detail')}
 const down=await request('/auth/login',{headers})
 assert.match(await previewPage(down,503),/Vorschau gerade nicht öffnen/)
 env.PREVIEW_PASSWORD_HASH='a'.repeat(64)
 const password=await request('/auth/preview',{method:'POST',headers:{...headers,Origin:origin},body:new URLSearchParams({password:'private-code'})})
 assert.match(await previewPage(password,503),/Auf der Startseite erneut versuchen/)
})
