import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {services} from '../dev.mjs'
import worker from './cloudflare.js'

const origin='https://postcard.example'
const home=readFileSync(new URL('../public/index.html',import.meta.url),'utf8')
const key='0123456789abcdef'.repeat(2)
const pages=[
 ['/','/?lang=de',/card/i,/karte/i],
 ['/cards/birthday','/karten/geburtstag',/birthday/i,/geburtstag/i],
 ['/cards/thank-you','/karten/danke',/thank/i,/dank/i],
 ['/cards/travel','/karten/reise',/travel|postcard/i,/reise|postkarte/i],
 ['/cards/christmas','/karten/weihnachten',/christmas/i,/weihnacht/i]
]
const files=['/robots.txt','/sitemap.xml','/llms.txt']
const privateData=/Fixture Seller|Fixture Street|Fixture Customer|customer@example\.test|fixture-secret|untrusted\.example|private-code|__Host-dearly-session/

async function setup(overrides={}){
 const env=Object.assign(services(),{
  APP_ORIGIN:origin,DEARLY_MODE:'public',STRIPE_MODE:'live',ENABLE_SALES:'yes',
  GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'fixture-secret',OPENAI_API_KEY:'fixture-secret',
  STRIPE_SECRET_KEY:'sk_live_fixture-secret',STRIPE_WEBHOOK_SECRET:'whsec_fixture-secret',
  SELLER_NAME:'Fixture Seller',SELLER_ADDRESS:'Fixture Street 42',SUPPORT_EMAIL:'support@example.test',
  INDEXNOW_KEY:key,SAMPLES:{get:async()=>null},
  ASSETS:{async fetch(request){
   if(!['/','/index.html'].includes(new URL(request.url).pathname))return new Response(null,{status:404})
   return new Response(request.method==='HEAD'?null:home,{headers:{'Content-Type':'text/html; charset=utf-8',
    'Content-Length':String(Buffer.byteLength(home)),ETag:'"original-shell"','Cache-Control':'public, max-age=3600'}})
  }}
 },overrides)
 await env.setup()
 const get=(path,headers={},method='GET')=>worker.fetch(new Request(new URL(path,origin),{method,headers}),env,{})
 return {env,get}
}

async function publicBody(response,type){
 assert.equal(response.status,200)
 assert.equal(response.headers.get('content-type')?.split(';')[0],type)
 assert.equal(response.headers.get('set-cookie'),null)
 const body=await response.text()
 assert.doesNotMatch(body,privateData)
 assert.ok(!body.includes(key))
 return body
}

function attribute(html,tag,selector,name){
 const matches=[...html.matchAll(new RegExp('<'+tag+'\\b[^>]*>','gi'))].filter(([s])=>selector.test(s))
 assert.equal(matches.length,1,String(selector))
 return matches[0][0].match(new RegExp('\\b'+name+'=["\']([^"\']+)["\']','i'))?.[1]
}

test('public HTML has localized titles, canonical URLs, alternates and valid JSON-LD without JavaScript',async()=>{
 const {get}=await setup()
 for(const [en,de,enTitle,deTitle] of pages){
  const variants=[[en,'en',enTitle],[de,'de',deTitle]]
  if(en==='/')variants.push(['/?lang=en','en',enTitle])
  for(const [path,lang,title] of variants){
   const response=await get(path,{'X-Forwarded-Host':'untrusted.example'})
   const html=await publicBody(response,'text/html')
   const canonical=origin+(lang==='en'?en:de)
   if(en==='/'){
    const headline=html.match(/<h1 id="headline">(.+?)<\/h1>/)?.[1]?.replace(/<[^>]*>/g,'')
    assert.equal(headline,lang==='de'?'Zu viel für eine Nachricht.':'Too much for a text.')
    assert.ok(html.includes('href="#how"')&&html.includes('id="how"'))
    assert.ok(html.includes('src="/media/barn-owl.webp"'))
    if(lang==='de')assert.match(html,/>Deine Fotos\. Eure Geschichte\. Eine digitale Karte, die ankommt\.<\/p>/)
   }
   assert.doesNotMatch(response.headers.get('x-robots-tag')||'',/noindex/i,path)
   assert.match(response.headers.get('cache-control'),/no-store/)
   assert.notEqual(response.headers.get('etag'),'"original-shell"')
   if(response.headers.has('content-length'))assert.equal(+response.headers.get('content-length'),Buffer.byteLength(html))
   assert.equal(attribute(html,'html',/./,'lang')?.split('-')[0],lang,path)
   assert.match(html.match(/<title>([^<]+)<\/title>/i)?.[1]||'',title,path)
   assert.ok(attribute(html,'meta',/name=["']description["']/,'content'))
   assert.match(attribute(html,'meta',/property=["']og:title["']/,'content'),title,path)
   assert.equal(attribute(html,'link',/rel=["']canonical["']/,'href'),canonical)
   assert.equal(attribute(html,'meta',/property=["']og:url["']/,'content'),canonical)
   assert.equal(attribute(html,'link',/hreflang=["']en(?:-\w+)?["']/i,'href'),origin+en)
   assert.equal(attribute(html,'link',/hreflang=["']de(?:-\w+)?["']/i,'href'),origin+de)
   const schemas=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
   assert.ok(schemas.length,path)
   for(const [,raw] of schemas)assert.match(JSON.stringify(JSON.parse(raw)),/schema\.org/)
  }
 }
})

test('homepage displays only eligible free offers, with full prices on examples and in metadata',async()=>{
 const {get,env}=await setup()
 for(const enabled of [true,false]){
  env.FIRST_CARD_FREE=enabled?'yes':'no'
  for(const [en,de] of pages){
   for(const path of [en,de]){
    const html=await publicBody(await get(path),'text/html')
    const pricing=html.match(/<p (?:id="shopPrice"|class="price")>(.*?)<\/p>/)?.[1]
    const description=attribute(html,'meta',/name="description"/,'content')
    const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph']
    const offers=graph.find(item=>item['@type']==='Service').offers
    assert.equal(attribute(html,'meta',/property="og:description"/,'content'),description)
    assert.equal(graph.find(item=>item['@type']==='WebPage').description,description)
    assert.deepEqual(offers.map(item=>item.price),enabled?['1.99','0.00']:['1.99'])
    if(en==='/'){
     if(enabled)assert.match(pricing,path===en?/first card is free with a Google account\.<\/strong>$/:/erste Karte pro Google-Konto ist gratis\.<\/strong>$/)
     else assert.match(html,/<p id="shopPrice" hidden><\/p>/)
    }else assert.match(pricing,/CHF 1\.99/)
    assert.match(html,path===en?/before we create the card/:/Erst dann erstellen wir die Karte|bevor wir die Karte erstellen/)
    assert.doesNotMatch(html,/Preview before you pay|Erst ansehen, dann bezahlen/)
    if(enabled){
     const offer=path===en?/first card is free with a Google account.*Then CHF 1\.99 per card/:/erste Karte pro Google-Konto ist gratis.*Danach CHF 1\.99 pro Karte/
     if(en!=='/')assert.match(pricing,offer)
     assert.match(description,offer)
    }else assert.doesNotMatch(html,/\bfree\b|gratis/i)
   }
  }
 }
})

test('language preferences cannot override an explicit URL or leak into later responses',async()=>{
 const {get}=await setup()
 for(const [path,preference,lang] of [['/?lang=de','en','de'],['/?lang=en','de','en'],['/',null,'en']]){
  const headers=preference?{cookie:'dm-lang='+preference,'Accept-Language':preference}:{}
  const page=await get(path,headers)
  const html=await publicBody(page,'text/html')
  assert.equal(attribute(html,'html',/./,'lang')?.split('-')[0],lang)
  assert.match(page.headers.get('cache-control'),/no-store/)
 }
})

test('public HTML and Markdown negotiate on Accept and never include the signed-in customer',async()=>{
 const {env,get}=await setup()
 const session='a'.repeat(43),cookie='__Host-dearly-session='+session
 await env.DB.prepare('INSERT INTO customer_sessions(token_hash,owner,email,name,expires) VALUES (?,?,?,?,?)')
  .bind(createHash('sha256').update(session).digest('base64url'),'google:fixture','customer@example.test','Fixture Customer',Date.now()+60000).run()
 assert.equal((await (await get('/api/config',{cookie})).json()).account.name,'Fixture Customer')
 for(const path of ['/','/cards/birthday']){
  for(const [Accept,type] of [['text/markdown','text/markdown'],['text/html','text/html'],['*/*','text/html']]){
   const response=await get(path,{cookie,Accept})
   const body=await publicBody(response,type)
   assert.match(response.headers.get('vary')||'',/(?:^|,)\s*Accept\s*(?:,|$)/i)
   assert.match(body,/Dear Memori/)
   if(type==='text/markdown'){
    assert.match(body,/^# /m)
    assert.doesNotMatch(body,/<(?:html|script)\b/i)
   }
  }
 }
})

test('crawler files advertise only live, canonical public pages and keep API and login paths off limits',async()=>{
 const {get}=await setup()
 const robots=await publicBody(await get('/robots.txt'),'text/plain')
 assert.ok(robots.includes('Sitemap: '+origin+'/sitemap.xml'))
 const groups=robots.split(/\r?\n\s*\r?\n/)
 const basic=groups.find(group=>/^User-agent:\s*\*\s*$/im.test(group))
 const search=groups.find(group=>/^User-agent:\s*OAI-SearchBot\s*$/im.test(group))||basic
 for(const group of new Set([basic,search])){
  assert.match(group,/^Content-Signal: search=yes, ai-train=no$/im)
  assert.match(group,/^Disallow:\s*\/api\//im)
  assert.match(group,/^Disallow:\s*\/auth\//im)
  assert.doesNotMatch(group,/^Disallow:\s*\/\s*$/im)
 }
 const sitemap=await publicBody(await get('/sitemap.xml'),'application/xml')
 const urls=[...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(([,url])=>url)
 assert.deepEqual(urls.sort(),pages.flatMap(([en,de])=>[origin+en,origin+de]).sort())
 const guide=await publicBody(await get('/llms.txt'),'text/plain')
 assert.match(guide,/Dear Memori/)
 assert.match(guide,/approve the story and design plan.*before we create the card.*same draft without paying again/)
 assert.ok(guide.includes(origin+'/cards/birthday'))
 assert.ok(guide.includes(origin+'/?lang=en#create/new'))
 assert.doesNotMatch(sitemap+guide.replace(origin+'/?lang=en#create/new',''),/\/(?:api\/|auth\/|impressum|card(?:[?#<\s]|$))|#(?:card|order|create)\/|[?&](?:signin|stripe)=/)
})

test('only the live homepage renders a valid Google Search Console verification tag',async()=>{
 const proof='test-proof-for-a-brand-account'
 const {get}=await setup({GOOGLE_SITE_VERIFICATION:proof})
 for(const path of ['/','/?lang=de']){
  const html=await (await get(path)).text()
  assert.equal(attribute(html.split('</head>')[0],'meta',/name="google-site-verification"/,'content'),proof)
 }
 for(const path of [...files,'/cards/travel'])assert.ok(!(await (await get(path)).text()).includes(proof))
 const bad=await setup({GOOGLE_SITE_VERIFICATION:proof+'"><script>'})
 assert.doesNotMatch(await (await bad.get('/')).text(),/google-site-verification/)
})

test('IndexNow answers only for the configured key on the trusted origin',async()=>{
 const {env,get}=await setup()
 const path='/'+key+'.txt'
 const response=await get(path)
 assert.equal(response.status,200)
 assert.match(response.headers.get('content-type'),/^text\/plain/)
 assert.equal((await response.text()).trim(),key)
 assert.equal((await get('/'+'b'.repeat(32)+'.txt')).status,404)
 for(const resource of [path,...files,'/cards/birthday'])assert.equal((await get('https://untrusted.example'+resource)).status,404)
 delete env.INDEXNOW_KEY
 assert.equal((await get(path)).status,404)
})

test('HEAD serves metadata without page contents or a session cookie',async()=>{
 const {get}=await setup()
 for(const path of ['/','/cards/birthday',...files]){
  const head=await get(path,{},'HEAD')
  assert.equal(head.status,200,path)
  assert.equal(head.headers.get('content-type'),(await get(path)).headers.get('content-type'),path)
  assert.equal(head.headers.get('set-cookie'),null)
  assert.equal(await head.text(),'',path)
 }
})

test('reader, account API, OAuth failures and sandbox links remain unindexable',async()=>{
 const {get}=await setup()
 for(const [path,status] of [['/card',200],['/api/config',200],['/auth/invalid?code=private-code',404],['/?stripe=test',200],['/impressum',200]]){
  const response=await get(path)
  assert.equal(response.status,status,path)
  assert.match(response.headers.get('x-robots-tag')||'',/noindex/,path)
  assert.match(response.headers.get('cache-control')||'',/no-store/,path)
  assert.doesNotMatch(await response.text(),/private-code/)
 }
})

test('private sites, invitation previews and test checkouts do not publish discovery content',async()=>{
 for(const config of [{DEARLY_MODE:'private'},{DEARLY_MODE:'walkthrough',PUBLIC_PREVIEW:'yes'},
  {STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture'}]){
  const {get}=await setup(config)
  const robots=await get('/robots.txt')
  if(robots.ok){
   const body=await robots.text()
   assert.match(body,/^Disallow:\s*\/\s*$/im)
   assert.doesNotMatch(body,/Sitemap:/i)
  }else assert.ok(robots.status>=400&&robots.status<500)
  for(const path of ['/sitemap.xml','/llms.txt','/cards/birthday','/'+key+'.txt']){
   const response=await get(path)
   assert.ok(response.status>=400&&response.status<500,path)
   assert.ok(!(await response.text()).includes(key))
  }
  const page=await get('/')
  if(page.ok)assert.match(page.headers.get('x-robots-tag')||'',/noindex/)
 }
})

test('email-enabled storefronts advertise both methods without publishing web configuration',async()=>{
 const apiKey='AIza'+'z'.repeat(35)
 const {get}=await setup({AUTH_LIMITER:{limit:async()=>({success:true})},FIREBASE_PROJECT_ID:'example-project',FIREBASE_WEB_API_KEY:apiKey})
 for(const path of ['/','/?lang=de','/cards/birthday','/karten/geburtstag','/llms.txt']){
  const body=await (await get(path)).text()
  assert.match(body,/email or Google|E-Mail oder mit Google/)
  assert.doesNotMatch(body,/Google account|Google-Konto/)
  assert.ok(!body.includes(apiKey))
 }
})
