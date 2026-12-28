// Run offline with the two private exports. Extract only anonymous measurements.
// Never evaluate embedded code or include sender content in the output.
import {readFileSync,writeFileSync} from 'node:fs'
const records=process.argv.slice(2).flatMap(path=>{
 const block=readFileSync(path,'utf8').match(/<script id="collection" type="application\/json">([\s\S]*?)<\/script>/)
 if(!block)throw Error('Missing postcard data')
 return JSON.parse(block[1])
})
const stories=records.filter(x=>!x.template)
const notes=records.filter(x=>x.template)
if(!stories.length||!notes.length)throw Error('Provide both the collection and blank template.')
function measure(sizes){
 sizes.sort((a,b)=>a-b)
 return {short:sizes[0],median:sizes[Math.floor(sizes.length/2)],long:sizes.at(-1)}
}
const result={
 notes:notes.length,stories:stories.length,
 printsPerAlbum:measure(stories.map(s=>s.pics.length)),
 characters:Object.fromEntries(['description','hello','letter','sign','title','story','finale','secret','ticket'].map(key=>[key,measure(stories.map(row=>Array.from(row[key]).length))])),
 caption:measure(stories.flatMap(s=>s.caps.map(c=>Array.from(c).length)))
}
writeFileSync(new URL('../worker/reference-data.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
