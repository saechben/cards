import test from 'node:test'
import assert from 'node:assert/strict'
import {exportJWK,generateKeyPair,SignJWT} from 'jose'
import {services} from '../dev.mjs'
import {accountFor,authConfigured,authRoute,clearExpiredSessions} from './auth.js'
import worker from './cloudflare.js'

const origin='https://postcard.example'
const loginCookie='__Host-dearly-login',sessionCookie='__Host-dearly-session'
const request=(path,cookie='',method='GET',site=origin)=>new Request(origin+path,{
 method,headers:{cookie,...(method==='POST'?{origin:site}:{})}
})
const cookie=(response,name)=>response.headers.getSetCookie().find(s=>s.startsWith(name+'='))?.split(';')[0]
const db=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const key=await generateKeyPair('RS256')
const jwk={...await exportJWK(key.publicKey),kid:'fixture-key',alg:'RS256'}
async function setup(t){
 const env=services();await env.setup()
 Object.assign(env,{APP_ORIGIN:origin,GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture-secret'})
 const exchange={calls:0,claims:{}}
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(String(url)==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[jwk]})
  exchange.calls++
  exchange.url=String(url)
  exchange.body=options.body
  if(exchange.down)return Response.json({error:'internal-provider-error'},{status:503})
  const now=Math.floor(Date.now()/1000)
  const id_token=await new SignJWT({
   iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,iat:now,exp:now+300,nonce:exchange.nonce,
   sub:'fixture-account',email:'alice@example.test',email_verified:true,name:'Alice',...exchange.claims
  }).setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(key.privateKey)
  return Response.json({id_token})
 })
 async function begin(path='/#create/chat'){
  const res=await authRoute(request('/auth/login?returnTo='+encodeURIComponent(path)),env)
  assert.equal(res.status,303)
  const url=new URL(res.headers.get('Location'))
  const params=url.searchParams
  exchange.nonce=params.get('nonce')
  return {res,url,params,login:cookie(res,loginCookie),callback:'/auth/callback?code=example&state='+params.get('state')}
 }
 return {env,exchange,begin}
}

test('Google sign-in uses a one-time challenge and issues an opaque, revocable D1 session',async t=>{
 const {env,exchange,begin}=await setup(t)
 const {res,url,params,login,callback}=await begin()
 assert.equal(url.origin+url.pathname,'https://accounts.google.com/o/oauth2/v2/auth')
 assert.equal(params.get('scope'),'openid email profile')
 assert.equal(params.get('redirect_uri'),origin+'/auth/callback')
 assert.equal(params.get('code_challenge_method'),'S256')
 assert.ok(params.get('nonce')&&params.get('state'))
 assert.ok(!url.href.includes(env.GOOGLE_CLIENT_SECRET))
 assert.match(res.headers.get('cache-control'),/no-store/)
 assert.match(res.headers.get('set-cookie'),/Max-Age=600/)
 assert.ok(login)
 const completed=await authRoute(request(callback,login),env)
 assert.equal(completed.headers.get('location'),origin+'/#create/chat')
 assert.equal(exchange.url,'https://oauth2.googleapis.com/token')
 assert.equal(exchange.body.get('redirect_uri'),origin+'/auth/callback')
 assert.equal(exchange.body.get('client_secret'),env.GOOGLE_CLIENT_SECRET)
 assert.equal(exchange.body.get('code'),'example')
 const verifier=new TextEncoder().encode(exchange.body.get('code_verifier'))
 assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',verifier)).toString('base64url'),params.get('code_challenge'))
 const session=cookie(completed,sessionCookie)
 assert.ok(session)
 const cookies=completed.headers.getSetCookie()
 assert.equal(cookies.length,2)
 for(const line of cookies){
  assert.match(line,/HttpOnly/)
  assert.match(line,/Secure/)
  assert.match(line,/SameSite=Lax/)
  assert.match(line,/Path=\//)
 }
 assert.match(cookies.find(c=>c.startsWith(loginCookie+'=')),/Max-Age=0/)
 const account=await accountFor(request('/api/config',session),env)
 assert.match(account.id,/^google:[\w-]{43}$/)
 assert.deepEqual([account.email,account.name],['alice@example.test','Alice'])
 const saved=await db(env,'SELECT * FROM customer_sessions').first()
 assert.notEqual(saved.token_hash,session.split('=')[1])
 assert.equal((await authRoute(request(callback,login),env)).headers.get('location'),origin+'/#login-error')
 assert.equal(exchange.calls,1)
 assert.equal((await authRoute(request('/auth/logout',session),env)).status,405)
 assert.equal((await authRoute(request('/auth/logout',session,'POST','https://other.example'),env)).status,403)
 assert.equal((await accountFor(request('/api/config',session),env)).id,account.id)
 const logout=await authRoute(request('/auth/logout',session,'POST'),env)
 assert.deepEqual(await logout.json(),{ok:true})
 assert.ok(logout.headers.getSetCookie().every(s=>s.includes('Max-Age=0')))
 assert.equal(await accountFor(request('/api/config',session),env),null)
})
test('account ownership follows the Google subject across email changes and sessions rotate',async t=>{
 const {env,exchange,begin}=await setup(t)
 const finish=async(previous='')=>{
  const {callback,login}=await begin('/#account')
  const result=await authRoute(request(callback,[login,previous].filter(Boolean).join('; ')),env)
  assert.equal(result.headers.get('location'),origin+'/#account')
  const session=cookie(result,sessionCookie)
  const account=await accountFor(request('/api/config',session),env)
  return {account,session}
 }
 const first=await finish()
 exchange.claims.email='new@example.test'
 const second=await finish(first.session)
 assert.equal(first.account.id,second.account.id)
 assert.notEqual(first.session,second.session)
 assert.equal(await accountFor(request('/api/config',first.session),env),null)
 exchange.claims.sub='other-account'
 assert.notEqual(second.account.id,(await finish()).account.id)
})
test('the callback binds state to the initiating browser and keeps redirects on site',async t=>{
 const {env,begin,exchange}=await setup(t)
 const other=await begin()
 const {callback,login}=await begin('//other.example')
 for(const browser of ['',other.login]){
  const rejected=await authRoute(request(callback,browser),env)
  assert.equal(rejected.headers.get('location'),origin+'/#login-error')
  assert.equal(cookie(rejected,sessionCookie),undefined)
 }
 assert.equal(exchange.calls,0)
 const completed=await authRoute(request(callback,login),env)
 assert.equal(completed.headers.get('location'),origin+'/')
})
test('a late callback cannot erase the verifier for a newer Google sign-in',async t=>{
 const {env,begin,exchange}=await setup(t)
 const stale=await begin()
 const {login,params}=await begin('/#account')
 const late=await authRoute(request(stale.callback,login),env)
 assert.equal(late.headers.get('location'),origin+'/#login-error')
 assert.equal(late.headers.get('set-cookie'),null)
 assert.equal(exchange.calls,0)
 // Google returns the authorization code in the query, often alongside
 // account, issuer and scope metadata. Preserve the code during the exchange.
 const query=new URLSearchParams({state:params.get('state'),iss:'https://accounts.google.com',
  code:'4/sample-code',scope:'openid email profile',authuser:'0',prompt:'consent'})
 const completed=await authRoute(request('/auth/callback?'+query,login),env)
 assert.equal(completed.headers.get('location'),origin+'/#account')
 assert.equal(exchange.body.get('code'),'4/sample-code')
})
test('ambiguous callback fields or another issuer are rejected before contacting Google',async t=>{
 const {env,begin,exchange}=await setup(t)
 for(const extra of ['&state=duplicate','&code=duplicate','&iss=https://other.example','&iss=https://accounts.google.com&iss=https://other.example']){
  const {callback,login}=await begin()
  const result=await authRoute(request(callback+extra,login),env)
  assert.equal(result.headers.get('location'),origin+'/#login-error')
  assert.equal(cookie(result,sessionCookie),undefined)
 }
 assert.equal(exchange.calls,0)
})
test('the public callback restores an order and signing out from a stale tab leaves the current account alone',async t=>{
 const {env,exchange}=await setup(t)
 env.DEARLY_MODE='public'
 env.TESTER_EMAILS='alice@example.test'
 const order='/#order/'+crypto.randomUUID()
 const redirect=await worker.fetch(request('/auth/login?returnTo='+encodeURIComponent(order)),env,{})
 const params=new URL(redirect.headers.get('location')).searchParams
 exchange.nonce=params.get('nonce')
 const login=cookie(redirect,loginCookie)
 const callback='/auth/callback?code=example&state='+params.get('state')
 const response=await worker.fetch(request(callback,login),env,{})
 assert.equal(response.headers.get('location'),origin+order)
 const session=cookie(response,sessionCookie)
 const account=await accountFor(request('/api/config',session),env)
 assert.ok(account)
 const logout=scope=>{
  const req=request('/auth/logout',session,'POST')
  req.headers.set('X-Dearly-Account',scope)
  return worker.fetch(req,env,{})
 }
 const rejected=await logout('a-previous-account')
 assert.equal(rejected.status,401)
 assert.equal(rejected.headers.get('set-cookie'),null)
 assert.equal((await accountFor(request('/api/config',session),env)).id,account.id)
 assert.equal((await logout(account.id)).status,200)
 assert.equal(await accountFor(request('/api/config',session),env),null)
})
test('Google cancellation, provider errors or unverified identity never establish a session',async t=>{
 const {env,begin,exchange}=await setup(t)
 const cancelled=await begin()
 const response=await authRoute(request(cancelled.callback+'&error=access_denied',cancelled.login),env)
 assert.equal(response.headers.get('location'),origin+'/#login-error')
 assert.equal(exchange.calls,0)
 for(const claims of [{email_verified:false},{nonce:'wrong'},{iss:'https://other.example'},
  {aud:'other-client'},{azp:'other-client'},{exp:1},null]){
  const {callback,login}=await begin()
  exchange.claims=claims
  exchange.down=!claims
  const refused=await authRoute(request(callback,login),env)
  assert.equal(refused.headers.get('location'),origin+'/#login-error')
  assert.equal(cookie(refused,sessionCookie),undefined)
  assert.equal(await refused.text(),'')
 }
 assert.equal((await db(env,'SELECT COUNT(*) AS n FROM customer_sessions').first()).n,0)
})
test('expiry is enforced before scheduled cleanup and the cleanup retains active sessions',async t=>{
 const {env,begin,exchange}=await setup(t)
 const start=await begin()
 const response=await authRoute(request(start.callback,start.login),env)
 const session=cookie(response,sessionCookie)
 await db(env,'UPDATE customer_sessions SET expires=0').run()
 assert.equal(await accountFor(request('/api/config',session),env),null)
 const expired=await begin()
 await begin()
 await db(env,'UPDATE login_challenges SET expires=0').run()
 const rejected=await authRoute(request(expired.callback,expired.login),env)
 assert.equal(rejected.headers.get('location'),origin+'/#login-error')
 assert.equal(exchange.calls,1)
 const latest=await begin()
 const current=await authRoute(request(latest.callback,latest.login),env)
 await clearExpiredSessions(env)
 assert.equal((await db(env,'SELECT COUNT(*) AS n FROM login_challenges').first()).n,0)
 assert.equal((await db(env,'SELECT COUNT(*) AS n FROM customer_sessions').first()).n,1)
 assert.ok(await accountFor(request('/api/config',cookie(current,sessionCookie)),env))
})
test('configuration and request origins must match before redirecting to Google',async t=>{
 const {env}=await setup(t)
 assert.ok(authConfigured(env))
 for(const APP_ORIGIN of ['http://public.example',origin+'/extra','',origin+'/',undefined]){
  assert.equal(authConfigured({...env,APP_ORIGIN}),false)
 }
 assert.ok(authConfigured({...env,APP_ORIGIN:'http://127.0.0.1:8350'}))
 assert.equal(await authRoute(request('/api/config'),env),null)
 assert.equal((await authRoute(new Request('https://other.example/auth/login'),env)).status,403)
 assert.equal((await authRoute(request('/auth/login'),{...env,GOOGLE_CLIENT_SECRET:''})).status,503)
})

test('only invited Google accounts can start a sandbox session',async t=>{
 const {env,begin}=await setup(t)
 Object.assign(env,{DEARLY_MODE:'public',STRIPE_MODE:'test'})
 async function login(){
  const start=await begin()
  return authRoute(request(start.callback,start.login),env)
 }
 for(const list of [undefined,' , ','notalice@example.test','alice@example.test.invalid','*@example.test']){
  env.TESTER_EMAILS=list
  const refused=await login()
  assert.equal(refused.headers.get('location'),origin+'/#login-error')
  assert.equal(cookie(refused,sessionCookie),undefined)
 }
 assert.equal((await db(env,'SELECT COUNT(*) AS n FROM customer_sessions').first()).n,0)
 env.TESTER_EMAILS='other@example.test, ALICE@EXAMPLE.TEST\nthird@example.test'
 const session=cookie(await login(),sessionCookie)
 assert.ok(session)
 assert.ok(await accountFor(request('/api/config',session),env))
 delete env.TESTER_EMAILS
 assert.equal(await accountFor(request('/api/config',session),env),null)
 env.STRIPE_MODE='live'
 assert.ok(cookie(await login(),sessionCookie))
})
