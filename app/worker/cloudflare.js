import {createRemoteJWKSet,jwtVerify} from 'jose'
import app from './index.js'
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
export default {
 async fetch(request,env,ctx){
  const owner=await identify(request,env).catch(()=>null)
  if(!owner)return new Response('Private site',{status:403,headers:{'Cache-Control':'no-store'}})
  return app.fetch(request,env,ctx,owner)
 }
}
