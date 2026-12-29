import {providerFetch} from './provider-fetch.js'
import {supportEmail} from './contact.js'

// Fixed, server-priced product. Only Stripe or a private demo can release a link.
export const day=86400000,price=1000,currency='chf'
const json=value=>Response.json(value,{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const sql=(env,query,...values)=>env.DB.prepare(query).bind(...values)
const byId=(env,id)=>sql(env,'SELECT * FROM creator_orders WHERE id=?',id).first()
const isId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)
const encode=text=>new TextEncoder().encode(text)
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(text))),v=>v.toString(16).padStart(2,'0')).join('')
function check(ok,status=400,message='Invalid checkout request.'){
 if(!ok)throw Object.assign(Error(message),{status})
}

export function service(env){
 if(env.DEARLY_MODE==='walkthrough'||!env.BUCKET||!env.DB)return 'disabled'
 const key=env.STRIPE_SECRET_KEY
 if(env.DEARLY_MODE!=='public'){
  if(!key)return 'demo'
  return /^sk_test_.+/.test(key)?'test':'disabled'
 }
 const mode=env.STRIPE_MODE
 if(!['live','test'].includes(mode)||!/^whsec_.+/.test(env.STRIPE_WEBHOOK_SECRET))return 'disabled'
 let url
 try{url=new URL(env.APP_ORIGIN)}catch{return 'disabled'}
 if(url.protocol!=='https:'||url.origin!==env.APP_ORIGIN)return 'disabled'
 return new RegExp('^(sk|rk)_'+mode+'_[a-zA-Z0-9_-]+$').test(key)?mode:'disabled'
}

async function stripe(env,order,origin,verifiedEmail){
 const headers={Authorization:'Bearer '+env.STRIPE_SECRET_KEY}
 let body
 if(!order.checkout){
  // Never create a second session after Stripe's idempotency window.
  check(order.created>Date.now()-23*3600000,410,'Checkout expired. Please start checkout again.')
  // Keep the original operational prefix so a retry uses the same key across rebrands.
  headers['Idempotency-Key']='dearly-'+await digest(JSON.stringify([order.owner,order.id,order.digest,order.created]))
  headers['Content-Type']='application/x-www-form-urlencoded'
  body=new URLSearchParams({
   mode:'payment',client_reference_id:order.id,'payment_method_types[0]':'card',
   'adaptive_pricing[enabled]':'false',
   'line_items[0][price_data][currency]':currency,'line_items[0][price_data][unit_amount]':String(price),
   'line_items[0][price_data][product_data][name]':'Dear Memori · One digital card','line_items[0][quantity]':'1',
   success_url:origin+'/#order/'+order.id,cancel_url:origin+'/#create/preview'
  })
  if(env.DEARLY_MODE==='public'){
   const inbox=supportEmail(env)
   const support=inbox?' Help at '+inbox+'.':''
   const url=body.get('success_url')
   body.set('custom_text[submit][message]','After payment, return to [your order]('+url+') to download the card and share its 30-day link.'+support)
   body.set('payment_intent_data[description]','Dear Memori digital card with download and 30-day link. '+url+support)
   // Only the verified account, never an address from the checkout request.
   if(verifiedEmail){
    body.set('customer_email',verifiedEmail)
    body.set('payment_intent_data[receipt_email]',verifiedEmail)
   }
  }
 }
 const url='https://api.stripe.com/v1/checkout/sessions'+(order.checkout?'/'+encodeURIComponent(order.checkout):'')
 try{
  const result=await providerFetch(url,{headers,method:body?'POST':'GET',body,signal:AbortSignal.timeout(12000)})
  if(result.ok)return await result.json()
 }catch{}
 check(false,502,'Stripe Checkout is unavailable. Your draft is saved. Please try again.')
}

function verifySession(order,s){
 check(/^cs_[a-zA-Z0-9_]+$/.test(s?.id)&&(!order.checkout||order.checkout===s.id)&&
  order.id===s.client_reference_id&&s.livemode===(order.service==='live')&&
  s.amount_total===price&&s.currency===currency&&s.mode==='payment',403,'Session does not match.')
}

async function reconcile(env,order,session){
 verifySession(order,session)
 if(session.status==='expired'){
  await sql(env,"UPDATE creator_orders SET state='expired',expires=0 WHERE id=? AND checkout=? AND state='pending'",order.id,session.id).run()
  return byId(env,order.id)
 }
 if(session.payment_status!=='paid'||session.status!=='complete')return order
 const intent=session.payment_intent?.id||session.payment_intent
 check(env.DEARLY_MODE!=='public'||/^pi_[a-zA-Z0-9_]+$/.test(intent),403,'Missing payment reference.')
 const hash=intent?await digest(intent):null
 // Only the first verified completion can set a token and start the 30 days.
 // A refund tombstone wins regardless of delivery order.
 // The local checkout may have timed out while Stripe was retrying its webhook.
 // A pending row still has its snapshot. A deleted or expired row must stay closed.
 await sql(env,`UPDATE creator_orders SET state='paid',token=?,expires=?,intent_digest=?,purge_after=0
   WHERE id=? AND checkout=? AND state='pending'
   AND NOT EXISTS(SELECT 1 FROM creator_refunds WHERE service=? AND intent_digest=?)`,
  crypto.randomUUID(),Date.now()+30*day,hash,order.id,session.id,order.service,hash).run()
 const updated=await byId(env,order.id)
 if(updated?.state==='pending'&&hash){
  await sql(env,`UPDATE creator_orders SET state='refunded',expires=0 WHERE id=? AND checkout=? AND state='pending'
   AND EXISTS(SELECT 1 FROM creator_refunds WHERE service=? AND intent_digest=?)`,order.id,session.id,order.service,hash).run()
  return byId(env,order.id)
 }
 return updated
}

function checkoutLink(session){
 let link
 try{link=new URL(session.url)}catch{}
 check(link?.origin==='https://checkout.stripe.com'&&!link.username&&!link.password,502,'No Checkout URL.')
 return link.href
}

export async function checkout(env,owner,{id,card,expected},origin,verifiedEmail){
 const mode=service(env)
 check(owner&&isId(id)&&expected===mode&&mode!=='disabled',409,'Checkout settings changed. Refresh first.')
 if(env.DEARLY_MODE==='public')check(origin===env.APP_ORIGIN,403,'Wrong checkout origin.')
 const data=JSON.stringify(card),hash=await digest(data),now=Date.now()
 await sql(env,`INSERT OR IGNORE INTO creator_orders(id,owner,digest,state,expires,service,created,title)
   VALUES(?,?,?,'pending',?,?,?,?)`,id,owner,hash,now+2*day,mode,now,card.title).run()
 let order=await byId(env,id)
 check(order?.owner===owner&&order.digest===hash&&order.service===mode&&order.expires>now,409,'This checkout no longer matches the card.')
 if(order.state!=='pending')return json({id})
 if(!order.checkout)await env.BUCKET.put('cards/'+id,data)
 if(mode==='demo'){
  await sql(env,"UPDATE creator_orders SET state='demo',token=?,expires=? WHERE id=? AND state='pending'",crypto.randomUUID(),Date.now()+30*day,id).run()
  return json({id})
 }
 const session=await stripe(env,order,origin,verifiedEmail)
 verifySession(order,session)
 if(!order.checkout){
  await sql(env,"UPDATE creator_orders SET checkout=? WHERE id=? AND state='pending' AND checkout IS NULL",session.id,id).run()
  order=await byId(env,id)
  check(order?.checkout===session.id,409,'Checkout changed. Please refresh.')
 }
 if(session.status!=='open'){
  const updated=await reconcile(env,order,session)
  check(updated&&updated.expires>Date.now(),410,'Checkout expired. Please start checkout again.')
  return json({id})
 }
 return json({url:checkoutLink(session)})
}

async function verifiedEvent(request,secret){
 check(Number(request.headers.get('content-length')||0)<=350000,413)
 const body=await request.text()
 check(body.length<=350000,413)
 const parts=(request.headers.get('Stripe-Signature')||'').split(',').map(p=>p.trim())
 const stamp=parts.find(p=>p.startsWith('t='))?.slice(2)
 check(/^\d+$/.test(stamp)&&Math.abs(Date.now()/1000-Number(stamp))<=300,403,'Invalid signature.')
 const key=await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 for(const part of parts){
  if(!/^v1=[a-f0-9]{64}$/.test(part))continue
  const sig=Uint8Array.from(part.slice(3).match(/../g),v=>parseInt(v,16))
  if(await crypto.subtle.verify('HMAC',key,sig,encode(stamp+'.'+body))){
   try{return JSON.parse(body)}catch{check(false)}
  }
 }
 check(false,403,'Invalid signature.')
}

export async function webhook(request,env){
 const mode=service(env)
 check(env.STRIPE_WEBHOOK_SECRET&&['test','live'].includes(mode),404,'Unavailable')
 const event=await verifiedEvent(request,env.STRIPE_WEBHOOK_SECRET)
 const obj=event.data?.object
 if(env.DEARLY_MODE==='public')check(event.livemode===(mode==='live'),403,'Wrong event mode.')
 if(event.type==='charge.refunded'&&obj?.refunded===true&&obj.payment_intent){
  check(obj.livemode===(mode==='live'),403,'Wrong payment mode.')
  const hash=await digest(obj.payment_intent.id||obj.payment_intent)
  await sql(env,'INSERT OR IGNORE INTO creator_refunds(service,intent_digest,received) VALUES(?,?,?)',mode,hash,Date.now()).run()
  await sql(env,`UPDATE creator_orders SET state='refunded',token=NULL,expires=0
   WHERE service=? AND intent_digest=? AND state='paid'`,mode,hash).run()
 }
 if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event.type)&&isId(obj?.client_reference_id)){
  const order=await byId(env,obj.client_reference_id)
  if(order?.state==='pending'&&order.service===mode&&order.checkout===obj.id)await reconcile(env,order,obj)
 }
 return json({received:true})
}

async function ownedOrder(env,owner,id){
 check(owner&&isId(id))
 const order=await byId(env,id)
 check(order?.owner===owner&&order.expires>Date.now(),404,'This order is unavailable.')
 return order
}
export async function getOrder(env,owner,id){
 let order=await ownedOrder(env,owner,id)
 let url
 if(order.state==='pending'&&order.checkout&&order.service===service(env)){
  const session=await stripe(env,order)
  order=await reconcile(env,order,session)
  check(order&&order.expires>Date.now(),410,'This checkout is no longer available.')
  if(session.status==='open'&&session.url)url=checkoutLink(session)
 }
 return json({state:order.state,token:order.token,expires:order.expires,service:order.service,url})
}

// Revoke before erasing. A short lease prevents overlapping cleanups from
// racing the same R2 object, and expires if a worker stops mid-request.
const lease=5*60000
async function erase(env,id,until){
 try{
  await env.BUCKET.delete('cards/'+id)
  await sql(env,"DELETE FROM creator_orders WHERE id=? AND state='deleted' AND purge_after=?",id,until).run()
 }catch(error){
  await sql(env,"UPDATE creator_orders SET purge_after=0 WHERE id=? AND state='deleted' AND purge_after=?",id,until).run()
  throw error
 }
}
export async function removeOrder(env,owner,id){
 const order=await ownedOrder(env,owner,id)
 check(order.state!=='pending',409,'Cannot delete a pending checkout.')
 const now=Date.now(),until=now+lease
 const claimed=await sql(env,`UPDATE creator_orders SET state='deleted',token=NULL,expires=0,title='',purge_after=?
  WHERE id=? AND owner=? AND expires>? AND state IN ('paid','demo') RETURNING id`,until,id,owner,now).first()
 if(claimed)try{await erase(env,id,until)}catch{return json({deleted:true,cleanupPending:true})}
 return json({deleted:true})
}

async function purge(env,row,now,until){
 // Live webhooks can arrive three days after payment. A failed checkout request
 // can also be retried for 23h, then the resulting Stripe session lasts 24h.
 // Keep unresolved snapshots off the site while confirming their final status.
 if(row.state==='pending'&&row.checkout){
  let session
  if(row.service===service(env)){
   try{session=await stripe(env,row)}catch{}
  }
  if(session){
   // A storage failure while recording a known payment must never fall
   // through to deletion, even after the Stripe retry window.
   const updated=await reconcile(env,row,session)
   if(!updated||updated.state==='paid')return
   if(updated.state==='pending'&&row.created+5*day>now)return
  }else if(row.created+5*day>now){
   return
  }
 }
 // Recheck the lease and expiry after the network round trip. A concurrent
 // payment confirmation clears the lease and must keep the original snapshot.
 const claimed=await sql(env,`UPDATE creator_orders SET token=NULL,title='',state='deleted'
  WHERE id=? AND expires<=? AND purge_after=? RETURNING id`,row.id,now,until).first()
 if(claimed)await erase(env,row.id,until)
}

export async function cleanup(env){
 const now=Date.now(),until=now+lease
 if(env.BUCKET){
  const {results}=await sql(env,`UPDATE creator_orders SET purge_after=?
   WHERE id IN (SELECT id FROM creator_orders WHERE expires<=? AND purge_after<=?
     ORDER BY purge_after,expires LIMIT 12)
   RETURNING id,state,service,checkout,created`,until,now,now).all()
  await Promise.allSettled(results.map(row=>purge(env,row,now,until)))
 }
 await sql(env,'DELETE FROM creator_refunds WHERE received<?',now-30*day).run()
 await sql(env,'DELETE FROM creator_budget WHERE touched<?',now-30*day).run()
}
