import {readFile,lstat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {sampleType,sampleVersion} from '../worker/samples.js'
import {sampleBucket} from './resources.mjs'

const run=promisify(execFile)
const root=resolve(process.env.DEARLY_SAMPLE_DIR||'../../dearly-samples',sampleVersion)
const catalog='gallery/stories.json'
const files=['media/fan.webp']
for(const hero of ['birthday','travel','christmas']){
 for(const ext of ['jpg','webp','mp4'])files.push('media/'+hero+'.'+ext)
}
const stories=JSON.parse(await readFile(resolve(root,catalog),'utf8'))
if(!Array.isArray(stories)||!stories.length)throw Error('Missing stories')
for(const s of stories){
 if(!/^[a-z0-9-]{1,48}$/.test(s.id)||!Number.isInteger(s.slot)||s.slot<0||s.slot>3||
   s.text?.length!==7||s.captions?.length!==4||s.durations?.length!==7)throw Error('Invalid catalog')
 const prefix='gallery/'+s.id+'/'
 for(let i=0;i<7;i++)files.push(prefix+i+'.webp')
 for(let i=0;i<4;i++)files.push(prefix+'photo'+i+'.webp')
 files.push(prefix+'watch.mp4')
}
if(new Set(files).size!==files.length)throw Error('Duplicate story ID')
files.push(catalog)
let bytes=0
for(const name of files){
 const file=await lstat(resolve(root,name))
 if(!sampleType(name)||!file.isFile()||file.size===0)throw Error('Invalid file '+name)
 bytes+=file.size
}
console.log('Verified '+files.length+' objects, '+bytes+' bytes, '+stories.length+' stories')
async function upload(name){
 const key=sampleBucket+'/'+sampleVersion+'/'+name
 await run(resolve('node_modules/.bin/wrangler'),['r2','object','put',key,'--remote','--file',resolve(root,name),'--content-type',sampleType(name)],{timeout:120000})
 console.log('Uploaded',name)
}
if(process.argv[2]==='upload'){
 const queue=files.slice(0,-1)
 await Promise.all(Array.from({length:4},async()=>{while(queue.length)await upload(queue.shift())}))
 await upload(catalog)
}
