// Fixed fictional cases. No network unless --live is explicitly requested.
import {engine} from './worker/engine.js'
const cases=[
 {recipient:'Mara',occasion:'Birthday for my sister',tone:'Playful',memory:'You insisted the bakery was just across the road. Your shortcut added 4 km.',closing:'I’d take the long way with you every time.',reveal:'Breakfast on me this Saturday.',photos:['The bakery window','Muddy shoes by the door']},
 {recipient:'Dad',occasion:'Thank you',tone:'Understated',memory:'You left a chair by my bed and read the sports pages out loud, even the cricket results.',closing:'It was easier to sleep with you there.',count:2},
 {recipient:'Ben',occasion:'Postkarte aus Italien an meinen Freund',tone:'Natural',memory:'Die Fähre war zu spät. Wir haben auf dem Steg gepicknickt. Eine Möwe hat uns das letzte Brötchen geklaut.',closing:'Beim nächsten Mal essen wir drinnen.',count:4,photos:['Am Hafen','Möwe']},
 {recipient:'Ana',occasion:'First Christmas away',tone:'Tender',memory:'We cut a star out of an orange peel.\nYou put it in your coat pocket.\nIn March we found it flattened between two tickets.\nNow it hangs on your tree.',closing:'It’s still my favourite decoration.',photos:['A tiny orange star','Two train tickets','The tree'],count:7}
]
const live=process.argv.includes('--live')
const env=process.env,provider=live?engine.provider(env):null
if(live&&!provider)throw Error('Missing credential for the chosen provider.')
let valid=0,input=0,output=0
for(const sample of cases){
 const b=engine.getBrief({reveal:'',photos:[],count:0,concept:'',...sample})
 const start=Date.now()
 try{
  let pages
  if(live){
   const response=await engine.generate(env,b)
   input+=response.usage.input;output+=response.usage.output
   pages=engine.planFromResponse(response.raw,b)
  }else pages=engine.arrange(b)
  const unfilled=pages.filter(p=>p.type==='note'&&!p.text&&!p.pics.length).length
  valid+=Number(!unfilled)
  console.log(JSON.stringify({recipient:b.recipient,ms:Date.now()-start,unfilled,pages}))
 }catch(e){console.log(JSON.stringify({recipient:b.recipient,error:e.status?e.message:'Request failed'}))}
}
const known=['gpt-6-luna','claude-haiku-5-5'].includes(provider?.model)
console.log(JSON.stringify({writer:provider?.model||'built-in',cases:cases.length,complete:valid,input,output,estimatedUSD:live?(known?(input*.1+output*.5)/1e6:null):0}))
if(valid!==cases.length)process.exitCode=1
