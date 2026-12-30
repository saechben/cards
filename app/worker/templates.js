// Only these seven discrete design choices can cross between senders.
const styles={
 theme:['rose','sun','sea','pine'],
 lettering:['hand','serif','sans'],
 motion:['auto','fade','still']
}
const layouts={
 motif:['route','botanical','waves','stars','celebration','heart','none'],
 cover:['poster','split','print'],
 album:['story','stack','strip'],
 turn:['slide','fade','flip','fold']
}
const valid=(value,options)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
 Object.entries(options).every(([key,allowed])=>Object.hasOwn(value,key)&&allowed.includes(value[key]))

export function normalizeTemplate(value){
 if(!valid(value,styles)||!Object.hasOwn(value,'design')||!valid(value.design,layouts))return
 const {theme,lettering,motion,design:{motif,cover,album,turn}}=value
 return {theme,lettering,motion,design:{motif,cover,album,turn}}
}

export function templateFor(card){
 // Bespoke HTML has no corresponding reusable stationery preset.
 if(card?.direct!==undefined)return
 if(card?.design!==undefined)return normalizeTemplate(card)
 if(!valid(card,styles))return
 // Legacy cards predate design settings. Never infer a style from their contents.
 const {theme,lettering,motion}=card
 return {theme,lettering,motion,design:{motif:'none',cover:'split',album:'story',turn:'slide'}}
}

export async function saveTemplate(env,card){
 const template=templateFor(card)
 if(!template)return
 const {theme,lettering,motion,design:{motif,cover,album,turn}}=template
 // Single upsert for concurrent edits. Keep recency deterministic even when
 // several styles arrive during the same millisecond.
 await env.DB.prepare(`INSERT INTO creator_templates
  (theme,lettering,motion,motif,cover,album,turn,uses,touched)
  VALUES (?,?,?,?,?,?,?,1,MAX(?,COALESCE((SELECT MAX(touched)+1 FROM creator_templates),0)))
  ON CONFLICT(theme,lettering,motion,motif,cover,album,turn)
  DO UPDATE SET uses=uses+1,touched=excluded.touched`)
  .bind(theme,lettering,motion,motif,cover,album,turn,Date.now()).run()
 return template
}

export async function listTemplates(env){
 const {results}=await env.DB.prepare(`SELECT theme,lettering,motion,motif,cover,album,turn
  FROM creator_templates ORDER BY touched DESC LIMIT ?`).bind(24).all()
 return results.map(({theme,lettering,motion,motif,cover,album,turn})=>
  normalizeTemplate({theme,lettering,motion,design:{motif,cover,album,turn}})).filter(Boolean)
}
