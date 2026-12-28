// Runs in the sender preview, the recipient page and the standalone HTML download.
function mountKeepsake(host,card,start=0){
 const el=(tag,cls,text)=>{const a=document.createElement(tag);a.className=cls;if(text)a.textContent=text;return a}
 const root=el('div','keepsake '+(['rose','sun','pine','sea'].includes(card.theme)?card.theme:'rose'))
 const leaf=el('div','paperLeaf'),controls=el('div','leafControls')
 leaf.setAttribute('aria-live','polite')
 const prev=el('button','rewind','Back'),where=el('span','position'),next=el('button','advance')
 controls.append(prev,where,next);root.append(leaf,controls);host.replaceChildren(root)
 let i=start,opened=false
 function render(){
  const p=card.pages[i]
  const face=el('div','paperFace '+p.type)
  if(p.type==='cover'){
   face.append(el('div','postmark','✦'))
   if(p.title!==card.name)face.append(el('div','dedication','For '+card.name))
  }else face.append(el('div','postmark',p.type==='end'?'♥':'✦'))
  if(p.title)face.append(el('div','pageHeading',p.title))
  if(p.pics.length){
   const collage=el('div','collage count'+p.pics.length)
   p.pics.forEach((v,j)=>{
    if(!card.photos[v]?.startsWith('data:image/jpeg;base64,'))return
    const pic=el('button','printPhoto'),img=el('img','')
    img.src=card.photos[v];img.alt='Photo '+(j+1)
    pic.setAttribute('aria-label','Enlarge photo '+(j+1))
    pic.onclick=()=>{
     const d=el('dialog','enlarged'),close=el('button','','Close')
     close.onclick=()=>d.close();d.onclick=()=>d.close();d.onclose=()=>d.remove()
     d.append(img.cloneNode(),close);root.append(d);d.showModal()
    }
    pic.append(img);collage.append(pic)
   })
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

  if(p.surprise){
   const b=el('button','packageNote',opened?p.surprise:(p.action||(p.type==='end'?'♥  One more thing':'Unwrap your surprise')))
   b.setAttribute('aria-expanded',opened)
   b.onclick=()=>{opened=!opened;render();leaf.querySelector('.packageNote').focus()}
   face.append(b)
  }
  if((p.type==='end'||p.type==='cover')&&card.sign)face.append(el('div','sender',p.type==='cover'&&!/[,\n]|^from /i.test(card.sign)?'From '+card.sign:card.sign))
  leaf.replaceChildren(face);leaf.scrollTop=0
  where.textContent=(i+1)+' / '+card.pages.length
  prev.disabled=i===0
  next.textContent=i===0?'Open card':p.type==='route'&&!opened?'Trace route':p.type==='gift'&&p.surprise&&!opened?'Unwrap':i===card.pages.length-1?'Open again':'Next page'
 }
 function change(n){i=n;opened=false;render()}
 prev.onclick=()=>change(Math.max(i-1,0))
 next.onclick=()=>{const p=card.pages[i];if((p.type==='route'||p.type==='gift'&&p.surprise)&&!opened){opened=true;render()}else change((i+1)%card.pages.length)}
 root.onkeydown=e=>{if(root.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')next.click();if(e.key==='ArrowLeft')prev.click()}
 render()
}
