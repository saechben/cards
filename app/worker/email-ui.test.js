import test from 'node:test'
import assert from 'node:assert/strict'
import {emailAction,emailForm} from '../public/make/email-login.js'
import {signInOptions,sessionSignIn} from '../public/make/account.js'
import {gate,policy} from '../public/make/shop.js'

const credentials={email:'sender@example.test',password:'fictional-example',returnTo:'/#order/'+crypto.randomUUID()}
const key='public-web-config'
const live={public:true,service:'live',account:null,firstFree:true,price:199,emailAuth:{apiKey:key}}
const token={idToken:'short-lived'}
const provider='https://identitytoolkit.googleapis.com/v1/accounts:'
function simulate(t,replies){
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push({url,body:JSON.parse(options.body),options})
  const reply=replies.shift()
  return reply instanceof Response?reply:Response.json(reply)
 })
 return calls
}

test('the studio, order sign-in and expired session show both options only when enabled',t=>{
 globalThis.location={hash:credentials.returnTo.slice(1)}
 t.after(()=>delete globalThis.location)
 for(const render of [gate,signInOptions,sessionSignIn]){
  const html=render(live)
  assert.match(html,/Sign in with Google.*Continue with email/)
  assert.match(html,/auth\/login\?returnTo=%2F%23order%2F/)
  assert.doesNotMatch(html,/public-web-config/)
  assert.doesNotMatch(render({...live,emailAuth:undefined}),/emailLogin/)
  assert.doesNotMatch(render({...live,service:'walkthrough'}),/emailLogin/)
 }
 assert.match(gate(live),/free when you sign up.*CHF 1\.99/)
 assert.match(policy('terms',live),/once per account and verified email address/)
 assert.match(policy('privacy',live),/directly to Google’s Firebase Authentication.*separate orders.*hash of your verified email address/)
 location.hash='#create'
 assert.match(signInOptions(live),/auth\/login\?returnTo=%2F%23create"/)
 location.hash='#card/private-link'
 assert.doesNotMatch(signInOptions(live),/private-link/)
})

test('login, signup and recovery use browser autofill and never submit a password in the URL',()=>{
 assert.match(emailForm('login'),/method="dialog".*autocomplete="username".*autocomplete="current-password".*Create an account.*Forgot password/)
 assert.match(emailForm('signup'),/minlength="10" autocomplete="new-password"/)
 for(const mode of ['verify','reset'])assert.doesNotMatch(emailForm(mode),/type="password"/)
 assert.doesNotMatch(emailForm('verify'),/<input/)
 assert.match(emailForm('verify'),/spam folder.*Dear Memori/)
})

test('a verified email signs in to the original order with only an ID token',async t=>{
 const calls=simulate(t,[{...token,refreshToken:'not-for-server'},{users:[{emailVerified:true}]},{ok:true,returnTo:credentials.returnTo}])
 assert.deepEqual(await emailAction(key,'login',credentials),{signedIn:true})
 assert.deepEqual(calls.map(c=>c.url),[provider+'signInWithPassword?key='+key,provider+'lookup?key='+key,'/auth/email'])
 const [login,lookup,exchange]=calls
 assert.deepEqual(login.body,{email:credentials.email,password:credentials.password,returnSecureToken:true})
 assert.deepEqual(lookup.body,token)
 assert.deepEqual(exchange.body,{...token,returnTo:credentials.returnTo})
 assert.equal(exchange.options.credentials,'same-origin')
 for(const {options} of [login,lookup]){
  assert.equal(options.credentials,'omit')
  assert.equal(options.redirect,'error')
  assert.equal(options.referrerPolicy,'origin')
  assert.equal(options.headers['X-Firebase-Locale'],'en')
 }
})

test('new and unverified users can verify a mailbox without creating a session',async t=>{
 const calls=simulate(t,[token,{},token,{users:[{emailVerified:false}]},{}])
 for(const mode of ['signup','login']){
  const result=await emailAction(key,mode,credentials)
  assert.deepEqual(result,token)
  assert.deepEqual(await emailAction(key,'verify',result),{sent:true})
 }
 assert.ok(calls.every(call=>call.url.startsWith(provider)))
 assert.equal(calls[0].url,provider+'signUp?key='+key)
 for(const index of [1,4])assert.deepEqual(calls[index].body,{...token,requestType:'VERIFY_EMAIL'})
})

test('password reset only sends an email address and hides missing accounts',async t=>{
 const calls=simulate(t,[{},Response.json({error:{message:'EMAIL_NOT_FOUND'}},{status:400})])
 for(let i=0;i<2;i++)assert.deepEqual(await emailAction(key,'reset',credentials),{reset:true})
 for(const {url,body} of calls){
  assert.equal(url,provider+'sendOobCode?key='+key)
  assert.deepEqual(body,{email:credentials.email,requestType:'PASSWORD_RESET'})
 }
})

test('provider failures cannot expose provider details or redirect an email login',async t=>{
 const verified={users:[{emailVerified:true}]}
 const calls=simulate(t,[
  Response.json({error:{message:'INVALID_LOGIN_CREDENTIALS : private detail'}},{status:400}),
  token,{users:[]},token,verified,{ok:true,returnTo:'https://example.test'},
  token,verified,new Response('busy',{status:429})
 ])
 for(const reason of ['credentials','unavailable','unavailable','rate'])
  await assert.rejects(emailAction(key,'login',credentials),{message:reason})
 assert.equal(calls.filter(c=>c.url==='/auth/email').length,2)
})
