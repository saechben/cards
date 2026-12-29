import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {services} from '../dev.mjs'
import {accountFor,authConfigured,authRoute,clearExpiredSessions,previewPasswordEnabled} from './auth.js'

const origin='https://postcard.example'
const passphrase=()=>randomBytes(32).toString('base64url')
const hash=value=>createHash('sha256').update(value).digest('hex')
const cookie=(response,kind)=>response.headers.getSetCookie().find(s=>s.startsWith('__Host-dearly-'+kind+'='))?.split(';')[0]
const cookies=response=>[cookie(response,'session'),cookie(response,'guest')].join('; ')
const query=(env,sql)=>env.DB.prepare(sql).bind()
const account=(env,cookie)=>accountFor(new Request(origin+'/api/config',{headers:{cookie}}),env)
async function setup(){
 const password=passphrase()
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'walkthrough',PREVIEW_PASSWORD_HASH:hash(password),
  AUTH_LIMITER:{limit:async()=>({success:true})}
 })
 await env.setup()
 const login=(fields={password},cookie='',headers={})=>authRoute(new Request(origin+'/auth/preview',{
  method:'POST',headers:{Origin:origin,cookie,...headers},body:new URLSearchParams(fields)
 }),env)
 return {env,password,login}
}

test('password-only walkthrough issues independent guest sessions with opaque browser scopes',async()=>{
 const {env,login,password}=await setup()
 assert.ok(previewPasswordEnabled(env))
 assert.ok(authConfigured(env))
 assert.equal((await authRoute(new Request(origin+'/auth/login'),env)).status,503)
 const first=await login({password,returnTo:'/#create/chat'})
 assert.equal(first.status,303)
 assert.equal(first.headers.get('Location'),origin+'/#create/chat')
 assert.match(first.headers.get('Cache-Control'),/no-store/)
 assert.equal(await first.text(),'')
 for(const line of first.headers.getSetCookie()){
  assert.match(line,/^__Host-dearly-/)
  assert.match(line,/Path=\//)
  assert.match(line,/; Secure/)
  assert.match(line,/; HttpOnly/)
  assert.match(line,/; SameSite=Lax/)
 }
 const user=await account(env,cookies(first))
 assert.match(user.id,/^guest:[\w-]{43}$/)
 assert.equal(user.name,'Guest')
 assert.equal(user.email,'')
 assert.equal(await account(env,cookie(first,'guest')),null)
 const row=await query(env,'SELECT * FROM customer_sessions').first()
 const exposed=JSON.stringify([row,user,[...first.headers]])
 for(const secret of [password,env.PREVIEW_PASSWORD_HASH])assert.ok(!exposed.includes(secret))
 for(const kind of ['session','guest']){
  const value=cookie(first,kind).split('=')[1]
  assert.ok(!JSON.stringify([row,user]).includes(value))
 }
 const second=await login()
 assert.equal(second.headers.get('Location'),origin+'/')
 assert.notEqual((await account(env,cookies(second))).id,user.id)
 const other=await login({password,returnTo:'//other.example'})
 assert.equal(other.headers.get('Location'),origin+'/')
 const order=await login({password,returnTo:'/#order/'+crypto.randomUUID()})
 assert.equal(order.headers.get('Location'),origin+'/')
})

test('guest access needs the correct password via a bounded same-origin form, never a query parameter',async t=>{
 const {env,password,login}=await setup()
 if(!crypto.subtle.timingSafeEqual){
  Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:timingSafeEqual,configurable:true})
  t.after(()=>delete crypto.subtle.timingSafeEqual)
 }
 const verify=t.mock.method(crypto.subtle,'timingSafeEqual')
 for(const fields of [{password:env.PREVIEW_PASSWORD_HASH},{password:'wrong'}, {},{password:'x'.repeat(257)},[['password',password],['password','wrong']]]){
  const failed=await login(fields)
  assert.equal(failed.status,303)
  assert.equal(failed.headers.get('Location'),origin+'/#password-error')
  assert.equal(failed.headers.get('Set-Cookie'),null)
 }
 assert.equal(verify.mock.callCount(),2)
 const path=origin+'/auth/preview'
 assert.equal((await authRoute(new Request(path),env)).status,405)
 assert.equal((await authRoute(new Request(path+'?password='+password,{method:'POST',headers:{Origin:origin},body:new URLSearchParams()}),env)).headers.get('Location'),origin+'/#password-error')
 for(const Origin of ['','null','https://other.example'])assert.equal((await login({password},'',{Origin})).status,403)
 assert.equal((await login({password},'',{'Content-Type':'text/plain'})).status,415)
 assert.equal((await login({password},'',{'Content-Length':'4097'})).status,413)
 assert.equal((await login({password,extra:'a'.repeat(4097)})).status,413)
 assert.equal((await query(env,'SELECT COUNT(*) AS n FROM customer_sessions').first()).n,0)
 assert.ok(await account(env,cookies(await login())))
})

test('password rotation, missing bindings, disabled preview and public checkout reject guest credentials',async()=>{
 const {env,login}=await setup()
 const first=await login(),browser=cookies(first)
 const accountId=(await account(env,browser)).id
 Object.assign(env,{GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture',STRIPE_MODE:'live'})
 const previous=env.PREVIEW_PASSWORD_HASH
 for(const patch of [{DEARLY_MODE:'public'},{DEARLY_MODE:'private'},{AUTH_LIMITER:null},{AUTH_LIMITER:{}},
  {PREVIEW_PASSWORD_HASH:''},{PREVIEW_PASSWORD_HASH:'A'.repeat(64)},{PREVIEW_PASSWORD_HASH:previous+'0'},{APP_ORIGIN:'http://localhost'}]){
  const disabled={...env,...patch}
  assert.equal(previewPasswordEnabled(disabled),false)
  assert.equal(await account(disabled,browser),null)
  assert.equal((await authRoute(new Request(origin+'/auth/preview',{method:'POST'}),disabled)).status,404)
 }
 const replacement=passphrase()
 env.PREVIEW_PASSWORD_HASH=hash(replacement)
 assert.equal(await account(env,browser),null)
 assert.equal((await login()).headers.get('Location'),origin+'/#password-error')
 const renewed=await login({password:replacement},browser)
 assert.equal((await account(env,cookies(renewed))).id,accountId)
 assert.notEqual(cookie(renewed,'session'),cookie(first,'session'))
})

test('expired guest sessions can resume drafts with a fresh login and logout clears both cookies',async()=>{
 const {env,login}=await setup()
 const first=await login(),browser=cookies(first)
 const user=await account(env,browser)
 await query(env,'UPDATE customer_sessions SET expires=0').run()
 assert.equal(await account(env,browser),null)
 await clearExpiredSessions(env)
 const renewed=await login(undefined,cookie(first,'guest'))
 assert.equal((await account(env,cookies(renewed))).id,user.id)
 const rotated=await login(undefined,cookies(renewed))
 assert.equal(await account(env,cookies(renewed)),null)
 const logout=await authRoute(new Request(origin+'/auth/logout',{
  method:'POST',headers:{Origin:origin,cookie:cookies(rotated),'X-Dearly-Account':user.id}
 }),env)
 assert.equal(logout.status,200)
 for(const kind of ['guest','session']){
  assert.ok(logout.headers.getSetCookie().some(line=>line.startsWith('__Host-dearly-'+kind+'=;')&&line.includes('Max-Age=0')))
 }
 assert.equal(await account(env,cookies(rotated)),null)
 assert.notEqual((await account(env,cookies(await login()))).id,user.id)
})
