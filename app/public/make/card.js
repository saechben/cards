import {paperLayout} from './layout.js'
// Runs in the sender preview, the recipient page and the standalone HTML download.
export function mountKeepsake(host,card,start=0,editing=false,skipEnvelope=false){
 const el=(tag,cls,text)=>{const a=document.createElement(tag);a.className=cls;if(text)a.textContent=text;return a}
 const root=el('div','keepsake '+(['rose','sun','pine','sea'].includes(card.theme)?card.theme:'rose'))
 const postal=card.stationery==='postcard-v1'
 if(postal)root.classList.add('postal')
 if(['serif','sans'].includes(card.lettering))root.classList.add('letter-'+card.lettering)
 const leaf=el('div','paperLeaf'),controls=el('div','leafControls')
 leaf.setAttribute('aria-live','polite')
 const prev=el('button','rewind','Back'),where=el('span','position'),next=el('button','advance')
 controls.append(prev,where,next)
 const stage=postal?el('div','postStage'):leaf
 if(postal)stage.append(leaf)
 root.append(stage,controls);host.replaceChildren(root)
 if(card.motion==='still')root.classList.add('still')
 const de=card.language==='de'
 if(card.language)root.lang=card.language
 const t=(en,german)=>de?german:en
 const still=()=>card.motion==='still'||matchMedia('(prefers-reduced-motion: reduce)').matches
 prev.textContent=t('Back','Zurück')
 let i=start,opened=false
 function address(face,note){
  const row=el('div','postalAddress')
  const name=el('span','addressee',t('To ','An ')+card.name)
  const imprint=el(note?'button':'div','imprint')
  if(!note)imprint.setAttribute('aria-hidden','true')
  // Only static drawing commands go into the stamp. Names and notes use textContent.
  imprint.innerHTML='<svg viewBox="0 0 170 82"><g transform="rotate(6 133 40)"><path fill="currentColor" stroke="currentColor" stroke-width="4" stroke-dasharray="3 3" d="M104 6h58v69h-58z"/><g stroke="var(--paper)" stroke-width="1" fill="none"><path d="M108 10h50v61h-50zM108 50l17-18 17 20 9-9 7 8M108 53q17-4 33 0t17 0m-48 5h31m-17 4h27m-20 4h9"/><circle cx="142" cy="27" r="7" fill="var(--light)" stroke="none"/><path d="M114 22h8m-4-4v8"/></g></g><g stroke="#614933" fill="none" stroke-width="1.25" opacity=".8" transform="rotate(-10 80 38)"><circle cx="86" cy="43" r="25"/><circle cx="86" cy="43" r="21" stroke-dasharray="1 2"/><path d="M1 34q12 6 30 0t31 0M1 41q12 6 30 0t30 0M1 48q12 6 30 0t31 0M1 55q12 6 30 0t33 0M66 36h40M66 50h40M78 44l4-1 4-5 3 5 5 1-5 1-3 4-4-4z"/></g></svg>'
  row.append(name,imprint);face.append(row)
  if(note){
   const ps=el('div','postscript',note)
   ps.hidden=true;face.append(ps)
   imprint.setAttribute('aria-label',t('Hidden note','Geheime Notiz'))
   imprint.setAttribute('aria-expanded','false')
   imprint.onclick=()=>{
    ps.hidden=!ps.hidden
    imprint.setAttribute('aria-expanded',String(!ps.hidden))
   }
  }
 }
 function seal(){
  i=0;opened=false;root.dataset.page=1
  const label=t('Open envelope','Umschlag öffnen')
  const mail=el('button','envelope'),flap=el('span','mailFlap')
  const to=t('For ','Für ')+card.name
  mail.setAttribute('aria-label',label+' · '+to)
  flap.append(el('span',to.length>17?'mailTo longAddress':'mailTo',to))
  mail.append(el('span','lining'),el('span','insert'),el('span','pocket'),flap,el('span','wax','♥'))
  leaf.replaceChildren(mail)
  root.classList.add('sealed')
  prev.hidden=true;where.hidden=true;next.textContent=label
  mail.onclick=()=>next.click()
 }
 async function unseal(){
  const mail=leaf.firstElementChild
  const restore=root.contains(document.activeElement)
  if(!still()&&mail.animate){
   // Pull the actual cover out of the envelope. Keep its controls inert until it settles.
   render()
   const insert=mail.querySelector('.insert')
   insert.inert=true
   const preview=leaf.firstElementChild
   for(const b of preview.querySelectorAll('button')){
    const print=el('span',b.className);print.append(...b.childNodes);b.replaceWith(print)
   }
   insert.append(preview)
   leaf.replaceChildren(mail)
   prev.hidden=true;where.hidden=true;next.textContent=t('Opening…','Öffnet…')
   mail.disabled=next.disabled=true
   mail.classList.add('opening')
   await Promise.allSettled(mail.getAnimations({subtree:true}).map(a=>a.finished))
   if(!mail.isConnected)return
  }
  next.disabled=false
  root.classList.remove('sealed')
  prev.hidden=false;where.hidden=false
  render()
  if(!still())leaf.animate([{transform:'translateY(-13%) rotate(-2deg)',boxShadow:'0 24px 36px #20130c44'},{transform:'none'}],{duration:280,easing:'ease-out'})
  if(restore)next.focus({preventScroll:true})
 }
 function printPhoto(v,j){
   const pic=el('button','printPhoto'),img=el('img','')
   img.src=card.photos[v];img.alt=t('Photo ','Foto ')+(j+1)
   pic.setAttribute('aria-label',t('Enlarge photo ','Foto vergrößern ')+(j+1))
   pic.onclick=()=>{
    const d=el('dialog','enlarged'),close=el('button','',t('Close','Schließen'))
    d.onkeydown=e=>e.stopPropagation()
    close.onclick=()=>d.close();d.onclick=()=>d.close();d.onclose=()=>d.remove()
    d.append(img.cloneNode(),close);root.append(d);d.showModal()
   }
   pic.append(img);return pic
 }
 function design(face,p){
  face.classList.add('bespoke')
  const sheet=el('div','composition')
  const {nodes}=paperLayout(p.html)
  function draw(node){
   if(node.slot==='title')return el('div','setTitle',p.title)
   if(node.slot==='text'){
    if(p.effect==='none')return el('div','setText',p.text)
    const b=el('button','discovery',p.action||t('Open','Öffnen')),text=el('div','setText',p.text)
    b.setAttribute('aria-expanded','false')
    b.onclick=()=>{
     b.replaceChildren(text);b.setAttribute('aria-expanded','true')
     if(!still()){
      for(const path of sheet.querySelectorAll('path')){
       path.setAttribute('pathLength','1')
       path.animate([{strokeDasharray:'1',strokeDashoffset:1},{strokeDasharray:'1',strokeDashoffset:0}],{duration:880,easing:'ease-in-out'})
      }
      const from={lift:'translateY(12px)',ink:'scale(.98)',reverse:'perspective(700px) rotateY(-80deg)'}
      text.animate([{opacity:0,transform:from[p.effect]},{opacity:1,transform:'none'}],{duration:420,delay:sheet.querySelector('path')?660:0,fill:'backwards',easing:'ease-out'})
     }
     b.onclick=null
    }
    return b
   }
   if(node.slot){
    const j=Number(node.slot)-1,print=printPhoto(p.pics[j],j)
    if(p.captions?.[j])print.append(el('span','printCaption',p.captions[j]))
    return print
   }
   if(node.path){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    const line=document.createElementNS(svg.namespaceURI,'path')
    svg.setAttribute('viewBox','0 0 100 60');svg.setAttribute('aria-hidden','true')
    line.setAttribute('d',node.path);svg.append(line);return svg
   }
   const div=el('div','')
   for(const [k,v] of node.style)div.style.setProperty(k,v)
   div.append(...node.children.map(draw))
   return div
  }
  sheet.append(...nodes.map(draw));face.append(sheet)
  if(p.captions){
   const album=el('div','printGroup group'+p.pics.length)
   album.append(...sheet.querySelectorAll('.printPhoto'))
   sheet.append(album);sheet.classList.add('memorySheet')
  }
 }
 // Rotate the front and back about one diagonal, keeping their centres
 // together even while a landscape cover becomes a tall handwritten note.
 function postalTurn(old,face,kind,back,first){
  const front=back?face:old,reverse=back?old:face
  // render() detached the outgoing face. Measure only after it has a width again.
  leaf.prepend(old)
  const w=leaf.clientWidth,from=old.offsetHeight,to=face.offsetHeight
  const duration=first?890:655
  const timing={duration,fill:'both',easing:'cubic-bezier(.44,.02,.25,1)'}
  const turn={...timing,direction:back?'reverse':'normal'}
  const shade='0 8px 18px #24140b50'
  old.inert=true;old.setAttribute('aria-hidden','true')
  leaf.classList.add('inTransit')
  old.classList.add('leaving')
  const anim=[leaf.animate([{height:from+'px'},{height:to+'px'}],timing)]
  const move=(side,frames)=>anim.push(side.animate(frames,turn))
  if(kind==='flip'){
   const tall=first&&reverse.offsetHeight>w
   const frame=(index,side)=>{
    const t=index/32,edge=Math.sin(Math.PI*t)
    const degrees=180*(t-side)
    const tilt=tall?edge*(-22):0
    const scale=1-edge*(tall?.28:.06)
    return {transform:'translateY('+(-edge*2)+'%) rotateZ('+tilt+'deg) rotateY('+degrees+'deg) scale('+scale+')',
     filter:'brightness('+(1-.38*edge)+')',boxShadow:'0 '+(6+edge*14)+'px '+(10+edge*23)+'px #21120961'}
   }
   for(const [side,node] of [front,reverse].entries())move(node,Array.from({length:33},(_,j)=>frame(j,side)))
  }else{
   front.style.zIndex='2'
   if(kind==='fold')front.style.transformOrigin='0 50%'
   const out=kind==='fold'?'rotateY(-91deg)':kind==='fade'?'none':'translateX(-104%) rotate(-5deg)'
   move(front,[{transform:'none',opacity:1,boxShadow:shade},
    {opacity:kind==='fade'?.4:1,offset:.55,boxShadow:'0 19px 34px #24140b47'},
    {transform:out,opacity:0,boxShadow:shade}])
   move(reverse,[{transform:'scale(.945)',filter:'brightness(.76)'},{transform:'none',filter:'brightness(1)'}])
  }
  Promise.allSettled(anim.map(a=>a.finished)).then(()=>{
   old.remove()
   leaf.classList.remove('inTransit')
   for(const a of anim)a.cancel()
   face.style.zIndex='';face.style.transformOrigin=''
  })
 }
 function transition(old,face,kind,back,first){
  if(still()||kind==='still')return
  if(postal)return postalTurn(old,face,kind,back,first)
  // The receiving page stays underneath a rigid leaf rotating about its left edge.
  const timing={duration:first?760:460,easing:'cubic-bezier(.27,.1,.18,1)',direction:back?'reverse':'normal',fill:'both'}
  const top=back?face:old,under=back?old:face
  old.inert=true;old.setAttribute('aria-hidden','true');old.classList.add('leaving')
  leaf.prepend(old)
  old.style.height=face.offsetHeight+'px'
  top.classList.add('turning')
  let frames
  if(kind==='fold'){
   top.style.transformOrigin='0 50%'
   frames=Array.from({length:25},(_,j)=>{
    const a=90*j/24,rise=Math.sin(a*Math.PI/180)
    return {transform:'rotateY(-'+a+'deg)',filter:'brightness('+(1-.32*rise)+')',boxShadow:'0 3px '+(3+26*rise)+'px #40240e40'}
   })
   under.animate([{filter:'brightness(.76)'},{filter:'brightness(1)'}],timing)
  }else if(kind==='flip'){
   const rot=a=>({transform:'rotateY('+a+'deg)',backfaceVisibility:'hidden'})
   frames=[rot(0),rot(-180)]
   under.animate([rot(180),rot(0)],timing)
  }else if(kind==='slide'){
   frames=[{transform:'translateX(0)'},{transform:'translateX(-116%) rotate(-7deg)'}]
  }else frames=[{opacity:1},{opacity:0}]
  const a=top.animate(frames,timing)
  a.onfinish=()=>{
   old.remove();top.classList.remove('turning');top.style.transformOrigin=''
   for(const x of face.getAnimations())x.cancel()
  }
 }
 function render(previous){
  const p=card.pages[i]
  root.dataset.page=i+1
  const face=el('div','paperFace '+p.type)
  if(postal&&i===1)address(face,p.egg)
  if(!postal&&p.type==='cover'&&p.title!==card.name)face.append(el('div','dedication',t('For ','Für ')+card.name))
  if(p.html)design(face,p)
  else {
   if(!postal)face.prepend(el('div','postmark',p.type==='end'?'♥':'✦'))
   if(p.title)face.append(el('div','pageHeading',p.title))
   if(p.pics.length){
    const collage=el('div','collage count'+p.pics.length)
    p.pics.forEach((v,j)=>{if(card.photos[v])collage.append(printPhoto(v,j))})
    face.append(collage)
   }
   if(p.type==='route'){
    const trail=el('button','mapFold'+(opened?' traced':''))
    trail.setAttribute('aria-expanded',opened)
    const drawing=document.createElementNS('http://www.w3.org/2000/svg','svg')
    drawing.setAttribute('viewBox','0 0 320 144');drawing.setAttribute('aria-hidden','true')
    drawing.innerHTML='<g stroke="currentColor" opacity=".18" fill="none" stroke-width="2"><path d="M37 0l44 144M180 144L214 0M260 144l50-144M0 52l320 70M0 123L320 24M72 0l80 144"/><path d="M0 76Q81 16 155 79T320 53" stroke-width="14" opacity=".6"/></g><path class="trailPath" d="M30 109C38 38 183 151 133 68S25 68 108 80S213 136 219 85S252 24 288 36" pathLength="1" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="30" cy="109" r="6" fill="currentColor"/><path d="M288 41C249 14 287 3 288 22C295 3 322 15 288 41" fill="#be342d"/>'
    trail.append(drawing,el('span','mapLabel',opened?p.text:p.action||'Follow the route'))
    trail.onclick=()=>{opened=!opened;render();leaf.querySelector('.mapFold').focus()}
    face.append(trail)
   }else if(p.text)face.append(el('div','pageNote',p.text))
  }
  if(p.egg&&(!postal||i!==1)){
   const egg=el('button','egg','✧')
   egg.setAttribute('aria-label',t('Hidden note','Geheime Notiz'))
   egg.setAttribute('aria-expanded','false')
   egg.onclick=()=>{
    const show=egg.getAttribute('aria-expanded')!=='true'
    egg.setAttribute('aria-expanded',String(show));egg.textContent=show?p.egg:'✧'
    egg.setAttribute('aria-label',show?p.egg:t('Hidden note','Geheime Notiz'))
   }
   face.append(egg)
  }
  if(p.surprise){
   const b=el('button','packageNote',opened?p.surprise:(p.action||t('Unwrap your surprise','Überraschung öffnen')))
   b.setAttribute('aria-expanded',opened)
   b.onclick=()=>{opened=!opened;render();leaf.querySelector('.packageNote').focus()}
   face.append(b)
  }
  if(card.sign&&(card.signOnLetter?i===1:p.type==='end'||p.type==='cover'&&!p.html)){
   const prefix=p.type==='cover'&&!/[,\n]|^from /i.test(card.sign)?t('From ','Von '):''
   face.append(el('div','sender',prefix+card.sign))
  }
  if(postal&&i===0&&!editing){
   face.onclick=e=>{if(!e.target.closest('button'))next.click()}
  }
  const old=leaf.lastElementChild
  leaf.replaceChildren(face);leaf.scrollTop=0
  if(previous!==undefined&&old&&old.animate){
   const from=card.pages[Math.min(previous,i)]
   const first=Math.min(previous,i)===0
   const kind=card.motion&&card.motion!=='auto'?card.motion:postal&&first?'flip':from.turn||(postal?'slide':'fold')
   transition(old,face,kind,previous>i,first)
  }
  where.textContent=(i+1)+' / '+card.pages.length
  prev.disabled=i===0&&(!postal||editing)
  next.textContent=i===0?(postal?t('Turn over','Umdrehen'):t('Open card','Karte öffnen')):p.type==='route'&&!opened?t('Trace route','Weg zeigen'):p.surprise&&!opened?t('Unwrap','Öffnen'):i===card.pages.length-1?t('Open again','Nochmal öffnen'):t('Next page','Weiter')
 }
 function change(n){
  const before=i
  for(const x of leaf.getAnimations({subtree:true}))x.cancel()
  leaf.querySelector('.leaving')?.remove()
  leaf.lastElementChild.classList.remove('turning')
  leaf.lastElementChild.style.transformOrigin=''
  i=n;opened=false;render(before===i||n===0&&before>1?undefined:before)
 }
 prev.onclick=()=>{
  if(leaf.classList.contains('inTransit'))return
  if(postal&&i===0){seal();next.focus({preventScroll:true})}
  else change(Math.max(i-1,0))
 }
 next.onclick=()=>{
  if(leaf.classList.contains('inTransit'))return
  if(root.classList.contains('sealed'))return unseal()
  const p=card.pages[i]
  if((p.type==='route'||p.surprise)&&!opened){opened=true;render()}
  else if(postal&&i===card.pages.length-1)seal()
  else change((i+1)%card.pages.length)
 }
 root.onkeydown=e=>{if(editing||root.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')next.click();if(e.key==='ArrowLeft'&&!prev.hidden)prev.click()}
 if(postal&&!editing&&!skipEnvelope&&start===0)seal()
 else render()
}

export function standalone(delivery,fonts,css,notices){
 const data=JSON.stringify(delivery).replaceAll('<','\\u003c')
 return '<!doctype html><html lang="'+(delivery.language==='de'?'de':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>'+(delivery.language==='de'?'Eine Karte für dich':'A card for you')+' · Dear Memori</title><!--'+notices+'--><style>'+fonts.join('')+css+'body{margin:0;padding:24px 12px;background:#fffcf5}main{max-width:min(100%,65svh);margin:auto}</style><main></main><script>'+paperLayout.toString()+';'+mountKeepsake.toString()+';mountKeepsake(document.querySelector("main"),'+data+')</script></html>'
}
