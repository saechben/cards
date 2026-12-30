import {validateDirect} from './direct.js'

// Only these trusted files can be inlined. The frame gets no fetching,
// scripting or origin privileges, including when opened from local storage.
export async function paperFonts(){
 const files=[['Instrument','instrument-serif-400-normal',400],['Instrument','instrument-serif-400-italic',400],
  ['Hand','caveat-600-normal',600],['DM','dm-sans-400-normal',400],['DM','dm-sans-700-normal',700],['Fraunces','fraunces-800-normal',800]]
 return Promise.all(files.map(async([family,file,weight])=>{
  try{
   const response=await fetch('/media/'+file+'.woff2',{cache:'force-cache'})
   if(!response.ok)return ''
   const bytes=new Uint8Array(await response.arrayBuffer())
   if(bytes.length>250000||String.fromCharCode(...bytes.slice(0,4))!=='wOF2')return ''
   let raw=''
   for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
   return '@font-face{font-family:'+family+';font-weight:'+weight+';font-style:'+(file.endsWith('italic')?'italic':'normal')+';src:url(data:font/woff2;base64,'+btoa(raw)+')}'
  }catch{return ''}
 }))
}
export function directDocument(card,fonts){
 const {html,css}=validateDirect(card.direct,card.photos.length)
 const material=html.replace(/<img\s[^<>]*>/gi,tag=>tag.replace(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,(attr,k,left,right)=>{
  if(k.toLowerCase()!=='src')return attr
  const src=card.photos[Number((left??right).slice(6))-1]
  if(typeof src!=='string'||src.length>1600000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(src))throw Error('Missing photograph')
  return 'src="'+src+'"'
 }))
 const policy="default-src 'none'; script-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'"
 return '<!doctype html><html lang="'+(card.language==='de'?'de':'en')+'"><head><meta charset="utf-8">'+
  '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+fonts.join('')+
  '*{box-sizing:border-box}body{margin:0}img{max-width:100%}label[for],summary,button{cursor:pointer}'+
  css+'</style><style>@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important}}</style></head><body>'+
  material+'</body></html>'
}

// This function and directDocument are also serialized into the offline file.
export function mountDirect(host,card,fonts){
 const de=card.language==='de'
 const el=(tag,cls,label)=>{
  const node=document.createElement(tag)
  node.className=cls
  if(label)node.textContent=label
  return node
 }
 const root=el('div','keepsake directCard')
 const frame=el('iframe','directSheet')
 frame.title=card.title||card.pages[0].title
 frame.setAttribute('sandbox','')
 frame.setAttribute('referrerpolicy','no-referrer')
 frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'")
 const actions=el('div','directExtras')
 function extra(cls,title,caption,photo){
  if(!photo&&!caption)return
  const trigger=el('button',cls,title)
  trigger.type='button'
  trigger.setAttribute('aria-haspopup','dialog')
  actions.append(trigger)
  trigger.onclick=()=>{
   const dialog=el('dialog','directNote')
   dialog.setAttribute('aria-label',title)
   const back=el('button','',de?'Zurück zur Karte':'Back to card')
   back.type='button'
   if(photo&&typeof photo==='string'&&photo.length<=400000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo)){
    const img=el('img','')
    img.src=photo
    img.alt=de?'Verstecktes Bild':'Hidden photo'
    dialog.append(img)
   }
   if(caption)dialog.append(el('p','',caption))
   dialog.append(back)
   back.onclick=()=>dialog.close()
   dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
   dialog.onclose=()=>{dialog.remove();trigger.focus({preventScroll:true})}
   root.append(dialog)
   dialog.showModal()
  }
 }
 extra('imprint',de?'Unter die Briefmarke schauen':'Look under the stamp',card.pages[1]?.egg,card.stampPhoto)
 extra('gift',de?'Überraschung öffnen':'Open surprise',card.pages.at(-1)?.surprise)
 root.append(frame)
 if(actions.children.length)root.append(actions)
 host.replaceChildren(root)
 const show=faces=>{
  try{frame.srcdoc=directDocument(card,faces)}
  catch{
   const note=el('div','directFallback')
   note.append(el('h2','',frame.title),el('p','',card.pages.at(-1)?.text))
   for(const src of card.photos)if(typeof src==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(src)){
    const img=el('img','');img.alt='';img.src=src;note.append(img)
   }
   frame.replaceWith(note)
  }
 }
 if(fonts)show(fonts)
 else paperFonts().then(show)
 return root
}

export function standaloneDirect(card,fonts,css,notices){
 const encode=v=>JSON.stringify(v).replaceAll('<','\\u003c')
 const source=[validateDirect,directDocument,mountDirect].map(fn=>fn.toString()).join(';')
 // The outer document runs only the reader. A card is always encoded data
 // and is mounted exclusively into the inner sandbox, even offline.
 return '<!doctype html><html lang="'+(card.language==='de'?'de':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; frame-src \'self\'; img-src data:; font-src data:; base-uri \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">'+
  '<title>Dear Memori</title><!--'+notices+'--><style>'+css+'body{margin:0;background:#f7f1e4}</style><main></main><script>'+
  source+';mountDirect(document.querySelector("main"),'+encode(card)+','+encode(fonts)+')</script></html>'
}
