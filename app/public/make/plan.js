// The summary belongs to the sender's local draft, never the delivery snapshot.
export const planLength=360
export function planFrom(value){
 const {story,design}=value||{}
 if(![story,design].every(s=>typeof s==='string'&&s.trim()&&s.length<=planLength&&!/<[^>]*>/.test(s)))return null
 return {story:story.trim(),design:design.trim()}
}
