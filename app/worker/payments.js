import {providerFetch} from './provider-fetch.js'
import {supportEmail} from './contact.js'

// The first-card offer never changes the price of a Stripe session.
export const day=86400000,price=199,currency='chf'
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

// Only billing handlers receive this view. The invitation, AI allowances
// and free guest sharing still use the original walkthrough environment.
export function sandboxBilling(env){
 if(env.DEARLY_MODE!=='walkthrough'||env.STRIPE_MODE!=='test'||!env.STRIPE_TESTER_EMAIL?.trim())return
 const billing={...env,DEARLY_MODE:'public',ENABLE_SALES:'no',FIRST_CARD_FREE:'no',privateSandbox:true}
 if(service(billing)==='test')return billing
}

// Keep credentials paired during deployment. A partial live configuration
// must never borrow a sandbox secret or fall back to an older key.
export function activeBilling(env){
 if(env.DEARLY_MODE!=='public'||env.STRIPE_MODE!=='live')return env
 if(env.STRIPE_LIVE_SECRET_KEY===undefined&&env.STRIPE_LIVE_WEBHOOK_SECRET===undefined)return env
 const signing=env.STRIPE_LIVE_WEBHOOK_SECRET
 return {...env,STRIPE_SECRET_KEY:env.STRIPE_LIVE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET:signing!==env.STRIPE_WEBHOOK_SECRET?signing:undefined}
}

export function notificationSources(env){
 const sources=[]
 const preview=env.DEARLY_MODE==='walkthrough'
 const billing=preview?sandboxBilling(env):env
 const mode=billing&&service(billing)
 if(['test','live'].includes(mode)&&billing.STRIPE_WEBHOOK_SECRET)
  sources.push({mode,secret:billing.STRIPE_WEBHOOK_SECRET})
 // Verification is inbound only. It can start before provisioning the
 // live Checkout API key and continues during a key rotation.
 const secret=env.STRIPE_LIVE_WEBHOOK_SECRET
 if(preview&&env.DB&&env.BUCKET&&/^whsec_[A-Za-z0-9_-]+$/.test(secret)&&secret!==env.STRIPE_WEBHOOK_SECRET){
  sources.push({mode:'live',secret})
 }
 return sources
}

const stripeHeaders=env=>({Authorization:'Bearer '+env.STRIPE_SECRET_KEY,'Stripe-Version':'2026-12-16.endive'})
async function stripe(env,order,origin,verifiedEmail){
 const headers=stripeHeaders(env)
 let body
 if(!order.checkout){
  // Never create a second session after Stripe's idempotency window.
  check(order.created>Date.now()-23*3600000,410,'Checkout expired. Please start checkout again.')
  // Keep the original operational prefix so a retry uses the same key across rebrands.
  headers['Idempotency-Key']='dearly-'+await digest(JSON.stringify([order.owner,order.id,order.digest,order.created]))
  headers['Content-Type']='application/x-www-form-urlencoded'
  const de=order.checkout_language==='de'
  const home=origin+(env.privateSandbox?'/?stripe=test':'/')
  body=new URLSearchParams({
   mode:'payment',locale:de?'de':'en',client_reference_id:order.id,'allowed_payment_method_types[0]':'card',
   'adaptive_pricing[enabled]':'false',
   'line_items[0][price_data][currency]':currency,'line_items[0][price_data][unit_amount]':String(order.amount),
   'line_items[0][price_data][product_data][name]':de?'Dear Memori · Eine digitale Karte':'Dear Memori · One digital card','line_items[0][quantity]':'1',
   success_url:home+(order.creation_draft?'#purchase/':'#order/')+order.id,
   cancel_url:home+(order.creation_draft?'#cancel/'+order.id:'#create/preview')
  })
  if(env.DEARLY_MODE==='public'){
   const inbox=supportEmail(env)
   const support=inbox?(de?' Hilfe unter ':' Help at ')+inbox+'.':''
   const url=body.get('success_url')
   const message=order.creation_draft?
    (de?'Kehre nach der Zahlung zu [deiner Karte]('+url+') zurück, um sie zu gestalten. Drei Änderungen sind inklusive.':
     'After payment, return to [your card]('+url+') to create it. Three edits are included.'):
    env.privateSandbox?
    (de?'Testzahlung ohne Abbuchung. Nur dein angemeldetes Testkonto kann [die Bestellung]('+url+') öffnen und die Karte herunterladen.':
     'No real charge. Return to [your test order]('+url+') to download the card. Only your signed-in test account can open its link.'):
    (de?'Nach der Zahlung kannst du unter [deiner Bestellung]('+url+') die Karte herunterladen und den 30 Tage gültigen Link teilen.':
     'After payment, return to [your order]('+url+') to download the card and share its 30-day link.')
   body.set('custom_text[submit][message]',message+support)
   body.set('payment_intent_data[description]',(de?'Dear Memori · Digitale Karte mit Download und Link für 30 Tage. ':'Dear Memori digital card with download and 30-day link. ')+url+support)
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
  Number.isSafeInteger(order.amount)&&order.amount>0&&s.amount_total===order.amount&&s.currency===currency&&s.mode==='payment',403,'Session does not match.')
}

// Only ModelCheck calls this. Keep the session and fixture inside a single
// non-retrying step. Only the signed webhook can mark the fixture expired.
export async function checkLiveWebhook(env){
 const report={configured:false,created:false,expired:false,received:false,cleaned:false}
 if(env.DEARLY_MODE!=='walkthrough'||env.STRIPE_MODE!=='test'||env.ENABLE_SALES==='yes'||
  !/^rk_live_[a-zA-Z0-9_-]+$/.test(env.STRIPE_LIVE_SECRET_KEY)||price!==199||currency!=='chf')return report
 const live=activeBilling({...env,DEARLY_MODE:'public',STRIPE_MODE:'live'})
 if(service(live)!=='live'||!notificationSources(env).some(source=>source.mode==='live'))return report
 report.configured=true
 const id=crypto.randomUUID(),owner='diagnostic:stripe-expiry',created=Date.now()
 const order={id,owner,created,digest:id,amount:price,service:'live'}
 let inserted=false
 try{
  const session=await stripe({...live,SUPPORT_EMAIL:undefined},order,live.APP_ORIGIN)
  if(!/^cs_live_[a-zA-Z0-9_]+$/.test(session?.id)||session.client_reference_id!==id||
   session.livemode!==true||session.status!=='open'||session.payment_status!=='unpaid')return report
  order.checkout=session.id
  try{
   verifySession(order,session)
   report.created=true
   // Keep scheduled cleanup out of the brief observation window.
   const until=created+300000
   await sql(env,`INSERT INTO creator_orders(id,owner,digest,checkout,state,expires,service,created,amount,purge_after)
    VALUES(?,?,?,?,'pending',?,'live',?,?,?)`,id,owner,id,session.id,until,created,price,until).run()
   inserted=true
  }finally{
   // Attempt expiration even if the D1 write failed. Never open the URL.
   const headers={...stripeHeaders(live),'Content-Type':'application/x-www-form-urlencoded'}
   const response=await providerFetch('https://api.stripe.com/v1/checkout/sessions/'+session.id+'/expire',
    {method:'POST',headers,signal:AbortSignal.timeout(12000)})
   if(response.ok){
    const closed=await response.json()
    verifySession(order,closed)
    report.expired=closed.status==='expired'&&closed.payment_status==='unpaid'
   }
  }
  if(report.expired)for(let i=0;i<=25;i++){
   if(i)await new Promise(resolve=>setTimeout(resolve,1000))
   const row=await byId(env,id)
   if(row?.state==='pending')continue
   report.received=row?.state==='expired'&&row.owner===owner&&row.checkout===session.id
   break
  }
 }catch{}finally{
  if(inserted)try{
   report.cleaned=!!await sql(env,`DELETE FROM creator_orders WHERE id=? AND owner=? AND checkout=?
    AND service='live' AND state IN ('pending','expired') RETURNING id`,id,owner,order.checkout).first()
  }catch{}
 }
 return report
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
 // Prepayment grants one generation. Only an approved snapshot starts the
 // 30-day share window. Legacy orders already have their approved snapshot.
 // A refund tombstone wins regardless of delivery order.
 // The local checkout may have timed out while Stripe was retrying its webhook.
 // A pending row still has its snapshot. A deleted or expired row must stay closed.
 await sql(env,`UPDATE creator_orders SET state=?,token=?,expires=?,intent_digest=?,purge_after=0
   WHERE id=? AND checkout=? AND state='pending'
   AND NOT EXISTS(SELECT 1 FROM creator_refunds WHERE service=? AND intent_digest=?)`,
  order.creation_draft?'funded':'paid',order.creation_draft?null:crypto.randomUUID(),
  order.creation_draft?unusedPaymentExpiry:Date.now()+30*day,hash,order.id,session.id,order.service,hash).run()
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

export function offerEnabled(env,mode){
 return env.DEARLY_MODE==='public'&&env.FIRST_CARD_FREE!=='no'&&['test','live'].includes(mode)
}
// Only the server-verified session supplies this address. Keep Google and
// email accounts distinct for authorization, even when they share an inbox.
async function offerKey(owner,verifiedEmail,mode){
 if(!/^(google|email):.+/.test(owner)||typeof verifiedEmail!=='string')return null
 let address=verifiedEmail.trim().toLowerCase()
 if(!/^[^\s@]+@[^\s@]+$/.test(address))return null
 const [local,domain]=address.split('@')
 if(domain==='gmail.com'||domain==='googlemail.com')address=local.split('+')[0].replaceAll('.','')+'@gmail.com'
 return 'mailbox:'+await digest('dearmemori:first-card:'+mode+':'+address)
}
export async function firstCardAvailable(env,owner,mode,verifiedEmail){
 if(!offerEnabled(env,mode))return false
 if(!owner)return true // The signed-out storefront can advertise the offer.
 const key=await offerKey(owner,verifiedEmail,mode)
 if(!key)return false
 const {results}=await sql(env,'SELECT owner FROM creator_first_cards WHERE service=? AND owner IN (?,?)',mode,owner,key).all()
 // Legacy Google receipts have no mailbox. Backfill when their original
 // account returns, without keeping login details after its session expires.
 if(results.length&&!results.some(row=>row.owner===key))
  await sql(env,'INSERT OR IGNORE INTO creator_first_cards(service,owner) VALUES(?,?)',mode,key).run()
 if(results.length)return false
 return !await sql(env,"SELECT 1 FROM creator_orders WHERE service=? AND state='free_ready' AND (owner=? OR offer_key=?) AND expires>? LIMIT 1",
  mode,owner,key,Date.now()).first()
}

// A successful prepayment is tied to one draft. Do not silently forfeit it
// because a writer failed, a tab closed, or the daily budget was exhausted.
// After generation the sender has 30 days from the last successful edit to
// approve delivery. The recipient then has their own 30-day link.
const unusedPaymentExpiry=253402300799999
const freeHold=20*60000
const availableOrder="state IN ('pending','funded','free_ready','paid','free')"
const unavailable='This card is unavailable. Check your profile before trying again.'
const staleQuote='The price changed. Review the current price before checkout.'
const creator=(env,owner)=>env.DEARLY_MODE==='public'&&!env.privateSandbox&&
 ['live','test'].includes(env.STRIPE_MODE)&&/^(google|email):.+/.test(owner)
const quote=order=>({id:order.id,draft:order.creation_draft,state:order.state,createdCard:order.created_card!=null,
 created:order.created,expires:order.expires})
async function creationOrder(env,owner,id){
 check(creator(env,owner)&&isId(id),404,unavailable)
 const order=await byId(env,id)
 check(order?.owner===owner&&order.service===env.STRIPE_MODE&&order.creation_draft,404,unavailable)
 return order
}
async function checkoutStatus(env,order,verifiedEmail){
 let url
 if(order.state==='pending'){
  check(order.service===service(env),503,'Checkout is temporarily unavailable.')
  // Only beginCreation may create a session. A read or webhook never does.
  check(order.checkout||verifiedEmail,409,'Return to the original draft to resume checkout.')
  const session=await stripe(env,order,env.APP_ORIGIN,verifiedEmail)
  verifySession(order,session)
  if(!order.checkout){
   await sql(env,"UPDATE creator_orders SET checkout=? WHERE id=? AND checkout IS NULL AND state='pending'",
    session.id,order.id).run()
   order=await byId(env,order.id)
   check(order?.checkout===session.id,409,unavailable)
  }
  if(session.status==='open'){
   if(order.amount===price&&order.state==='pending')url=checkoutLink(session)
  }else order=await reconcile(env,order,session)
 }
 check(order&&order.expires>Date.now()&&['pending','funded','free_ready','paid','free'].includes(order.state),410,unavailable)
 return json({...quote(order),url})
}
export async function beginCreation(env,owner,{id,draft,firstFree,expected,expectedAmount,language,acceptTerms},origin,verifiedEmail){
 const mode=service(env)
 check(creator(env,owner)&&origin===env.APP_ORIGIN,403,'Wrong checkout origin.')
 check(expected===mode&&mode===env.STRIPE_MODE,409,staleQuote)
 check(isId(id)&&isId(draft)&&typeof firstFree==='boolean')
 check(acceptTerms===true,422,'Review the terms before checkout.')
 check(expectedAmount===(firstFree?0:price),409,staleQuote)
 const key=await offerKey(owner,verifiedEmail,mode)
 check(key,403,'Sign in with a verified account.')
 const now=Date.now()
 const existing=()=>sql(env,`SELECT * FROM creator_orders WHERE service=? AND owner=? AND creation_draft=?
  AND ${availableOrder}`,mode,owner,draft).first()
 const resume=order=>{
  check(!firstFree||order.amount===0,409,staleQuote)
  return checkoutStatus(env,order,verifiedEmail)
 }
 // No payment URL is ever released until the associated session is recorded.
 // Drop an unconfirmed stub only after the Stripe creation retry window.
 await sql(env,`DELETE FROM creator_orders WHERE owner=? AND service=? AND creation_draft=?
  AND ((state='free_ready' AND created_card IS NULL AND expires<=?) OR
   (state='pending' AND checkout IS NULL AND created<=?))`,owner,mode,draft,now,now-23*3600000).run()
 const prior=await existing()
 if(prior)return resume(prior)
 const eligible=await firstCardAvailable(env,owner,mode,verifiedEmail)
 if(eligible!==firstFree){
  // Another tab may just have claimed the same free draft.
  const winner=await existing()
  check(winner,409,staleQuote)
  return resume(winner)
 }
 // Recheck the permanent receipt AND the in-progress mailbox hold inside
 // this single insert, before any provider call. Different providers sharing
 // one verified inbox may never use each other's orders.
 await sql(env,`INSERT OR IGNORE INTO creator_orders
  (id,owner,digest,state,expires,service,created,amount,checkout_language,offer_key,creation_draft)
  SELECT ?,?,?,?,?,?,?,?,?,?,?
  WHERE NOT EXISTS (SELECT 1 FROM creator_budget WHERE owner=? AND draft=? AND kind='composed' AND calls>0)
  AND (?=0 OR (
   NOT EXISTS (SELECT 1 FROM creator_first_cards WHERE service=? AND owner IN (?,?))
   AND NOT EXISTS (SELECT 1 FROM creator_orders WHERE service=? AND state='free_ready' AND (owner=? OR offer_key=?) AND expires>?)
  ))`,id,owner,id,firstFree?'free_ready':'pending',now+(firstFree?freeHold:2*day),mode,now,
  firstFree?0:price,language==='de'?'de':'en',key,draft,owner,draft,Number(firstFree),mode,owner,key,mode,owner,key,now).run()
 const order=await existing()
 check(order,409,staleQuote)
 return resume(order)
}
export async function creationStatus(env,owner,id){
 return checkoutStatus(env,await creationOrder(env,owner,id))
}
export async function listCreations(env,owner){
 if(!creator(env,owner))return []
 const {results}=await sql(env,`SELECT id,creation_draft,state,created_card,created,expires FROM creator_orders
  WHERE owner=? AND service=? AND creation_draft IS NOT NULL AND expires>?
  AND (state IN ('funded','free_ready') OR (state='pending' AND checkout IS NOT NULL))
  ORDER BY created DESC LIMIT 100`,owner,env.STRIPE_MODE,Date.now()).all()
 return results.map(quote)
}
export async function requiresCreation(env,owner,draft){
 if(!creator(env,owner))return false
 return !!await sql(env,`SELECT 1 FROM creator_budget WHERE owner=? AND draft=? AND kind='grant' AND calls>0
  UNION ALL SELECT 1 FROM creator_orders WHERE owner=? AND service=? AND creation_draft=? LIMIT 1`,
  owner,draft,owner,env.STRIPE_MODE,draft).first()
}
export async function authorizeCreation(env,owner,draft,id,edit=false){
 check(creator(env,owner)&&isId(draft)&&isId(id),402,'Approve this card before generation.')
 const order=await creationOrder(env,owner,id)
 check(order.creation_draft===draft&&order.expires>Date.now()&&['free_ready','funded'].includes(order.state),402,unavailable)
 check((order.created_card!=null)===edit,409,unavailable)
 if(!edit&&order.state==='free_ready'){
  const now=Date.now()
  check(await sql(env,`UPDATE creator_orders SET expires=? WHERE id=? AND owner=? AND service=? AND creation_draft=?
   AND state='free_ready' AND expires>? AND created_card IS NULL RETURNING id`,
   now+freeHold,id,owner,env.STRIPE_MODE,draft,now).first(),409,unavailable)
 }
}
export async function releaseFreeCreation(env,owner,draft,id){
 if(!creator(env,owner)||!isId(draft)||!isId(id))return
 await sql(env,`DELETE FROM creator_orders WHERE id=? AND owner=? AND service=? AND creation_draft=?
  AND state='free_ready' AND created_card IS NULL`,id,owner,env.STRIPE_MODE,draft).run()
}
export async function markCreated(env,owner,draft,id,edit=false){
 const now=Date.now()
 check(creator(env,owner)&&isId(draft)&&isId(id),403,unavailable)
 // The trigger commits the first-card receipt and the composed marker in
 // the same transaction. A refund or a competing finish wins atomically.
 check(await sql(env,`UPDATE creator_orders SET created_card=?,expires=? WHERE id=? AND owner=? AND service=?
  AND creation_draft=? AND expires>? AND state IN ('funded','free_ready') AND (created_card IS NOT NULL)=? RETURNING id`,
  now,now+30*day,id,owner,env.STRIPE_MODE,draft,now,Number(edit)).first(),409,unavailable)
}
export async function finishCreation(env,owner,{id,draft,card,preview,acceptTerms}){
 check(acceptTerms===true,422,'Review your card before delivery.')
 check(isId(draft)&&card&&typeof card.title==='string'&&(!preview||preview.draft===draft&&isId(preview.job)))
 const order=await creationOrder(env,owner,id)
 check(order.creation_draft===draft&&order.created_card!=null&&order.expires>Date.now(),409,unavailable)
 const data=JSON.stringify(card),hash=await digest(data)
 const complete=row=>row?.owner===owner&&row.service===env.STRIPE_MODE&&row.creation_draft===draft&&
  row.digest===hash&&row.expires>Date.now()&&['free','paid'].includes(row.state)
 if(complete(order))return json({id})
 // A short lease serializes uploads and keeps cleanup from racing a refund.
 // An interrupted uploader cannot approve a different version on recovery.
 const now=Date.now(),until=now+lease
 const claimed=await sql(env,`UPDATE creator_orders SET purge_after=?
   WHERE id=? AND owner=? AND service=? AND creation_draft=? AND created_card IS NOT NULL
    AND purge_after<=? AND state IN ('funded','free_ready') AND expires>? RETURNING id`,
   until,id,owner,env.STRIPE_MODE,draft,now,now).first()
 if(claimed){
  try{
   await env.BUCKET.put('cards/'+id,data)
   const ready=Date.now()
   await sql(env,`UPDATE creator_orders SET state=CASE state WHEN 'funded' THEN 'paid' ELSE 'free' END,
     token=?,expires=?,digest=?,title=?,purge_after=0,preview_id=(
      SELECT id FROM creator_previews WHERE owner=? AND service=? AND draft=? AND state='ready' ORDER BY id DESC LIMIT 1)
     WHERE id=? AND owner=? AND service=? AND creation_draft=? AND purge_after=?
      AND state IN ('funded','free_ready') AND expires>?`,
     crypto.randomUUID(),ready+30*day,hash,card.title,owner,env.STRIPE_MODE,draft,
     id,owner,env.STRIPE_MODE,draft,until,ready).run()
  }catch(error){
   await sql(env,'UPDATE creator_orders SET purge_after=0 WHERE id=? AND purge_after=?',id,until).run()
   throw error
  }
 }
 check(complete(await byId(env,id)),409,unavailable)
 return json({id})
}

async function deliverFree(env,order,key){
 // The migration records the receipt in the same statement as delivery.
 // A failed R2 write never reaches this point and a lost response can retry.
 const now=Date.now()
 const claimed=await sql(env,`UPDATE creator_orders SET state='free',token=?,expires=?,offer_key=?
  WHERE id=? AND owner=? AND service=? AND digest=? AND state='free_pending' AND expires>?
  AND NOT EXISTS(SELECT 1 FROM creator_first_cards WHERE service=? AND owner IN (?,?))
  AND NOT EXISTS(SELECT 1 FROM creator_orders WHERE service=? AND state='free_ready'
    AND (owner=? OR offer_key=?) AND expires>?) RETURNING id`,
  crypto.randomUUID(),now+30*day,key,order.id,order.owner,order.service,order.digest,now,order.service,order.owner,key,
  order.service,order.owner,key,now).first()
 if(!claimed){
  // Two distinct drafts may have uploaded at the same time. Retire only
  // the losing draft. A duplicate request for the winner keeps its token.
  await sql(env,`UPDATE creator_orders SET state='expired',expires=0
   WHERE id=? AND owner=? AND service=? AND digest=? AND state='free_pending'`,
   order.id,order.owner,order.service,order.digest).run()
  const saved=await byId(env,order.id)
  check(saved?.state==='free'&&saved.owner===order.owner&&saved.digest===order.digest&&saved.service===order.service&&saved.expires>now,
   409,'Your free card is no longer available. Refresh to see your cards.')
 }
 return json({id:order.id})
}

export async function checkout(env,owner,{id,card,expected,expectedAmount,language,firstFree=false,preview},origin,verifiedEmail){
 const mode=service(env)
 check(owner&&isId(id)&&expected===mode&&mode!=='disabled',409,'Checkout settings changed. Refresh first.')
 if(env.DEARLY_MODE==='public')check(origin===env.APP_ORIGIN,403,'Wrong checkout origin.')
 check(typeof firstFree==='boolean')
 const key=env.DEARLY_MODE==='public'?await offerKey(owner,verifiedEmail,mode):null
 if(firstFree)check(offerEnabled(env,mode)&&key,409,'The free card offer is unavailable. Please refresh.')
 const amount=firstFree||mode==='demo'?0:price
 // The client confirms the displayed quote. Only the server sets the price.
 if(env.DEARLY_MODE==='public'&&!firstFree)check(expectedAmount===amount,409,'The price changed. Review the current price before checkout.')
 const data=JSON.stringify(card),hash=await digest(data),now=Date.now()
 // The preview reference cannot authorize checkout or change the price.
 // Only delivery of this exact order retires the matching private version.
 await sql(env,`INSERT OR IGNORE INTO creator_orders(id,owner,digest,state,expires,service,created,title,amount,checkout_language,offer_key,preview_id)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,(SELECT id FROM creator_previews WHERE owner=? AND service=? AND draft=? AND job=?
    AND state='ready' AND expires>?) WHERE ?=0 OR (
      NOT EXISTS(SELECT 1 FROM creator_first_cards WHERE service=? AND owner IN (?,?))
      AND NOT EXISTS(SELECT 1 FROM creator_orders WHERE service=? AND state='free_ready'
       AND (owner=? OR offer_key=?) AND expires>?))`,
   id,owner,hash,firstFree?'free_pending':'pending',now+2*day,mode,now,card.title,amount,language==='de'?'de':'en',key,
   owner,mode,preview?.draft??null,preview?.job??null,now,Number(firstFree),mode,owner,key,mode,owner,key,now).run()
 let order=await byId(env,id)
 check(order?.owner===owner&&!order.creation_draft&&order.digest===hash&&order.service===mode&&order.expires>now,409,'This checkout no longer matches the card.')
 check(firstFree===['free_pending','free'].includes(order.state),409,'Checkout changed. Please refresh.')
 if(order.state==='free_pending'){
  await env.BUCKET.put('cards/'+id,data)
  return deliverFree(env,order,key)
 }
 if(order.state!=='pending')return json({id})
 check(order.amount===amount,409,'The price changed. Review the current price before checkout.')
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

async function verifiedEvent(request,sources){
 check(Number(request.headers.get('content-length')||0)<=350000,413)
 const body=await request.text()
 check(body.length<=350000,413)
 const parts=(request.headers.get('Stripe-Signature')||'').split(',').map(p=>p.trim())
 const stamp=parts.find(p=>p.startsWith('t='))?.slice(2)
 check(/^\d+$/.test(stamp)&&Math.abs(Date.now()/1000-Number(stamp))<=300,403,'Invalid signature.')
 const signed=encode(stamp+'.'+body)
 const signatures=parts.filter(p=>/^v1=[a-f0-9]{64}$/.test(p))
 check(signatures.length>0&&signatures.length<=8,403,'Invalid signature.')
 // The signing secret determines the mode before we parse any event data.
 for(const {mode,secret} of sources){
  const key=await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  for(const part of signatures){
   const sig=Uint8Array.from(part.slice(3).match(/../g),v=>parseInt(v,16))
   if(await crypto.subtle.verify('HMAC',key,sig,signed)){
    try{return {event:JSON.parse(body),mode}}catch{check(false)}
   }
  }
 }
 check(false,403,'Invalid signature.')
}

export async function webhook(request,env){
 const sources=notificationSources(env)
 check(sources.length,404,'Unavailable')
 const {event,mode}=await verifiedEvent(request,sources)
 check(event&&typeof event==='object')
 const obj=event.data?.object
 if(['public','walkthrough'].includes(env.DEARLY_MODE))check(event.livemode===(mode==='live'),403,'Wrong event mode.')
 if(event.type==='charge.refunded'&&obj?.refunded===true&&obj.payment_intent){
  check(obj.livemode===(mode==='live'),403,'Wrong payment mode.')
  const hash=await digest(obj.payment_intent.id||obj.payment_intent)
  await sql(env,'INSERT OR IGNORE INTO creator_refunds(service,intent_digest,received) VALUES(?,?,?)',mode,hash,Date.now()).run()
  await sql(env,`UPDATE creator_orders SET state='refunded',token=NULL,expires=0
   WHERE service=? AND intent_digest=? AND state IN ('paid','funded')`,mode,hash).run()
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
 check(order?.owner===owner&&order.expires>Date.now()&&order.state!=='free_pending'&&
  (!order.creation_draft||['paid','free'].includes(order.state)),404,'This order is unavailable.')
 return order
}
export async function getOrder(env,owner,id,allowResume=true){
 let order=await ownedOrder(env,owner,id)
 let url
 if(order.state==='pending'&&order.checkout&&order.service===service(env)){
  const session=await stripe(env,order)
  order=await reconcile(env,order,session)
  check(order&&order.expires>Date.now(),410,'This checkout is no longer available.')
  if(allowResume&&session.status==='open'&&session.url&&order.amount===price)url=checkoutLink(session)
 }
 return json({state:order.state,amount:order.amount,token:order.token,expires:order.expires,service:order.service,url})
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
  WHERE id=? AND owner=? AND expires>? AND state IN ('paid','free','demo') RETURNING id`,until,id,owner,now).first()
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
   if(!updated||['paid','funded'].includes(updated.state))return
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
   RETURNING id,state,service,checkout,created,amount,creation_draft`,until,now,now).all()
  await Promise.allSettled(results.map(row=>purge(env,row,now,until)))
 }
 await sql(env,'DELETE FROM creator_refunds WHERE received<?',now-30*day).run()
 await sql(env,'DELETE FROM creator_budget WHERE touched<?',now-30*day).run()
}
