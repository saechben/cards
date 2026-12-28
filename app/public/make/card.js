import {paperLayout} from './layout.js'
// Runs in the sender preview, the recipient page and the standalone HTML download.
export function mountKeepsake(host,card,start=0){
 const el=(tag,cls,text)=>{const a=document.createElement(tag);a.className=cls;if(text)a.textContent=text;return a}
 const root=el('div','keepsake '+(['rose','sun','pine','sea'].includes(card.theme)?card.theme:'rose'))
 const leaf=el('div','paperLeaf'),controls=el('div','leafControls')
 leaf.setAttribute('aria-live','polite')
 const prev=el('button','rewind','Back'),where=el('span','position'),next=el('button','advance')
 controls.append(prev,where,next);root.append(leaf,controls);host.replaceChildren(root)
 if(card.motion==='still')root.classList.add('still')
 const de=card.language==='de'
 if(card.language)root.lang=card.language
 const t=(en,german)=>de?german:en
 const still=()=>card.motion==='still'||matchMedia('(prefers-reduced-motion: reduce)').matches
 prev.textContent=t('Back','Zurück')
 let i=start,opened=false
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
   if(node.slot)return printPhoto(p.pics[Number(node.slot)-1],Number(node.slot)-1)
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
 }
 function transition(old,face,kind,back,first){
  if(still()||kind==='still')return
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
  const face=el('div','paperFace '+p.type)
  if(p.type==='cover'&&p.title!==card.name)face.append(el('div','dedication',t('For ','Für ')+card.name))
  if(p.html)design(face,p)
  else {
   face.prepend(el('div','postmark',p.type==='end'?'♥':'✦'))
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
  if(p.egg){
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
  if(card.sign&&(p.type==='end'||p.type==='cover'&&!p.html)){
   const prefix=p.type==='cover'&&!/[,\n]|^from /i.test(card.sign)?t('From ','Von '):''
   face.append(el('div','sender',prefix+card.sign))
  }
  const old=leaf.lastElementChild
  leaf.replaceChildren(face);leaf.scrollTop=0
  if(previous!==undefined&&old&&old.animate){
   const from=card.pages[Math.min(previous,i)]
   const kind=card.motion&&card.motion!=='auto'?card.motion:from.turn||'fold'
   transition(old,face,kind,previous>i,Math.min(previous,i)===0)
  }
  where.textContent=(i+1)+' / '+card.pages.length
  prev.disabled=i===0
  next.textContent=i===0?t('Open card','Karte öffnen'):p.type==='route'&&!opened?t('Trace route','Weg zeigen'):p.surprise&&!opened?t('Unwrap','Öffnen'):i===card.pages.length-1?t('Open again','Nochmal öffnen'):t('Next page','Weiter')
 }
 function change(n){
  const before=i
  for(const x of leaf.getAnimations({subtree:true}))x.cancel()
  leaf.querySelector('.leaving')?.remove()
  leaf.lastElementChild.classList.remove('turning')
  leaf.lastElementChild.style.transformOrigin=''
  i=n;opened=false;render(before===i||n===0&&before>1?undefined:before)
 }
 prev.onclick=()=>change(Math.max(i-1,0))
 next.onclick=()=>{const p=card.pages[i];if((p.type==='route'||p.surprise)&&!opened){opened=true;render()}else change((i+1)%card.pages.length)}
 root.onkeydown=e=>{if(root.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')next.click();if(e.key==='ArrowLeft')prev.click()}
 render()
}

export function standalone(delivery,fonts,css,notices){
 const data=JSON.stringify(delivery).replaceAll('<','\\u003c')
 return '<!doctype html><html lang="'+(delivery.language==='de'?'de':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>A card for you</title><!--'+notices+'--><style>'+fonts.join('')+css+'body{margin:0;padding:24px 12px;background:#fffcf5}main{max-width:min(100%,65svh);margin:auto}</style><main></main><script>'+paperLayout.toString()+';'+mountKeepsake.toString()+';mountKeepsake(document.querySelector("main"),'+data+')</script></html>'
}
