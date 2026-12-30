// Text, live speech and resumed drafts use the same alternating question/answer
// history. A pause and a later continuation under the open prompt count once.
export const interviewLimit=5

export function interviewBudget(turns){
 const key=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,' ').trim()
 const seen=new Set()
 for(let i=0;i+1<turns.length;i+=2)seen.add(key(turns[i]))
 const asked=seen.size
 return {asked,remaining:Math.max(0,interviewLimit-asked),hasAsked:question=>seen.has(key(question))}
}
