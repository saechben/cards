import {validStampPhoto} from '../public/make/shared.js'

const pendingWindow=20*60000,readyWindow=7*86400000
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args)
const key=row=>'account-previews/'+row.object_id
const fields=['photos','stampPhoto','secret','gift']
const renderFields=['name','sign','language','stationery','pages','direct','frames','theme','lettering','motion',
 'design','artwork','letterArt','scene','choreography','remaining']
const take=(input,names)=>Object.fromEntries(names.filter(name=>Object.hasOwn(input,name)).map(name=>[name,input[name]]))
const id=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value)
export const previewRef=value=>id(value?.draft)&&id(value?.job)&&Object.keys(value).length===2
export const previewEnabled=(env,owner)=>!!(env.DEARLY_MODE==='public'&&!env.privateSandbox&&
 ['test','live'].includes(env.STRIPE_MODE)&&/^(google|email):.+/.test(owner)&&env.STUDIO_JOBS&&env.DB&&env.BUCKET)
export const validPhotos=value=>Array.isArray(value)&&value.length<=12&&value.every(photo=>
 typeof photo==='string'&&photo.length>23&&photo.length<=1600000&&photo.startsWith('data:image/jpeg;base64,')&&!/[^a-zA-Z0-9+/=]/.test(photo.slice(23)))

// Only the resized copies used for rendering and optional private surprises
// travel with the job. The model receives its own, much smaller image previews.
export function validAccountSave({accountSave:save,ratios}){
 return !!(save&&typeof save==='object'&&!Array.isArray(save)&&Object.keys(save).every(k=>fields.includes(k))&&validPhotos(save.photos)&&
  Array.isArray(ratios)&&save.photos.length===ratios.length&&
  (save.stampPhoto===undefined||validStampPhoto(save.stampPhoto))&&
  ['secret','gift'].every(k=>save[k]===undefined||typeof save[k]==='string'&&save[k].length<=190))
}

// The job object calls this once, before generation. A repeated POST after
// eviction can collect a saved result but must never trigger a second charge.
export async function stagePreview(env,owner,{draft,job}){
 const now=Date.now(),service=env.STRIPE_MODE
 const row=await sql(env,`INSERT OR IGNORE INTO creator_previews(owner,service,draft,job,object_id,state,created,expires)
   SELECT ?,?,?,?,?,'pending',?,?
   WHERE (SELECT COUNT(*) FROM creator_previews WHERE owner=? AND service=? AND state='pending' AND expires>?)<4
   RETURNING id,object_id`,
   owner,service,draft,job,crypto.randomUUID(),now,now+pendingWindow,owner,service,now).first()
 if(row)return row
 const existing=await sql(env,`SELECT id FROM creator_previews WHERE owner=? AND service=? AND draft=? AND job=?
   AND state IN ('pending','ready') AND expires>?`,owner,service,draft,job,now).first()
 if(existing)return {duplicate:true}
}

const warn=()=>console.warn({message:'dearmemori',code:'preview_save_failed',stage:'account'})
export async function finishPreview(env,row,save,ratios,result){
 if(!result?.pages||result.layoutOnly){
  await sql(env,"DELETE FROM creator_previews WHERE id=? AND state='pending'",row.id).run().catch(warn)
  return false
 }
 try{
  // Store the generated card, never the request, interview or usage counters.
  const card=take(result,renderFields)
  await env.BUCKET.put(key(row),JSON.stringify({result:card,ratios,...take(save,fields)}))
  const now=Date.now()
  const saved=await sql(env,`UPDATE creator_previews SET state='ready',title=?,expires=?
    WHERE id=? AND state='pending' AND expires>? RETURNING id`,
    card.pages[0].title,now+readyWindow,row.id,now).first()
  if(saved)return true
  // A newer save or deletion won the race during the upload.
  await env.BUCKET.delete(key(row))
 }catch{
  warn()
  // R2 errors can be ambiguous. Leave the key for the scheduled sweeper.
  await sql(env,"UPDATE creator_previews SET state='retired',expires=0 WHERE id=? AND state='pending'",row.id).run().catch(warn)
 }
 return false
}

export async function listPreviews(env,owner){
 const {results}=await sql(env,`SELECT draft,job,state,title,created,expires FROM creator_previews
  WHERE owner=? AND service=? AND expires>? AND state IN ('pending','ready')
  ORDER BY id DESC LIMIT 100`,owner,env.STRIPE_MODE,Date.now()).all()
 return results
}
export async function activePreview(env,row){
 return sql(env,"SELECT id FROM creator_previews WHERE id=? AND object_id=? AND state='ready' AND expires>?",
  row.id,row.object_id,Date.now()).first()
}
export async function getPreview(env,owner,{draft,job}){
 const row=await sql(env,`SELECT object_id FROM creator_previews WHERE owner=? AND service=? AND draft=? AND job=?
  AND state='ready' AND expires>?`,owner,env.STRIPE_MODE,draft,job,Date.now()).first()
 if(!row)return
 const item=await env.BUCKET.get(key(row))
 if(item)return {draft,job,...await new Response(item.body).json()}
}
export async function deletePreview(env,owner,{draft,job}){
 const row=await sql(env,`UPDATE creator_previews SET state='retired',title='',expires=0
   WHERE owner=? AND service=? AND draft=? AND job=? AND state='ready' RETURNING id,object_id`,
   owner,env.STRIPE_MODE,draft,job).first()
 if(!row)return false
 // Access is revoked first. An R2 outage must not restore a deleted card.
 await purge(env,row).catch(warn)
 return true
}
async function purge(env,row){
 await env.BUCKET.delete(key(row))
 await sql(env,"DELETE FROM creator_previews WHERE id=? AND state='retired'",row.id).run()
}
export async function cleanupPreviews(env){
 if(!env.DB||!env.BUCKET)return
 // Take away the publish permission before deleting objects. Retain the
 // storage key on a failed delete so another run can finish the cleanup.
 const {results}=await sql(env,`UPDATE creator_previews SET state='retired',title=''
  WHERE id IN (SELECT id FROM creator_previews WHERE expires<=? ORDER BY expires LIMIT 12)
  RETURNING id,object_id`,Date.now()).all()
 await Promise.all(results.map(row=>purge(env,row)))
}
