import {storefront} from './storefront.js'

// The first limit is per account or preview guest, the second is for the entire site.
// Card slots count completed drafts. The other counters include failed calls
// and provider retries because they can still be billable.
const budgets={
 cards:[8,8],composition:[12,40],conversation:[30,150],realtime:[2,8],transcription:[8,32]
}
// The invite-only trial allows more drafts and voice connection attempts.
const trialBudgets={...budgets,cards:[5,20],realtime:[10,20]}
const dailyLimits=env=>env.DEARLY_MODE==='walkthrough'?trialBudgets:budgets
const messages={
 cards:'You’ve used today’s new cards. You can still edit an existing card.',
 composition:'You’ve reached today’s writing limit. Your draft is saved.',
 conversation:'You’ve reached today’s chat limit. You can finish with the answers you have.',
 realtime:'You’ve used today’s voice interviews. You can still write your answers.',
 transcription:'You’ve used today’s voice notes. Please type the change instead.'
}
const today=()=>new Date().toISOString().slice(0,10)
const reset=date=>Date.parse(date+'T00:00:00Z')+86400000
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const total='public-total'

export async function reserve(env,owner,draft,kind,limit,message='You’ve reached the limit for this card.',resetAt){
 const record=await sql(env,`INSERT INTO creator_budget (owner,draft,kind,calls,touched) VALUES(?,?,?,1,?)
 ON CONFLICT(owner,draft,kind) DO UPDATE SET calls=calls+1,touched=excluded.touched WHERE calls<? RETURNING calls`,
 owner,draft,kind,Date.now(),limit).first()
 if(!record)throw Object.assign(Error(message),{status:429,resetAt,chatLimit:kind==='conversation'})
 return record.calls
}
export function release(env,owner,draft,kind){
 return sql(env,'UPDATE creator_budget SET calls=calls-1 WHERE owner=? AND draft=? AND kind=? AND calls>0',
  owner,draft,kind).run()
}
async function reserveDaily(env,owner,kind,date){
 const [personal,global]=dailyLimits(env)[kind]
 await reserve(env,owner,date,kind,personal,messages[kind],reset(date))
 try{
  await reserve(env,total,date,kind,global,'The studio has reached its daily limit. Your draft is saved.',reset(date))
 }catch(error){
  await release(env,owner,date,kind)
  throw error
 }
}
export async function chargeAI(env,owner,kind){
 const date=today()
 // Don’t start a paid interview for a card we already know cannot be written.
 // The final reservation is still atomic even if two devices saw a free slot.
 if(storefront(env)&&(kind==='conversation'||kind==='realtime')){
  const [personal,global]=dailyLimits(env).cards
  const row=await sql(env,`SELECT owner FROM creator_budget WHERE draft=? AND kind='cards'
   AND ((owner=? AND calls>=?) OR (owner=? AND calls>=?)) LIMIT 1`,
   date,owner,personal,total,global).first()
  if(row)throw Object.assign(Error(row.owner===total?'The studio has reached its daily limit. Your draft is saved.':messages.cards),{status:429,resetAt:reset(date)})
 }
 await reserve(env,owner,date,'daily',50,'You’ve reached today’s studio limit. Your draft is saved.',reset(date))
 if(storefront(env))await reserveDaily(env,owner,kind,date)
}
// A budget is a spending ceiling, never permission to generate. Don't send
// a customer to Stripe if either the card or writing budget is already full.
// The job still reserves the real slot atomically when it starts.
export async function checkCapacity(env,owner){
 const date=today()
 const {cards,composition}=dailyLimits(env)
 const row=await sql(env,`SELECT owner,kind FROM creator_budget WHERE draft=? AND
  ((owner=? AND ((kind='cards' AND calls>=?) OR (kind='composition' AND calls>=?) OR (kind='daily' AND calls>=50)))
  OR (owner=? AND ((kind='cards' AND calls>=?) OR (kind='composition' AND calls>=?)))) LIMIT 1`,
  date,owner,cards[0],composition[0],total,cards[1],composition[1]).first()
 if(row)throw Object.assign(Error('The studio has reached its daily limit. Your draft is saved.'),{status:429,resetAt:reset(date)})
}
// Record both card counters and a receipt for this draft in the same statement.
// The receipt's timestamp determines the UTC day even if a retry crosses midnight.
export async function reserveCard(env,owner,draft){
 const touched=Date.now(),date=new Date(touched).toISOString().slice(0,10)
 const [personal,global]=dailyLimits(env).cards
 await reserveCaps(env,draft,date,[
  [owner,date,'cards',personal,1],
  [total,date,'cards',global,1],
  [owner,draft,'cardSlot',1,1],
  [owner,draft,'composed',1,0]
 ],touched)
 // A duplicate cleanup must not consume a later reservation, even when both
 // requests start during the same clock tick.
 let refund
 return ()=>refund??=releaseInitial(env,owner,draft,touched)
}

// An interrupted Worker may never reach its finally block. Allow more than
// the full writing budget before expiring that lock. An ordinary failure can
// instead release its own receipt immediately. Neither can undo a finished card.
export function reclaimInterrupted(env,owner,draft){
 return releaseInitial(env,owner,draft)
}
function releaseInitial(env,owner,draft,receipt){
 const interrupted=receipt===undefined
 const eligible=interrupted?'max(f.touched,coalesce(s.touched,0))<?':'s.touched=?'
 // Materialize the targets before decrementing anything, so concurrent retries
 // or a late refund cannot return the same slot twice. Legacy locks have no
 // receipt: release only 'first', never guess which daily counters to refund.
 return sql(env,`WITH eligible AS MATERIALIZED (
   SELECT f.owner,f.draft,date(s.touched / 1000,'unixepoch') AS day
   FROM creator_budget f LEFT JOIN creator_budget s
    ON s.owner=f.owner AND s.draft=f.draft AND s.kind='cardSlot' AND s.calls=1
   WHERE f.owner=? AND f.draft=? AND f.kind='first' AND f.calls=1 AND ${eligible}
    AND NOT EXISTS (SELECT 1 FROM creator_budget c WHERE c.owner=f.owner
     AND c.draft=f.draft AND c.kind='composed' AND c.calls>0)
  ), targets AS MATERIALIZED (
   SELECT owner,draft,'first' FROM eligible
   UNION ALL SELECT owner,draft,'cardSlot' FROM eligible WHERE day IS NOT NULL
   UNION ALL SELECT owner,day,'cards' FROM eligible WHERE day IS NOT NULL
   UNION ALL SELECT ?,day,'cards' FROM eligible WHERE day IS NOT NULL
  )
  UPDATE creator_budget SET calls=calls-1 WHERE calls>0 AND (owner,draft,kind) IN (SELECT * FROM targets)`,
  owner,draft,interrupted?Date.now()-600000:receipt,total).run()
}
// Voice setup waits on this reservation. Check every cap and claim all four
// counters in a single SQLite statement, before creating a billable call.
export async function reserveVoice(env,owner,draft){
 if(!storefront(env)){
  await reserve(env,owner,draft,'realtime',3)
  return chargeAI(env,owner,'realtime')
 }
 const date=today()
 const {cards,realtime}=dailyLimits(env)
 return reserveCaps(env,draft,date,[
  [owner,draft,'realtime',3,1],
  [owner,date,'daily',50,1],
  [owner,date,'realtime',realtime[0],1],
  [total,date,'realtime',realtime[1],1],
  [owner,date,'cards',cards[0],0],
  [total,date,'cards',cards[1],0]
 ],Date.now())
}
async function reserveCaps(env,draft,date,caps,touched){
 const limits='WITH caps(owner,draft,kind,cap,charge) AS (VALUES '+caps.map(()=>'(?,?,?,?,?)').join(',')+'), '+
  'blocked AS (SELECT owner,draft,kind FROM caps JOIN creator_budget USING(owner,draft,kind) WHERE calls>=cap)'
 const {results}=await sql(env,limits+`
  INSERT INTO creator_budget(owner,draft,kind,calls,touched)
  SELECT owner,draft,kind,1,? FROM caps WHERE charge=1 AND NOT EXISTS (SELECT 1 FROM blocked)
  ON CONFLICT(owner,draft,kind) DO UPDATE SET calls=calls+1,touched=excluded.touched
  RETURNING calls`,...caps.flat(),touched).all()
 if(results.length===caps.filter(cap=>cap[4]).length)return
 // Only blocked starts need a second round trip for an actionable reason.
 const row=await sql(env,limits+' SELECT * FROM blocked LIMIT 1',...caps.flat()).first()
 const message=row?.owner===total?'The studio has reached its daily limit. Your draft is saved.':
  row?.draft===draft?'You’ve reached the limit for this card.':
  row?.kind==='daily'?'You’ve reached today’s studio limit. Your draft is saved.':messages[row?.kind]||messages[caps[0][2]]
 throw Object.assign(Error(message),{status:429,resetAt:row?.draft===draft?undefined:reset(date)})
}
export async function hasOriginal(env,owner,draft){
 const record=await sql(env,"SELECT 1 AS ok FROM creator_budget WHERE owner=? AND draft=? AND kind='composed' AND calls>0",owner,draft).first()
 return !!record
}
export async function requireOriginal(env,owner,draft){
 if(!await hasOriginal(env,owner,draft))throw Object.assign(Error('Open a card you made with this account before requesting changes.'),{status:409})
}
export async function usageLimits(env,owner){
 if(!owner||!storefront(env))return undefined
 const date=today()
 const {results}=await sql(env,`SELECT kind,calls FROM creator_budget
  WHERE owner=? AND draft=? AND kind IN ('cards','realtime')`,owner,date).all()
 function balance(kind){
  const limit=dailyLimits(env)[kind][0]
  const used=results.find(row=>row.kind===kind)?.calls??0
  return {limit,remaining:Math.max(0,limit-used)}
 }
 return {cards:balance('cards'),voice:balance('realtime'),resetAt:reset(date)}
}
