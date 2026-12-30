import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const reasons=['personal','words','visuals','motion','photos','ease']
const outcomes=['studio','free','both','neither','skip']
const count=()=>Object.fromEntries(outcomes.map(k=>[k,0]))

// Randomization changes the meaning of A and B on each story. Score both
// stories separately and keep every non-decisive vote in the denominator.
export function tally(files){
 const rounds=[1,2].map(story=>({story,...count(),reasons:{}}))
 for(const file of files){
  if(file?.study!=='html-1'||!Array.isArray(file.rows)||file.rows.length!==2)throw Error('Study mismatch')
  for(const [index,row] of file.rows.entries()){
   if(row?.story!==index+1||!Array.isArray(row.order)||row.order.length!==2||
     !row.order.includes('studio')||!row.order.includes('free')||
     !['A','B','both','neither','skip'].includes(row.choice)||!['',...reasons].includes(row.reason))throw Error('Invalid vote')
   const choice=row.choice==='A'?row.order[0]:row.choice==='B'?row.order[1]:row.choice
   const round=rounds[index]
   round[choice]++
   if(row.reason&&choice!=='skip'){
    const bucket=round.reasons[row.reason]??=count()
    bucket[choice]++
   }
  }
 }
 return rounds
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2)
  if(!args.length)throw Error('Empty')
  const rows=tally(args.map(path=>JSON.parse(readFileSync(path,'utf8'))))
  console.log('Dear Memori vs freehand HTML · one file per reviewer')
  for(const {story,reasons,...totals} of rows){
   console.log(story===1?'Birthday':'Anniversary')
   console.table({all:totals,...reasons})
  }
  console.log('Only two stories. A preference here does not establish a general advantage.')
 }catch{
  console.error('Supply one valid html-1 scorecard per reviewer, e.g. node scripts/field-picks.mjs results/*.json')
  process.exitCode=1
 }
}
