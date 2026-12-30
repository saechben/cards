// Run node motion-lab/build.mjs [path-to-ferry-samples] [output-file] from app.
// Only the offline review export includes the existing private gallery assets.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const dir=path.dirname(fileURLToPath(import.meta.url))
const media=path.join(dir,'../public/media')
const gallery=process.argv[2]||path.resolve(dir,'../../../dearly-samples/v1/gallery/ferry')
const output=process.argv[3]||path.join(dir,'dist','Dear-Memori-Motion.html')
const src=(name,base=dir)=>readFile(path.join(base,name),'utf8')
let css=await src('motion.css')
const bundle=await build({entryPoints:[path.join(dir,'motion.js')],target:'es2022',write:false,format:'iife',bundle:true})
for(const [key,name] of css.matchAll(/url\(([\w.-]+\.woff2)\)/g)){
 const bytes=await readFile(path.join(media,name))
 css=css.replace(key,'url(data:font/woff2;base64,'+bytes.toString('base64')+')')
}
const notices=(await Promise.all(['dm-sans','caveat','fraunces','instrument-serif'].map(name=>src(name+'-license.txt',media)))).join('\n').replaceAll('--','—')
let html=(await src('index.html')).replace('<link rel="stylesheet" href="motion.css">',()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="motion.js"></script>',()=>'<script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
 .replace('</html>',()=>'<!-- '+notices+' -->\n</html>')
for(const name of ['photo0.webp','photo1.webp','photo3.webp']){
 const bytes=await readFile(path.join(gallery,name))
 html=html.replace(name,'data:image/webp;base64,'+bytes.toString('base64'))
}
await mkdir(path.dirname(output),{recursive:true})
await writeFile(output,html)
console.log(path.resolve(output),html.length)
