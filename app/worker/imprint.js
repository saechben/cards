import {checkoutMode,merchant} from './storefront.js'

// Keep contact details out of the app shell, general configuration and static assets.
const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export function imprintPage(request,env){
 const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, noarchive, nosnippet',
  'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'}
 if(env.DEARLY_MODE!=='public'||checkoutMode(env)!=='live')return new Response(null,{status:404,headers})
 if(request.method==='HEAD')return new Response(null,{headers})
 if(request.method!=='GET')return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}})
 const {seller,address,supportEmail}=merchant(env)
 const choice=new URL(request.url).searchParams.get('lang')
 const saved=request.headers.get('Cookie')?.match(/(?:^|;\s*)dm-lang=(de|en)(?:;|$)/)?.[1]
 const de=choice==='de'||choice!=='en'&&(saved?saved==='de':/^de\b/i.test(request.headers.get('Accept-Language')||''))
 const lang=de?'de':'en',other=de?'en':'de'
 const title=de?'Impressum':'Seller &amp; contact'
 const email=escape(supportEmail)
 return new Response(`<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, noarchive, nosnippet">
<title>${title} — Dear Memori</title>
<link rel="stylesheet" href="/style.css?v=21">
<style>
body{padding:clamp(24px,6vw,80px) 24px;line-height:1.55}
.imprint{max-width:38rem;margin:0 auto;overflow-wrap:anywhere}
.imprint a{text-decoration:underline;text-underline-offset:.2em}
.imprint nav{display:flex;position:static;transform:none;gap:1.4rem;flex-wrap:wrap;font-size:.95rem;align-items:center}
.imprint nav a:first-child{margin-right:auto}
.imprint h1{font:normal clamp(48px,9vw,78px)/1.06 Instrument,Georgia,serif;letter-spacing:-.03em;margin:1em 0 .45em}
.imprint address{font-style:normal;font-size:1.12rem;white-space:pre-line}
.imprint address a{display:inline-block;color:var(--red);margin-top:.65em}
.imprint p{max-width:31rem;margin:2.2rem 0;color:#5e5350}
.imprint nav:last-child{padding-top:1.25rem;border-top:1px solid var(--line)}
</style></head>
<body><main class="imprint">
<nav><a href="/?lang=${lang}#story">← Dear Memori</a><a href="/impressum?lang=${other}" lang="${other}">${de?'English':'Deutsch'}</a></nav>
<h1>${title}</h1>
<address><strong>${escape(seller)}</strong><br>${escape(address)}<br><a href="mailto:${email}">${email}</a></address>
<p>${de?'Bei Fragen zu einer Bestellung schick uns bitte die Bestellnummer aus „Meine Karten“. Behalte deinen Kartenlink und deine Zahlungsdaten für dich.':'For help with an order, email us the order number from My cards. Keep your card link and payment details private.'}</p>
<nav><a href="/?lang=${lang}#terms">${de?'Verkaufsbedingungen':'Terms of sale'}</a><a href="/?lang=${lang}#privacy">${de?'Datenschutz':'Privacy'}</a></nav>
</main></body></html>`,{headers})
}
