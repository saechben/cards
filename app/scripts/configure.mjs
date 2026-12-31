import {writeFile} from 'node:fs/promises'
import {sampleBucket,customerBucket,database} from './resources.mjs'
const id=process.env.CLOUDFLARE_D1_ID
if(!id&&!process.argv.includes('--local'))throw Error('Set CLOUDFLARE_D1_ID to the UUID of the Dear Memori database.')
if(id&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw Error('Invalid D1 database id')
const config={
 name:'dearly-cards',main:'worker/main.js',compatibility_date:'2026-03-01',
 compatibility_flags:['durable_object_io_tasks_prevent_eviction'],
 durable_objects:{bindings:[{name:'STUDIO_JOBS',class_name:'StudioJob'}]},
 migrations:[{tag:'studio-jobs-v1',new_sqlite_classes:['StudioJob']}],
 workers_dev:false,preview_urls:false,
 observability:{redact_query_string:true,logs:{enabled:true,invocation_logs:false,head_sampling_rate:1},traces:{enabled:false}},
 workflows:[
  {name:'dearmemori-model-check',binding:'MODEL_CHECK',class_name:'ModelCheck'},
  {name:'dearmemori-voice-cutoff',binding:'VOICE_CUTOFF',class_name:'VoiceCutoff'}
 ],
 ratelimits:[
  {name:'AUTH_LIMITER',namespace_id:'70201',simple:{limit:15,period:60}},
  {name:'CREATOR_LIMITER',namespace_id:'70202',simple:{limit:12,period:60}}
 ],
 triggers:{crons:['*/15 * * * *']},
 assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},
 d1_databases:[{binding:'DB',database_name:database,database_id:id||'00000000-0000-0000-0000-000000000000',migrations_dir:'drizzle'}],
 r2_buckets:[{binding:'SAMPLES',bucket_name:sampleBucket},{binding:'BUCKET',bucket_name:customerBucket}]
}
// The deployment stays private unless an operator explicitly selects a
// hostname. Preserve existing non-secret Worker variables across deploys.
config.keep_vars=true
const preview=process.env.DEARLY_PREVIEW_HOSTNAME
if(preview&&process.env.DEARLY_HOSTNAME)throw Error('Choose a preview or a public hostname, never both.')
const domain=preview||process.env.DEARLY_HOSTNAME
if(domain&&!process.argv.includes('--local')){
 if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))throw Error('Invalid DEARLY_HOSTNAME')
 config.routes=[{pattern:domain,custom_domain:true}]
 config.vars={APP_ORIGIN:'https://'+domain,DEARLY_MODE:preview?'walkthrough':'public',
  PUBLIC_PREVIEW:preview&&process.env.DEARLY_PUBLIC_PREVIEW==='yes'?'yes':'no'}
}
if(process.argv.includes('--without-storage'))delete config.r2_buckets
await writeFile('wrangler.json',JSON.stringify(config,null,2)+'\n')
