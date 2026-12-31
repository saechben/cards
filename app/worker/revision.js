import {cropRect} from '../public/make/framing.js'

// Keep these in sync with directRecord and validateDirect. The reconstructed
// record must still pass the same validation as a newly written card.
const limits={name:55,sign:80,language:2,title:90,letter:520,html:64000,css:48000}
function check(ok){
 if(!ok)throw Object.assign(Error('I couldn’t apply those changes to your card. Please try again.'),{status:422})
}

export function applyRevision(current,delta){
 const {name,sign,language,title,letter,direct,frames=[]}=current||{}
 const record={name,sign,language,title,letter,html:direct?.html,css:direct?.css,framing:[]}
 const {changes,framing}=delta||{}
 check(Array.isArray(changes)&&changes.length<=64&&Array.isArray(framing))
 check(Array.isArray(frames)&&frames.length<=12&&framing.length<=frames.length)
 for(const [field,limit] of Object.entries(limits)){
  check(typeof record[field]==='string'&&record[field].length<=limit)
 }

 // Resolve every anchor before writing anything. Even overlapping occurrences
 // of the same text (e.g. "aa" in "aaa") make an edit ambiguous.
 const groups=new Map()
 for(const change of changes){
  const {field,before,after}=change||{}
  check(typeof field==='string'&&Object.hasOwn(limits,field))
  check(typeof before==='string'&&typeof after==='string'&&before!==after&&after.length<=limits[field])
  const source=record[field]
  if(!before)check(!source&&field!=='html'&&field!=='css'&&!groups.has(field))
  const start=source.indexOf(before)
  check(start>=0&&source.lastIndexOf(before)===start)
  if(!groups.has(field))groups.set(field,[])
  groups.get(field).push({start,end:start+before.length,after})
 }

 let changed=false
 for(const [field,edits] of groups){
  const source=record[field],parts=[]
  let cursor=0,size=source.length
  for(const {start,end,after} of edits.sort((a,b)=>a.start-b.start)){
   check(start>=cursor)
   parts.push(source.slice(cursor,start),after)
   size+=after.length-(end-start)
   cursor=end
  }
  check(size<=limits[field])
  parts.push(source.slice(cursor))
  record[field]=parts.join('')
  if(record[field]!==source)changed=true
 }

 // An omitted photo retains its crop. A full-size rectangle resets it.
 const seen=new Set()
 for(const box of framing){
  const {number,x,y,width,height}=box||{}
  check(Number.isInteger(number)&&number>0&&number<=frames.length&&!seen.has(number))
  seen.add(number)
  const next=cropRect(box),prior=cropRect(frames[number-1])
  check(next||x===0&&y===0&&width===100&&height===100)
  if(['x','y','width','height'].some(key=>next?.[key]!==prior?.[key]))changed=true
  record.framing.push({number,x,y,width,height})
 }
 check(changed)
 return record
}

// Scope is a hint for the first attempt only. Unknown requests still reach
// the writer in full. No classifier call, sender-supplied setting or raw
// request in logs. The writer can decline a patch and request a full rewrite.
export function revisionScope(request){
 const text=request.normalize('NFKC').toLowerCase().trim()
 // Quoted wording is card copy, e.g. “Set the title to ‘Start over’”.
 // Ignore preservation clauses so "keep the animation unchanged" is cheap.
 const scope=text.replace(/["“„«‘][^"“”„»’\n]{1,140}["“”»’]/gu,' … ')
  .replace(/\b(?:keep|leave|preserve|behalte|lass)\b[^.!?;\n]{1,110}\b(?:unchanged|as (?:it is|they are)|intact|unverändert|wie (?:es|sie) (?:ist|sind))\b/gu,'')
  .replace(/\b(?:do not|don['’]t|never|nicht) (?:redesign|rebuild|change|neu gestalten)\b[^.!?;,\n]*/gu,'')
  .normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/gu,' ').trim()
 // Only clear requests for a new overall concept skip the compact response.
 const rebuild=/\b(?:redesign|rebuild|reimagine|start over|from scratch|whole new (?:look|design)|new (?:layout|design)|neues (?:layout|design)|neu gestalten|neu aufbauen|von grund auf|ganz neu|komplett neu)\b/u
 const structural=/\b(?:animations?|animate|transitions?|interactions?|layout|choreography|illustrat(?:e|ion)s?|3d|folding|unfold|page turns?|animationen|animier\w*|ubergang\w*|aufklapp\w*|faltmechanik|seitenwechsel|illustrationen|zeichne)\b/u
 const sweeping=/\b(?:(?:whole|entire) (?:card|story|design)|all (?:the )?pages|everything|(?:ganze|gesamte) (?:karte|geschichte)|alle seiten)\b/u
 if(rebuild.test(scope))return {effort:'high',rebuild:true}
 if(structural.test(scope)||sweeping.test(scope)||text.length>360)return {effort:'high',rebuild:false}

 // An open-ended rewrite, even of a single line, needs more judgement
 // than an explicit correction.
 const multiple=/\b(?:and|also|then|plus|und|auch|dann|sowie|außerdem|ausserdem)\b|;|[.!?]\s+\p{L}/u
 const openEnded=/\b(?:more|less|something|different|another|better|rewrite|suggest|improve|etwas|mehr|weniger|ander(?:es|en|er|em)|besser\w*|umschreiben|personlich\w*)\b/u
 const spelling=/\b(?:typos?|spelling|misspelled|punctuation|tippfehler|rechtschreibung|schreibfehler|komma)\b/u
 const field=/\b(?:title|heading|name|date|year|sign[- ]off|signature|background|colou?r|titel|uberschrift|namen|datum|jahr|unterschrift|hintergrund(?:farbe)?|farbe)\b/u
 const literal=/\b(?:to|with|into|instead of|durch|in|auf|statt|zu)\s+\S|#[a-f\d]{3,8}\b|\s…/u
 const swap=/\b(?:replace|swap|change|rename|ersetze|tausch\w*|andere)\s+\S+\s+(?:with|to|for|by|durch|in|gegen|zu|auf)\s+\S/u
 const single=text.length<=180&&!multiple.test(scope)&&!openEnded.test(scope)
 const precise=single&&(spelling.test(scope)||swap.test(scope)||field.test(scope)&&literal.test(scope))
 return {effort:precise?'low':'medium',rebuild:false}
}
