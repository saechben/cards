import {accountFor,authRoute,authConfigured,clearExpiredSessions} from './auth.js'
import {cleanup} from './payments.js'
import {storefront} from './storefront.js'
import {createRemoteJWKSet,jwtVerify} from 'jose'
import app from './index.js'
import {walkthrough} from './walkthrough.js'
let remoteKeys,issuer
async function identify(request,env){
 const token=request.headers.get('Cf-Access-Jwt-Assertion')
 if(!token||!env.ACCESS_AUD||!env.OWNER_EMAIL||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM))return
 if(issuer!==env.ACCESS_TEAM){
  issuer=env.ACCESS_TEAM
  remoteKeys=createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer))
 }
 const {payload}=await jwtVerify(token,remoteKeys,{issuer,audience:env.ACCESS_AUD,algorithms:['RS256'],requiredClaims:['sub','exp','email']})
 if(payload.email?.toLowerCase()===env.OWNER_EMAIL.toLowerCase())return payload.sub
}
function harden(response){
 const result=new Response(response.body,response)
 const headers=result.headers
 headers.set('Referrer-Policy','no-referrer')
 headers.set('X-Content-Type-Options','nosniff')
 headers.set('Permissions-Policy','camera=(), microphone=(self), geolocation=()')
 headers.set('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'")
 if(headers.get('content-type')?.includes('text/html'))headers.set('Cache-Control','no-store')
 return result
}
const unavailable=()=>Response.json({error:'Please try again in a moment.'},{status:503,headers:{'Cache-Control':'no-store'}})
async function limitSignIn(request,env){
 if(!env.AUTH_LIMITER||request.method!=='GET'||!storefront(env))return
 const {origin,protocol,pathname}=new URL(request.url)
 if(origin!==env.APP_ORIGIN||protocol!=='https:'||!['/auth/login','/auth/callback'].includes(pathname))return
 // Both legs of sign-in share a pre-auth allowance. Ignore forwarded headers.
 const key=request.headers.get('CF-Connecting-IP')||'unknown'
 const {success}=await env.AUTH_LIMITER.limit({key})
 if(!success)return new Response('Too many sign-in attempts. Try again in a minute.',{
  status:429,headers:{'Retry-After':'60','Cache-Control':'private, no-store'}
 })
}
async function route(request,env,ctx){
 if(!storefront(env)){
  const owner=await identify(request,env).catch(()=>null)
  if(!owner)return new Response('Private site',{status:403,headers:{'Cache-Control':'no-store'}})
  return app.fetch(request,env,ctx,owner)
 }
 const url=new URL(request.url)
 if(url.origin!==env.APP_ORIGIN||url.protocol!=='https:')return new Response('Not found',{status:404})
 // Webhooks have a dedicated Stripe signature check. Opening a paid card
 // requires its secret share token, never the sender's login.
 if(['/api/open','/api/stripe-hook'].includes(url.pathname))return app.fetch(request,env,ctx)
 if(!authConfigured(env))return unavailable()
 if(url.pathname.startsWith('/auth/'))return authRoute(request,env)
 if(!url.pathname.startsWith('/api/'))return app.fetch(request,env,ctx)
 if(request.method!=='GET'&&request.headers.get('Origin')!==env.APP_ORIGIN)return new Response('Invalid origin',{status:403})
 const account=await accountFor(request,env)
 return app.fetch(request,env,ctx,account?.id,account)
}
export default {
 async fetch(request,env,ctx){
  try{
   const limited=await limitSignIn(request,env)
   if(env.DEARLY_MODE==='walkthrough'){
    const response=harden(limited??await walkthrough(request,env,ctx))
    response.headers.set('Cache-Control','private, no-store')
    response.headers.set('X-Robots-Tag','noindex, nofollow')
    return response
   }
   return harden(limited??await route(request,env,ctx))
  }catch{return unavailable()}
 },
 async scheduled(event,env,ctx){
  ctx.waitUntil(Promise.all([cleanup(env),clearExpiredSessions(env)]))
 }
}
