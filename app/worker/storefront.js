import {authConfigured} from './auth.js'
import {service} from './payments.js'
import {supportEmail} from './contact.js'
import {normalizeTemplate} from './templates.js'
import {inkDrawing} from './artwork.js'
import {normalizeChoreography} from '../public/make/choreography.js'
import {normalizeScene} from '../public/make/scene.js'
import {validateDirect} from '../public/make/direct.js'
import {validStampPhoto} from '../public/make/shared.js'

export const storefront=env=>['public','walkthrough'].includes(env.DEARLY_MODE)
export function merchant(env){
 const email=supportEmail(env)
 const seller=env.SELLER_NAME?.trim(),address=env.SELLER_ADDRESS?.trim()
 if(!seller||!address||!email)return null
 return {seller,address,supportEmail:email}
}
export function checkoutMode(env){
 if(env.DEARLY_MODE==='walkthrough')return authConfigured(env)&&env.OPENAI_API_KEY?'walkthrough':'disabled'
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
  AND (state IN ('paid','free') OR (state='pending' AND checkout IS NOT NULL AND creation_draft IS NULL))
  ORDER BY created DESC LIMIT 100`).bind(owner,Date.now(),env.STRIPE_MODE).all()
 return results
}

// Browser-supplied data must never add transcript, draft or billing fields
// to the snapshot recipients (and downloadable HTML) receive.
export function snapshot(card){
 const take=(input,fields)=>Object.fromEntries(fields.filter(key=>Object.hasOwn(input,key)).map(key=>[key,input[key]]))
 const result=take(card,['title','name','sign','theme','lettering','language','motion','stationery','signOnLetter','photos'])
 if(card.stationery==='postcard-v1'&&card.direct!==undefined)result.direct=validateDirect(card.direct,card.photos.length)
 const style=normalizeTemplate(card)
 if(style)result.design=style.design
 const cue=normalizeChoreography(card.choreography,card.pages.length)
 if(cue&&card.stationery==='postcard-v1')result.choreography=cue
 const scene=normalizeScene(card.scene)
 if(scene&&card.stationery==='postcard-v1')result.scene=scene
 const artwork=inkDrawing(card.artwork)
 if(artwork)result.artwork=artwork
 if(card.stationery==='postcard-v1'&&validStampPhoto(card.stampPhoto))result.stampPhoto=card.stampPhoto
 result.pages=card.pages.map(page=>take(page,['type','title','text','action','egg','surprise','pics','html','effect','turn','captions']))
 return result
}
