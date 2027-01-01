const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const homeDE=document.documentElement.lang==='de'
const servedHome=document.documentElement.dataset?.servedLang
const homeTitle=servedHome?document.title:'Dear Memori — '+(homeDE?'Zu viel für eine Nachricht.':'Too much for a text.')
if(homeDE){
 for(const el of all('[data-de]'))el.textContent=el.dataset.de
 for(const el of all('[data-de-label]'))el.setAttribute('aria-label',el.dataset.deLabel)
 for(const el of all('[data-de-alt]'))el.alt=el.dataset.deAlt
 if(!servedHome){
  $('meta[property="og:title"]').content=homeTitle
  for(const meta of all('meta[name="description"],meta[property="og:description"]'))meta.content=$('.intro>p').textContent
 }
}
$('.languages a[lang="'+(homeDE?'de':'en')+'"]').setAttribute('aria-current','true')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const surface=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const themes=homeDE?{
 travel:['Reise','Mia','Post aus Amalfi','Wärst du<br><em>doch hier.</em>','Mia sitzt immer am Fenster. Mit dieser Postkarte lädt Sam sie ein, nächsten Juli wieder nach Amalfi zu fahren.','Postkarte gestalten'],
 birthday:['Geburtstag','Jo','Zum Geburtstag für Jo','Die letzte Kirsche<br><em>gehört dir.</em>','Seit sie sich kennen, teilen sich Jo und Luca an jedem Geburtstag ein Stück Torte in derselben Bäckerei. Morgen gibt’s dort Frühstück für zwei.','Geburtstagskarte gestalten'],
 christmas:['Weihnachten','Liv','Weihnachten in der Hütte','Das Licht<br><em>brennt schon.</em>','Liv kommt zu Weihnachten nach Hause. Ihr Vater schickt ihr vorab einen kleinen Blick in die Hütte.','Weihnachtskarte gestalten']
}:{
 travel:['Travel','Mia','A postcard from Amalfi','Wish you<br><em>were here.</em>','Mia always gets the window seat. Sam’s postcard is also an invitation to go back next July.','Make a postcard'],
 birthday:['Birthday','Jo','A birthday for Jo','The last cherry<br><em>is yours.</em>','Jo and Luca have shared a slice at the same bakery every birthday since they met. Tomorrow, it’s breakfast for two.','Make a birthday card'],
 christmas:['Christmas','Liv','Christmas at the cabin','The lights<br><em>are on.</em>','Liv is coming home for Christmas. Her dad sends a little glimpse of the cabin before she gets there.','Make a Christmas card']
}
const kinds=['travel','birthday','christmas']
const chapters=homeDE?[
 ['Kleine <em>Post.</em>','Ein Tipp auf den Link und schon landet die Karte auf dem Bildschirm.'],
 ['Karte <em>aufklappen.</em>','Beim Aufklappen erwacht die Szene auf der Karte zum Leben.'],
 ['In deinen <em>Worten.</em>',''],
 ['Zum <em>Behalten.</em>','Manche Karten hängen am Kühlschrank. Diese hier kannst du in deinen Fotos speichern und jederzeit wieder ansehen.']
]:[
 ['A little <em>delivery.</em>','They tap a link. A card lands on their screen with their name on the front.'],
 ['Lift the <em>cover.</em>','As the paper unfolds, the scene you picked for them rises from the crease.'],
 ['In your <em>words.</em>',''],
 ['Yours to <em>keep.</em>','Some cards end up on the fridge. Save this one to your camera roll and come back to it anytime.']
]
const notes=homeDE?{
 travel:'„Nächsten Juli wieder an denselben Strand?“ Und schon ist Mia in Gedanken zurück an diesem Nachmittag in Amalfi.',
 birthday:'„Die letzte Kirsche gehört dir.“ Jo weiss sofort, in welcher Bäckerei Luca morgen wartet.',
 christmas:'„Ich hab das Licht für dich angelassen.“ Liv kann das Holzfeuer in der Hütte fast riechen.'
}:{travel:'“Same beach next July?” A few words are enough to take Mia back to that afternoon in Amalfi.',birthday:'“You get the last cherry.” Jo knows exactly which bakery to meet Luca at tomorrow.',christmas:'“The lights are on for you.” Liv can almost smell the wood fire in the cabin.'}
const pin=$('.pin'),journey=$('#journey'),show=$('#screenings'),card=$('#card')
const clamp=x=>Math.min(1,Math.max(0,x)), smooth=x=>x*x*(3-2*x)
let mode,films,theme='travel',chapter=-1,draw,progress=0,raf=0,ready=false
const at=[.175,.465,.685,.938]
$('.steps').innerHTML=chapters.map(([a],i)=>'<button aria-label="'+(homeDE?'Kapitel ':'Chapter ')+(i+1)+' · '+a.replace(/<[^>]+>/g,'')+'"></button>').join('')
$('.chapters').innerHTML=chapters.map(([a,b])=>'<article><h2>'+a+'</h2><p>'+b+'</p></article>').join('')
$('.stage .options').innerHTML=kinds.map(k=>'<button data-theme="'+k+'">'+themes[k][0]+'</button>').join('')
const playLabel=homeDE?'Abspielen':'Play'
show.innerHTML=kinds.map(k=>{
 const [label,,caption,title,copy,cta]=themes[k]
 const action=homeDE?caption+' · Die Pop-up-Karte öffnet sich':label+' pop-up card opening'
 return '<section class="reel wrap" id="'+k+'"><div class="caption"><span class="label">'+caption+'</span><h2>'+title+'</h2><p>'+copy+'</p><button class="link" data-create="'+k+'">'+cta+' →</button></div><div class="projector"><video muted playsinline loop preload="none" width="990" height="846" poster="media/'+k+'.jpg" aria-label="'+action+'" src="media/'+k+'.mp4"></video><button class="play paused">'+playLabel+'</button></div></section>'
}).join('')
function mediaState(video){
 if(films && video.inView && !document.hidden && !document.querySelector('dialog[open]') && !video.byUser && (!reduced.matches || video.opted))video.play().catch(()=>{})
 else video.pause()
}
const videos=all('#screenings video'),watcher=new IntersectionObserver(entries=>{
 for(let e of entries){e.target.inView=e.intersectionRatio>=.38;mediaState(e.target)}
},{threshold:[0,.38,.9]})
videos.forEach(v=>{
 let b=v.nextElementSibling
 function reflect(){b.classList.toggle('paused',v.paused);b.textContent=v.paused?playLabel:'Pause'}
 b.onclick=()=>{v.byUser=!v.paused;v.opted=true;if(v.paused)v.play().catch(()=>{});else v.pause()}
 v.onplay=v.onpause=reflect;watcher.observe(v)
})
function pick(k){
 const person=themes[k][1]
 const first=all('.chapters article')[0]
 first.querySelector('h2').innerHTML=(homeDE?'Für':'For')+' <em>'+person+'.</em>'
 first.querySelector('p').textContent=(homeDE?{
  travel:'Sam schickt Mia einen Link. Sie tippt darauf und eine Postkarte landet auf ihrem Bildschirm.',
  birthday:'Jo hat eine Nachricht von Luca. Ein Tipp auf den Link und schon ist die Geburtstagskarte da.',
  christmas:'Liv tippt auf den Weihnachtsgruss von Papa. Auf ihrem Bildschirm landet eine kleine Karte.'
 }:{travel:'Sam sends Mia a link. She taps it and a postcard lands on her screen.',birthday:'Luca sends a birthday link. Jo taps it and a card lands on the screen.',christmas:'Liv taps a Christmas message from her dad. A little card lands on her screen.'})[k]
 all('.steps button')[0].setAttribute('aria-label',(homeDE?'Post für ':'Delivery for ')+person)
 all('.steps button')[1].setAttribute('aria-label',homeDE?'Karte aufklappen':'Lift the cover')
 const second=all('.chapters article')[1]
 second.querySelector('h2').innerHTML=(homeDE?{travel:'Dieser <em>Sommer.</em>',birthday:'Ihre <em>Bäckerei.</em>',christmas:'Wieder <em>daheim.</em>'}:{travel:'That <em>summer.</em>',birthday:'Their <em>bakery.</em>',christmas:'Back <em>home.</em>'})[k]
 second.querySelector('p').textContent=(homeDE?{
  travel:'Beim Aufklappen taucht der Strand auf, an dem die beiden im Juli jeden Morgen verbracht haben.',
  birthday:'Aus der Karte klappt die Torte, die sie jedes Jahr teilen. Sogar die Kirschen sind da.',
  christmas:'Die Hütte, die ihr Papa gebaut hat, faltet sich auf. Schnee auf dem Dach, Licht in den Fenstern.'
 }:{travel:'The beach where they spent every morning in July rises out of the fold.',birthday:'The cake they split every year, right down to the cherries, rises out of the fold.',christmas:'The cabin her dad built unfolds, with snow on the roof and the lights still on.'})[k]
 theme=k
 all('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.theme===k))
 all('.chapters p')[2].textContent=notes[k]
 const message=homeDE?{
  travel:{title:'Grüsse aus Amalfi',first:'Nächsten Juli wieder an denselben Strand?',last:'Der Fensterplatz ist für dich.  Sam'},
  birthday:{title:'Alles Gute, Jo!',first:'Die letzte Kirsche gehört dir.',last:'Morgen früh in unserer Bäckerei?  Luca'},
  christmas:{title:'Frohe Weihnachten, Liv!',first:'Ich hab das Licht für dich angelassen.',last:'Bis am 23. in der Hütte.  Papa'}
 }[k]:null
 draw=makePaper(card,k,surface,message?{...message,addressee:'Für '+person}:undefined)
 refresh()
}
function locationFor(x){
 const vh=pin.offsetHeight
 return window.scrollY+journey.getBoundingClientRect().top+(journey.offsetHeight-vh+.60*vh)*x-.60*vh
}
function go(el){scrollTo({top:typeof el==='number'?el:el.getBoundingClientRect().top+scrollY,behavior:reduced.matches?'instant':'smooth'})}
function enter(k){
 if(films){go($('#'+k));return}
 pick(k)
 journey.focus({preventScroll:true})
 if(reduced.matches){setStep(0);go(journey);refresh()}else go(locationFor(at[0]))
}
function seek(i){
 if(reduced.matches){setStep(i);refresh()}
 else go(locationFor(at[i]))
}
function setStep(i){
 if(i===chapter)return
 chapter=i
 all('.steps button').forEach((b,j)=>{b.classList.toggle('passed',j<=i);if(j===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')})
 all('article').forEach((b,j)=>{b.classList.toggle('visible',j===i);b.setAttribute('aria-hidden',j!==i)})
 $('#next').textContent=(homeDE?['Karte öffnen ↓','Gruss lesen ↓','Karte behalten ↓','Noch mal ↺']:['Open the card ↓','Read the note ↓','Keep the card ↓','Open again ↺'])[i]
 $('#save').hidden=i!==3;$('#browse').hidden=i!==3
 $('.sheet').setAttribute('aria-label',$('#next').textContent)
}
function update(){
 if(mode!=="story" || !draw)return
 const top=journey.getBoundingClientRect().top,vh=pin.offsetHeight
 progress=clamp((vh*.60-top)/(journey.offsetHeight-.40*vh))
 if(!reduced.matches){
 setStep(progress<.285?0:progress<.54?1:progress<.81?2:3)
 const bounds=[0,.285,.54,.81,1], amount=(progress-bounds[chapter])/(bounds[chapter+1]-bounds[chapter])
 const el=$('.chapters article.visible')
 el.style.setProperty('--shift',(0.56-amount)*64+'px')
 el.style.setProperty('--sway',(0.56-amount)*32+'px')
 }
 else if(chapter<0)setStep(0)
 refresh()
}
function refresh(){
 if(!raf && ready && mode==="story" && !document.hidden && !document.querySelector('dialog[open]'))raf=requestAnimationFrame(frame)
}
function frame(t){
 raf=0
 if(mode!=="story"||document.querySelector('dialog[open]'))return
 if(!reduced.matches&&progress===frame.x&&t-frame.last<31){refresh();return}
 frame.last=t;frame.x=progress
 const bounds=pin.getBoundingClientRect()
 if(bounds.top>innerHeight || bounds.bottom<0)return
 let x=progress
 // Let the card land and rest before the spine starts to move.
 let p=x<.14?x/.14*.23:x<.29?.23+.08*(x-.14)/.15:x<.6?.31+.46*(x-.29)/.31:.77+.23*clamp((x-.6)/.19)
 if(reduced.matches)p=[.28,.6,.98,1][chapter]
 draw(p,reduced.matches?1:t*.00082)
 const keep=reduced.matches?Number(chapter===3):smooth(clamp((x-.80)/.12))
 card.style.transform='translateY('+(-2*keep)+'%) rotate('+(keep*5)+'deg) scale('+(1-.085*keep)+')'
 if(keep){
  const c=card.getContext('2d')
  c.save();c.translate(550,96);c.rotate(-.16);c.scale(3.1*keep,3.1*keep);c.translate(-18,-16)
  c.shadowBlur=6;c.shadowOffsetY=6;c.shadowColor='#67212177';c.fillStyle='#cc3025'
  c.fill(new Path2D($('#heart path').getAttribute('d')));c.restore()
 }
 if(!reduced.matches&&p>.48)refresh()
}
const output=$('#export')
output.querySelector('button').onclick=()=>output.close()
output.onclick=e=>{if(e.target===output)output.close()}
output.onclose=()=>refresh()
function saveImage(renderer,k){
 const tmp=surface(1100,940),ctx=tmp.getContext('2d')
 renderer(.985,1)
 ctx.fillStyle='#fffcf5';ctx.fillRect(0,0,tmp.width,tmp.height)
 ctx.drawImage(card,0,0)
 const a=output.querySelector('a')
 a.href=output.querySelector('img').src=tmp.toDataURL()
 a.download='dearmemori-'+k+'.png'
 output.showModal()
}
$('#save').onclick=()=>{saveImage(draw,theme);refresh()}
$('#next').onclick=$('.sheet').onclick=()=>seek((chapter+1)%4)
all('.steps button').forEach((b,i)=>b.onclick=()=>seek(i))
all('[data-theme]').forEach(b=>b.onclick=()=>pick(b.dataset.theme))
all('[data-show]').forEach(b=>b.onclick=()=>enter(b.dataset.show))
$('.explore').onclick=()=>enter('travel')
$('header .logo').onclick=e=>{
 e.preventDefault()
 if(location.hash!=='#story')location.hash='story'
 else go(0)
}
function kinetic(){
 if(!films)return
 const vh=innerHeight
 const scenes=all('.reel')
 scenes.forEach(scene=>{
  const box=scene.getBoundingClientRect()
  if(box.bottom<0||box.top>vh)return
  const lines=scene.querySelectorAll('.caption>*')
  lines.forEach((el,i)=>{
   const distance=box.top/vh
   const x=clamp((distance-.025*i)*1.6)
   const f=reduced.matches?0:Math.min(1,distance<0?distance*.85:smooth(x))
   el.style.translate=(-f*(18+9*i))+'px '+(f*(54+20*i))+'px'
   el.style.opacity=1-Math.max(0,f)*.92
  })
 })
}
function route(){
 if(/^#(create|order|card|privacy|terms|profile|login|login-error|account|purchase|cancel)(\/|$)/.test(location.hash)){
  mode='creator';films=false;videos.forEach(mediaState);return
 }
 if(['#words','#photo','#letter'].includes(location.hash))history.replaceState(null,'','#story')
 const onShelf=location.hash==='#gallery',how=location.hash==='#how'
 for(const a of all('header .languages a'))a.href='?lang='+a.lang+(onShelf||how||location.hash==='#films'?location.hash:'')
 films=location.hash==='#films'
 mode=films?'films':'story'
 document.body.dataset.mode=mode
 $('.shorts').hidden=films
 show.hidden=!films;journey.hidden=mode!=="story"
 all('header nav a[href^="#"]').forEach(a=>{if(a.hash===(onShelf||mode==='films'?'#gallery':location.hash))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
 $('.explore span').textContent=homeDE?(films?'Videos ansehen':'Beispiel öffnen'):films?'Watch the cards':'Open a sample'
 document.title=onShelf||films?'Dear Memori — '+(homeDE?'Karten entdecken':'Explore cards'):homeTitle
 if(films)show.scrollIntoView({block:'start'})
 else if(how)$('#how').scrollIntoView()
 else if(!onShelf)scrollTo(0,0)
 videos.forEach(mediaState)
 if(mode==='story'){pick('travel');setStep(0);update()}
 kinetic()
 if(onShelf)requestAnimationFrame(()=>$('#gallery').scrollIntoView())
}
all('[data-create]').forEach(b=>b.onclick=()=>{location.hash='create/new'})
addEventListener('hashchange',route)
addEventListener('resize',()=>{update();kinetic()})
addEventListener('scroll',()=>{headerSurface();update();kinetic()},{passive:true})
document.addEventListener('visibilitychange',()=>{videos.forEach(mediaState);refresh()})
reduced.onchange=()=>{videos.forEach(mediaState);update();kinetic()}
history.scrollRestoration='manual'
route()
document.fonts.load('36px Hand').finally(()=>{ready=true;update()})

// Keep the wordmark against paper once artwork or examples start to pass beneath it.
function headerSurface(){
 if(window.scrollY>18){
  if(document.body.dataset.scrolled===undefined)document.body.dataset.scrolled=''
 }
 else delete document.body.dataset.scrolled
}
headerSurface()

// Flight is a short enhancement. Until the separate strip loads, the still includes the whole bird.
const delivery=$('.delivery')
if(!reduced.matches&&delivery&&typeof Image!=='undefined'){
 const strip=new Image()
 strip.src='/media/flight.webp'
 strip.decode().then(()=>{
  const fly=()=>{if(!reduced.matches&&!document.hidden)delivery.classList.add('airborne')}
  delivery.addEventListener('animationend',e=>{if(e.animationName==='beat')delivery.classList.remove('airborne')})
  delivery.addEventListener('pointerenter',fly)
  reduced.addEventListener('change',()=>delivery.classList.remove('airborne'))
  fly()
 }).catch(()=>{})
}
