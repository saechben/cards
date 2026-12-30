import {inks,prints} from './stamp.js'

const edge=(n,x,y)=>('l'+2*x+' '+2*y+'a4 4 0 0 0 '+8*x+' '+8*y+'l'+2*x+' '+2*y).repeat(n)
const paper=`<path fill="var(--paper)" d="M3 0${edge(12,1,0)+edge(15,0,1)+edge(12,-1,0)+edge(15,0,-1)}Z"/>`
const reverse=`<svg class="back" viewBox="0 0 150 180">${paper}
 <rect x="12" y="9" width="126" height="162" fill="#b9daca"/>
 <g fill="none" stroke="#36796b">
  <rect x="16" y="13" width="118" height="154" stroke-width="2"/>
  <rect x="20" y="17" width="110" height="146"/>
  ${Array.from({length:15},(_,i)=>'<path d="M24 '+(28+9*i)+'q8-5 17 0t17 0t17 0t17 0t17 0t17 0" opacity=".53"/>').join('')}
  <ellipse cx="75" cy="90" rx="40" ry="48" stroke-width="2" fill="#fff3d4"/>
  <ellipse cx="75" cy="90" rx="35" ry="43"/>
 </g>
 <path fill="#cb4a37" d="M75 112Q42 88 53 76q11-12 22 3 12-15 22-3 11 12-22 36Z"/>
 <path fill="#36796b" d="m75 52 2 5 5 2-5 2-2 5-2-5-5-2 5-2zm0 62 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
</svg>`

function face(id){
 const [,,dark,mid,sky,sun]=inks[id]
 return `<svg class="front" viewBox="0 0 150 180" style="--mid:${mid};--sun:${sun};--sky:${sky};color:${dark}">
  ${paper}<rect x="12" y="9" width="126" height="162" fill="currentColor"/>
  <svg x="12" y="9" width="126" height="132" overflow="hidden" fill="currentColor">
   <rect width="126" height="132" fill="var(--sky)"/>${prints[id][2]}
  </svg>
  <text x="76" y="161" text-anchor="middle" fill="var(--paper)" font-family="Georgia,serif" font-size="13" letter-spacing="1.5">DEAR MEMORI</text>
 </svg>`
}

const style=`
:host{display:block;width:min(410px,100%);margin:auto;--paper:#fff9e9;--wine:#702738;color:var(--wine);font:500 14px/1.35 DM,system-ui,sans-serif}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px 2.5%;padding:7px 2px}
button{color:inherit;cursor:pointer;touch-action:manipulation;appearance:none;background:none;border:0;padding:0;min-width:0;font:inherit;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.tile{width:100%;aspect-ratio:5/6;perspective:540px}
.tile span{display:block;width:100%;height:100%;position:relative;transform-style:preserve-3d;transition:transform .39s cubic-bezier(.27,.72,.24,1.08)}
.tile svg{display:block}
.tile span>svg{position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;filter:drop-shadow(.6px 1.5px 1.6px #482a2245)}
.front{transform:rotateY(180deg)}
@media(hover:hover){.tile:not(.up):hover span{transform:translateY(-3px) rotateZ(-2deg)}}
.up span{transform:rotateY(180deg)}
.match{cursor:default}
.match span{transform:rotateY(180deg) scale(.94)}
.match .front{filter:drop-shadow(0 1px 1px #482a2233)}
footer{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 4px 0}
output{color:#634c47;text-align:left;text-wrap:pretty}
.again{min-height:44px;font-weight:700;white-space:nowrap;display:flex;align-items:center;gap:6px}
.again:hover{text-decoration:underline;text-underline-offset:3px}
.again svg{width:17px}
@media(prefers-reduced-motion:reduce){.tile span{transition:none}}
`

export function mountPairs(container,{de=false}={}){
 const t=(en,ger)=>de?ger:en
 const node=document.createElement('div')
 const root=node.attachShadow({mode:'open'})
 root.innerHTML=`<style>${style}</style><div lang="${t('en','de')}">
  <div class="grid" role="group" aria-label="${t('Matching stamps','Briefmarkenpaare')}"></div>
  <footer><output aria-live="polite"></output><button type="button" class="again">
   <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9a7 7 0 1 1 1.5 5.5M3 4v5h5"/></svg><span></span>
  </button></footer></div>`
 container.replaceChildren(node)
 const grid=root.querySelector('.grid'),status=root.querySelector('output')
 const again=root.querySelector('.again'),action=again.querySelector('span')
 const name=i=>prints[deck[i]][de?1:0]
 let deck,open,found,tiles

 function show(message){
  tiles.forEach((tile,i)=>{
   const matched=found.has(i),visible=matched||open.includes(i)
   tile.classList.toggle('up',visible)
   tile.classList.toggle('match',matched)
   tile.tabIndex=matched?-1:0
   tile.setAttribute('aria-disabled',String(matched))
   const state=visible?name(i)+(matched?t(', matched',', gefunden'):''):t('face down','verdeckt')
   tile.setAttribute('aria-label',t('Stamp ','Marke ')+(i+1)+', '+state)
  })
  status.textContent=message
  action.textContent=found.size===deck.length?t('Play again','Nochmal spielen'):t('Shuffle','Mischen')
 }
 function turn(i){
  if(found.has(i))return
  // Leave mismatches visible until the next choice, even during long pauses.
  if(open.length===2)open=[]
  if(open[0]===i)return
  open.push(i)
  if(open.length===1)return show(t('Find its match.','Finde die zweite Marke.'))
  if(deck[open[0]]!==deck[i])return show(t('Try another stamp.','Versuch eine andere.'))
  open.forEach(k=>found.add(k))
  open=[]
  const complete=found.size===deck.length
  show(complete?t('All four pairs found!','Alle Paare gefunden!'):t('A matching pair!','Ein Paar gefunden!'))
  if(complete)again.focus({preventScroll:true})
 }
 function deal(){
  deck=[0,1,2,3,0,1,2,3]
  for(let i=deck.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[deck[i],deck[j]]=[deck[j],deck[i]]
  }
  open=[];found=new Set()
  grid.innerHTML=deck.map(id=>`<button type="button" class="tile"><span aria-hidden="true">${reverse}${face(id)}</span></button>`).join('')
  tiles=[...grid.querySelectorAll('button')]
  tiles.forEach((tile,i)=>tile.onclick=()=>turn(i))
  show(t('Find four matching pairs.','Finde vier Paare.'))
 }
 again.onclick=()=>{deal();tiles[0].focus({preventScroll:true})}
 deal()
 return ()=>node.remove()
}
