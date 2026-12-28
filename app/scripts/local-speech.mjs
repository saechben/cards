import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {createInterface} from 'node:readline'

// Only the loopback dev server imports this file. Keep model weights outside Git.
export function localSpeech(){
 const runtime='.openai/runtime/bin/python'
 const fast=existsSync(runtime)&&['encoder.int8.onnx','decoder.int8.onnx','tokens.txt'].every(file=>existsSync('.openai/sherpa-onnx-whisper-base/base-'+file))
 const python=fast?runtime:process.env.DEARLY_WHISPER_PYTHON||'/opt/homebrew/opt/openai-whisper/libexec/bin/python'
 if(!existsSync(python)||(!fast&&!existsSync('.openai/base.pt')))return
 let worker,pending
 function boot(){
  const p=spawn(python,['-u','scripts/local-speech.py',...(fast?['--fast']:[])],{stdio:['pipe','pipe','inherit']})
  worker=p
  function fail(){
   if(worker!==p)return
   worker=undefined
   pending?.reject(Error('Local speech stopped'))
   pending=null
  }
  p.on('error',fail);p.on('exit',fail);p.stdin.on('error',fail)
  createInterface({input:p.stdout}).on('line',line=>{
   if(worker!==p)return
   let result
   try{result=JSON.parse(line)}catch{return}
   if(result.ready)return
   pending?.resolve(result.text||'')
   pending=null
  })
 }
 if(fast)boot()
 return async(blob,language)=>{
  const audio=Buffer.from(await blob.arrayBuffer()).toString('base64')
  if(pending)throw Object.assign(Error('Please finish the previous recording first.'),{status:429})
  if(!worker)boot()
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{
    worker?.kill()
    worker=undefined;pending=null
    reject(Error('Local speech timed out'))
   },45000)
   pending={resolve:t=>{clearTimeout(timer);resolve(t)},reject:e=>{clearTimeout(timer);reject(e)}}
   worker.stdin.write(JSON.stringify({audio,language})+'\n')
  })
 }
}
