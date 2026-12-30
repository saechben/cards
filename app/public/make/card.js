import {mountDirect,standaloneDirect} from './direct-reader.js'
import {normalizeScene} from './scene.js'
import {printScene,printSlip} from './scene-render.js'
import {normalizeChoreography} from './choreography.js'
import {envelopePose} from './arrivals.js'
import {contextTurn} from './context-turn.js'
import {paperLayout} from './layout.js'
// Runs in the sender preview, the recipient page and the standalone HTML download.
export function mountKeepsake(host,card,start=0,editing=false,skipEnvelope=false){
 if(card.direct)return mountDirect(host,card)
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
 // This renderer is also serialized into the offline card. Keep the ink
 // drawings self-contained and choose only from known layout variants.
 const look=postal&&card.design||{}
 const scene=postal&&normalizeScene(card.scene)
 if(scene)root.style.setProperty('--wax',scene.accent)
 const cue=postal&&!editing&&card.motion==='auto'&&normalizeChoreography(card.choreography,card.pages.length)
 let landing
 const cover=['poster','split','print'].includes(look.cover)?look.cover:null
 const album=['story','stack','strip'].includes(look.album)?look.album:null
 const turn=['slide','fade','fold','flip'].includes(look.turn)?look.turn:null
 // One letterpress mark can travel from the seal to the stamp. Skip
 // placeholders such as "For you" and never interpolate names into SVG.
 const recipient=String(card.name||'').trim()
 const initial=/^(you|dich|euch|du|ihr)$/i.test(recipient)?'':recipient.match(/[\p{L}\p{N}]/u)?.[0]||''
 const sealMark=Array.from(initial.toUpperCase())[0]||'✦'
 function monogram(cls){
  const mark=el('span',cls,sealMark)
  mark.setAttribute('aria-hidden','true')
  return mark
 }
 const artwork=postal&&typeof card.artwork==='string'&&card.artwork.length<=1400&&/^M[MLQCZ0-9.,\s]+$/.test(card.artwork)?card.artwork:null
 const drawings={
  route:[
   'M5 51 35 17 58 45 87 8 130 53M44 58 72 26M25 29l8 1 4-6 7 6M73 27l8-3 5 5 4-7 9 2M4 57l47 1m53-2 48 1M9 61h17m97 1h16M138 51V24m0 1 15 4-15 6',
   'M48 22a8 8 0 1 1 16-2M105 15q5-4 9 0 3-6 9-5M117 23q4-3 7 0 3-4 8-4M23 70q-7-8-10 0 3 6 10 1',
   'M28 70C49 76 101 69 83 58S77 40 95 43Q115 51 135 45'
  ],
  botanical:[
   'M7 68C33 56 68 69 101 35Q115 21 148 15M33 62C17 58 22 42 13 40Q35 40 33 62ZM56 59Q43 48 48 23 64 37 56 59ZM61 58Q80 52 93 66 77 74 61 58ZM88 46Q75 29 89 9 98 33 88 46ZM103 35Q118 25 139 41 117 45 103 35ZM118 23Q118 9 135 6Q134 18 118 23Z',
   'M38 61 34 31m1 13-9-11m10 17 5-12M32 29a3 3 0 1 1 6-1 3 3 0 0 1-6 1M21 31a3 3 0 1 1 6 0 3 3 0 0 1-6 0M39 36a3 3 0 1 1 6 0 3 3 0 0 1-6 0M128 19l21 8M147 27a4 4 0 1 1 8 0 4 4 0 0 1-8 0M57 56 52 36M87 44 89 23M108 35l19 3M66 59l15 5'
  ],
  waves:[
   'M8 50q9-4 18 0t18 0t18 0M53 46h52l-11 12H64zM77 46V7L54 40q9-3 23 0M82 13q15 9 18 28l-18-1zM108 49q6-3 16 1t23 0M4 60q11-6 22 0t22 0 22 0 22 0 22 0 22 0 20 0M40 69q11-5 22 0t22 0 22 0 22 0',
   'M14 44a15 15 0 0 1 30-3M29 20V12M15 25l-4-6m31 6 5-8M109 18q7-3 12 3 3-9 13-9M128 31q7-4 10 1 4-6 11-5M22 69h6m111 0h9'
  ],
  stars:[
   'M75 5C35 7 33 70 76 72Q103 72 109 45C83 65 54 26 75 5ZM94 10q0 17 14 18-14 3-14 16-2-14-14-16 13-2 14-18ZM25 20l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM129 43l3 8 8 3-8 2-3 9-2-9-9-2 9-3z',
   'M39 56v9m-4-5h8M128 13v10m-5-5h10M112 6v5m-2-3h4M147 36v8m-4-4h8M12 52v4m-2-2h4M39 9v5m-2-3h4M81 61h1m-15-6h1m-13-9h1',
   'M18 54Q63 91 127 68M45 10Q75-1 119 11'
  ],
  celebration:[
   'M33 67q44 5 94 0M45 66V39q35-9 70 0V66M45 42q9 21 18 0 8 21 17 0 8 21 17 0 10 21 18 0M46 59q36 5 68 0M62 35V23h5v11m11 0V18h5v16m10 0V23h5v12M56 72h48',
   'M65 19q-6-4 1-10 5 7-1 10M80 14q-6-4 1-11 6 8-1 11M96 19q-6-4 1-10 5 7-1 10M27 29l-8-8m19 4-2-11m-14 25-11-3m123-5 8-9m-18 4 3-12m10 27 12-3M22 55q12 4 11-6t-7-2q2 6 10 10M125 54q0-11 7-3t-3 6l12 6'
  ],
  heart:[
   'M4 55C35 71 75 52 56 37S32 50 80 70C94 61 125 46 118 22S87 8 80 27C63-7 29 13 44 36M85 65C112 49 115 31 109 22M103 52q24-19 31-4t-14 10q-8-6 3-10t32 4',
   'M15 17q2 10 9 11-7 2-9 11-1-8-8-11 7-1 8-11M30 7v9m-4-5h9M139 13l1 7 8 2-8 2-1 8-2-8-7-2 7-2zM51 27q1-8 10-9'
  ]
 }
 function sketch(custom){
  const layer=custom?[custom]:Object.hasOwn(drawings,look.motif)?drawings[look.motif]:null
  if(!layer)return null
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg')
  svg.setAttribute('class','paperDrawing')
  svg.setAttribute('viewBox','0 0 160 80')
  svg.setAttribute('aria-hidden','true')
  layer.forEach((commands,j)=>{
   const path=document.createElementNS(ns,'path')
   path.setAttribute('d',commands)
   if(j===2)path.setAttribute('stroke-dasharray','3 5')
   svg.append(path)
  })
  return svg
 }
 const still=()=>card.motion==='still'||matchMedia('(prefers-reduced-motion: reduce)').matches
 prev.textContent=t('Back','Zurück')
 let i=start,opened=false
 function openStamp(imprint,src,note){
  const popup=el('dialog','stampReveal'),print=el('figure','stampPrint')
  const photo=el('img','stampImage'),back=el('button','stampBack',t('Back to card','Zurück zur Karte'))
  popup.setAttribute('aria-label',t('Under the stamp','Unter der Briefmarke'))
  photo.alt=t('Hidden photo','Verstecktes Foto')
  photo.src=src
  print.append(photo)
  if(note)print.append(el('figcaption','stampCaption',note))
  back.type='button';back.autofocus=true
  back.onclick=()=>popup.close()
  popup.onclick=e=>{if(e.target===popup)popup.close()}
  popup.onkeydown=e=>e.stopPropagation()
  popup.onclose=()=>{popup.remove();imprint.focus({preventScroll:true})}
  popup.append(print,back);root.append(popup);popup.showModal()
  if(still()||!popup.animate)return
  // The stamp sits on the right of a much wider postmark. Lift the
  // print out of the stamp itself, wherever the card sits on screen.
  const mark=imprint.getBoundingClientRect(),box=popup.getBoundingClientRect()
  const x=mark.left+.78*mark.width-box.left-box.width/2
  const y=mark.top+.5*mark.height-box.top-box.height/2
  popup.animate([
   {transform:'translate('+x+'px,'+y+'px) rotate(8deg) scale(.14)',opacity:0},
   {transform:'translate(0,0) rotate(-2deg) scale(1.025)',opacity:1,offset:.77},
   {transform:'none',opacity:1}
  ],{duration:420,easing:'cubic-bezier(.2,.72,.24,1)'})
 }
 function address(face,note){
  const row=el('div','postalAddress')
  const name=el('span','addressee',t('To ','An ')+card.name)
  const photo=typeof card.stampPhoto==='string'&&card.stampPhoto.length<=400000&&card.stampPhoto.startsWith('data:image/jpeg;base64,/9j/')?card.stampPhoto:null
  const imprint=el(photo||note?'button':'div','imprint')
  if(!photo&&!note)imprint.setAttribute('aria-hidden','true')
  // Only static drawing commands go into the stamp. Names and notes use textContent.
  imprint.innerHTML='<svg viewBox="0 0 170 82" aria-hidden="true"><g transform="rotate(6 133 40)"><path fill="currentColor" stroke="currentColor" stroke-width="4" stroke-dasharray="3 3" d="M104 6h58v69h-58z"/><g stroke="var(--paper)" stroke-width="1" fill="none"><path d="M108 10h50v61h-50zM119 17h28m-28 47h28m-21-3h14m-14-41h14"/></g></g><g stroke="var(--dark)" fill="none" stroke-width="1.25" opacity=".76" transform="rotate(-10 80 38)"><circle cx="86" cy="43" r="25"/><circle cx="86" cy="43" r="21" stroke-dasharray="1 2"/><path d="M1 34q12 6 30 0t31 0M1 41q12 6 30 0t30 0M1 48q12 6 30 0t31 0M1 55q12 6 30 0t33 0M66 36h40M66 50h40M78 44l4-1 4-5 3 5 5 1-5 1-3 4-4-4z"/></g></svg>'
  imprint.append(sketch(artwork)||monogram('stampType'))
  row.append(name,imprint);face.append(row)
  if(photo){
   imprint.type='button'
   imprint.setAttribute('aria-label',t('Look under the stamp','Unter die Briefmarke schauen'))
   imprint.setAttribute('aria-haspopup','dialog')
   imprint.onclick=()=>openStamp(imprint,photo,note)
  }else if(note){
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
  const pocket=el('span','pocket'),mark=sketch(scene?artwork:null)
  if(mark)pocket.append(mark)
  mail.append(el('span','lining'),el('span','insert'),pocket,flap,monogram('wax'))
  leaf.replaceChildren(mail)
  root.classList.add('sealed')
  prev.hidden=true;where.hidden=true;next.textContent=label
  mail.onclick=()=>next.click()
  if(cue&&cue.arrival!=='none'&&!still()&&mail.animate){
   const duration=cue.arrival==='drop'?1130:1810
   const width=mail.offsetWidth
   // Replay the same poses as the motion study. The final twist matches
   // the envelope at rest, and opening can interrupt the flight immediately.
   if(width)landing=mail.animate(Array.from({length:97},(_,j)=>{
    const {x,y,z,rx,ry,rz}=envelopePose(cue.arrival,duration*j/96000)
    const blur=width*(.03+.16*z)
    return {transform:'perspective('+width*3+'px) translate3d('+x*width+'px,'+y*width+'px,'+z*width+'px) rotateZ('+(rz-2)+'deg) rotateY('+ry+'deg) rotateX('+rx+'deg)',
     boxShadow:width*(.008+z*.16)+'px '+width*(.02+z*.47)+'px '+blur+'px rgb(52 32 19 / '+(.24/(1+4*z))+')',
     opacity:Math.min(1,j/11)}
   }),{duration,easing:'linear'})
  }
 }
 async function unseal(){
  landing?.cancel()
  const mail=leaf.firstElementChild
  const restore=root.contains(document.activeElement)
  if(!still()&&card.motion!=='fade'&&mail.animate){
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
  if(!still()&&leaf.animate&&card.motion==='fade')leaf.animate([{opacity:0},{opacity:1}],{duration:280})
  else if(!still()&&leaf.animate)leaf.animate([{transform:'translateY(-13%) rotate(-2deg)',boxShadow:'0 24px 36px #20130c44'},{transform:'none'}],{duration:280,easing:'ease-out'})
  if(restore)next.focus({preventScroll:true})
 }
 function printPhoto(v,j,staged=false){
   const pic=el(staged?'span':'button','printPhoto'),img=el('img','')
   img.src=card.photos[v];img.alt=t('Photo ','Foto ')+(j+1)
   pic.append(img)
   if(staged)return pic
   pic.setAttribute('aria-label',t('Enlarge photo ','Foto vergrößern ')+(j+1))
   pic.onclick=()=>{
    const d=el('dialog','enlarged'),close=el('button','',t('Close','Schließen'))
    d.onkeydown=e=>e.stopPropagation()
    close.onclick=()=>d.close();d.onclick=()=>d.close();d.onclose=()=>d.remove()
    d.append(img.cloneNode(),close);root.append(d);d.showModal()
   }
   return pic
 }
 function design(face,p){
  if(i===0&&scene&&p.title&&!p.text&&p.pics.length<2&&(!p.pics.length||scene.photoBox)){
   // Keep the photo box and the first pose intact during extraction.
   // The envelope waits on its own animations, so start the actor afterwards.
   const staged=root.classList.contains('sealed')
   const photo=p.pics.length?printPhoto(p.pics[0],0,staged):null
   printScene(face,scene,p.title,photo,!still()&&card.motion!=='fade',staged,de)
   return
  }
  face.classList.add('bespoke')
  const sheet=el('div','composition')
  const {nodes}=paperLayout(p.html)
  if(i===0&&postal&&(cover||artwork)&&p.title&&!p.text&&p.pics.length<2){
   // Fit the photograph and the inscription in separate areas. The same
   // cover is used during the pull from the envelope and on the desk.
   const hasPrint=p.pics.length===1,drawing=sketch(artwork)
   const style=cover||'split'
   const size=p.title.length
   sheet.classList.add('editionCover','front-'+style,size>60?'fine':size>34?'long':size>18?'medium':'short')
   const words=el('div','coverWords'),title=el('div','setTitle',p.title)
   if(hasPrint){
    sheet.classList.add('illustrated')
    sheet.append(printPhoto(p.pics[0],0))
   }
   if(!drawing&&!hasPrint){
    sheet.classList.add('letterpress')
    sheet.append(monogram('headpiece'))
   }
   if(drawing){
    if(!hasPrint){
     sheet.classList.add('illustrated')
     const panel=el('div','inkPanel')
     panel.append(drawing);sheet.append(panel)
    }else words.append(drawing)
   }
   words.append(title);sheet.append(words);face.append(sheet)
   face.classList.add('front-'+style)
   return
  }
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
  if(p.captions&&p.pics.length){
   const group=el('div','printGroup group'+p.pics.length)
   group.append(...sheet.querySelectorAll('.printPhoto'))
   sheet.append(group);sheet.classList.add('memorySheet')
   if(album)sheet.classList.add('collection-'+album)
  }else if(album&&i>1&&!p.pics.length){
   sheet.classList.add('storyLeaf')
   // Let the last line echo the cover. Intermediate pages leave space
   // for the story rather than stamping every page with the same icon.
   if(i===card.pages.length-1)sheet.prepend(sketch(artwork)||monogram('headpiece'))
  }
 }
 // Rotate the front and back about one diagonal, keeping their centres
 // together even while a landscape cover becomes a tall handwritten note.
 function postalTurn(old,face,kind,back,first){
  const front=back?face:old,reverse=back?old:face
  // render() detached the outgoing face. Measure only after it has a width again.
  leaf.prepend(old)
  const w=leaf.clientWidth,from=old.offsetHeight,to=face.offsetHeight
  const accent=cue&&cue.page===i+(back?2:1)&&cue.action!=='none'?cue:null
  const duration=accent?.durationMs||(first?890:655)
  const timing={duration,fill:'both',easing:'cubic-bezier(.44,.02,.25,1)'}
  const turn={...timing,direction:back?'reverse':'normal'}
  const shade='0 8px 18px #24140b50'
  old.inert=true;old.setAttribute('aria-hidden','true')
  leaf.classList.add('inTransit')
  old.classList.add('leaving')
  const anim=[leaf.animate([{height:from+'px'},{height:to+'px'}],
   accent?{...timing,easing:'cubic-bezier(.33333,0,.66667,1)'}:timing)]
  const move=(side,frames)=>anim.push(side.animate(frames,turn))
  let customTurn=false
  if(accent){
   try{customTurn=contextTurn(leaf,front,reverse,accent,back,anim)}
   catch{
    // Older SVG implementations may not support path sampling or animation.
    // Keep the normal paper turn and the original height animation.
    for(const a of anim.splice(1))a.cancel()
   }
  }
  if(!customTurn&&kind==='flip'){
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
  }else if(!customTurn){
   front.style.zIndex='2'
   if(kind==='fold')front.style.transformOrigin='0 50%'
   const out=kind==='fold'?'rotateY(-91deg)':kind==='fade'?'none':'translateX(-104%) rotate(-5deg)'
   move(front,[{transform:'none',opacity:1,boxShadow:shade},
    {opacity:kind==='fade'?.4:1,offset:.55,boxShadow:'0 19px 34px #24140b47'},
    {transform:out,opacity:0,boxShadow:shade}])
   move(reverse,[{transform:'scale(.945)',filter:'brightness(.76)'},{transform:'none',filter:'brightness(1)'}])
  }
  Promise.allSettled(anim.map(a=>a.finished)).then(()=>{
   leaf.querySelector('.turnInk')?.remove()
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
    trail.append(drawing,el('span','mapLabel',opened?p.text:p.action||t('Follow the route','Dem Weg folgen')))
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
  if(scene?.aside&&i===1&&!editing)printSlip(root,face,scene,still,sketch(artwork),t('Put it back','Zurücklegen'))
  if(postal&&i===0&&!editing){
   face.onclick=e=>{if(!e.target.closest('button'))next.click()}
  }
  const old=leaf.lastElementChild
  leaf.replaceChildren(face);leaf.scrollTop=0
  if(previous!==undefined&&old&&old.animate){
   const from=card.pages[Math.min(previous,i)]
   const first=Math.min(previous,i)===0
   const kind=card.motion&&card.motion!=='auto'?card.motion:postal&&first?'flip':from.turn||turn||(postal?'slide':'fold')
   transition(old,face,kind,previous>i,first)
  }
  where.textContent=(i+1)+' / '+card.pages.length
  prev.disabled=i===0&&(!postal||editing)
  next.textContent=i===0?(postal?t('Turn over','Umdrehen'):t('Open card','Karte öffnen')):p.type==='route'&&!opened?t('Trace route','Weg zeigen'):p.surprise&&!opened?t('Unwrap','Öffnen'):i===card.pages.length-1?t('Open again','Nochmal öffnen'):t('Next page','Weiter')
 }
 function change(n){
  const before=i
  for(const x of leaf.getAnimations({subtree:true})){
   const target=x.effect?.target
   if(target?.classList.contains('printActor'))target.style.transform=getComputedStyle(target).transform
   x.cancel()
  }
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
 if(delivery.direct)return standaloneDirect(delivery,fonts,css,notices)
 const data=JSON.stringify(delivery).replaceAll('<','\\u003c')
 return '<!doctype html><html lang="'+(delivery.language==='de'?'de':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>'+(delivery.language==='de'?'Eine Karte für dich':'A card for you')+' · Dear Memori</title><!--'+notices+'--><style>'+fonts.join('')+css+'body{margin:0;padding:24px 12px;background:#fffcf5}main{max-width:min(100%,880px,109svh);margin:auto}main>.postal{width:100%}</style><main></main><script>'+[paperLayout,normalizeChoreography,normalizeScene,printScene,printSlip,envelopePose,contextTurn,mountKeepsake].map(fn=>fn.toString()).join(';')+';mountKeepsake(document.querySelector("main"),'+data+')</script></html>'
}
