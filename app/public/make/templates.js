import {de} from './locale.js?v=1'

const styles=[
 {theme:'sea',lettering:'serif',motion:'auto',design:{motif:'waves',cover:'poster',album:'strip',turn:'slide'}},
 {theme:'pine',lettering:'hand',motion:'fade',design:{motif:'botanical',cover:'print',album:'stack',turn:'fade'}},
 {theme:'rose',lettering:'sans',motion:'auto',design:{motif:'celebration',cover:'split',album:'story',turn:'fold'}}
]
const names=de?{waves:'Meeresbrise',botanical:'Herbarium',celebration:'Konfetti',route:'Fernweh',heart:'Herzpost',stars:'Sternennacht',none:'Leinen'}:
 {waves:'Sea breeze',botanical:'Pressed leaves',celebration:'Confetti',route:'Wanderlust',heart:'Love letter',stars:'Starlight',none:'Linen'}

// A template is a handful of style choices. Never use an API-supplied label,
// markup fragment, image, account id or card text to build the picker.
function clean(item){
 if(!item?.design||Array.isArray(item)||Array.isArray(item.design)||
    !['theme','lettering','motion','design'].every(key=>Object.hasOwn(item,key))||
    !['motif','cover','album','turn'].every(key=>Object.hasOwn(item.design,key)))return
 const {theme,lettering,motion,design:{motif,cover,album,turn}}=item
 if(!['rose','sun','sea','pine'].includes(theme)||!['hand','serif','sans'].includes(lettering)||
    !['auto','fade','still'].includes(motion)||typeof motif!=='string'||!Object.hasOwn(names,motif)||
    !['poster','split','print'].includes(cover)||!['story','stack','strip'].includes(album)||
    !['slide','fade','flip','fold'].includes(turn))return
 return {theme,lettering,motion,design:{motif,cover,album,turn}}
}
const keyOf=({theme,lettering,motion,design:d})=>[theme,lettering,motion,d.motif,d.cover,d.album,d.turn].join('-')
const catalog=new Map(styles.map(item=>[keyOf(item),item]))
export const templateAt=key=>clean(catalog.get(key))

let loading
export function loadTemplates(){
 if(!loading)loading=Promise.resolve().then(()=>fetch('/api/templates',{cache:'no-store',signal:AbortSignal.timeout(6000)}))
  .then(reply=>reply.ok?reply.json():null).then(data=>{
   if(!Array.isArray(data?.templates))return
   for(const row of data.templates.slice(0,24)){
    const item=clean(row)
    if(item)catalog.set(keyOf(item),item)
   }
  }).catch(()=>{}).finally(()=>{loading=null})
 return loading
}

// Original miniature illustrations. All three pages are local, even when the
// layout came from a saved design.
const motifs={
 waves:'<circle cx="40" cy="27" r="15" fill="var(--sun)"/><path d="M5 38Q19 30 39 38T75 38M5 45Q19 37 39 45T75 45M14 52Q26 47 39 52T66 52" stroke="currentColor" stroke-width="2" fill="none"/><path d="M54 12q5 -2 8 3q2 -5 7 -5M11 23q4 -3 8 1q2 -6 7 -5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
 botanical:'<path d="M20 53Q25 37 61 10M29 40Q9 37 15 21Q30 25 29 40M37 32Q26 19 36 8Q46 20 37 32M29 43Q47 31 56 46Q39 54 29 43M47 25Q58 14 71 24Q59 34 47 25"/><circle cx="58" cy="12" r="6" fill="var(--sun)"/><circle cx="45" cy="13" r="3" fill="var(--sun)"/>',
 celebration:'<path d="M15 54L23 22L48 46Z"/><g stroke-width="3" stroke-linecap="round" fill="none"><path d="M29 17Q35 8 30 5M41 24Q39 9 54 13T69 4M53 37q7 -8 16 1" stroke="currentColor"/><path d="M51 25l10 -5M31 38l-8 9M65 48l6 3M11 16l-4 -5" stroke="var(--sun)"/></g><circle cx="46" cy="6" r="3"/><circle cx="66" cy="25" r="3"/>',
 route:'<path d="M10 44C49 63 64 30 39 33S12 4 57 16" stroke="currentColor" fill="none" stroke-width="2" stroke-dasharray="4 3"/><circle cx="9" cy="44" r="5"/><path d="M59 30C23 -10 95 -10 59 30" fill="var(--sun)"/><circle cx="59" cy="12" r="4"/>',
 stars:'<path d="M36 5Q39 26 58 26Q39 30 36 50Q32 30 12 26Q32 21 36 5M62 28L65 40L75 43L65 46L62 56L59 46L48 43L59 40Z"/><circle cx="63" cy="12" r="5" fill="var(--sun)"/><circle cx="13" cy="42" r="3"/>',
 heart:'<path d="M40 53C-17 19 26 -6 40 20C54 -6 97 19 40 53"/>',
 none:'<path fill="none" stroke="currentColor" d="M7 25H73M20 30H60"/>'
}
const greeting=de?'Für dich':'For you'
// The examples show three different compositions at postcard scale.
function illustratedFront(motif){
 if(motif==='waves')return `<text x="90" y="42" font-size="31">${greeting}</text>
  <circle cx="108" cy="68" r="20" fill="#ee8352"/>
  <path d="M6 80L40 74L59 78L79 74L100 79L145 69L174 76V114H6Z" fill="#467e9e"/>
  <path d="M6 84Q48 76 90 84T174 84V114H6" fill="#154871"/>
  <path d="M6 91Q45 84 78 91T155 91L174 87V114H6" fill="#277c89"/>
  <path d="M6 97Q33 90 73 99T151 99L174 95V114H6" fill="#105177"/>
  <g stroke="#ffdc9e" stroke-width="1.6" stroke-linecap="round"><path d="M92 82H115M103 86H123M92 90H109M103 95H114M105 100H115M105 105H110"/></g>
  <path d="M50 49q6-2 9 3q1-6 7-7M38 57q4-1 6 2q2-4 5-4" stroke="currentColor" fill="none" stroke-width="1.6"/>
  <path d="M30 82L46 58V82ZM49 68L58 82H49Z" fill="#fff5da"/><path d="M27 85H61L56 90H32" fill="#bc4027"/>`
 if(motif==='botanical')return `<g transform="rotate(-6 90 42)">
  <rect x="41" y="12" width="98" height="70" fill="#fffaf0"/>
  <rect x="46" y="16" width="88" height="58" fill="#dde0bd"/>
  <path d="M72 71Q82 42 110 25M80 71Q93 61 114 54M69 71Q67 54 62 44" fill="none" stroke="#325f43" stroke-width="1.5"/>
  <path d="M82 54Q64 48 78 23Q92 37 82 54M90 42Q89 27 100 19Q104 33 90 42M84 50Q99 36 115 43Q99 54 84 50M74 67Q82 51 98 57Q95 66 74 67M65 61Q52 55 53 44Q68 52 65 61M92 68Q105 57 124 64Q113 73 92 68" fill="#315743"/>
  <g fill="#c75536"><circle cx="62" cy="42" r="5"/><circle cx="116" cy="53" r="5"/><circle cx="109" cy="31" r="6"/><circle cx="115" cy="25" r="6"/><circle cx="118" cy="33" r="6"/></g>
  <circle cx="114" cy="30" r="4" fill="#f3bd55"/>
  <path d="M76 8l28 3-1 9-28-3Z" fill="#d2a758" opacity=".55"/></g>
  <text x="90" y="106" font-size="25">${greeting}</text>`
 if(motif==='celebration')return `<path d="M6 6H84V114H6Z" fill="#c03d36"/>
  <g transform="translate(6 19) rotate(-8 40 35)">
   <path d="M10 72L18 31L49 56Z" fill="#ffce74"/>
   <path d="M15 46L34 62M12 59L23 67" stroke="#e76343" stroke-width="4"/>
   <path d="M26 27Q38 22 29 14T37 1M37 33C54 6 54 40 68 20M48 44L68 38" fill="none" stroke="#ffe8cb" stroke-width="4"/>
   <path d="M6 11l8 3-4 7-7-3ZM52 50l10 7-5 6-10-6Z" fill="#f2a5ab"/>
   <circle cx="53" cy="10" r="6" fill="#ffce74"/><circle cx="62" cy="74" r="4" fill="#f9ece6"/>
  </g><text x="129" y="52" font-size="29">${de?'Für':'For'}</text>
  <text x="129" y="82" font-size="29">${de?'dich':'you'}</text>`
}
function cover({motif,cover}){
 const illustrated=illustratedFront(motif)
 if(illustrated&&styles.some(item=>item.design.motif===motif&&item.design.cover===cover))return illustrated
 const art=motifs[motif]
 if(cover==='split')return '<path d="M90 13V107" stroke="currentColor" opacity=".3"/><g transform="translate(9 29)">'+art+'</g><text x="132" y="67" font-size="21">'+greeting+'</text>'
 if(cover==='print')return '<g transform="translate(44 10) rotate(-5 46 36)"><rect width="92" height="72" fill="#fffdf7"/><rect x="4" y="4" width="84" height="56" fill="var(--tint)"/><g transform="translate(6 2)">'+art+'</g></g><text x="90" y="105" font-size="25">'+greeting+'</text>'
 return '<text x="90" y="43" font-size="29">'+greeting+'</text><g transform="translate(50 48)">'+art+'</g>'
}
const note='<path d="M99 19V101M18 45h56M18 56h67M18 67h49M18 78h57M111 75h47M111 86h47" stroke="currentColor" opacity=".45"/><rect x="132" y="18" width="29" height="35" stroke="currentColor" stroke-dasharray="2" fill="var(--tint)"/><path d="M108 36q11 -6 20 0t21 0M108 40q11 -6 20 0t21 0M108 44q11 -6 20 0t21 0" fill="none" stroke="currentColor"/><text x="47" y="33" font-size="15">'+greeting+'</text>'
function album(layout){
 const positions={story:[[12,19,-4],[91,25,5]],stack:[[30,22,-9],[76,15,7]],strip:[[10,36,0],[64,36,0],[118,36,0]]}
 return positions[layout].map(([x,y,angle],i)=>'<g transform="translate('+x+' '+y+') rotate('+angle+' 38 38) scale('+(layout==='strip'?.68:1)+')"><rect width="76" height="80" fill="#fffdf7"/><rect x="4" y="4" width="68" height="61" fill="var(--tint)"/><circle cx="'+(i%2?54:24)+'" cy="25" r="10" fill="var(--sun)"/><path d="M4 57L28 30L42 47L54 37L72 53V65H4Z" opacity="'+(i%2?.6:.85)+'"/></g>').join('')
}
function sample([key,item],active){
 const {theme,design,lettering}=item
 return '<button type="button" class="designChoice" data-act="template:'+key+'" aria-pressed="'+(key===active)+'">'+
  '<svg class="designArt" data-palette="'+theme+'" data-script="'+lettering+'" aria-hidden="true" viewBox="0 0 180 120">'+
  '<rect x="5" y="5" width="170" height="110" stroke="currentColor" stroke-width=".8" opacity=".6" fill="none"/>'+
  '<g class="designFront">'+cover(design)+'</g><g class="designNote">'+note+'</g><g class="designAlbum">'+album(design.album)+'</g></svg>'+
  '<span>'+names[design.motif]+'</span></button>'
}
export function templatePicker(selected){
 const item=clean(selected)
 const active=item?keyOf(item):'auto'
 if(item)catalog.set(active,item)
 const label=item?(de?'Vorlage gewählt':'Design selected')+' · '+names[item.design.motif]:(de?'Mit einer Vorlage starten':'Start from a design')
 const pages=de?['Vorne','Gruss','Fotos']:['Cover','Note','Photos']
 return '<details id="templates"><summary><svg aria-hidden="true" viewBox="0 0 34 26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path fill="#f3d9b8" d="M1 7L25 1L29 18L5 24Z"/><g transform="rotate(5 20 14)"><rect x="7" y="6" width="25" height="17" rx="1" fill="#fffaf0"/><path d="M23 10V19M11 13H19M11 16H17M26 10H29V14H26Z"/></g></svg>'+
  label+'</summary><div class="designRail">'+[...catalog].map(row=>sample(row,active)).join('')+'</div>'+
  '<div class="designControls"><div role="radiogroup" aria-label="'+(de?'Vorschau der Seiten':'Preview pages')+'">'+
  pages.map((label,i)=>'<label><input type="radio" name="samplePage" value="'+i+'" '+(i===0?'checked':'')+'>'+label+'</label>').join('')+
  '</div><button type="button" data-act="template:auto" aria-pressed="'+(!item)+'">'+(de?'Im Gespräch entscheiden':'Let the interview decide')+'</button></div></details>'
}

// Three stable, named examples let the interviewer understand "the second
// one" even when the saved design library changes. No personal content.
export function designTray(selected,open){
 const choice=clean(selected)
 const key=choice?keyOf(choice):'auto'
 const options=styles.map(item=>[keyOf(item),item])
 if(choice&&!options.some(([k])=>k===key)){
  catalog.set(key,choice)
  options.push([key,choice])
 }
 const title=choice?names[choice.design.motif]:(de?'Designideen':'Design ideas')
 const hint=choice?(de?'Was möchtest du daran ändern?':'What would you change about it?'):
  (de?'Wähle eine Richtung oder beschreib deine eigene.':'Pick a look or describe your own.')
 const reset=choice?'<button type="button" class="freeStyle" data-act="template:auto">'+(de?'Auswahl aufheben':'Clear selection')+'</button>':''
 return '<details id="designTray"'+(open?' open':'')+'><summary><svg aria-hidden="true" viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="6" width="17" height="13" rx="1" transform="rotate(-14 2 6)"/><rect x="11" y="6" width="19" height="14" rx="1" fill="#fffcf5" transform="rotate(8 11 6)"/><path d="M22 10l4 .6-.4 3-4-.6Z" fill="currentColor"/></svg>'+
  title+'</summary><div class="designRail">'+options.map(row=>sample(row,key)).join('')+'</div>'+
  '<div class="designHint"><span role="status">'+hint+'</span>'+reset+'</div></details>'
}
