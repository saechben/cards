const uuid4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const fields=new Set(['id','rating','comment','language','edition','stage','interaction','reason'])
const invalid=(message,status)=>Object.assign(Error(message),{status})

export async function saveFeedback(env,value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!fields.has(key))||
   typeof value.id!=='string'||!uuid4.test(value.id)||!['yes','almost','no'].includes(value.rating)||
   !['en','de'].includes(value.language)||value.comment!==undefined&&
   (typeof value.comment!=='string'||value.comment.length>500||/[\0\uD800-\uDFFF]/u.test(value.comment)))
  throw invalid('Check your feedback and try again.',422)
 const {id,rating,comment=null,language,edition=null,stage=null,interaction=null,reason=null}=value
 if(['edition','stage','interaction','reason'].some(k=>Object.hasOwn(value,k))&&(
  !['html-1','scene-1','paper-1'].includes(edition)||!['first','edited'].includes(stage)||
  !['fold','sequence','reveal','other'].includes(interaction)||
  reason!==null&&!['personal','words','visuals','motion','photos','ease'].includes(reason)))
  throw invalid('Check your feedback and try again.',422)
 let accepted
 try{
  // An exact retry is a no-op, preserving the original timestamp. A reused
  // ID with different contents cannot read or overwrite the earlier response.
  accepted=await env.DB.prepare(`INSERT INTO creator_feedback(id,rating,comment,language,created_at,edition,stage,interaction,reason)
   VALUES(?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET id=excluded.id
   WHERE rating=excluded.rating AND comment IS excluded.comment AND language=excluded.language
    AND edition IS excluded.edition AND stage IS excluded.stage AND interaction IS excluded.interaction AND reason IS excluded.reason
   RETURNING 1 AS accepted`).bind(id.toLowerCase(),rating,comment,language,Date.now(),edition,stage,interaction,reason).first()
 }catch{
  throw invalid('Could not save your feedback. Please try again.',503)
 }
 if(!accepted)throw invalid('Please send your updated feedback as a new submission.',409)
 return {ok:true}
}
