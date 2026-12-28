import {writeFile} from 'node:fs/promises'
import {sampleBucket,customerBucket,database} from './resources.mjs'
const id=process.env.CLOUDFLARE_D1_ID
if(!id&&!process.argv.includes('--local'))throw Error('Set CLOUDFLARE_D1_ID to the UUID of the Dearly database.')
if(id&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw Error('Invalid D1 database id')
const config={
 name:'dearly-cards',main:'worker/cloudflare.js',compatibility_date:'2026-03-01',
 workers_dev:false,preview_urls:false,
 assets:{directory:'./public',binding:'ASSETS',run_worker_first:true},
 d1_databases:[{binding:'DB',database_name:database,database_id:id||'00000000-0000-0000-0000-000000000000',migrations_dir:'drizzle'}],
 r2_buckets:[{binding:'SAMPLES',bucket_name:sampleBucket},{binding:'BUCKET',bucket_name:customerBucket}]
}
if(process.argv.includes('--without-storage'))delete config.r2_buckets
await writeFile('wrangler.json',JSON.stringify(config,null,2)+'\n')
