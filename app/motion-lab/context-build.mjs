// Run from app with the photos and the four returned records outside Git.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {designStudio,prepareStudio} from '../worker/studio.js'
import {engine} from '../worker/engine.js'
import assert from 'node:assert/strict'
const dir=path.dirname(fileURLToPath(import.meta.url))
const fixtures=process.argv[2]||path.join(dir,'private/context')
const output=process.argv[3]||path.join(dir,'dist','Dear-Memori-Context.html')
const src=(name,base=dir)=>readFile(path.join(base,name),'utf8')
const media=path.join(dir,'../public/media')
const records=JSON.parse(await src('records.json',fixtures))
const interviews={
 ridge:'It’s for Bea from Jo. That red cabin was our entire first date. She looked straight ahead and I counted every pylon out loud. We said absolutely nothing else till the top. It’s our tenth anniversary and I’d do that again tomorrow. A little dry, a bit romantic, love vintage travel posters.',
 shore:'Kit, from Lou. We used to get up at five on Saturdays to go surfing. There’s the pair of us on our little yellow boards. Kit’s back in town. I’d like my terrible Saturday alarm back. Make this feel like the sea. Something you can almost feel against your feet.',
 bake:'It’s Nell’s birthday. This was the year the cake slid, we both tried to catch the last cherry and I got a face full of cream. My sister has still got the photo on the fridge. I’m Pip. A playful, messy kitchen kind of thing, and no big sentimental speech.',
 quiet:'Please write to Kit from Lou. Our first trip after Dad died. We just sat out there on those two boards in silence. I’m thanking her for letting me do that. Keep it very quiet, just let the photograph sit there. No embellishment.'
}
const cards={},pictures={}
for(const [id,story] of Object.entries(interviews)){
 const photo=id==='quiet'?'shore':id
 pictures[photo]??='data:image/jpeg;base64,'+(await readFile(path.join(fixtures,photo+'.jpg'))).toString('base64')
 const record={scene:'classic',...records[id]}
 // Replay the reviewed writer samples through the same studio
 // parser, copy checks and validation as a live interview. No API credentials.
 const request=prepareStudio({messages:['What’s the story behind this photograph?',story],interview:true,finish:true,ratios:[1.5]})
 engine.complete=async(_env,_rules,_input,schema)=>{
  assert.deepEqual(Object.keys(record).sort(),[...schema.required].sort())
  return {raw:JSON.stringify(record),usage:{input:0,output:0,model:'fixture'}}
 }
 const card=await designStudio({OPENAI_API_KEY:'offline'},request,async()=>{})
 assert.equal(card.usage.attempts,1)
 assert.equal(card.pages.length,2)
 assert.deepEqual(card.choreography,record.motion==='auto'?record.choreography:undefined)
 // The quiet example needs a real, unillustrated turn. A static response
 // would otherwise pass validation and silently disable the player.
 if(id==='quiet')assert.equal(card.choreography?.action,'turn')
 const {name,sign,letterArt,choreography,motion,theme,lettering}=card
 cards[id]={photo,name,sign,letterArt,choreography,motion,theme,lettering,story,
  title:card.pages[0].title,hello:card.pages[1].title,text:card.pages[1].text}
 console.log(id,card.pages[0].title,choreography?.action||motion,choreography?.durationMs||0)
}
let css=(await src('motion.css')).split('#waiting{')[0]+'\n'+await src('context.css')
for(const [key,name] of css.matchAll(/url\(([\w.-]+\.woff2)\)/g)){
 const bytes=await readFile(path.join(media,name))
 css=css.replace(key,'url(data:font/woff2;base64,'+bytes.toString('base64')+')')
}
const notices=(await Promise.all(['dm-sans','caveat','fraunces','instrument-serif'].map(name=>src(name+'-license.txt',media)))).join('\n').replaceAll('--','—')
const bundle=await build({entryPoints:[path.join(dir,'context.js')],target:'es2022',write:false,format:'iife',bundle:true})
const data=JSON.stringify({cards,pictures}).replaceAll('<','\\u003c')
const html=(await src('context.html')).replace('<link rel="stylesheet" href="context.css">',()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="context.js"></script>',()=>'<script type="application/json" id="data">'+data+'</script><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
 .replace('</html>',()=>'<!-- '+notices+' -->\n</html>')
assert.ok(!html.includes('<link rel="stylesheet"')&&html.includes('data:font/woff2;base64,'))
await mkdir(path.dirname(output),{recursive:true})
await writeFile(output,html)
console.log(path.resolve(output),html.length)
