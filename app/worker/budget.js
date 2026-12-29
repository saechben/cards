import {storefront} from './storefront.js'

// The first limit is per account or preview guest, the second is for the entire site.
// Card slots count completed drafts. The other counters include failed calls
// and provider retries because they can still be billable.
const budgets={
 cards:[2,8],composition:[12,40],conversation:[30,150],realtime:[2,8],transcription:[8,32]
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
 if(!record)throw Object.assign(Error(message),{status:429,resetAt})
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
export async function reserveCard(env,owner){
 const date=today()
 await reserveDaily(env,owner,'cards',date)
 return ()=>Promise.all([release(env,owner,date,'cards'),release(env,total,date,'cards')])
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
 const caps=[
  [owner,draft,'realtime',3,1],
  [owner,date,'daily',50,1],
  [owner,date,'realtime',realtime[0],1],
  [total,date,'realtime',realtime[1],1],
  [owner,date,'cards',cards[0],0],
  [total,date,'cards',cards[1],0]
 ]
 const limits='WITH caps(owner,draft,kind,cap,charge) AS (VALUES '+caps.map(()=>'(?,?,?,?,?)').join(',')+'), '+
  'blocked AS (SELECT owner,draft,kind FROM caps JOIN creator_budget USING(owner,draft,kind) WHERE calls>=cap)'
 const {results}=await sql(env,limits+`
  INSERT INTO creator_budget(owner,draft,kind,calls,touched)
  SELECT owner,draft,kind,1,? FROM caps WHERE charge=1 AND NOT EXISTS (SELECT 1 FROM blocked)
  ON CONFLICT(owner,draft,kind) DO UPDATE SET calls=calls+1,touched=excluded.touched
  RETURNING calls`,...caps.flat(),Date.now()).all()
 if(results.length===4)return
 // Only blocked starts need a second round trip for an actionable reason.
 const row=await sql(env,limits+' SELECT * FROM blocked LIMIT 1',...caps.flat()).first()
 const message=row?.owner===total?'The studio has reached its daily limit. Your draft is saved.':
  row?.draft===draft?'You’ve reached the limit for this card.':
  row?.kind==='daily'?'You’ve reached today’s studio limit. Your draft is saved.':messages[row?.kind]||messages.realtime
 throw Object.assign(Error(message),{status:429,resetAt:row?.draft===draft?undefined:reset(date)})
}
export async function requireOriginal(env,owner,draft){
 const record=await sql(env,"SELECT 1 AS ok FROM creator_budget WHERE owner=? AND draft=? AND kind='composed' AND calls>0",owner,draft).first()
 if(!record)throw Object.assign(Error('Open a card you made with this account before requesting changes.'),{status:409})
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
