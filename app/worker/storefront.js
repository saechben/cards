import {authConfigured} from './auth.js'
import {service} from './payments.js'

export const storefront=env=>env.DEARLY_MODE==='public'
export function merchant(env){
 const supportEmail=env.SUPPORT_EMAIL?.trim()||''
 const seller=env.SELLER_NAME?.trim(),address=env.SELLER_ADDRESS?.trim()
 if(!seller||!address||!/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(supportEmail))return null
 return {seller,address,supportEmail}
}
export function checkoutMode(env){
 const mode=service(env)
 if(!storefront(env))return mode
 if(!authConfigured(env)||!env.OPENAI_API_KEY||!env.SAMPLES)return 'disabled'
 if(mode==='live'&&(!merchant(env)||env.ENABLE_SALES!=='yes'))return 'disabled'
 return mode
}

// The listing intentionally excludes delivery tokens and all interview data.
export async function listOrders(env,owner){
 const {results}=await env.DB.prepare(`SELECT id,title,created,expires,state,service
  FROM creator_orders WHERE owner=? AND expires>? AND service=?
  AND (state='paid' OR (state='pending' AND checkout IS NOT NULL))
  ORDER BY created DESC LIMIT 100`).bind(owner,Date.now(),env.STRIPE_MODE).all()
 return results
}

// Browser-supplied data must never add transcript, draft or billing fields
// to the snapshot recipients (and downloadable HTML) receive.
export function snapshot(card){
 const take=(input,fields)=>Object.fromEntries(fields.filter(key=>Object.hasOwn(input,key)).map(key=>[key,input[key]]))
 const result=take(card,['title','name','sign','theme','lettering','language','motion','stationery','signOnLetter','photos'])
 result.pages=card.pages.map(page=>take(page,['type','title','text','action','egg','surprise','pics','html','effect','turn','captions']))
 return result
}
