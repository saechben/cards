import {providerFetch} from './provider-fetch.js'
import {base64url,createRemoteJWKSet,jwtVerify} from 'jose'

const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const firebaseKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const loginSeconds=10*60,sessionSeconds=7*24*60*60
const random=()=>base64url.encode(crypto.getRandomValues(new Uint8Array(32)))
const digest=async value=>base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
const opaque=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(value)
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const redirect=location=>new Response(null,{status:303,headers:{...headers,Location:location}})
const fail=status=>Response.json({error:'Sign-in unavailable.'},{status,headers})

function validOrigin(env,local=false){
 try{
  const url=new URL(env.APP_ORIGIN)
  const loopback=url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)
  return url.origin===env.APP_ORIGIN&&(url.protocol==='https:'||local&&loopback)
 }catch{return false}
}
export function googleConfigured(env){
 return !!(env.DB&&env.GOOGLE_CLIENT_ID?.trim()&&env.GOOGLE_CLIENT_SECRET?.trim()&&validOrigin(env,true))
}
// The browser uses a Firebase web key, never a service account credential.
// Keep email sign-in optional and out of the private password walkthrough.
export function emailConfigured(env){
 return env.DEARLY_MODE==='public'&&googleConfigured(env)&&typeof env.AUTH_LIMITER?.limit==='function'&&
  /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(env.FIREBASE_PROJECT_ID||'')&&/^AIza[\w-]{35}$/.test(env.FIREBASE_WEB_API_KEY||'')
}
export function previewPasswordEnabled(env){
 return env.DEARLY_MODE==='walkthrough'&&!!env.DB&&validOrigin(env)&&typeof env.AUTH_LIMITER?.limit==='function'&&
  typeof env.PREVIEW_PASSWORD_HASH==='string'&&/^[a-f0-9]{64}$/.test(env.PREVIEW_PASSWORD_HASH)
}
export function authConfigured(env){
 return googleConfigured(env)||previewPasswordEnabled(env)
}

// Google permits any account to grant basic identity scopes even in Testing.
// Check invitations again on each request so removing one takes effect at once.
function allowed(env,email){
 if(env.DEARLY_MODE!=='walkthrough'&&(env.DEARLY_MODE!=='public'||env.STRIPE_MODE==='live'))return true
 if(typeof email!=='string'||!email.includes('@'))return false
 const wanted=email.trim().toLowerCase()
 return (env.TESTER_EMAILS||'').split(/[,\s]+/).some(value=>value.toLowerCase()===wanted)
}

function cookieName(env,kind){
 return (env.APP_ORIGIN.startsWith('https:')?'__Host-':'')+'dearly-'+kind
}
function readCookie(request,env,kind){
 const key=cookieName(env,kind)+'='
 const value=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(key))?.slice(key.length)
 return opaque(value)?value:null
}
function setCookie(response,env,kind,value='',seconds=0){
 const secure=env.APP_ORIGIN.startsWith('https:')?'; Secure':''
 response.headers.append('Set-Cookie',cookieName(env,kind)+'='+value+'; Path=/; Max-Age='+seconds+'; HttpOnly; SameSite=Lax'+secure)
}
function returnPath(path){
 // Only redirect to known app views. Never include a share token, arbitrary URL,
 // or an API route in the login flow.
 return /^\/#(?:story|gallery|films|account|profile|create(?:\/(?:new|photos|chat|preview))?|(?:order|purchase|cancel)\/[0-9a-f-]{36})$/.test(path)?path:'/'
}

async function begin(env,url){
 const verifier=random(),state=random(),nonce=random(),challenge=await digest(verifier)
 await sql(env,'INSERT INTO login_challenges(state_hash,challenge,nonce,return_to,expires) VALUES (?,?,?,?,?)',
  await digest(state),challenge,nonce,returnPath(url.searchParams.get('returnTo')),Date.now()+loginSeconds*1000).run()
 const params=new URLSearchParams({
  client_id:env.GOOGLE_CLIENT_ID,redirect_uri:env.APP_ORIGIN+'/auth/callback',response_type:'code',
  scope:'openid email profile',state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'
 })
 const response=redirect('https://accounts.google.com/o/oauth2/v2/auth?'+params)
 setCookie(response,env,'login',verifier,loginSeconds)
 return response
}

async function googleAccount(env,code,verifier,nonce){
 const response=await providerFetch('https://oauth2.googleapis.com/token',{
  method:'POST',signal:AbortSignal.timeout(10000),
  headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({code,code_verifier:verifier,grant_type:'authorization_code',
   client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:env.APP_ORIGIN+'/auth/callback'})
 })
 if(!response.ok)return null
 const {id_token}=await response.json()
 const {payload:p}=await jwtVerify(id_token,keys,{
  algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:env.GOOGLE_CLIENT_ID,
  requiredClaims:['sub','exp','iat','email','email_verified','nonce'],maxTokenAge:loginSeconds,clockTolerance:10
 })
 if(p.nonce!==nonce||typeof p.sub!=='string'||!p.sub||p.sub.length>255)return null
 if((p.azp!==undefined||Array.isArray(p.aud)&&p.aud.length>1)&&p.azp!==env.GOOGLE_CLIENT_ID)return null
 if(![true,'true'].includes(p.email_verified)||typeof p.email!=='string'||!p.email.includes('@')||p.email.length>320)return null
 return {id:'google:'+await digest(p.sub),email:p.email,name:typeof p.name==='string'?p.name.trim().slice(0,120):''}
}

// Separate session lookups keep guest credentials out of public deployments.
// Rotating the preview secret changes the lookup key, never the draft owner.
const guestKey=(env,session)=>digest('preview:'+env.PREVIEW_PASSWORD_HASH+':'+session)
async function sessionKeys(env,session){
 return [await digest(session),previewPasswordEnabled(env)?await guestKey(env,session):null]
}
async function revoke(request,env){
 const session=readCookie(request,env,'session')
 if(session)await sql(env,'DELETE FROM customer_sessions WHERE token_hash IN (?,?)',...await sessionKeys(env,session)).run()
}
async function startSession(request,env,account,path,guest=false,asJSON=false){
 await revoke(request,env)
 const session=random()
 await sql(env,'INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)',
  guest?await guestKey(env,session):await digest(session),account.id,account.email,account.name,Date.now()+sessionSeconds*1000).run()
 const response=asJSON?Response.json({ok:true,returnTo:returnPath(path)},{headers}):redirect(env.APP_ORIGIN+returnPath(path))
 setCookie(response,env,'session',session,sessionSeconds)
 setCookie(response,env,'login')
 return response
}

async function matchesPassword(password,hash){
 const expected=Uint8Array.from(hash.match(/../g),pair=>parseInt(pair,16))
 const actual=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password))
 if(crypto.subtle.timingSafeEqual)return crypto.subtle.timingSafeEqual(actual,expected)
 // Portable Web Crypto fallback when the Workers extension isn't present.
 const key=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
 return crypto.subtle.verify('HMAC',key,await crypto.subtle.sign('HMAC',key,expected),actual)
}
async function boundedBody(request,limit){
 const form=new Uint8Array(limit)
 if(Number(request.headers.get('Content-Length'))>form.length)return null
 let offset=0
 for await(const chunk of request.body||[]){
  if(offset+chunk.length>form.length)return null
  form.set(chunk,offset)
  offset+=chunk.length
 }
 return new TextDecoder().decode(form.subarray(0,offset))
}

async function emailLogin(request,env){
 if(request.method!=='POST')return fail(405)
 if(request.headers.get('Origin')!==env.APP_ORIGIN)return fail(403)
 if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415)
 const body=await boundedBody(request,12288)
 if(body===null)return fail(413)
 let data
 try{data=JSON.parse(body)}catch{return fail(400)}
 if(typeof data?.idToken!=='string'||typeof data.returnTo!=='string'&&data.returnTo!==undefined)return fail(400)
 const project=env.FIREBASE_PROJECT_ID
 let p
 try{
  const result=await jwtVerify(data.idToken,firebaseKeys,{
   algorithms:['RS256'],issuer:'https://securetoken.google.com/'+project,audience:project,
   requiredClaims:['sub','iat','exp','auth_time','email','email_verified'],maxTokenAge:300,clockTolerance:10
  })
  p=result.payload
 }catch(error){
  if(error.code==='ERR_JWKS_TIMEOUT'||!error.code?.startsWith('ERR_'))throw error
  return fail(401)
 }
 const now=Math.floor(Date.now()/1000)
 if(p.aud!==project||p.firebase?.sign_in_provider!=='password'||p.firebase.tenant!==undefined||
  typeof p.sub!=='string'||!p.sub||p.sub.length>128||!Number.isSafeInteger(p.auth_time)||
  p.auth_time<now-310||p.auth_time>now+10||typeof p.email!=='string'||p.email.length>320||
  !/^[^\s@]+@[^\s@]+$/.test(p.email))return fail(401)
 if(p.email_verified!==true||!allowed(env,p.email))return fail(403)
 // One exchange per fresh ID token, even across simultaneous requests.
 // The marker is not a PKCE challenge and expires with the login window.
 const receipt=await sql(env,`INSERT OR IGNORE INTO login_challenges(state_hash,challenge,nonce,return_to,expires)
  VALUES (?,'email','','',?) RETURNING state_hash`,await digest('email:'+data.idToken),Date.now()+loginSeconds*1000).first()
 if(!receipt)return fail(401)
 const account={id:'email:'+await digest(project+':'+p.sub),email:p.email,name:''}
 return startSession(request,env,account,data.returnTo,false,true)
}

async function previewLogin(request,env){
 if(request.method!=='POST')return fail(405)
 if(request.headers.get('Origin')!==env.APP_ORIGIN)return fail(403)
 if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return fail(415)
 const body=await boundedBody(request,4096)
 if(body===null)return fail(413)
 const fields=new URLSearchParams(body)
 const passwords=fields.getAll('password'),password=passwords[0]
 if(passwords.length!==1||!password||password.length>256||!await matchesPassword(password,env.PREVIEW_PASSWORD_HASH)){
  return redirect(env.APP_ORIGIN+'/#password-error')
 }
 // The longer-lived browser cookie is only a namespace for local drafts and
 // usage limits. It grants no access without a fresh, valid session.
 const browser=readCookie(request,env,'guest')||random()
 const account={id:'guest:'+await digest(browser),name:'Guest',email:''}
 const path=fields.get('returnTo')
 const response=await startSession(request,env,account,path?.startsWith('/#create')?path:'/',true)
 setCookie(response,env,'guest',browser,30*24*60*60)
 return response
}

async function complete(request,env,url){
 const params=url.searchParams
 const verifier=readCookie(request,env,'login'),state=params.get('state')
 if(!verifier||!opaque(state)||params.getAll('state').length!==1)return null
 if(params.getAll('code').length>1||params.getAll('iss').length>1)return null
 // Google may include the authorization server issuer in the callback.
 // Verify it before exchanging the code, independently of ID token checks.
 if(params.has('iss')&&params.get('iss')!=='https://accounts.google.com')return null
 // Atomic consumption ensures the login can only finish once, in the browser
 // that started it. D1 holds only the S256 challenge, never the PKCE verifier.
 const login=await sql(env,'DELETE FROM login_challenges WHERE state_hash=? AND challenge=? RETURNING nonce,return_to,expires',
  await digest(state),await digest(verifier)).first()
 const code=params.get('code')
 if(!login||login.expires<=Date.now()||!code||code.length>4096||params.has('error'))return null
 const account=await googleAccount(env,code,verifier,login.nonce)
 if(!account||!allowed(env,account.email))return null
 return startSession(request,env,account,login.return_to)
}

export async function accountFor(request,env){
 if(!authConfigured(env)||new URL(request.url).origin!==env.APP_ORIGIN)return null
 const session=readCookie(request,env,'session')
 if(!session)return null
 const [normal,guest]=await sessionKeys(env,session)
 const result=await sql(env,`SELECT owner AS id,email,name FROM customer_sessions WHERE expires>? AND
  ((token_hash=? AND owner LIKE 'google:%') OR (token_hash=? AND owner LIKE 'guest:%') OR (token_hash=? AND owner LIKE 'email:%'))`,
  Date.now(),googleConfigured(env)?normal:null,guest,emailConfigured(env)?normal:null).first()
 if(result?.id.startsWith('guest:'))return result
 return result&&allowed(env,result.email)?result:null
}

export async function authRoute(request,env){
 const url=new URL(request.url),path=url.pathname
 if(!path.startsWith('/auth/'))return null
 if(path==='/auth/preview'&&!previewPasswordEnabled(env))return fail(404)
 if(!authConfigured(env))return fail(503)
 if(url.origin!==env.APP_ORIGIN)return fail(403)
 if(path==='/auth/email'){
  if(!emailConfigured(env))return fail(404)
  try{return await emailLogin(request,env)}catch{return fail(503)}
 }
 if(path==='/auth/preview'){
  try{return await previewLogin(request,env)}catch{return fail(503)}
 }
 if(path==='/auth/logout'){
  if(request.method!=='POST')return fail(405)
  if(request.headers.get('Origin')!==env.APP_ORIGIN)return fail(403)
  try{
   const scope=request.headers.get('X-Dearly-Account')
   if(scope!==null){
    const active=await accountFor(request,env)
    if(active&&active.id!==scope)return fail(401)
   }
   await revoke(request,env)
  }catch{return fail(503)}
  const response=Response.json({ok:true},{headers})
  setCookie(response,env,'login')
  setCookie(response,env,'session')
  setCookie(response,env,'guest')
  return response
 }
 if(!['/auth/login','/auth/callback'].includes(path))return fail(404)
 if(!googleConfigured(env))return fail(503)
 if(request.method!=='GET')return fail(405)
 try{
  if(path==='/auth/login')return await begin(env,url)
  const response=await complete(request,env,url)
  if(response)return response
 }catch{
  // Never send provider errors, codes, claims or database details to the browser.
 }
 // A stale or unrelated callback must not clear a newer login's verifier.
 // Unused verifiers expire after ten minutes or are replaced on retry.
 return redirect(env.APP_ORIGIN+'/#login-error')
}

export async function clearExpiredSessions(env){
 const now=Date.now()
 await sql(env,'DELETE FROM login_challenges WHERE expires<=?',now).run()
 await sql(env,'DELETE FROM customer_sessions WHERE expires<=?',now).run()
}
