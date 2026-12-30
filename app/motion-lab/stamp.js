// One miniature print at a time. This is a local toy, with no draft or network access.
export const inks=[
 ['Lake blue','Seeblau','#23466a','#547fa4','#b0ced5','#f18555'],
 ['Vermilion','Zinnoberrot','#a43729','#d36146','#f1b895','#ffcf69'],
 ['Pine','Tannengrün','#145649','#459380','#b5d7bf','#e89362'],
 ['Blackberry','Brombeere','#653453','#a66178','#e6b6b0','#eeac58']
]
export const prints=[
 ['First light','Morgenlicht',`
  <circle cx="76" cy="48" r="26" fill="var(--sun)"/>
  <g stroke="var(--paper)" stroke-width="1.5" stroke-linecap="round" fill="none">
   <path d="M-1 35h34m-18 4h26m60 5h31m-24 4h7M22 18l6 3 6-4m-1 8 4 2 4-3"/>
  </g>
  <path fill="var(--mid)" d="M-1 62 12 50l7 2 18-21 25 31 16 6 22-18 9 10 5-2 14 22v31H-1z"/>
  <path d="M-1 95 17 75l10-4 30-38 7 10 4 1 11 18 10 3 9 10 28-14v47H-1z"/>
  <path fill="var(--paper)" d="M16 77l12-10 29-34 7 10 4 1 11 18-14-12 8 16-15-17-1 10-4-7-15 17 8-16zm64 3 14-9 12-9 8 2-17 8 3-4z"/>
  <path fill="var(--sky)" d="M0 94Q29 88 64 92T126 90v45H0z"/>
  <path fill="var(--mid)" d="M14 95h53l13 3-17 1-13 6-8-4h-7zM0 87l38 3 12 5H0z"/>
  <path fill="var(--paper)" d="M52 96h47l-22 2 8 2H59l12-2zm1 8h36l-11 2 6 2H62l9-2zm7 8h23l-15 2z"/>
  <path d="M0 104q12-1 32 6l12 6 28 8 17-5 40-12v32H-1z"/>
  <path d="M9 115h17l-5-8h4l-6-10h3l-5-12-5 12h3l-6 10h5zm13 3h16l-5-10h3l-7-16-5 16h3zm73 5h22l-7-11h4l-6-11h3l-7-15-6 15h3l-7 11h5zm13-6h20l-5-13h4l-7-15h4l-8-19-7 19h4l-7 15h6z"/>
 `],
 ['Under sail','Unter Segeln',`
  <circle cx="34" cy="49" r="24" fill="var(--sun)"/>
  <path fill="var(--paper)" d="M-2 70h58l-9-3Q37 66 35 61q-4 3-8 0Q13 59 12 53H0z"/>
  <path stroke="var(--paper)" stroke-width="1.8" stroke-linecap="round" fill="none" d="M5 34h17M0 38h35m42 5q6-1 8 4 1-4 6-6m-2 15 5 2 4-4"/>
  <path fill="var(--mid)" d="M0 86 23 73l20 9 9 5 38-11 17 1 21-15v38H0z"/>
  <path d="M0 76q12 6 29 5l19 8H0zM128 72l-16 7-24 9h40z"/>
  <path fill="var(--mid)" d="M0 88h126v50H0z"/>
  <path d="M60 92H40Q55 67 61 24zm5-1 35-1-36-61z"/>
  <path fill="var(--paper)" d="M57 28 19 88q17-8 36 0zm9 7 27 52-28-3q10-19 1-49z"/>
  <path fill="none" stroke="currentColor" stroke-width="1.6" d="M60 21v77"/>
  <path fill="var(--sun)" d="M61 21v10l21-5z"/>
  <path d="M24 94q36 5 78-2l-15 12H38zM0 118l22-8q11-3 23 1t30 2q34-9 52-7v30H0z"/>
  <g stroke="var(--paper)" fill="none" stroke-linecap="round" stroke-width="1.5">
   <path d="M-9 98h20m-3 4h14m-9 9q13-8 33-5l14 3m9 0q25-7 45-7M93 114l22-3m-96 7 12-3m8 0q22 6 38 3m-19 7h15m9-1 13-2"/>
  </g>
 `],
 ['Wild tulips','Wilde Tulpen',`
  <path fill="var(--paper)" d="M12 142V59a51 51 0 0 1 102 0v83z"/>
  <path d="M46 135Q42 95 17 83q7 25 4 38L1 114v22zm14-1q6-31 45-61-6 34-27 53 24-19 44-15l-16 26z"/>
  <path fill="var(--mid)" d="M53 136Q29 94 46 69q13 28 13 54 21-24 33-31-4 31-23 45z"/>
  <path stroke="currentColor" stroke-width="2.8" fill="none" d="M57 135Q82 91 61 43M57 135Q56 99 30 63m35 65Q61 80 96 53"/>
  <g fill="var(--sun)">
   <path d="M39 21Q41 58 64 56q18-4 12-44L63 28 51 15l-1 11z"/>
   <path d="M16 47Q4 77 34 74q15-9 1-35l-5 12-10-10 1 11z"/>
   <path d="M93 38q-21 26 1 29 26 3 19-25l-9 8-3-14-5 12z"/>
  </g>
  <path d="M39 21q0 38 25 35-9-24-25-35zm-23 26q6 5 18 27-25 5-18-27zm97-5-19 25q20 3 19-25z" opacity=".66"/>
  <path stroke="var(--paper)" stroke-linecap="round" d="m22 95 13 21m62-30L81 112m-33-24 6 23"/>
 `],
 ['Midnight','Mitternacht',`
  <path d="M0 0h126v132H0z"/>
  <path fill="var(--paper)" d="M44 19a22 22 0 1 0 19 30A23 23 0 0 1 44 19z"/>
  <g fill="var(--sun)"><path d="M76 25l2 8 6 1-6 2-2 7-2-7-6-2 6-1zM14 54l1 5 5 1-5 1-1 5-1-5-5-1 5-1zM92 44l1 5 5 1-5 1-1 5-1-5-5-1 5-1z"/></g>
  <g fill="var(--paper)"><circle cx="14" cy="28" r="1.6"/><circle cx="55" cy="11" r="1"/><circle cx="83" cy="17" r="1.3"/><circle cx="116" cy="36" r="1.1"/><circle cx="55" cy="60" r="1.1"/><circle cx="108" cy="65" r="1.6"/><circle cx="72" cy="56" r="1.2"/></g>
  <path fill="var(--mid)" d="M0 70q36-17 73 4 30 16 58 1v57H0z"/>
  <path fill="var(--sky)" d="M0 93q43 5 81-9 27-10 45-5v53H0z"/>
  <path fill="var(--paper)" d="M0 87q43-6 91 15 20 9 40 4v30H0z"/>
  <path d="M57 83l18-16 16 14v20l-34-8zM27 93h21l-7-13h4l-8-20-8 20h4zm68 10h29l-9-14h7l-9-13h5l-8-20-9 20h5l-9 13h6zM0 103q48 31 98 18l31-13v31H0z"/>
  <path stroke="var(--paper)" stroke-width="3" d="M52 84l23-18 21 17" fill="none"/>
  <path fill="var(--sun)" d="M65 83h5v6h-5zM77 83h6v15h-6zM81 99l5 8-9 2 19 7-12 2-16-10 11-2-2-8z"/>
 `]
]

function edge(){
 const side=(count,x,y)=>(
  'l'+2*x+' '+2*y+'a3 3 0 0 0 '+6*x+' '+6*y+'l'+2*x+' '+2*y
 ).repeat(count)
 return 'M0 0'+side(15,1,0)+side(18,0,1)+side(15,-1,0)+side(18,0,-1)+'Z'
}

function post(de){
 return `<g class="letter">
  <rect x="34" y="21" width="292" height="174" rx="2" fill="url(#stripes)"/>
  <rect x="38" y="25" width="284" height="166" fill="#fffae9"/>
  <path d="M172 57v109M186 112h115m-115 18h115m-115 18h115m-115 18h75" stroke="#d4c7b2" fill="none"/>
  <g transform="rotate(-7 105 91)" fill="#493b47">
   <text x="54" y="85" font-family="Hand, cursive" font-size="21" font-style="italic">${de?'Alles Liebe,':'With love,'}</text>
   <path d="M61 108c20-12 27-18 27-13s-29 17-18 21c7 3 31-22 21-9s3 3 7 1-5 8 5 4 17-15 13-10-16 12-2 9l21-8m-67 22q45-11 66-8" fill="none" stroke="#493b47" stroke-width="1.5" stroke-linecap="round"/>
   <path d="M133 143q-23-18-13-24 7-4 12 8 6-12 13-7 6 5-12 23" transform="translate(-8 9)" fill="#c94e40"/>
  </g>
 </g>`
}

const cancel=`<g class="cancel">
 <g transform="translate(230 73) rotate(-13)" stroke="#262435" opacity=".75" fill="none">
  <circle r="26" stroke-width="1.7" stroke-dasharray="39 1 84 1 31 2"/>
  <circle r="22.7" stroke-width=".8"/>
  <path d="M-25-6h50M-25 6h50" stroke-width="1.3"/>
  <g stroke-width="1.5" stroke-linecap="round">
   ${[-9,-3,3,9].map(y=>'<path d="M30 '+y+'q9-5 18 0t18 0t18 0"/>').join('')}
  </g>
  <g stroke="none" fill="#262435" font-size="7" font-weight="700" letter-spacing="1.4" text-anchor="middle">
   <text y="-11">POST</text><text y="2.6">MEMORI</text>
   <path d="M0 18q-8-6-4-8 2-1 4 2 2-3 4-2 4 2-4 8"/>
  </g>
 </g>
</g>`

const style=`
:host{display:block;width:min(100%,360px);margin-inline:auto;--wine:#702738;--paper:#fff8e6;font:500 14px/1.2 DM,system-ui,sans-serif}
*{box-sizing:border-box}
.studio{display:grid;place-items:center;gap:4px;position:relative;color:var(--wine)}
button{appearance:none;display:grid;place-items:center;border:0;background:transparent;color:inherit;padding:0;cursor:pointer;font:inherit;min-height:44px;min-width:44px;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
button:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.scene{position:relative;width:100%}
.print{width:100%;border-radius:8px;cursor:default}
.print svg{width:100%;height:auto;display:block;overflow:visible;pointer-events:none}
.print .stamp{pointer-events:visiblePainted;cursor:pointer}
.prev,.next{position:absolute;top:50%;transform:translateY(-50%);border-radius:50%;border:1px solid #70273833;transition:background .2s,opacity .2s}
.prev{left:5%}.next{right:5%}
.prev:hover,.next:hover{background:#70273809}
.prev svg,.next svg{width:18px;height:18px}
.inks{display:flex;align-items:center;justify-content:center;transition:opacity .2s}
.ink{border-radius:50%}
.ink:before{content:'';width:23px;height:23px;border-radius:50%;background:var(--swatch);box-shadow:inset 0 1px 3px #1606151f;transition:transform .2s}
.ink[aria-pressed=true]:before{outline:1.6px solid var(--swatch);outline-offset:3px}
.ink:hover:before{transform:scale(1.09)}
.cta{border-radius:50px;background:var(--wine);color:#fffaf0;margin-top:8px;font-size:14px;font-weight:600;min-width:148px;padding:0 24px;transition:transform .18s,background .18s}
.cta:focus-visible{outline-color:var(--wine)}
.cta:hover{background:#58202e;transform:translateY(-2px)}
.cta:active{transform:translateY(1px)}
.stamp{transform:translate(180px,108px) rotate(-5deg);filter:drop-shadow(0 1px 1px #462f242e) drop-shadow(1px 7px 5px #462f2429);transition:transform .35s cubic-bezier(.16,.88,.36,1)}
.studio:not(.placed) .stamp:hover{transform:translate(180px,105px) rotate(-2deg)}
.letter{transform-origin:180px 108px;transform:translateY(14px) scale(.93);opacity:0;transition:opacity .22s,transform .4s;filter:drop-shadow(1px 4px 4px #462f2422)}
.cancel{transform-origin:230px 73px;opacity:0}
.placed .prev,.placed .next,.placed .inks{opacity:0;pointer-events:none}
.placed .letter{opacity:1;transform:rotate(-2deg)}
.placed .stamp{animation:land .66s cubic-bezier(.24,.76,.25,1) both;filter:drop-shadow(.3px 1px 1px #462f2440)}
.placed .cancel{animation:press .23s .68s both}
.status{position:absolute;top:calc(100% - 77px);font-size:14px;color:#644f4c;pointer-events:none;max-width:95%}
.studio:not(.placed) .status{width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@keyframes land{
 0%{transform:translate(180px,108px) rotate(-5deg)}
 22%{transform:translate(182px,99px) rotate(-9deg) scale(1.04)}
 73%{transform:translate(277px,70px) rotate(5deg) scale(.407)}
 87%{transform:translate(277px,70px) rotate(4deg) scale(.428)}
 100%{transform:translate(277px,70px) rotate(4deg) scale(.42)}
}
@keyframes press{
 0%{transform:scale(1.6);opacity:0}
 46%{transform:scale(.97);opacity:1}
 100%{transform:scale(1);opacity:.97}
}
@media (prefers-reduced-motion:reduce){
 *,*:before{animation:none!important;transition:none!important}
 .placed .stamp{transform:translate(277px,70px) rotate(4deg) scale(.42)}
 .placed .cancel{opacity:1}
}
`

export function mountStamp(container,{de=false,onPlace}={}){
 const t=(en,german)=>de?german:en
 const node=document.createElement('div')
 const root=node.attachShadow({mode:'open'})
 const turn=(direction,label)=>`<button type="button" class="${direction}" aria-label="${label}"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="${direction==='next'?'M7 4l6 6-6 6':'M13 4l-6 6 6 6'}" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
 root.innerHTML=`<style>${style}</style>
  <div class="studio" lang="${de?'de':'en'}" role="group" aria-label="${t('Stamp workshop','Briefmarkenwerkstatt')}">
   <div class="scene">
    <button class="print" type="button">
     <svg viewBox="0 0 360 216" aria-hidden="true" focusable="false">
      <defs>
       <pattern id="stripes" patternUnits="userSpaceOnUse" width="40" height="40" patternTransform="rotate(42)">
        <rect width="40" height="40" fill="#fffae9"/><rect width="12" height="40" fill="#af4640"/><rect x="20" width="12" height="40" fill="#355b79"/>
       </pattern>
       <clipPath id="window"><rect width="126" height="132"/></clipPath>
       <clipPath id="printArea"><rect width="126" height="156"/></clipPath>
       <filter id="fibre" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
      </defs>
      ${post(de)}
      <g class="stamp">
       <g transform="translate(-75 -90)">
        <path d="${edge()}" fill="var(--paper)"/>
        <rect x="8" y="8" width="134" height="164" fill="none" stroke="var(--dark)" stroke-width="1.5"/>
        <g transform="translate(12 12)" fill="var(--dark)" color="var(--dark)">
         <path d="M0 0h126v132H0z" fill="var(--sky)"/>
         <g class="art" clip-path="url(#window)"></g>
         <rect x="92" width="34" height="27" fill="var(--paper)"/>
         <text x="109" y="20" text-anchor="middle" font-family="Georgia,serif" font-size="20" font-style="italic">1</text>
         <path d="M101 14h3m12 0h3" stroke="currentColor"/>
         <rect y="132" width="126" height="24"/>
         <text x="64" y="148.8" text-anchor="middle" font-family="Georgia,serif" font-size="12" letter-spacing="1.7" fill="var(--paper)">DEAR MEMORI</text>
         <g clip-path="url(#printArea)" opacity=".19" style="mix-blend-mode:multiply" pointer-events="none">
          <rect width="126" height="156" filter="url(#fibre)"/>
         </g>
        </g>
       </g>
      </g>
      ${cancel}
     </svg>
    </button>
    ${turn('prev',t('Previous illustration','Vorheriges Motiv'))}
    ${turn('next',t('Next illustration','Nächstes Motiv'))}
   </div>
   <div class="inks" role="group" aria-label="${t('Ink colour','Druckfarbe')}">
    ${inks.map(([en,german,swatch])=>`<button class="ink" style="--swatch:${swatch}" aria-pressed="false" aria-label="${t(en,german)}" title="${t(en,german)}" type="button"></button>`).join('')}
   </div>
   <div class="status" role="status"></div>
   <button class="cta" type="button"></button>
  </div>`
 container.replaceChildren(node)
 const $=selector=>root.querySelector(selector)
 const studio=$('.studio'),choices=[...root.querySelectorAll('.ink')]
 let index=0,ink=0,placed=false
 function paint(){
  const [name,motiv,art]=prints[index]
  const [color,farbe,dark,mid,sky,sun]=inks[ink]
  const print=t(name,motiv)+', '+t(color,farbe)
  for(const [key,value] of Object.entries({dark,mid,sky,sun}))studio.style.setProperty('--'+key,value)
  $('.art').innerHTML=art
  choices.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===ink)))
  $('.status').textContent=placed?t('Stamped!','Gestempelt!'):print
  $('.cta').textContent=placed?t('Make another','Noch eine gestalten'):t('Stamp it','Aufkleben')
  $('.print').setAttribute('aria-label',(placed?t('Make another','Noch eine gestalten'):t('Stamp it','Aufkleben'))+' · '+print)
  studio.classList.toggle('placed',placed)
  for(const el of root.querySelectorAll('.prev,.next,.ink'))el.disabled=placed
 }
 function cycle(step){
  if(placed)return
  index=(index+step+prints.length)%prints.length
  paint()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   $('.art').animate([{opacity:.32,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:225,easing:'ease-out'})
 }
 function press(){
  placed=!placed
  if(!placed)index=(index+1)%prints.length
  paint()
  const [,,dark,mid,sky,sun]=inks[ink]
  onPlace?.(placed?{art:prints[index][2],dark,mid,sky,sun}:null)
 }
 $('.prev').onclick=()=>cycle(-1)
 $('.next').onclick=()=>cycle(1)
 $('.print').onclick=$('.cta').onclick=press
 choices.forEach((button,i)=>button.onclick=()=>{ink=i;paint()})
 studio.addEventListener('keydown',e=>{
  if(placed||e.ctrlKey||e.altKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  cycle(e.key==='ArrowRight'?1:-1)
 })
 paint()
 return ()=>node.remove()
}
