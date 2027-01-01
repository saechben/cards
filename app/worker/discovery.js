import {price,currency,offerEnabled} from './payments.js'
import {emailConfigured} from './auth.js'
import {checkoutMode} from './storefront.js'
import {requestLanguage} from '../public/make/locale.js'
import {firstCardOffer} from '../public/make/pricing.js'
import {occasions,occasionBody} from './occasions.js'

// These are the only pages advertised to search engines. The list never
// reads account data, paid cards, interviews, user templates or query text.
const home={
 en:{path:'/',title:'Personalized digital greeting cards with photos | Dear Memori',
  teaser:'Make an interactive greeting card from your photos and stories.',
  description:'Make an interactive greeting card from your photos and stories. Talk or type, preview the card and share a link. No account needed to open it.'},
 de:{path:'/?lang=de',title:'Persönliche digitale Grusskarten mit Fotos | Dear Memori',
  teaser:'Gestalte aus deinen Fotos und Geschichten eine interaktive Grusskarte.',
  description:'Gestalte aus deinen Fotos und Geschichten eine interaktive Grusskarte. Sprich oder schreib, schau dir die Karte an und verschick sie per Link.'}
}
const pages=[home,...occasions]
const languages=['en','de']
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const response=(request,body,type,extra={})=>new Response(request.method==='HEAD'?null:body,{
 headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'public, max-age=300',...extra}
})

function robots(origin){
 // Repeat exclusions for named crawlers. A more specific group replaces '*'.
 const rules='Content-Signal: search=yes, ai-train=no\nAllow: /\nDisallow: /auth/\nDisallow: /api/\nDisallow: /*?*stripe=\nDisallow: /*?*signin=\n'
 return 'User-agent: *\n'+rules+'\n'+
  ['OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User']
   .map(name=>'User-agent: '+name+'\n').join('')+rules+'\n'+
  'User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: CCBot\nDisallow: /\n\nSitemap: '+origin+'/sitemap.xml\n'
}
function sitemap(origin){
 const entries=pages.flatMap(item=>languages.map(lang=>
  '<url><loc>'+escape(origin+item[lang].path)+'</loc>'+
  alternateLinks(item,origin,'xhtml:link')+'</url>'))
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'+entries.join('\n')+'\n</urlset>\n'
}
function alternateLinks(item,origin,tag='link'){
 return [...languages,'x-default'].map(lang=>'<'+tag+' rel="alternate" hreflang="'+lang+'" href="'+escape(origin+(item[lang]||item.en).path)+'" />').join('\n')
}
function facts(lang,terms){
 const de=lang==='de'
 return de?[
  ['Wie entsteht meine Karte?',(terms.email?'Melde dich per E-Mail oder mit Google an':'Melde dich mit Google an')+' und wähle deine Fotos aus. Erzähl im Sprach- oder Textchat, für wen die Karte ist, was euch verbindet und wie sie aussehen soll. Die KI gestaltet daraus eine Karte, die du vor dem Verschicken prüfen und bis zu dreimal ändern kannst.'],
  ['Was kostet eine Karte?',(terms.offer?(terms.email?'Die erste Karte pro bestätigter E-Mail-Adresse ist gratis. Jede weitere':'Die erste Karte pro Google-Konto ist gratis. Jede weitere'):'Eine digitale Karte')+' kostet '+terms.price+'. Du brauchst kein Abo.'],
  ['Wann bezahle ich?','Bei kostenpflichtigen Karten prüfst du zuerst den Vorschlag für die Geschichte und die Gestaltung. Wenn er dir gefällt, bezahlst du bei Stripe. Erst dann erstellen wir die Karte. Schlägt das Erstellen fehl, kannst du es mit demselben Entwurf ohne weitere Zahlung erneut versuchen.'],
  ['Wie verschicke ich sie?','Schick den Link per Nachricht oder E-Mail. Alle mit dem Link können die Karte ohne Anmeldung öffnen und kopieren. Der Link gilt 30 Tage. Lade die Karte als HTML-Datei herunter, wenn du sie behalten möchtest.'],
  ['Kann ich eine Überraschung verstecken?','Ja. Versteck ein eigenes Bild unter der Briefmarke und schreib eine kleine Nachricht dazu. Ein Tipp auf die Marke verrät die Überraschung.']
 ]:[
  ['How do I make a card?',(terms.email?'Sign in with email or Google':'Sign in with Google')+' and choose your photos. In a voice or text chat, tell us who the card is for, what you remember together and how it should look. AI designs the card for you. Preview it and make up to three changes before you send it.'],
  ['How much does a card cost?',(terms.offer?(terms.email?'Your first card is free when you sign up. Each additional card':'Your first card is free with a Google account. Each additional card'):'One digital card')+' costs '+terms.price+'. There’s no subscription.'],
  ['When do I pay?','For a paid card, you approve the story and design plan first. Then you pay through Stripe before we create the card. If creation fails, you can retry the same draft without paying again.'],
  ['How do I send it?','Send the link by message or email. Anyone with the link can open and copy the card without signing in. The link lasts 30 days. Download the interactive HTML file to keep a copy.'],
  ['Can I hide a surprise?','Yes. Tuck a picture under the stamp and add an optional message. A tap on the stamp reveals it.']
 ]
}
function guide(lang,terms){
 const de=lang==='de'
 const links=occasions.map(item=>'<a href="'+item[lang].path+'">'+escape(item[lang].label)+'</a>').join(' ')
 const questions=facts(lang,terms).map(([q,a])=>'<details><summary>'+escape(q)+'</summary><p>'+escape(a)+'</p></details>').join('')
 return '<section class="wrap sending" aria-labelledby="questions"><div><h2 id="questions">'+
  (de?'Gut zu <em>wissen.</em>':'Before you <em>send.</em>')+'</h2><div class="occasions">'+links+
  '</div></div><div>'+questions+'</div></section>'
}
function markdown(item,lang,origin,terms){
 const de=lang==='de'
 const list=occasions.map(s=>'- ['+s[lang].label+']('+origin+s[lang].path+'): '+s[lang].description)
 const sample=item.id?'['+(de?'Beispielvideo auf Englisch':'Watch the sample in English')+']('+origin+'/gallery/'+item.id+'/watch.mp4)\n\n':''
 const base=origin+'/?lang='+lang
 return '# '+(item.id?item[lang].title:'Dear Memori')+'\n\n> '+item[lang].description+'\n\n'+sample+
  facts(lang,terms).map(([q,a])=>'## '+q+'\n\n'+a).join('\n\n')+
  '\n\n## '+(de?'Kartenbeispiele':'Card examples')+'\n\n'+list.join('\n')+
  '\n\n## Dear Memori\n\n- ['+(de?'Karte gestalten':'Create a card')+']('+base+'#create/new)\n'+
  '- [English]('+origin+'/?lang=en)\n- [Deutsch]('+origin+'/?lang=de)\n'+
  '- ['+(de?'Datenschutz':'Privacy')+']('+base+'#privacy)\n- ['+(de?'Verkaufsbedingungen':'Terms of sale')+']('+base+'#terms)\n'
}

function head(item,lang,origin,terms){
 const {path,title,teaser}=item[lang],url=origin+path
 const description=terms.offer?teaser+' '+firstCardOffer(lang==='de',terms.price,false,terms.email).text:item[lang].description
 const image=origin+(item.id?'/gallery/'+item.id+'/0.webp':'/media/fan.webp')
 const org=origin+'/#organization',site=origin+'/#website',service=origin+'/#service'
 const graph=[
  {'@type':'Organization','@id':org,name:'Dear Memori',url:origin+'/'},
  {'@type':'WebSite','@id':site,name:'Dear Memori',url:origin+'/',inLanguage:languages,publisher:{'@id':org}},
  {'@type':'WebPage','@id':url+'#page',name:title,url,description,inLanguage:lang,image,isPartOf:{'@id':site},about:{'@id':service}},
  {'@type':'Service','@id':service,name:'Dear Memori',url:origin+'/',serviceType:lang==='de'?'Personalisierte digitale Grusskarten':'Personalized digital greeting cards',
   provider:{'@id':org},availableLanguage:languages,
   offers:[{'@type':'Offer',price:(price/100).toFixed(2),priceCurrency:currency.toUpperCase(),name:lang==='de'?'Eine digitale Karte':'One digital card',url},
    ...(terms.offer?[{'@type':'Offer',price:'0.00',priceCurrency:currency.toUpperCase(),name:terms.email?(lang==='de'?'Erste Karte pro E-Mail-Adresse':'First card per email address'):(lang==='de'?'Erste Karte pro Google-Konto':'First card per Google account'),url}]:[])]}
 ]
 const meta=(attr,name,value)=>'<meta '+attr+'="'+name+'" content="'+escape(value)+'">'
 return [
  '<title>'+escape(title)+'</title>',meta('name','description',description),
  '<link rel="canonical" href="'+escape(url)+'">',alternateLinks(item,origin),
  '<link rel="alternate" type="text/markdown" href="'+escape(url)+'">',
  meta('name','robots','max-image-preview:large'),
  ...Object.entries({'og:type':'website','og:site_name':'Dear Memori','og:title':title,'og:description':description,'og:url':url,
   'og:locale':lang==='de'?'de_CH':'en_US','og:image':image,'og:image:alt':item.id?item[lang].label:
    (lang==='de'?'Geburtstagskarte, Reisepostkarte und Weihnachtskarte':'Birthday card, travel postcard and Christmas card')})
   .map(([k,v])=>meta('property',k,v)),
  meta('name','twitter:card','summary_large_image'),meta('name','twitter:image',image),
  '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')+'</script>'
 ].join('\n')
}

// Render the existing app shell once, before the gallery and account scripts run.
// All translated text and labels come from the site's own static data-de fields.
function renderHome(source,lang,origin,terms,googleProof){
 const de=lang==='de'
 const verification=/^[a-zA-Z0-9_-]{20,128}$/.test(googleProof||'')?
  '<meta name="google-site-verification" content="'+googleProof+'">\n':''
 let body=source.replace('<html lang="en">','<html lang="'+lang+'" data-served-lang="'+lang+'">')
  .replace(/<title>[^]*?(?=<link rel="icon")/,()=>verification+head(home,lang,origin,terms)+'\n')
  .replace('<!-- public card guide -->',()=>guide(lang,terms))
  .replace('<p id="shopPrice" hidden></p>',()=>'<p id="shopPrice">'+(terms.offer?
   firstCardOffer(de,terms.price,false,terms.email).html:terms.price+(de?' pro Karte':' per card'))+'</p>')
  .replace('<span id="shopSupport"></span>','<span id="shopSupport"><a href="/impressum?lang='+lang+'">'+(de?'Impressum':'Seller &amp; contact')+'</a></span>')
 if(de)body=body.replace(/(<[^<>]*? data-de="([^"]*)"[^<>]*>)[^<]*(?=<\/)/g,'$1$2')
  .replace(/(aria-label|alt)="[^"]*" data-de-(?:label|alt)="([^"]*)"/g,'$1="$2"')
 return body
}

function prefersMarkdown(request){
 const types=(request.headers.get('Accept')||'').toLowerCase().split(',').map(s=>s.trim())
 const weight=type=>{
  const match=types.find(s=>s.split(';')[0].trim()===type)
  return match?Number(match.match(/;\s*q=([0-9.]+)/)?.[1]??1):0
 }
 return weight('text/markdown')>weight('text/html')
}

export async function discovery(request,env,url){
 const {pathname,origin}=url
 if(pathname!=='/'&&!pathname.startsWith('/cards/')&&!pathname.startsWith('/karten/')&&!pathname.endsWith('.txt')&&pathname!=='/sitemap.xml')return
 if(env.DEARLY_MODE!=='public'||origin!==env.APP_ORIGIN||url.protocol!=='https:')return
 if(!['GET','HEAD'].includes(request.method))return
 const live=checkoutMode(env)==='live'
 if(pathname==='/robots.txt')return response(request,live?robots(origin):'User-agent: *\nDisallow: /\n','text/plain')
 if(!live)return
 if(/^[a-f0-9]{32}$/.test(env.INDEXNOW_KEY||'')&&pathname==='/'+env.INDEXNOW_KEY+'.txt')
  return response(request,env.INDEXNOW_KEY,'text/plain',{'X-Robots-Tag':'noindex'})
 const terms={email:emailConfigured(env),offer:offerEnabled(env,'live'),price:currency.toUpperCase()+' '+(price/100).toFixed(2)}
 if(pathname==='/sitemap.xml')return response(request,sitemap(origin),'application/xml')
 if(pathname==='/llms.txt')return response(request,markdown(home,'en',origin,terms),'text/plain')
 const item=pathname==='/'?home:occasions.find(s=>s.en.path===pathname||s.de.path===pathname)
 if(!item)return
 const lang=item===home?requestLanguage(request):item.de.path===pathname?'de':'en'
 const headers={'Content-Language':lang,'Vary':item===home?'Accept, Accept-Language, Cookie':'Accept','Cache-Control':'private, no-store',
  'Link':'<'+origin+item[lang].path+'>; rel="canonical", <'+origin+'/sitemap.xml>; rel="sitemap"'}
 if(prefersMarkdown(request))return response(request,markdown(item,lang,origin,terms),'text/markdown',headers)
 if(item!==home)return response(request,'<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1">'+head(item,lang,origin,terms)+
  '<link rel="stylesheet" href="/style.css?v=23"></head><body>'+occasionBody(item,lang,terms)+'</body></html>','text/html',headers)
 const shell=await env.ASSETS.fetch(new Request(origin+'/'))
 if(shell.status!==200||!shell.headers.get('content-type')?.includes('text/html'))return shell
 return response(request,renderHome(await shell.text(),lang,origin,terms,env.GOOGLE_SITE_VERIFICATION),'text/html',headers)
}
