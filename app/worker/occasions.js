import {firstCardOffer} from '../public/make/pricing.js'

// Public sample stories. The cover and film stay in the existing gallery.
export const occasions = [
 {
  id:'cake',
  en:{
   path:'/cards/birthday',label:'Birthday cards',title:'Personalized digital birthday cards | Dear Memori',
   teaser:'See how a dropped cake becomes a birthday card. Make one with your own photos.',
   description:'Watch Jo’s birthday card turn a dropped cake into an invitation. Make a funny digital birthday card with your own photos and an inside joke.'
  },
  de:{
   path:'/karten/geburtstag',label:'Geburtstagskarten',title:'Persönliche digitale Geburtstagskarten | Dear Memori',
   teaser:'Schau dir Jos Geburtstagskarte an und gestalte deine eigene mit Fotos.',
   description:'Wie aus einer verunglückten Torte eine Einladung wird, siehst du in Jos Geburtstagskarte. Gestalte deine eigene Karte mit Fotos und einem Insiderwitz.'
  }
 },
 {
  id:'tuesdays',
  en:{
   path:'/cards/thank-you',label:'Thank-you cards',title:'Digital thank-you cards with your photos | Dear Memori',
   teaser:'Make a thank-you card about a small kindness, like Nina’s card for her dad.',
   description:'See how Nina thanks her dad for every Tuesday he spent fixing her flat. Make a digital thank-you card about a small kindness you still remember.'
  },
  de:{
   path:'/karten/danke',label:'Dankeskarten',title:'Digitale Dankeskarten mit eigenen Fotos | Dear Memori',
   teaser:'Gestalte eine persönliche Dankeskarte mit Fotos, wie Nina für ihren Vater.',
   description:'Nina bedankt sich bei ihrem Vater für die Dienstage in ihrer ersten Wohnung. Gestalte eine digitale Dankeskarte mit deinen Fotos und Erinnerungen.'
  }
 },
 {
  id:'ferry',
  en:{
   path:'/cards/travel',label:'Travel postcards',title:'Digital postcards with your travel photos | Dear Memori',
   teaser:'Turn a favourite travel photo or an unexpected detour into a digital postcard.',
   description:'Watch two friends take the wrong ferry in Amalfi. Turn a detour, a favourite photo or an invitation to travel again into a digital postcard.'
  },
  de:{
   path:'/karten/reise',label:'Reisepostkarten',title:'Digitale Postkarten mit Reisefotos | Dear Memori',
   teaser:'Mach aus deinem liebsten Reisefoto eine digitale Postkarte wie die aus Amalfi.',
   description:'Mia und Sam nehmen in Amalfi die falsche Fähre. Schau dir ihre Karte an und gestalte aus deinen Reisefotos eine digitale Postkarte zum Verschicken.'
  }
 },
 {
  id:'stars',
  en:{
   path:'/cards/christmas',label:'Christmas cards',title:'Personalized digital Christmas cards | Dear Memori',
   teaser:'Make a digital Christmas card with family photos and a favourite tradition.',
   description:'Watch Max share a family recipe with his sister in a Christmas card. Make a digital card with your photos, a holiday memory and an invitation.'
  },
  de:{
   path:'/karten/weihnachten',label:'Weihnachtskarten',title:'Persönliche digitale Weihnachtskarten | Dear Memori',
   teaser:'Gestalte mit Familienfotos und Erinnerungen eine digitale Weihnachtskarte.',
   description:'Max schickt seiner Schwester ein altes Familienrezept. Gestalte eine digitale Weihnachtskarte mit Fotos und einer Erinnerung an euer Weihnachtsfest.'
  }
 }
]

const stories = {
 cake:{
  en:{
   heading:'The cake <em>incident.</em>',action:'Make a birthday card',
   story:'Luca gets Jo’s three-layer birthday cake all the way up the stairs. Then the kitchen door sticks. Luckily, Jo has candles and half a tub of ice cream.',
   idea:'Find a photo from the party that still makes you laugh. What did your friend say just before you took it? Start there, then invite them out for another slice.'
  },
  de:{
   heading:'Der Fall <em>der Torte.</em>',action:'Geburtstagskarte gestalten',
   story:'Luca schafft es mit Jos dreistöckiger Geburtstagstorte bis nach oben. Dann klemmt die Küchentür. Zum Glück hat Jo noch Kerzen und eine halbe Packung Glace.',
   idea:'Such ein Foto von der Feier aus, über das ihr heute noch lacht. Was hat das Geburtstagskind kurz davor gesagt? Fang damit an und lade es auf ein Stück Torte ein.'
  }
 },
 tuesdays:{
  en:{
   heading:'Every <em>Tuesday.</em>',action:'Make a thank-you card',
   story:'Every Tuesday, Nina’s dad brought his toolbox and two custard slices to her first flat. When he ran out of things to fix, Nina quietly loosened a cupboard handle.',
   idea:'Think of something they did so often it became part of your week. Describe one ordinary evening and tell them what you looked forward to most.'
  },
  de:{
   heading:'Jeden <em>Dienstag.</em>',action:'Dankeskarte gestalten',
   story:'Jeden Dienstag kam Ninas Vater mit seinem Werkzeugkasten und zwei Cremeschnitten in ihre erste Wohnung. Als alles repariert war, lockerte Nina heimlich einen Schrankgriff.',
   idea:'Was hat dieser Mensch so oft für dich getan, dass es zu deiner Woche gehörte? Beschreib einen ganz gewöhnlichen Abend und erzähl, worauf du dich am meisten gefreut hast.'
  }
 },
 ferry:{
  en:{
   heading:'The wrong <em>ferry.</em>',action:'Make a postcard',
   story:'Mia and Sam took the wrong ferry in Amalfi. Their only guide was a seagull who stole half of Sam’s lunch. Now Sam wants to take the long way round again.',
   idea:'Pick the photo you had to explain when you got home. Tell your travel companion what you thought was happening, then ask where the two of you should go next.'
  },
  de:{
   heading:'Die falsche <em>Fähre.</em>',action:'Postkarte gestalten',
   story:'In Amalfi nahmen Mia und Sam die falsche Fähre. Dann klaute eine Möwe Sam das halbe Mittagessen. Jetzt lädt Sam Mia ein, den Umweg noch einmal zu machen.',
   idea:'Welches Reisefoto musstest du zu Hause erst erklären? Erzähl der Person, die dabei war, was du dir damals gedacht hast. Und frag, wohin ihr als Nächstes fahrt.'
  }
 },
 stars:{
  en:{
   heading:'The orange <em>stars.</em>',action:'Make a Christmas card',
   story:'It’s their first Christmas without Mum. Max sends his sister Anna the recipe for Mum’s orange stars, one handwritten line on the back of an envelope.',
   idea:'Pick a tradition you’d like to share again. Describe the smell of the kitchen or the sound of footsteps on the stairs. End with a simple invitation.'
  },
  de:{
   heading:'Sterne <em>mit Orange.</em>',action:'Weihnachtskarte gestalten',
   story:'Zum ersten Weihnachten ohne ihre Mutter schickt Max seiner Schwester Anna das Rezept für die Orangensterne. Eine Zeile auf einem Briefumschlag, in Mamas Handschrift.',
   idea:'Was würdest du an Weihnachten gern wieder gemeinsam machen? Beschreib, wie es in der Küche roch oder wie die Schritte auf der Treppe klangen. Schliess mit einer Einladung.'
  }
 }
}

const styles = `<style>
.occasion{width:min(89%,1180px);margin:auto}
.occasion header,.occasion footer,.occasion nav,.occasion .translations{display:flex;align-items:center}
.occasion header,.occasion nav{position:static;transform:none;width:auto}
.occasion header{justify-content:space-between;padding:24px 0}
.occasion nav{gap:clamp(14px,3vw,40px);font-size:15px}
.occasion .translations{gap:4px;font-size:13px;font-weight:bold}
.occasion .translations a{padding:12px 6px}
.occasion .translations [aria-current]{color:var(--red)}
.occasion .translations [aria-current]:after{display:none}
.occasion .translations span{color:#b4a596}
.occasion .feature,.occasion .notes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6%}
.occasion .feature{align-items:center;padding:clamp(34px,5vh,80px) 0 clamp(56px,8vh,104px)}
.occasion .feature>div{padding-left:4%;min-width:0}
.occasion .category{display:inline-block;font:clamp(25px,2.2vw,34px)/1.1 Hand,cursive;color:var(--red);transform:rotate(-4deg);margin-bottom:20px}
.occasion h1{font-size:clamp(42px,5.55vw,74px);overflow-wrap:anywhere;hyphens:auto}
.occasion h1 em{display:block}
.occasion p{max-width:27em;margin:24px 0 28px;font-size:clamp(17px,1.4vw,20px)}
.occasion .pill{gap:16px;max-width:100%;text-align:center}
.occasion .pill svg{flex:none}
.occasion .price,.occasion figcaption{font-size:14px;color:#625854;line-height:1.55;margin:14px 0 0}
.occasion .price strong{display:block;color:var(--ink);text-wrap:balance}
.occasion figure{margin:0 auto;width:min(100%,max(320px,57svh),500px);text-align:center}
.occasion video{width:100%;max-width:none;aspect-ratio:4/5;mix-blend-mode:normal;background:var(--paper);border-radius:6px;box-shadow:0 12px 34px #50301724,0 1px 5px #50301720}
.occasion figcaption{margin-top:20px}
.occasion .notes,.occasion .more,.occasion footer{border-top:1px solid var(--line);padding:clamp(42px,6vw,78px) 2%}
.occasion h2{font-size:clamp(34px,3.8vw,58px);hyphens:auto}
.occasion .notes p{font-size:clamp(16px,1.3vw,18px);margin:18px 0 0}
.occasion .related{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:34px}
.occasion .related a{display:flex;align-items:center;gap:18px;font:800 clamp(18px,1.52vw,22px)/1.15 var(--type);min-width:0;overflow-wrap:anywhere;hyphens:auto}
.occasion .related img{width:clamp(58px,6.6vw,88px);height:auto;box-shadow:0 4px 12px #50301724;transform:rotate(-3deg)}
.occasion .related a:nth-child(2) img{transform:rotate(3deg)}
.occasion .related a:hover,.occasion footer a:hover{color:var(--red);text-decoration:underline;text-underline-offset:.2em}
.occasion footer{padding-block:26px;gap:8px 26px;flex-wrap:wrap;font-size:14px;color:#625854}
.occasion footer a{padding:8px 0}
.occasion footer a:first-child{margin-right:auto}
@media(max-width:920px){
 .occasion .feature>div{padding-left:0}
 .occasion .pill{padding:0 18px;font-size:15px}
 .occasion .related{gap:14px}
 .occasion .related a{gap:10px;font-size:18px}
}
@media(max-width:760px){
 .occasion header{padding:15px 0}
 .occasion .logo{font-size:clamp(21px,5.8vw,28px)}
 .occasion nav{font-size:13px}
 .occasion .feature,.occasion .notes,.occasion .related{grid-template-columns:minmax(0,1fr);gap:34px}
 .occasion .feature{text-align:center;padding:28px 0 44px}
 .occasion .category{margin-bottom:13px}
 .occasion h1{font-size:clamp(39px,11vw,74px)}
 .occasion p{margin:18px auto 22px;font-size:16px;max-width:26em}
 .occasion .price{margin:12px auto 0;font-size:13px}
 .occasion figure{width:min(92%,400px)}
 .occasion .notes,.occasion .more{padding:38px 0;max-width:30rem;margin:auto}
 .occasion .notes p{max-width:none;margin-top:12px;line-height:1.55;text-wrap:pretty}
 .occasion .related{gap:22px;margin-top:24px}
 .occasion .related a{gap:18px;font-size:clamp(18px,5vw,24px)}
 .occasion .related img{width:64px}
 .occasion footer{justify-content:center;gap:5px 18px}
 .occasion footer a:first-child{margin-right:0}
}
@media(max-width:440px){.occasion .browse{display:none}}
@media(max-width:359px){
 .occasion .pill{padding:0 14px;gap:10px;font-size:14px}
 .occasion .related a{gap:14px;font-size:18px}
}
</style>`

const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12h20m-8-8 8 8-8 8" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const heart = '<svg aria-hidden="true" viewBox="0 0 36 34"><path fill="currentColor" d="M17 33C11 27-6 15 3 6C8 1 15 5 17 11C21-3 34-1 35 9C36 17 24 27 17 33Z"/></svg>'

export function occasionBody(item,lang,{offer,price,email}){
 const t=(en,de)=>lang==='de'?de:en
 const copy=stories[item.id][lang]
 const home='/?lang='+lang
 const cost=String(price).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const pricing=offer?firstCardOffer(lang==='de',cost,false,email).html:
  t(cost+' per card. Three edits included.',cost+' pro Karte. Drei Änderungen inklusive.')
 const switcher=(code,name)=>`<a href="${item[code].path}" lang="${code}" hreflang="${code}" aria-label="${name}"${lang===code?' aria-current="page"':''}>${code.toUpperCase()}</a>`
 const more=occasions.filter(other=>other.id!==item.id).map(other=>
  `<a href="${other[lang].path}"><img width="80" height="100" loading="lazy" src="/gallery/${other.id}/0.webp" alt="">${other[lang].label}</a>`
 ).join('')
 const media='/gallery/'+item.id
 const film=t('English text · No sound','Englischer Text · Ohne Ton')
 return `${styles}
<div class="occasion">
<header>
 <a class="logo" href="${home}" aria-label="Dear Memori ${t('home','Startseite')}">${heart}<span>Dear Memori</span></a>
 <nav aria-label="${t('Main','Hauptmenü')}">
  <a class="browse" href="${home}#gallery">${t('Explore cards','Beispiele')}</a>
  <div class="translations" role="group" aria-label="${t('Language','Sprache')}">${switcher('en','English')}<span aria-hidden="true">/</span>${switcher('de','Deutsch')}</div>
 </nav>
</header>
<main>
 <section class="feature" aria-labelledby="story-title">
  <div>
   <span class="category">${item[lang].label}</span>
   <h1 id="story-title">${copy.heading}</h1>
   <p>${copy.story}</p>
   <a class="pill" href="${home}#create/new">${copy.action} ${arrow}</a>
   <p class="price">${pricing}</p>
  </div>
  <figure>
   <video controls playsinline preload="none" width="800" height="1000" aria-labelledby="story-title film-caption" poster="${media}/0.webp" src="${media}/watch.mp4">
    <a href="${media}/watch.mp4">${t('Watch the film','Video ansehen')}</a>
   </video>
   <figcaption id="film-caption">${film} · ${item.id==='tuesdays'?'1:43':'1:44'}</figcaption>
  </figure>
 </section>
 <div class="notes">
  <section><h2>${t('What to <em>write.</em>','Eine Idee <em>für dich.</em>')}</h2><p>${copy.idea}</p></section>
  <section><h2>${t('How it <em>works.</em>','So <em>geht’s.</em>')}</h2>
   <p>${t((email?'Sign in with email or Google':'Sign in with Google')+', add up to 12 photos and tell your story by voice or text. For paid cards, you pay after you approve the story and design plan, before we create the card. Preview your card and send the link. Your recipient can open it for 30 days without signing in.',
    (email?'Melde dich per E-Mail oder mit Google an':'Melde dich mit Google an')+', füge bis zu 12 Fotos hinzu und erzähl deine Geschichte im Gespräch oder im Chat. Bei kostenpflichtigen Karten bestätigst du zuerst die Geschichte und die Gestaltung. Dann bezahlst du, bevor wir die Karte erstellen. Schau dir die Vorschau an und verschick den Link. Wer ihn bekommt, kann die Karte 30 Tage lang ohne Anmeldung öffnen.')}</p>
  </section>
 </div>
 <section class="more"><h2>${t('More <em>cards.</em>','Weitere <em>Karten.</em>')}</h2><div class="related">${more}</div></section>
</main>
<footer>
 <a href="${home}">${t('Home','Startseite')}</a>
 <a href="${home}#privacy">${t('Privacy','Datenschutz')}</a>
 <a href="${home}#terms">${t('Terms of sale','Verkaufsbedingungen')}</a>
 <a href="/impressum?lang=${lang}">${t('Seller &amp; contact','Impressum')}</a>
</footer>
</div>`
}
