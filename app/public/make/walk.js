import {mountKeepsake,standalone} from './card.js'
;(()=>{
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],host=$('#maker')
const h=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const newId=()=>crypto.randomUUID()
const empty=()=>({id:newId(),path:'',method:'',photos:[],ratios:[],captions:[],count:0,motion:'auto',taste:'',language:'',palette:'auto',tone:'Natural',brief:'',proposals:[],used:0,design:'',style:'rose',answers:[],questions:[],pages:[],name:'',sign:'',selected:0,step:'start'})
let data=empty(),db,config,busy=false,filter='All',toast='',keep=false,epoch=0
const styles={rose:'Rose',sun:'Sun',sea:'Sea',pine:'Pine'}
const stock=['rose','sun','sea','pine']
const presets=[
 ['Happy birthday!','Remember when…','Make a wish','Our greatest hits','One more year'],
 ['Thank you','You showed up','Something for you','The little things','What it meant'],
 ['Wish you were here','You had to be there','Our next stop','On the way','Until next time'],
 ['Merry Christmas','That December','Under the tree','Christmas memories','With love']
]
const icons={
 blank:'<path d="M7 6l23-3 4 28-23 3z" fill="#fffdf5"/><path d="M15 14l12-2m-11 8 8-1m-7 7 11-2"/><path d="M24 28L38 8l5 4-15 19-6 2z" fill="#ffc961"/>',
 stack:'<path d="M10 7l19-4 5 25-19 4z" fill="#ffc6b2"/><path d="M20 6l21 4-5 25-21-4z" fill="#e1edfc"/><path d="M20 30l8-10 4 5 4-2"/><circle cx="33" cy="15" r="2" fill="#ffb940"/>',
 ai:'<path d="M21 5Q22 19 36 20Q22 21 21 36Q20 21 6 20Q20 19 21 5Z" fill="#ffd493"/><path d="M36 2q0 7 7 7-7 1-7 8-1-7-8-8 7 0 8-7Z"/>',
 manual:'<path d="M4 31q9-10 13-6t-3 9q13-8 20-2"/><path d="M19 26l2-9L36 3l6 6-14 14z" fill="#ffb4a1"/><path d="M21 17l7 6M33 6l6 6M19 26l4-4"/>'}
const glyph=k=>'<svg width="48" height="42" viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'
const btn=(a,t,cls='pill',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+a+'" '+(disabled?'disabled':'')+'>'+h(t)+'</button>'
const input=(key,title,val,max,placeholder='',area=false)=>'<label class="mkField">'+h(title)+(area?'<textarea rows="3"':'<input type="text"')+' data-field="'+key+'" maxlength="'+max+'" placeholder="'+h(placeholder)+'" '+(area?'>'+h(val)+'</textarea>':'value="'+h(val)+'">')+'</label>'
const intro=(title,desc='')=>'<h1>'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')
const assisted=()=>data.method==='ai'
const flow=()=>['start','photos','design',...(assisted()?['interview']:[]),'write','preview']
const stepTitles={start:'Start',photos:'Photos',design:'Design',interview:'Interview',write:'Edit',preview:'Preview'}
const template=()=>stories.find(s=>s.id===data.design)
const pageCard=()=>({stationery:data.stationery,name:data.name.trim(),sign:data.sign.trim(),theme:data.style,motion:data.motion,language:data.language||undefined,title:data.pages[0]?.title||'',photos:data.photos,pages:data.pages})
const valid=()=>data.name.trim()&&data.pages.length&&data.pages.every((p,i)=>i===0?p.title.trim():p.type==='gift'?p.surprise.trim():['end','route','line'].includes(p.type)?p.text.trim():p.text.trim()||p.pics.length)
async function request(action,value){
 const res=await fetch('/api/'+action,value?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}:{cache:'no-store'})
 let info
 try{info=await res.json()}catch{throw Error('The service isn’t available. Please try again.')}
 if(!res.ok)throw Object.assign(Error(info.error||'Please try again.'),{status:res.status})
 return info
}
function storage(){
 return new Promise(resolve=>{
  try{
   const conn=indexedDB.open('dearly-studio',1)
   conn.onupgradeneeded=()=>conn.result.createObjectStore('local')
   conn.onerror=()=>resolve()
   conn.onsuccess=()=>{
    db=conn.result
    const saved=db.transaction('local').objectStore('local').get('draft')
    saved.onsuccess=()=>{if(saved.result)data={...empty(),...saved.result};resolve()}
    saved.onerror=()=>resolve()
   }
  }catch{resolve()}
 })
}
const opened=storage()
let saveTimer
function save(){
 clearTimeout(saveTimer)
 if(!db)return
 try{
  const tx=db.transaction('local','readwrite')
  tx.objectStore('local').put(data,'draft')
  tx.onabort=()=>note('Your browser couldn’t save this draft. Keep this page open.')
 }catch{note('Keep this tab open to retain your changes.')}
}
function changed(){data.order='';clearTimeout(saveTimer);saveTimer=setTimeout(save,300)}
addEventListener('pagehide',save)
function note(message){
 const n=$('#mkStatus')
 if(n){n.textContent=message;n.hidden=!message}
}
function move(step){
 data.step=step;save()
 const url='#create/'+step
 if(location.hash===url)draw()
 else location.hash=url
}
function choice(key,k,title,desc){
 return '<button class="pick" data-act="pick:'+key+':'+k+'" aria-pressed="'+(data[key]===k)+'">'+glyph(k)+'<span><b>'+title+'</b><small>'+desc+'</small></span><i></i></button>'
}
function nextbar(title='Continue',disabled=false,extra=''){
 return '<div class="footNav">'+(data.step==='start'?'<a href="#story" class="link">Back to home</a>':btn('back','Back','link'))+extra+btn('forward',title,'pill',disabled)+'</div>'
}
function header(active){
 const steps=flow(),current=steps.indexOf(active)
 return '<div class="makerBar"><a class="logo" href="#story" aria-label="Dearly home"><svg><use href="#heart"/></svg>Dearly</a>'+
 (current>=0?'<nav class="stepNav" aria-label="Create a card">'+steps.map((s,i)=>'<button data-act="step:'+s+'" '+(i===current?'aria-current="step"':'')+(i>=current?' disabled':'')+'>'+stepTitles[s]+'</button>').join('')+'</nav><a href="#story" class="exit">Save &amp; exit<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M5 15L15 5"/></svg></a>':'')+'</div>'
}
function lastOrder(){
 try{const id=localStorage.getItem('dearly-order');return /^[0-9a-f-]{36}$/.test(id)?id:''}catch{return ''}
}
function start(){
 return '<div class="starting">'+intro('Make it <em>theirs.</em>','Choose a starting point and how you’d like to write.')+
 '<div class="pairPick"><h2>Where do you want to start?</h2>'+choice('path','blank','Create from scratch','Bring an idea or let us suggest one.')+choice('path','stack','Select a template','Browse finished cards and make one yours.')+'</div>'+
 '<div class="pairPick"><h2>Who’s doing the writing?</h2>'+choice('method','ai',config.ai?'AI assisted':'Guided','Answer a few questions. '+(config.ai?'We’ll draft the card for you.':'We’ll arrange your words into pages.'))+choice('method','manual','Manual','Write each page and place your photos.')+'</div>'+
 nextbar('Choose photos',!data.path||!data.method)+
 (lastOrder()?'<p><a class="link" href="#order/'+lastOrder()+'">View your last order</a></p>':'')+
 (data.pages.length||data.photos.length||data.name||data.brief?btn('reset','Discard this draft','quiet'):'')+'</div>'
}
function photos(){
 return intro('Which photos <em>belong?</em>','Choose up to 12 images.'+(assisted()?' Add optional hints to guide placement.':' You’ll decide where they go later.')+'')+
 '<div class="photosBox"><input id="mkFiles" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden><button class="drop" data-act="files">'+glyph('stack')+'<b>Choose photos</b><span>or drop them here</span></button><div class="contactSheet">'+
 data.photos.map((v,i)=>'<div><img src="'+v+'" alt="Photo '+(i+1)+'">'+btn('removePhoto:'+i,'×','cross')+(assisted()?'<input type="text" aria-label="Photo '+(i+1)+' description" placeholder="Add a hint" data-field="caption'+i+'" maxlength="90" value="'+h(data.captions[i])+'">':'')+'</div>').join('')+'</div></div>'+
 '<div class="underPhotos">'+btn('samples','Try sample photos','link',data.photos.length>=12||!stories.length)+'<small>Photos stay on this device until checkout.</small></div>'+nextbar(data.photos.length?'Continue':'Skip photos')
}
function palettes(){
 return '<div class="swatches" role="group" aria-label="Card color">'+Object.entries(styles).map(([v,n])=>'<button data-act="style:'+v+'" aria-label="'+n+'" title="'+n+'" class="'+v+'" aria-pressed="'+(v===data.style)+'"></button>').join('')+'</div>'
}
function templates(){
 if(!stories.length)return intro('Samples unavailable','Go back and start from scratch, or try again later.')+btn('step:start','Choose another starting point','link')
 return intro('Find a <em>starting point.</em>','Open an example to explore it. Your version will use your own words and photos.')+
 '<div class="filters">'+['All','Funny','Heartfelt','Birthday','Travel','Christmas','Thank you'].map(v=>'<button data-act="filter:'+v+'" aria-pressed="'+(filter===v)+'">'+v+'</button>').join('')+'</div>'+
 '<div class="browsing">'+stories.map((s,i)=>filter!=='All'&&![s.occasion,s.tone].includes(filter)?'':'<div class="sampleChoice"><button class="chooseCover" aria-pressed="'+(data.design===s.id)+'" data-act="template:'+i+'"><img src="gallery/'+s.id+'/0.webp" alt=""><b>'+h(s.title)+'</b><small>'+h(s.occasion)+' · '+h(s.tone)+'</small></button><div>'+btn('peek:'+s.id,'Explore','link')+btn('template:'+i,data.design===s.id?'Selected':'Select','minor')+'</div></div>').join('')+'</div>'+
 (assisted()?'':lengthChoice())+nextbar(assisted()?'Start interview':'Write my card',!template())
}
function blank(){
 const left=3-data.used
 return '<div class="blankGrid"><div>'+intro('What do you have <em>in mind?</em>','Describe the card, or ask for an idea. You can also start with a blank layout.')+
 input('brief','Your idea (optional)',data.brief,420,'A funny birthday card for my sister, with a surprise concert at the end…',true)+
 '<div class="proposalBtns">'+btn('propose',left?(data.used?'Another proposal':'Propose something'):'Three proposals used','minor',!left)+'<span>'+Math.max(0,left)+' of 3 proposals left</span></div>'+
 '<small>'+(!config.ai?'Demo suggestions use built-in ideas. ':'')+'Up to three per card, even if you go back.</small></div>'+
 '<div class="ideaList">'+
 [{title:'My own layout',description:'Pick your own length or let the story decide.',style:data.style},...data.proposals].map((p,i)=>'<button class="idea" data-act="idea:'+i+'" aria-pressed="'+(data.design==='option'+i)+'"><i class="'+p.style+'">♥</i><span><b>'+h(p.title)+'</b><small>'+h(p.description)+'</small></span></button>').join('')+palettes()+'</div></div>'+
 (assisted()?'':lengthChoice())+nextbar(assisted()?'Start interview':'Write my card',!data.design)
}
const prompts=['Who’s this card for?','Which moment would they recognize?','Anything to keep hidden?','How would you sign off?']
const pageTypes={cover:'Cover',note:'Note',line:'Big type',route:'Journey',album:'Album',gift:'Reveal',end:'Letter'}
const option=(k,label,v)=>'<option value="'+h(k)+'" '+(k===v?'selected':'')+'>'+h(label)+'</option>'
function lengthChoice(){
 const count=data.count||0
 return '<label class="mkField lengthChoice">Card length<select data-field="count">'+
 option(0,assisted()?'Let the story decide':'Use the starting layout',count)+
 Array.from({length:13},(_,i)=>option(i+2,(i+2)+' pages'+({2:' · Postcard',4:' · Short story',7:' · Keepsake',10:' · Photo book'}[i+2]||''),count)).join('')+
 '</select><small>Includes the cover and closing page. Add or remove pages later.</small></label>'
}
function interview(){
 const i=data.q||0
 if(i===4)return compose()
 const q=i!==1?prompts[i]:data.photos.length>=3?'Which picture should '+data.name+' pause at, and why?':
 /trip|reise|journey|holiday|urlaub/i.test(data.answers[0])?'Which moment from the trip would you start with?':
 'Which moment would '+data.name+' recognize?'
 const fields=[
  input('name','Their name',data.name,55,'Mia')+input('answer0','Who are they to you, and what’s the occasion?',data.answers[0],320,'My best friend is moving to Lisbon…',true),
  input('answer1','A detail, a memory or the whole story (optional)',data.answers[1],2200,'We ran for the last tram and beat it to the next stop.\n\nUse a new paragraph for each memory.',true)+
  (config.ai?input('taste','How should it feel? (optional)',data.taste,450,'What would they love? What would feel too much?'):''),

  input('answer2','Exact words to reveal (optional)',data.answers[2],190,'Dinner for two next Sunday…',true)+'<small>Leave this blank for a card without a surprise. We add these words after the writing is done.</small>',
  input('answer3','Closing message'+(data.answers[1]?.trim()?' (optional)':''),data.answers[3],520,'Save me a seat on the tram.',true)+input('sign','Sign off',data.sign,80,'Love, Sam')
 ]
 return '<div class="conversation"><div class="interviewTop">For '+h(i?data.name:'someone special')+' · '+(i+1)+' of 4</div>'+intro(h(q))+fields[i]+
 nextbar(i===3?'Review & create':'Continue',!answerReady())+'</div>'
}
function answerReady(){
 const i=data.q||0
 return i===0?!!(data.name.trim()&&data.answers[0]?.trim()):i===3?!!(data.answers[1]?.trim()||data.answers[3]?.trim()):true
}
function motionChoice(){
 return '<label class="mkField">Page transitions<select data-field="motion">'+
 Object.entries({auto:'Let the design decide',fold:'Fold at the spine',slide:'Slide the print',flip:'Turn over',fade:'Dissolve',still:'Still'}).map(([v,n])=>option(v,n,data.motion)).join('')+'</select></label>'
}
function compose(){
 const tone=data.tone||'Natural'
 const summary=['Occasion','Story','Surprise','Ending'].map((name,i)=>'<div><button class="link" data-act="answer:'+i+'">'+name+'</button><p>'+h(data.answers[i]||'Skipped')+'</p></div>').join('')
 const same=data.pages.length&&data.written===JSON.stringify(brief())
 return '<div class="composeGrid"><div>'+intro('A card for <em>'+h(data.name)+'.</em>')+
 '<p>You can edit every page before sending.</p>'+
 lengthChoice()+(config.ai?'<label class="mkField">Colours<select data-field="palette">'+
 Object.entries({auto:'Choose for me',...styles}).map(([v,n])=>option(v,n,data.palette)).join('')+'</select></label>'+motionChoice():'')+(config.ai?'<label class="mkField">Tone<select data-field="tone">'+['Natural','Playful','Tender','Understated','Poetic'].map(t=>option(t,t,tone)).join('')+'</select></label>':'')+
 '<div class="writerChoice"><small>'+(config.ai?'We share your story, style notes, photo shapes and captions with '+h(config.writer.name)+' to design your card. Photos, sign-off and surprises stay out. A formatting error can use one extra attempt.':'We’ll arrange your words and photos without rewriting your message.')+'</small>'+
 '<div class="composeButtons">'+btn(config.ai?'generate':'arrange','Create my card')+(config.ai?btn('arrange','Keep my wording','link'):'')+'</div></div>'+
 '<div class="footNav">'+btn('back','Back','link')+(data.pages.length?btn('resumeEdit',same?'Keep existing card':'Return to editor','link'):'')+'</div></div>'+
 '<div class="storySlip"><h2>Your story</h2>'+summary+'<div><button class="link" data-act="step:photos">Photos</button><p>'+data.photos.length+' selected</p></div></div></div>'
}
function makePage(type,title='',text='',surprise='',pics=[]){return {type,title,text,surprise,pics}}
function layout(){
 const n=template()?.slot??-1
 const proposal=!template()&&data.proposals[Number(data.design.replace('option',''))-1]
 const v=n>=0?presets[n]:proposal?[proposal.title,proposal.first,proposal.gift,proposal.album,proposal.end]:['','','','','']
 const slots=data.photos.map((_,i)=>i)
 const cover=makePage('cover',v[0],'','',slots.splice(0,1)),end=makePage('end',v[4])
 const size=data.count||(data.design==='option0'?2:4+Number(slots.length>0))
 const content=n===2||proposal?.style==='sea'?['route','album','note']:n===3?['line','note','album']:['note','album','line']
 const pages=[cover]
 for(let i=0;i<size-2;i++){
  let type=content[i]||'note'
  if(type==='album'&&!slots.length)type='note'
  const heading=i===0?v[1]:type==='album'?v[3]:''
  pages.push(makePage(type,heading,'','',slots.splice(0,Math.min(4,Math.ceil(slots.length/(size-2-i))))))
 }
 end.pics=slots.splice(0,4)
 return [...pages,end]
}
function buildLayout(){
 if(data.built===data.design&&data.pages.length&&data.initialCount===(data.count||0))return true
 if(data.pages.length&&!confirm('Replace the existing pages with this layout? Your photos will stay.'))return false
 data.stationery=undefined;data.pages=layout();data.selected=0;data.built=data.design;data.initialCount=data.count||0;data.order='';data.written=''
 return true
}
function navigatorBar(i,inner){
 const choices=Object.entries(pageTypes).filter(([k])=>k!=='cover'&&k!=='end')
 const picker='<select id="pageJump" aria-label="Go to page">'+data.pages.map((v,j)=>option(j,(j+1)+' / '+data.pages.length+'   '+pageTypes[v.type]+(v.title?' · '+v.title.slice(0,27):''),i)).join('')+'</select>'
 return '<div class="pageJump">'+btn('edit:'+(i-1),'←','minor',i===0)+picker+btn('edit:'+(i+1),'→','minor',i===data.pages.length-1)+'</div>'+
 '<div class="arrangeTools"><label class="insertPage">+ Add page<select id="insertPage" aria-label="Add page" '+(data.pages.length>=14?'disabled':'')+'><option value="">Add page</option>'+choices.map(([k,label])=>option(k,label)).join('')+'</select></label>'+
 (inner?btn('earlier','Earlier','link',i<=1)+btn('later','Later','link',i>=data.pages.length-2)+btn('remove','Remove','link'):'')+'</div>'+
 (inner&&!data.pages[i].html?'<label class="mkField">Page style<select id="pageType">'+choices.map(([k,label])=>option(k,label,data.pages[i].type)).join('')+'</select></label>':'')
}
function editor(){
 const i=data.selected,p=data.pages[i],inner=!['cover','end'].includes(p.type)
 return '<div class="editLayout"><div class="tools">'+intro('Make it <em>yours.</em>')+
 navigatorBar(i,inner)+
 (p.type==='cover'?'<div class="inputs2">'+input('name','For',data.name,55,'Recipient')+input('sign','Sign off',data.sign,80,'Your name')+'</div>':'')+
 input('p.title',p.type==='cover'?'Cover title':'Heading',p.title,90,'Write a heading')+
 input('p.text',p.type==='cover'?'Subtitle (optional)':p.type==='route'?'Message at the destination':'Message',p.text,520,p.type==='end'?'Write your closing note':'In your own words…',true)+
 (['route','gift'].includes(p.type)||p.html&&p.effect!=='none'?input('p.action','Button text (optional)',p.action||'',48,p.type==='route'?'Take the scenic route':'Unwrap your surprise'):'')+
 (['gift','end'].includes(p.type)?input('p.surprise',p.type==='gift'?'Behind the wrapping':'Hidden note (optional)',p.surprise,190,'A little surprise…'):'')+
 '<div class="assignLabel">Photos on this page · '+p.pics.length+' / 4</div><div class="assign">'+data.photos.map((src,j)=>'<button aria-pressed="'+p.pics.includes(j)+'" data-act="place:'+j+'" aria-label="Photo '+(j+1)+'"><img alt="" src="'+src+'"></button>').join('')+btn('step:photos','Add photos','link')+'</div>'+
 '<div class="extraTools">'+palettes()+'</div>'+motionChoice()+
 '<details class="secretTool" '+(p.egg?'open':'')+'><summary>'+(p.egg?'Edit Easter egg':'+ Add Easter egg')+'</summary>'+
 input('p.egg',i===1&&data.stationery==='postcard-v1'?'Tap the stamp to reveal this note':'Tap the little star to reveal this note',p.egg,190,'Something only they would get…')+
 '<small>Optional and separate from any gift. Leave blank to remove.</small></details>'+
 (p.html&&config.ai?'<details class="secretTool"><summary>Revise this page with AI</summary>'+
 input('change','What should change?',data.change,500,'Give the photo more space and shorten the caption.')+
 '<small>Shares this page’s text, layout and size checks with the writer. Uses the same four attempts per card.</small>'+
 btn('revise','Revise page','minor')+'</details>':'')+

 '<div class="editButtons">'+btn('back','Back','link')+(i<data.pages.length-1?btn('edit:'+(i+1),'Next page','minor'):'')+btn('forward','Preview')+'</div></div><div class="liveMock"><div id="mock"></div><small role="status" id="layoutHint"></small></div></div>'
}
function preview(){
 const test=config.service==='demo'
 return '<div class="proof"><div>'+intro('Ready to <em>send?</em>','Open every page as '+h(data.name)+' will see it. Go back to edit anything.')+
 '<div class="bill"><b>Digital card</b><b>CHF '+config.price/100+'</b></div>'+
 '<p class="fineprint">One link for 30 days and an interactive HTML download to keep. Anyone with access to the site and the link can open the card.</p>'+
 '<div class="demoNotice">'+(test?'Demo checkout · No charge.':config.service==='test'?'Stripe Checkout · Test mode only.':'Checkout is currently unavailable.')+' This preview site is private. Only the site owner can open hosted links. You can share the downloaded file with anyone.</div>'+
 '<small>Continuing uploads the finished card and photos for delivery.</small>'+
 '<div class="proofActions">'+btn('back','Edit card','link')+btn('checkout',test?'Try demo checkout':'Continue to Stripe','pill',config.service==='disabled')+'</div></div><div id="mock"></div></div>'
}
function draw(scroll=true){
 const s=data.step
 host.hidden=false;document.body.classList.add('creating')
 document.title='Dearly · '+stepTitles[s]
 host.innerHTML=header(s)+'<main class="workshop '+s+'"><div id="mkStatus" role="status" hidden></div>'+
 ({start,photos,design:data.path==='blank'?blank:templates,interview,write:editor,preview}[s])()+'</main>'
 if(s==='write'||s==='preview')paint()
 if(scroll)scrollTo(0,0)
 if(toast){note(toast);toast=''}
}
function paint(){
 const card=pageCard()
 card.name||='Someone special'
 const edit=data.step==='write'
 mountKeepsake($('#mock'),card,edit?data.selected:0,edit)
 if(edit){
  $('#mock .leafControls').remove()
  const face=$('#mock .paperFace')
  const check=()=>{
   if(!face.isConnected)return
   const issue=measure(face)
   const hint=$('#layoutHint')
   hint.textContent=issue.overflowX?'Part of this layout extends past the page. Adjust it before sending.':
    issue.smallText?'Some text is smaller than 14 pixels. Check it on a phone.':
    issue.tall?'This page is long. Consider splitting it into two.':''
  }
  for(const image of face.querySelectorAll('img'))image.addEventListener('load',check,{once:true})
  document.fonts.ready.then(check)
 }
}
function measure(face){
 return {overflowX:face.scrollWidth>face.clientWidth+1,tall:face.clientHeight>face.clientWidth*1.65,
  smallText:[...face.querySelectorAll('.setText,.setTitle')].some(el=>el.textContent&&parseFloat(getComputedStyle(el).fontSize)<14)}
}
async function addPhotos(files){
 const list=Array.from(files).slice(0,12-data.photos.length)
 let size=data.photos.reduce((a,x)=>a+x.length,0)
 for(const file of list){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml')throw Error('Choose a JPEG, PNG, AVIF or WebP photo.')
  let img
  try{img=await createImageBitmap(file)}catch{throw Error('Unable to open that image. Try JPEG or PNG.')}
  const scale=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
  const src=canvas.toDataURL('image/jpeg',.82)
  if(src.length>1500000||size+src.length>11600000)throw Error('These images are too large. Try a smaller photo.')
  size+=src.length
  data.ratios[data.photos.length]=Number((canvas.width/canvas.height).toFixed(3))
  data.photos.push(src);changed()
 }
 save();draw(false)
}
const choices=[
 {title:'The little things',description:'Begin with a small memory. Tuck a personal promise behind the wrapping.',style:'rose',first:'Remember when…',gift:'A promise',album:'The little things',end:'What I meant to say'},
 {title:'A day for two',description:'Lead with a photo diary and finish with an invitation.',style:'sea',first:'The story behind it',gift:'Save the date',album:'Where we’ve been',end:'Our next adventure'},
 {title:'A letter to keep',description:'Open a surprise first, then tell the story behind it in a letter.',style:'pine',first:'Why I chose this',gift:'For you',album:'Through the years',end:'With love'}
]
function brief(){
 const proposal=!template()&&data.proposals[Number(data.design.replace('option',''))-1]
 const [occasion='',memory='',reveal='',closing='']=data.answers.map(x=>x?.trim()||'')
 return {ratios:data.ratios,taste:data.taste,palette:data.palette,motion:data.motion,recipient:data.name.trim(),occasion,memory,reveal,closing,count:data.count||0,tone:data.tone||'Natural',
  templateId:template()?.id,idea:template()?'':data.brief,proposal:proposal?{title:proposal.title,description:proposal.description}:undefined,photos:data.photos.map((_,i)=>data.captions?.[i]||'')}
}
function removeSlot(p,index){
 if(p.html){p.html=p.html.replace(/\{\{([1-4])\}\}/g,(token,n)=>n-1===index?'':n-1>index?'{{'+(n-1)+'}}':token)
  if(!p.html.trim())p.html='{{text}}'
 }
}
async function revisePage(){
 const index=data.selected,current=data.pages[index],seq=epoch
 if(!data.change?.trim())throw Error('Describe the change first.')
 const face=$('#mock .paperFace')
 const preview=measure(face)
 const {title,text,action,html,turn,effect,pics}=current
 const revision={index,total:data.pages.length,current:{title,text,action,html,turn,effect,pics},request:data.change,preview}
 const stamp=JSON.stringify([current,brief(),data.change])
 note('Revising this page…')
 const result=await request('assist',{draft:data.id,kind:'revise',brief:brief(),revision})
 if(seq!==epoch||index!==data.selected||stamp!==JSON.stringify([current,brief(),data.change]))return
 Object.assign(current,result.page)
 if(index>0&&index<data.pages.length-1)current.type=current.text?'note':'album'
 data.change='';data.order='';save();draw(false);note('Page updated. Check the result before sharing.')
}
async function composeAction(kind){
 const b=brief(),stamp=JSON.stringify(b),seq=epoch
 if(data.pages.length&&!confirm('Replace the current pages and edits with a new card?'))return
 save()
 note(kind==='design'?'Designing your card and checking the layout…':'Arranging your pages…')
 const result=await ask(kind,b)
 if(seq!==epoch||JSON.stringify(brief())!==stamp)return
 if(result.theme)data.style=result.theme
 data.stationery=result.stationery
 data.language=result.language||''
 data.change=''
 data.pages=result.pages;data.written=stamp;data.built=data.design;data.selected=0;data.order=''
 data.initialCount=b.count
 toast=data.pages.length+' pages · '+(result.source==='local'?'Your own words':'Draft ready')+'. '+
  (valid()?'Check the details and edit anything.':'Fill the empty pages or remove them before previewing.')
 move('write')
}
async function ask(kind,info){
 const response=await request('assist',{draft:data.id,kind,brief:info})
 return response
}
async function propose(){
 if(data.used>=3)return
 let r
 try{r=await ask('proposal',{idea:data.brief,photos:data.photos.length,prior:data.proposals.map(p=>p.title)})}
 catch(err){if(err.status===429){data.used=3;save();draw(false)}throw err}
 const original=choices[r.count-1],choice=r.result||{...original}
 if(!r.result&&data.brief.trim())choice.description='For “'+data.brief.trim().slice(0,58)+'” · '+choice.description
 for(const key of ['title','first','gift','album','end'])choice[key]=String(choice[key]).slice(0,70)
 choice.description=String(choice.description??'').slice(0,900)
 if(!stock.includes(choice.style))choice.style='rose'
 data.used=r.count;data.proposals.push(choice)
 data.design='option'+data.proposals.length;data.style=choice.style;data.palette=choice.style;data.order=''
 save();draw(false)
}
async function forward(){
 switch(data.step){
 case 'start':if(data.path&&data.method)move('photos');break
 case 'photos':move('design');break
 case 'design':
  if(!data.design)return
  if(assisted()){data.q=0;move('interview')}else if(buildLayout())move('write')
  break
 case 'interview':
  if(!answerReady()||data.q>=4)return
  data.q++;save();draw();break
 case 'write':
  if(!valid()){
   let i=!data.name.trim()||!data.pages[0].title.trim()?0:data.pages.findIndex(p=>p.type==='gift'?!p.surprise.trim():['end','route','line'].includes(p.type)?!p.text.trim():p.type!=='cover'&&!p.text.trim()&&!p.pics.length)
   data.selected=Math.max(i,0)
   toast=!data.selected?'Add the recipient and a cover title.':data.pages[i].type==='gift'?'Write the surprise to unwrap.':data.pages[i].type==='end'?'Write a closing message.':'Add a message to this page or remove it.'
   draw();return
  }
  move('preview');break
 }
}
function back(){
 if(data.step==='interview'&&data.q>0){data.q--;draw();save();return}
 move(flow()[flow().indexOf(data.step)-1]||'start')
}
function approvedCard(){
 const c=pageCard()
 const used=[...new Set(c.pages.flatMap(p=>p.pics))]
 return {...c,photos:used.map(i=>c.photos[i]),pages:c.pages.map(p=>({...p,pics:p.pics.map(i=>used.indexOf(i))}))}
}
async function checkout(){
 if(!valid())return move('write')
 if(!data.order)data.order=newId()
 save()
 let result
 try{result=await request('checkout',{id:data.order,expected:config.service,card:approvedCard()})}
 catch(e){if([409,410].includes(e.status)){data.order='';save()}throw e}
 try{localStorage.setItem('dearly-order',data.order)}catch{}
 if(result.url){location.assign(result.url);return}
 location.hash='order/'+result.id
}
function asPage(content){
 document.body.classList.add('creating');host.hidden=false
 host.innerHTML=header('done')+'<main class="workshop receipt"><div id="mkStatus" role="status" hidden></div>'+content+'</main>'
 scrollTo(0,0)
}
let delivery,link
async function order(id){
 const status=await request('order',{id})
 if(status.state==='pending')return asPage(intro('Checking <em>payment.</em>','No confirmed payment yet. You can check again without paying twice.')+btn('refresh','Check again')+' '+btn('resume','Back to preview','link'))
 const card=await request('open',{token:status.token})
 if(location.hash!=='#order/'+id)return
 delivery=card
 link=location.origin+'/#card/'+status.token
 document.title='Dearly · Your card'
 asPage('<div class="proof"><div>'+intro('Yours to <em>share.</em>')+
 '<p>'+(status.state==='demo'?'Demo complete. No payment was taken.':'Stripe test payment confirmed. No real charge.')+'</p>'+
 '<div class="demoNotice">This link works for the site owner until '+new Date(status.expires).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+'. To send it to someone else during the private pilot, share the downloaded HTML file.</div>'+
 '<label class="mkField">Private card link<input readonly id="cardLink" value="'+h(link)+'"></label>'+
 '<div class="proofActions">'+btn('copy','Copy link')+'<a class="link" href="'+h(link)+'" target="_blank" rel="noopener">Open card</a></div>'+
 btn('download','Download interactive card','minor download')+'<small>One HTML file with the pictures included. Open it in a browser, even offline.</small>'+
 '<div class="proofActions">'+btn('another','Make another','link')+btn('delete','Delete hosted card','quiet')+'</div></div><div id="mock"></div></div>')
 mountKeepsake($('#mock'),card)
}
async function download(){
 const fetchBlob=async name=>{
  const resp=await fetch('media/'+name+'.woff2')
  if(!resp.ok)throw Error('Could not load the fonts. Please try again.')
  const blob=await resp.blob()
  return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)})
 }
 const fonts=await Promise.all([['Instrument','instrument-serif-400-normal'],['Instrument','instrument-serif-400-italic'],['DM','dm-sans-400-normal'],['Hand','caveat-600-normal']].map(async([name,file])=>'@font-face{font-family:'+name+';font-style:'+(file.endsWith('italic')?'italic':'normal')+';src:url('+await fetchBlob(file)+')}'))
 const resource=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Could not package this card. Try again.');return r.text()}
 const css=await resource('make/card.css')
 const notices=(await Promise.all(['instrument-serif','dm-sans','caveat'].map(name=>resource('media/'+name+'-license.txt')))).join('\n').replaceAll('--','—')
 const html=standalone(delivery,fonts,css,notices)
 const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='Dearly-card.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function route(){
 const seq=++epoch
 const [root,arg]=location.hash.slice(1).split('/')
 if(!['create','order','card'].includes(root)){host.hidden=true;host.replaceChildren();document.body.classList.remove('creating');return}
 document.body.classList.add('creating');host.hidden=false
 try{
  if(root==='card'){
   document.title='A card for you'
   host.innerHTML='<div class="recipientBook"></div>'
   const card=await request('open',{token:arg})
   if(seq===epoch)mountKeepsake($('.recipientBook'),card)
   scrollTo(0,0);return
  }
  await opened
  if(root==='create')await sampleCatalog
  if(root==='order')return await order(arg)
  if(!config)config=await request('config')
  if(seq!==epoch)return
  let step=arg||data.step||'start'
  if(step==='interview'&&(!Number.isInteger(data.q)||data.q<0||data.q>4))data.q=0
  if(!flow().includes(step)||!data.method||!data.path)step='start'
  if(step==='interview'&&!data.design)step='design'
  if(['write','preview'].includes(step)&&!data.pages.length)step='design'
  if(step==='preview'&&!valid())step='write'
  data.step=step
  draw()
 }catch(e){if(seq===epoch)asPage(intro('A little <em>hiccup.</em>',h(e.message))+btn('refresh','Try again'))}
}
async function locked(fn){
 if(busy)return
 busy=true;host.setAttribute('aria-busy','true');note('')
 const start=epoch
 try{await fn()}catch(err){
  if(epoch===start){
   if(data.step==='photos')draw(false)
   note(err.message);$('#mkStatus')?.scrollIntoView({block:'nearest'})
  }
 }finally{busy=false;host.removeAttribute('aria-busy')}
}
async function act(action){
 const [a,k,v]=action.split(':'),i=Number(k),idx=data.selected
 if(a==='answer'){data.q=i;draw();save()}
 else if(a==='resumeEdit')move('write')
 else if(['arrange','generate'].includes(a))await composeAction(a==='generate'?'design':a)
 else if(a==='pick'){
  if(k==='path'&&data.path!==v)data.design=v==='blank'?'option0':''
  data[k]=v;changed();draw(false)
 }else if(a==='forward')return forward()
 else if(a==='back')back()
 else if(a==='step')move(k)
 else if(a==='files')$('#mkFiles').click()
 else if(a==='samples'){
  const sample=template()||stories.find(s=>s.slot===2)||stories[0]
  if(!sample)return
  const files=await Promise.all([0,1,2,3].map(async n=>{
   const response=await fetch('gallery/'+sample.id+'/photo'+n+'.webp')
   if(!response.ok)throw Error('Sample photos unavailable. Try your own photos.')
   return response.blob()
  }))
  await addPhotos(files)
 }else if(a==='removePhoto'){
  data.photos.splice(i,1);data.captions.splice(i,1);data.ratios.splice(i,1)
  data.pages.forEach(p=>{
   const n=p.pics.indexOf(i)
   if(n>=0)removeSlot(p,n)
   p.pics=p.pics.filter(x=>x!==i).map(x=>x>i?x-1:x)
  })
  changed();draw(false)
 }else if(a==='peek')document.querySelector('.shelfItem button.jacket img[src="gallery/'+k+'/0.webp"]').parentElement.click()
 else if(a==='filter'){filter=k;draw(false)}
 else if(a==='template'){data.design=stories[i].id;data.style=stock[stories[i].slot];data.palette=data.style;changed();draw(false)}
 else if(a==='propose')await propose()
 else if(a==='idea'){data.design='option'+i;data.style=data.proposals[i-1]?.style||data.style;data.palette=data.style;changed();draw(false)}
 else if(a==='style'){data.style=k;data.palette=k;changed();draw(false)}
 else if(a==='revise')await revisePage()
 else if(a==='edit'){data.change='';data.selected=i;save();draw()}
 else if(a==='place'){
  const p=data.pages[idx].pics
  if(p.includes(i)){removeSlot(data.pages[idx],p.indexOf(i));p.splice(p.indexOf(i),1)}
  else if(p.length<4){
   p.push(i)
   if(data.pages[idx].html)data.pages[idx].html+='<div>{{'+p.length+'}}</div>'
  }
  else throw Error('Remove a photo before adding another.')
  changed();draw(false)
 }else if(a==='add'){
  if(data.pages.length>=14)return
  data.selected=Math.min(data.pages.length-1,idx+1)
  data.pages.splice(data.selected,0,makePage(k));changed();draw()
 }else if(a==='remove'&&idx>0&&idx<data.pages.length-1){
  if(!confirm('Remove this page from the card?'))return
  data.pages.splice(idx,1);changed();draw()
 }else if(a==='earlier'||a==='later'){
  const target=idx+(a==='earlier'?-1:1)
  if(target>0&&target<data.pages.length-1){data.pages.splice(target,0,data.pages.splice(idx,1)[0]);data.selected=target;changed();draw(false)}
 }else if(a==='checkout')await checkout()
 else if(a==='copy'){try{await navigator.clipboard.writeText(link);note('Private link copied.')}catch{$('#cardLink').select();note('Copy the selected link.')}}
 else if(a==='download')await download()
 else if(a==='refresh')await route()
 else if(a==='resume')move('preview')
 else if(a==='delete'){
  if(!confirm('Delete this hosted card and stop the link working? Downloads will still open.'))return
  await request('delete',{id:location.hash.split('/')[1]});try{if(lastOrder()===location.hash.split('/')[1])localStorage.removeItem('dearly-order')}catch{};data.order='';save();location.hash='story'
 }else if(a==='another'||a==='reset'){
  if(a==='reset'&&!confirm('Remove this draft and its photos from this device?'))return
  data=empty();filter='All';save();move('start')
 }
}
host.addEventListener('click',e=>{
 if(e.target.closest('a[href="#story"]')&&saveTimer)save()
 const b=e.target.closest('button[data-act]')
 if(b&&!b.disabled)locked(()=>act(b.dataset.act))
})
host.addEventListener('input',e=>{
 const f=e.target.dataset.field,val=e.target.value
 if(!f)return
 if(f==='change'){data.change=val;return}
 if(f.startsWith('p.')){
  const p=data.pages[data.selected],key=f.slice(2)
  p[key]=val
  if(p.html&&key==='text'&&!val){p.effect='none';p.action=''}
  if(p.html&&['title','text'].includes(key)){
   const token='{{'+key+'}}'
   if(val&&!p.html.includes(token))p.html=key==='title'?token+p.html:p.html+token
  }
 }
 else if(f==='count')data.count=Number(val)
 else if(f.startsWith('caption'))data.captions[Number(f.slice(7))]=val
 else if(f.startsWith('answer'))data.answers[Number(f.slice(-1))]=val
 else data[f]=val
 changed()
 if(data.step==='write'){
  paint()
  if(f==='p.title')$('#pageJump').selectedOptions[0].textContent=(data.selected+1)+' / '+data.pages.length+'   '+pageTypes[data.pages[data.selected].type]+(val?' · '+val.slice(0,27):'')
 }
 if(data.step==='interview'&&data.q!==4)host.querySelector('[data-act=forward]').disabled=!answerReady()
})
host.addEventListener('change',e=>{
 const {id,value}=e.target
 if(id==='mkFiles')locked(()=>addPhotos(e.target.files))
 if(id==='pageJump')locked(()=>act('edit:'+value))
 if(id==='insertPage'&&value)locked(()=>act('add:'+value))
 if(id==='pageType'){
  const p=data.pages[data.selected]
  if(p.type==='gift'&&p.surprise&&value!=='gift'&&!confirm('Changing style removes this hidden message. Continue?')){draw(false);return}
  p.type=value;p.surprise='';p.action='';changed();draw(false)
 }
})
host.addEventListener('dragover',e=>{if(data.step==='photos')e.preventDefault()})
host.addEventListener('drop',e=>{if(data.step==='photos'){e.preventDefault();locked(()=>addPhotos(e.dataTransfer.files))}})
window.addEventListener('hashchange',route)
route()
})()
