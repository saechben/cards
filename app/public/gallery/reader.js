;(async()=>{
await sampleCatalog
const $=q=>document.querySelector(q),shelf=$('.shelf'), reader=$('#reader'),zoom=$('#detailView')
const leaf=$('#leaf'), picture=leaf.querySelector('img'),spots=$('#spots'), switcher=$('#switchView'),playback=$('#playback'),pager=$('#pager')
const next=$('#nextLeaf'),previous=$('#prevLeaf'),dots=$('.leafDots'),hint=$('#filmStatus')
const de=document.documentElement.lang==='de'
const labels=de?['Titelseite','Erstes Geschenk','Erstes Geschenk auspacken','Zweites Geschenk','Einladung','Fotoalbum','Brief']:
 ['Cover','First gift','Opening the first gift','Second gift','Invitation','Photo album','Letter']
const prompts=de?['Karte öffnen','Auspacken','Nächstes Geschenk','Auspacken','Fotos ansehen','Brief lesen','Erneut öffnen']:
 ['Open card','Unwrap','Next gift','Unwrap','See photos','Read the letter','Open again']
const categories=new Map([['Travel','Reise'],['Christmas','Weihnachten'],['Birthday','Geburtstag'],['Thank you','Dankeschön'],['Funny','Lustig'],['Heartfelt','Von Herzen']])
const category=value=>de?categories.get(value)||value:value
const prefers=matchMedia('(prefers-reduced-motion: reduce)')
let story,page=0,player,swipe,ignoreClick=false
const url=file=>'gallery/'+story.id+'/'+file
const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
function button(text,label,css,fn){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.className=css
 if(label)b.setAttribute('aria-label',label)
 b.onclick=fn
 return b
}
for(const [i,s] of stories.entries()){
 const tile=document.createElement('div')
 tile.className='shelfItem';tile.dataset.tone=s.tone
 tile.style.setProperty('--angle',[-3.4,2.4,-2.3,3.2][s.slot]+'deg')
 const cover=button('',de?s.title+' öffnen':'Open '+s.title,'jacket',()=>open(s,false))
 cover.innerHTML='<img alt="" width="800" height="1000" loading="lazy" src="gallery/'+s.id+'/0.webp">'
 const info=document.createElement('div')
 const tag=document.createElement('span'),title=document.createElement('h3')
 tag.className='shelfTag';tag.textContent=category(s.occasion)+' · '+category(s.tone)
 title.textContent=s.title;info.append(tag,title)
 const actions=document.createElement('div');actions.className='tileActions'
 const watch=button(de?'Video':'Watch',(de?s.title+' ansehen':'Watch '+s.title)+' · '+clock(s.seconds),'watchButton',()=>open(s,true))
 watch.insertAdjacentHTML('beforeend','<span>'+clock(s.seconds)+'</span>')
 actions.append(watch,button(prompts[0],de?s.title+' lesen':'Read '+s.title,'link',()=>open(s,false)))
 tile.append(cover,info,actions);shelf.append(tile)
}
const filters=[...document.querySelectorAll('button[data-tone]')]
filters.forEach(b=>b.onclick=()=>{
 filters.forEach(x=>x.setAttribute('aria-pressed',x===b))
 for(const item of shelf.children)item.hidden=b.dataset.tone!=='All'&&item.dataset.tone!==b.dataset.tone
})
function endFilm(){
 if(player){player.pause();player.removeAttribute('src');player.load();player.remove();player=null}
}
function open(s,watch){
 // The previous dialog's close event may still be queued.
 endFilm()
 story=s;page=0;ignoreClick=false;swipe=undefined
 $('#bookName').textContent=s.title;$('.byline').textContent=s.label;$('.summary').textContent=s.deck
 reader.showModal()
 if(watch)movie();else display(0,false)
}
function detail(title,body){
 if(player)player.pause()
 $('#detailName').textContent=title
 $('#detailBody').replaceChildren(body)
 zoom.showModal()
}
function photograph(i){
 const image=new Image()
 image.alt=story.captions[i];image.src=url('photo'+i+'.webp')
 detail(story.captions[i],image)
}
function secret(){
 const p=document.createElement('p');p.className='postscript';p.textContent=story.extra;detail('P.S.',p)
}
function display(index,animate=true){
 const before=page
 endFilm()
 reader.classList.remove('watching')
 page=index
 leaf.hidden=pager.hidden=false;playback.hidden=true
 switcher.textContent=page?(de?'Ab hier ansehen':'Watch from here'):(de?'Video ansehen · ':'Watch the film · ')+clock(story.seconds)
 hint.textContent=page===5?(de?'Tippe auf ein Foto, um es zu vergrössern.':'Tap a photo to see it up close.'):
  page===6?(de?'Noch eine Kleinigkeit … tipp auf das Herz.':'One last thing… try the heart.'):''
 const old=picture.src
 picture.src=url(page+'.webp');picture.alt=story.text[page]
 if(page<6){const preload=new Image();preload.src=url((page+1)+'.webp')}
 picture.getAnimations().forEach(a=>a.cancel())
 if(!prefers.matches&&animate&&before!==index){
  const reveal=before===index-1&&(page===2||page===4)
  const keyframes=reveal?[{transform:'translateY(12%) scale(.72) rotate(-5deg)',opacity:.1},{transform:'translateY(-1%) scale(1.02)',opacity:1,offset:.77},{transform:'none'}]:[{transform:'rotateY('+(before<index?-74:74)+'deg)',opacity:.25},{transform:'rotateY(0)',opacity:1}]
  picture.animate(keyframes,{duration:reveal?550:420,easing:'ease-out'})
  if(reveal){
   const parts=[-1,1]
   for(const side of parts){
    const sheet=Object.assign(new Image(),{src:old,alt:''})
    sheet.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;clip-path:inset(0 '+(side<0?'50% 0 0':'0 0 50%')+')'
    leaf.append(sheet)
    const a=sheet.animate([{transform:'none'},{transform:'translateX('+side*75+'%) rotate('+side*15+'deg)',opacity:0}],{duration:480,easing:'ease-in',fill:'forwards'})
    a.onfinish=()=>sheet.remove()
   }
  }
 }
 // Remember which control had focus before replacing or disabling it.
 const active=document.activeElement,wasDot=dots.contains(active),wasSpot=spots.contains(active)
 next.textContent=prompts[page]
 previous.disabled=page===0
 dots.replaceChildren(...labels.map((v,i)=>{
  const dot=button('',v,i<=page?'seen':'',()=>{display(i);dots.children[i].focus()})
  if(i===page)dot.setAttribute('aria-current','step')
  return dot
 }))
 spots.replaceChildren()
 if(page===5)story.captions.forEach((v,i)=>{
  let b=button('',de?v+' vergrössern':'Enlarge '+v,'photo',()=>photograph(i))
  b.style.left=i%2?'52%':'8%';b.style.top=i<2?'17%':'56%';spots.append(b)
 })
 else if(page===6)spots.append(button('',de?'Versteckte Nachricht':'A hidden note','petal',secret))
 else spots.append(button('',de?prompts[page]:prompts[page]+' on the card',page===1||page===3?'parcel':'whole',()=>advance()))
 if(wasDot)dots.children[page].focus()
 else if(wasSpot)(spots.firstElementChild||next).focus()
 else if(active===previous&&previous.disabled)next.focus()
}
function advance(){display((page+1)%7)}
function back(){if(page)display(page-1)}
previous.onclick=back;next.onclick=advance
function timeOf(i){return story.durations.slice(0,i).reduce((a,b)=>a+b,0)}
function current(){
 if(!player)return page
 let i=0
 while(i<6&&player.currentTime>=timeOf(i+1))i++
 return i
}
function movie(){
 reader.classList.add('watching')
 leaf.hidden=pager.hidden=true;playback.hidden=false
 const here=de?'Diese Seite öffnen':'Open this page'
 hint.textContent='';switcher.textContent=here
 const video=document.createElement('video');player=video
 video.setAttribute('aria-label',story.title+(de?' · Video ohne Ton':' · silent card film'))
 video.controls=true;video.playsInline=true;video.muted=true
 video.poster=url(page+'.webp')
 video.src=url('watch.mp4')
 playback.append(video)
 if(page)video.currentTime=timeOf(page)+.86
 const label=()=>{if(player===video)switcher.textContent=video.ended?(de?'Letzte Seite lesen':'Read the last page'):here}
 video.addEventListener('ended',label)
 video.addEventListener('seeked',label)
 video.addEventListener('play',()=>{if(player===video){label();hint.textContent=''}})
 video.addEventListener('error',()=>{
  if(player===video)hint.textContent=de?'Das Video ist gerade nicht verfügbar. Öffne diese Seite zum Weiterlesen.':'The video is unavailable. Open this page to keep reading.'
 })
 video.play().catch(e=>{
  if(player===video&&!video.error&&e.name!=='AbortError')hint.textContent=de?'Starte das Video oder öffne diese Seite, um in Ruhe zu lesen.':'Use the play control or open this page to read at your own pace.'
 })
}
switcher.onclick=()=>player?display(current(),false):movie()
$('#showText').onclick=()=>{
 const full=document.createElement('div')
 story.text.forEach((v,i)=>{
  const title=document.createElement('h3'),p=document.createElement('p')
  title.textContent=labels[i];p.textContent=v;full.append(title,p)
 })
 detail(story.title,full)
}
for(const el of [reader,zoom]){
 el.querySelector('.dismiss').onclick=()=>el.close()
 el.addEventListener('click',e=>{if(e.target===el){
 const b=el.getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)el.close()
 }})
}
reader.onclose=()=>{
 if(reader.open)return
 endFilm();spots.replaceChildren();dots.replaceChildren();swipe=undefined
}
reader.addEventListener('keydown',e=>{
 if(player||zoom.open)return
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();e.key==='ArrowRight'?advance():back()}
})
leaf.addEventListener('touchstart',e=>{swipe=e.touches[0];ignoreClick=false},{passive:true})
leaf.addEventListener('touchend',e=>{
 if(!swipe)return
 const d=e.changedTouches[0].clientX-swipe.clientX,y=e.changedTouches[0].clientY-swipe.clientY
 if(Math.abs(d)>48&&Math.abs(d)>Math.abs(y)*1.3){ignoreClick=true;d<0?advance():back();setTimeout(()=>ignoreClick=false,350)}
 swipe=undefined
},{passive:true})
leaf.addEventListener('click',e=>{if(ignoreClick){e.preventDefault();e.stopPropagation()}},true)
window.addEventListener('hashchange',()=>{zoom.close();reader.close()})
if(location.hash==='#gallery')requestAnimationFrame(()=>$('#gallery').scrollIntoView())
})()
