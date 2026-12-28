import {readStories} from '../public/gallery/schema.js'
import {sampleVersion} from './samples.js'

// Only editorial techniques and measurements can leave the gallery.
// A template is a style choice, never a source of facts about the recipient.
const patterns=[
 {matches:/\b(birthday|geburtstag)\b/i,move:'Open on a tiny incident. Let the next page change how we see it. Return to the detail as a reason to celebrate this person.'},
 {matches:/\b(thank you|thanks|gratitude|danke|dankeschön)\b/i,move:'Show a small act of care before naming its effect. Save what the sender finally understood for the ending.'},
 {matches:/\b(travel|trip|holiday trip|journey|reise|urlaub|ausflug)\b/i,move:'Trace a real moment from the journey. If a route fits, let a tap uncover what mattered about the company.'},
 {matches:/\b(christmas|xmas|weihnachten|weihnachtskarte)\b/i,move:'Start with a sensory detail the sender supplied. Connect it to a shared ritual or memory, then land in the present.'}
]
const occasion=text=>patterns.find(p=>p.matches.test(text))
const humor=/\b(funny|playful|humor|witty|lustig|witzig)\b/i
const tender=/\b(heartfelt|tender|poetic|herzlich|liebevoll)\b/i
function select(rows,brief,template){
 if(template)return rows.find(row=>row.id===template)
 const event=occasion(brief.occasion)
 const tone=humor.test(brief.tone)?humor:tender.test(brief.tone)?tender:null
 const byEvent=event?rows.filter(row=>occasion(row.occasion)===event):[]
 if(byEvent.length)return byEvent.find(row=>tone?.test(row.tone))||byEvent[0]
 if(!tone)return
 const matches=rows.filter(row=>tone.test(row.tone))
 // Do not guess between unrelated occasions.
 if(matches.length===1)return matches[0]
}
export async function referenceFor(store,brief,template){
 if(!store)return
 try{
  const catalog=await store.get(sampleVersion+'/gallery/stories.json')
  if(!catalog||catalog.size>256*1024)return
  const row=select(readStories(await catalog.json()),brief,template)
  if(!row)return
  const guidance=[]
  const event=occasion(row.occasion)
  if(event&&event===occasion(brief.occasion))guidance.push(event.move)
  const tone=brief.tone==='Natural'&&template?row.tone:brief.tone
  if(humor.test(tone))guidance.push('Put the joke on the situation or the sender. Give the affection the last word.')
  if(tender.test(tone))guidance.push('Use one specific action to show affection. Leave space around the closing line.')
  if(brief.count!==2){
   const shortest=row.durations.slice(1,-1).indexOf(Math.min(...row.durations.slice(1,-1)))+1
   if(shortest===row.text.length-2&&row.text[shortest].length<row.text.at(-1).length)
    guidance.push(brief.photos.length?'Pause for a photo just before the closing thought if there is room.':'Try a short standalone line before the close if there is room.')
  }
  return guidance.length?guidance.join(' '):undefined
 }catch{
  // Missing or malformed optional samples must not prevent a draft.
  return
 }
}
