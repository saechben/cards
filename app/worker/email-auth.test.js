import test from 'node:test'
import assert from 'node:assert/strict'
import {exportJWK,generateKeyPair,SignJWT} from 'jose'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'
import {emailConfigured,accountFor} from './auth.js'

const origin='https://postcard.example',project='postcard-auth',email='reader@example.org'
const key=await generateKeyPair('RS256')
const jwk={...await exportJWK(key.publicKey),kid:'token-test',alg:'RS256'}
const cookie=res=>res.headers.getSetCookie().find(s=>s.startsWith('__Host-dearly-session='))?.split(';')[0]
const sign=(extra={},privateKey=key.privateKey)=>{
 const now=Math.floor(Date.now()/1000)
 return new SignJWT({
  sub:'firebase-id',email,email_verified:true,iat:now,exp:now+3600,auth_time:now,jti:crypto.randomUUID(),
  iss:'https://securetoken.google.com/'+project,aud:project,firebase:{sign_in_provider:'password'},...extra
 }).setProtectedHeader({alg:'RS256',kid:'token-test'}).sign(privateKey)
}
async function setup(t){
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'public',GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture-secret',
  FIREBASE_PROJECT_ID:project,FIREBASE_WEB_API_KEY:'AIza'+'w'.repeat(35),STRIPE_MODE:'test',TESTER_EMAILS:email,
  AUTH_LIMITER:{limit:async()=>({success:true})},
  ASSETS:{fetch:async()=>new Response('Home',{headers:{'Content-Type':'text/html'}})}
 })
 await env.setup()
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(String(url),'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
  return Response.json({keys:[jwk]})
 })
 const dispatch=(path,init)=>worker.fetch(new Request(origin+path,init),env,{waitUntil(){}})
 const post=(idToken,returnTo='/#create/new',extra={})=>dispatch('/auth/email',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...extra},body:JSON.stringify({idToken,returnTo})
 })
 const get=cookie=>accountFor(new Request(origin+'/api/config',{headers:{cookie}}),env)
 return {env,post,get,dispatch}
}

test('email sign-in issues an opaque session for the verified subject once, retaining a safe return path',async t=>{
 const {env,post,get,dispatch}=await setup(t)
 const token=await sign()
 const attempts=await Promise.all([post(token),post(token)])
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,401])
 const res=attempts.find(r=>r.ok)
 assert.deepEqual(await res.json(),{ok:true,returnTo:'/#create/new'})
 assert.match(res.headers.get('Cache-Control'),/no-store/)
 assert.match(res.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax; Secure/)
 const client=cookie(res)
 const account=await get(client)
 assert.match(account.id,/^email:[\w-]{43}$/)
 assert.equal(account.email,email)
 const markers=await env.DB.prepare('SELECT * FROM login_challenges').bind().all()
 assert.ok(!JSON.stringify(markers).includes(token))
 const second=await post(await sign(),'https://elsewhere.example/')
 assert.equal((await second.json()).returnTo,'/')
 assert.equal((await get(cookie(second))).id,account.id)
 const logout=await dispatch('/auth/logout',{method:'POST',headers:{Origin:origin,cookie:client,'X-Dearly-Account':account.id}})
 assert.equal(logout.status,200)
 assert.equal(await get(client),null)
 delete env.FIREBASE_PROJECT_ID
 assert.equal(await get(cookie(second)),null)
})
test('unverified, stale, wrong-project, third party or forged tokens cannot enter the studio',async t=>{
 const {env,post}=await setup(t)
 const now=Math.floor(Date.now()/1000)
 for(const claims of [
  {auth_time:now-600},{auth_time:now+90},{iat:now-600},{exp:now-90},{sub:''},
  {iss:'https://securetoken.google.com/another-project'},{aud:'another-project'},
  {aud:[project,'another-project']},{firebase:{sign_in_provider:'anonymous'}},{firebase:{sign_in_provider:'password',tenant:'somewhere'}}
 ])assert.equal((await post(await sign(claims))).status,401)
 assert.equal((await post(await sign({},(await generateKeyPair('RS256')).privateKey))).status,401)
 assert.equal((await post('bad-token')).status,401)
 for(const claims of [{email_verified:false},{email_verified:'true'},{email:'uninvited@example.org'}]){
  assert.equal((await post(await sign(claims))).status,403)
 }
 assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM customer_sessions').bind().first()).n,0)
})
test('only configured public shells allow direct password requests to Firebase and email session exchange is rate-limited',async t=>{
 const {env,post,dispatch}=await setup(t)
 const policy=async path=>(await dispatch(path)).headers.get('Content-Security-Policy')
 const config=async()=>(await dispatch('/api/config')).json()
 assert.equal(emailConfigured(env),true)
 assert.deepEqual((await config()).emailAuth,{apiKey:env.FIREBASE_WEB_API_KEY})
 assert.match(await policy('/'),/connect-src 'self' https:\/\/identitytoolkit.googleapis.com$/)
 assert.doesNotMatch(await policy('/api/config'),/identitytoolkit/)
 assert.equal((await dispatch('/auth/email')).status,405)
 assert.equal((await post('token','/',{Origin:'https://outside.example'})).status,403)
 assert.equal((await post('token','/',{'Content-Type':'text/plain'})).status,415)
 assert.equal((await post('x'.repeat(13000))).status,413)
 env.AUTH_LIMITER.limit=async()=>({success:false})
 assert.equal((await post('token')).status,429)
 delete env.AUTH_LIMITER
 assert.equal((await post('token')).status,404)
 assert.equal((await config()).emailAuth,undefined)
 assert.doesNotMatch(await policy('/'),/identitytoolkit/)
 env.DEARLY_MODE='walkthrough'
 env.AUTH_LIMITER={limit:async()=>({success:true})}
 assert.equal(emailConfigured(env),false)
})
