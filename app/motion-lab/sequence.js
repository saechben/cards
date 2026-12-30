import {pose as drift} from './drift.js'
import {pose as toss} from './toss.js'

const {sin,PI,abs}=Math
const rad=PI/180
const clamp=x=>Math.max(0,Math.min(x,1))
const span=(t,a,b)=>clamp((t-a)/(b-a))
const ease=p=>p*p*(3-2*p)
const out=p=>1-(1-p)**3
const blend=(a,b,p)=>a+(b-a)*p
const still={x:0,y:0,z:0,rx:0,ry:0,rz:0}

// First the long edge strikes, then the paper slaps flat. Its tiny rebound
// reverses pitch around the opposite edge. The centre never goes below it.
export function drop(t){
 if(t>=1.13)return still
 const h=.63
 if(t<h){
  const u=t/h
  const rx=-37+21*u**1.5,ry=17-17*u
  return {x:-.078+.092*u,y:-1.17+.29*u+.82*u*u,
   z:.53-(.53-sin(rad*16)/3)*u*u,rx,ry,rz:-14+10*u}
 }
 const a=t-h,brake=(1-span(a,0,.32))**2
 const b=span(a,.081,.235),c=span(a,.235,.32)
 const rx=-16*(1-span(a,0,.081)**1.35)+4.2*sin(PI*b)-1.2*sin(PI*c)
 const z=abs(sin(rad*rx))/3+.012*sin(PI*b)+.002*sin(PI*c)
 return {x:.014*brake,y:-.04*brake-.06*z/sin(rad*16),z,rx,ry:0,rz:-4*(1-a/.5)**3}
}
export const scenes=[
 {name:'Drop',pose:drop,marks:[0,1.63,4.35,7.36,9.30],tilt:-3.8,card:-3.1},
 {name:'Drift',pose:drift,marks:[0,2.25,5.58,9.04,11.44],tilt:3.2,card:2.6},
 {name:'Toss',pose:toss,marks:[0,1.68,3.98,6.70,8.48],tilt:-6.5,card:-5.2}
]
export function sample(index,t){
 const m=scenes[index],a=index===0,b=index===1,c=index===2
 const [,open,turn,photos,end]=m.marks
 const p=m.pose(t)
 const o=span(t,open,turn)
 const seal=ease(span(o,.005,.105))
 const fold=ease(span(o,.07,c?.33:.38))
 const pull=ease(span(o,.29,.68))
 const away=span(o,.68,.97)
 // Both objects move together until the print clears the pocket. From
 // here a separate sheet inherits the insert's exact world coordinates.
 const toY=b?.319:c?.335:.313
 const envSize=1-.19*ease(span(o,.03,.35))
 const air=sin(PI*pull)
 const eZ=p.z+.034*sin(PI*fold)
 const env={x:p.x+(b?.055:c?-.08:.022)*pull+(c?-.53:.065)*away**2,
  y:p.y+.105*fold+(toY-.105)*pull+1.12*away**2,z:eZ,
  rx:p.rx+5.6*sin(PI*fold),ry:p.ry,
  rz:p.rz+m.tilt*(1-ease(span(o,.06,.36)))+air*(b?-3:c?5:1)+(c?23:-14)*away**2,scale:envSize}
 const topY=toY-.655*envSize
 const lift=c?out(span(away,0,.75)):ease(span(away,0,.79))
 const land=span(away,.8,1)
 const bob=sin(PI*land)
 const liftX=blend(b?.055:c?-.08:.022,0,lift)+(b?-.095:c?.086:.015)*sin(PI*lift)
 const liftY=topY*(1-lift)-.009*bob
 const rise=sin(PI*lift)
 const face={x:liftX,y:liftY,z:.112*rise+.012*bob,scale:blend(envSize*.94,1,lift),
   rx:(a?-13:b?-7:8)*rise+1.8*bob,ry:(b?-13:c?14:-4)*rise,
   rz:m.card*lift+(a?-3:b?-7:12)*rise}
 // Each flip is a physical half turn. Pitch is applied outside yaw so
 // the inscription is upright on the far side of the sheet.
 const u=span(t,turn,turn+(a?1.09:b?1.46:.87))
 const flip=a?ease(u):b?(u-sin(2*PI*u)/(2*PI)):ease(u)**.76
 const arc=sin(PI*flip)
 const pivot=a?-1:1
 const reveal=span(t,photos,end)
 const scatter=ease(span(reveal,0,.55))
 const slide=c?ease(span(reveal,0,.63)):0
 const card={
  x:face.x+arc*(a?.077:b?-.106:-.148)+slide*.067,
  y:face.y-arc*(b?.032:.063)-.035*scatter,
  z:face.z+(a?.185:b?.13:.16)*arc,
  rx:face.rx+(b?180*flip:(a?-6:-23)*arc),
  ry:b?9*arc:180*pivot*flip,
  rz:face.rz+((a?3.5:b?-4:5)-m.card)*flip+(a?4:b?10:-12)*arc+(c?9:-6)*scatter,
  scale:face.scale*(1-.09*scatter)
 }
 // Lift by at least the projected distance of the lowest corner from
 // the centre. This keeps both edges out of the desk on the half turn.
 const pitch=card.rx*rad,yaw=card.ry*rad
 const rim=card.scale*(abs(sin(pitch))/3+abs(sin(yaw)*Math.cos(pitch))*.5)
 card.z=Math.max(card.z,rim+.019*arc)
 const prints=[0,1].map((j)=>{
  const hand=j*2-1
  const s=span(reveal,j*(c?.11:.23),j*(c?.11:.23)+(b?.70:c?.68:.61))
  const landed=a?span(s,0,.78):ease(s)
  const k=1-landed
  const recoil=sin(PI*span(s,.78,1))
  const endX=j?.227:-.23,endY=j?.023:-.032
  const z=a?.38*(1-landed**2)+.023*recoil:.32*k
  return {x:endX+(a?.11*hand*k:b?-.29*k*hand:1.04*k),
   y:endY-(a?1.11*(1-landed**2)+.012*recoil:b?.97*k+.07*sin(PI*landed):.22*k),
   z,rx:(a?-25:b?-34:21)*k+(a?4*recoil:0),
   ry:(b?52:23)*hand*k+(b?sin(PI*landed)*21:0),
   rz:hand*(j?8:9)+(a?18*hand*k:b?-36*hand*k:-42*k)+
   (b?11*hand*sin(PI*landed):a?hand*1.5*recoil:0)}
 })
 return {env,flap:fold*179.96,seal,pull,cleared:o>=.68,card,prints,flip,showPhotos:t>=photos,
  envelopeVisible:away<.97,fade:1-ease(span(away,.2,.96))}
}
