import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {database} from './resources.mjs'

const query='SELECT edition, stage, interaction, reason, rating, votes FROM creator_design_summary'
const editions=['html-1','scene-1','paper-1'],stages=['first','edited']
const interactions=['fold','sequence','reveal','other']
const examples={
 personal:'Turn a shared ritual into a visual detail without quoting the interview.',
 words:'Write a short, dry thank-you for siblings who dislike speeches.',
 visuals:'Compose the same two photographs as a travel poster and a handwritten keepsake.',
 motion:'Follow one moving detail across the opening, replay and reduced-motion states.',
 photos:'Mix a portrait with a wide group shot and check faces at phone width.',
 ease:'Ask a first-time reader to open, read and replay a card using one hand.'
}
const reasons=Object.keys(examples)
const count=rows=>rows.reduce((n,row)=>n+row.votes,0)
const rank=(rows,key,options)=>options.map(value=>({value,n:count(rows.filter(r=>r[key]===value))}))
 .filter(item=>item.n>=3).sort((a,b)=>b.n-a.n)

function summary(input){
 const rows=Array.isArray(input)&&input.length===1&&input[0]?.success===true?input[0].results:input
 if(!Array.isArray(rows)||!rows.every(r=>r&&editions.includes(r.edition)&&stages.includes(r.stage)&&
  interactions.includes(r.interaction)&&(r.reason==='unspecified'||reasons.includes(r.reason))&&
  ['yes','almost','no'].includes(r.rating)&&Number.isSafeInteger(r.votes)&&r.votes>0)||
  !Number.isSafeInteger(count(rows)))throw Error('Invalid feedback summary.')
 return rows
}

export function designReport(input){
 const rows=summary(input)
 if(!rows.length)return 'No card feedback yet. Compare the same story and photos across designs before asking for feedback.'
 const lines=['Send as-is by edition and stage','Only submitted votes count. First and edited cards may have different voters.',
  'Groups under 10 votes have limited data. Reasons with fewer than 3 votes are omitted.']
 let next
 for(const edition of editions){
  lines.push('',edition)
  for(const stage of stages){
   const group=rows.filter(r=>r.edition===edition&&r.stage===stage)
   const total=count(group)
   if(!total){lines.push('  '+stage+'   No votes');continue}
   const yes=count(group.filter(r=>r.rating==='yes'))
   const almost=count(group.filter(r=>r.rating==='almost'))
   const rate=(100*yes/total).toFixed(1)+'%'
   lines.push('  '+stage+'   '+yes+'/'+total+' yes ('+rate+')   '+almost+' almost   '+(total-yes-almost)+' no'+(total<10?'   Limited data':''))
   if(total<10)continue
   for(const positive of [true,false]){
    const votes=group.filter(r=>(r.rating==='yes')===positive)
    const ranked=rank(votes,'reason',reasons)
    if(!ranked.length)continue
    const top=ranked.filter(item=>item.n===ranked[0].n)
    lines.push('    '+(positive?'Top reasons for yes':'Top reasons for almost or no')+'   '+top.map(r=>r.value+' ('+r.n+')').join(', '))
    // Prioritise the current edition and first drafts. Never infer an edit effect.
    if(!positive&&!next&&edition==='html-1'){
     const reason=top[0].value
     const interaction=rank(votes.filter(r=>r.reason===reason),'interaction',interactions)[0]?.value
     const label=interaction&&interaction!=='other'?' · '+interaction:''
     next=edition+' · '+stage+' · '+reason+label+'\n'+examples[reason]
    }
   }
  }
 }
 lines.push('','Next example to test',next||'Use the same brief and photos in every design. There is too little specific feedback on HTML cards to choose a targeted example.')
 return lines.join('\n')
}

function remote(){
 // Resolve by database name, outside the local dry-run config with a placeholder UUID.
 const cwd=mkdtempSync(join(tmpdir(),'memori-report-'))
 try{
  return execFileSync(fileURLToPath(new URL('../node_modules/.bin/wrangler',import.meta.url)),
   ['d1','execute',database,'--remote','--json','--command',query],{
    cwd,encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe'],
    env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}
   })
 }finally{rmSync(cwd,{recursive:true,force:true})}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2)
 if(args.length>1||args.length&&!['--stdin','--remote'].includes(args[0])||!args.length&&process.stdin.isTTY){
  console.error('Use node scripts/design-report.mjs --remote or node scripts/design-report.mjs --stdin < summary.json')
  process.exitCode=1
 }else{
  const cloud=args[0]==='--remote'
  try{console.log(designReport(JSON.parse(cloud?remote():readFileSync(0,'utf8'))))}
  catch{
   console.error(cloud?'Could not read the design summary. Check Wrangler sign-in, account and D1 migrations.':'Expected a JSON array from creator_design_summary.')
   process.exitCode=1
  }
 }
}
