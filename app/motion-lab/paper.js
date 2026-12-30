import {seal} from './wax.js'
import {sample} from './sequence.js'

export function makePlayer(plane){
 const find=selector=>plane.querySelector(selector)
 const mail=find('.mail'),sheet=find('.sheet'),flap=find('.flap')
 const insert=find('.insert'),wax=find('.wax')
 const figures=[...plane.querySelectorAll('.print')],photoPile=find('.photos')
 const envShade=find('.envShade'),pageShade=find('.shadow')
 const front=sheet.querySelector('.front'),back=sheet.querySelector('.back')
 insert.append(front.cloneNode(true))
 insert.setAttribute('aria-hidden','true')
 wax.append(seal())
 const foldShadow=document.createElement('div')
 foldShadow.className='flapShadow'
 flap.before(foldShadow)
 return {mail,sheet,flap,insert,wax,figures,photoPile,envShade,pageShade,front,back,foldShadow}
}
function transform(node,p,width,arrival=false){
 const yaw=' rotateY('+p.ry+'deg)',pitch=' rotateX('+p.rx+'deg)'
 node.style.transform='translate3d('+p.x*width+'px,'+p.y*width+'px,'+p.z*width+'px) rotateZ('+p.rz+'deg)'+(arrival?yaw+pitch:pitch+yaw)+' scale('+(p.scale??1)+')'
}
function shade(node,p,width){
 const h=Math.min(.59,p.z),tilt=Math.cos(p.ry*Math.PI/180)
 const sx=Math.max(.035,Math.abs(tilt))*(p.scale??1)
 const sy=Math.max(.045,Math.abs(Math.cos(p.rx*Math.PI/180)))*(p.scale??1)
 node.style.transform='translate('+((p.x+.009+h*.21)*width)+'px,'+((p.y+.019+h*.53)*width)+'px) rotate('+p.rz+'deg) scale('+sx+','+sy+')'
 node.style.filter='blur('+(width*(.021+.147*h))+'px)'
 node.style.opacity=String(.255/(1+5*h))
}
export function paint(player,index,time,width){
 const {mail,sheet,flap,insert,wax,figures,photoPile,envShade,pageShade,front,back,foldShadow}=player
 const s=sample(index,time)
 if(!player.custom)back.style.transform=index===1?'rotateX(180deg)':'rotateY(180deg)'
 mail.hidden=envShade.hidden=!s.envelopeVisible
 if(s.envelopeVisible){
  transform(mail,s.env,width,true);shade(envShade,s.env,width)
  if(s.fade!==1)envShade.style.opacity=Number(envShade.style.opacity)*s.fade
  mail.style.opacity=s.fade
  // Positive rotation lifts the lower lip toward the eye.
  flap.style.transform='perspective('+2.7*width+'px) rotateX('+s.flap+'deg)'
  flap.style.zIndex=s.flap>90?'0':'3'
  foldShadow.style.opacity=Math.max(0,1-s.flap/72)
  foldShadow.style.transform='translateY(.58cqw) scaleY('+Math.max(.05,Math.cos(s.flap*Math.PI/180))+')'
  wax.style.transform='translateY(-50%) translateZ(1px) scale('+(1+.055*Math.sin(Math.PI*s.seal))+') rotate('+(-6+8*s.seal)+'deg)'
  insert.style.transform='translateY('+(-98.25*s.pull)+'%) scale(.94)'
  insert.hidden=s.cleared
 }
 sheet.hidden=pageShade.hidden=!s.cleared
 if(s.cleared){
  transform(sheet,s.card,width);shade(pageShade,s.card,width)
  const lit=Math.sin(Math.PI*s.flip)
  front.style.filter=back.style.filter=lit>.001?'brightness('+(1-.32*lit)+')':''
  back.setAttribute('aria-hidden',s.flip<.5);front.setAttribute('aria-hidden',s.flip>=.5)
 }
 if(photoPile)photoPile.hidden=!s.showPhotos
 if(s.showPhotos)s.prints.forEach((p,j)=>{
  const photo=figures[j]
  transform(photo,p,width)
  const h=p.z
  photo.style.boxShadow='.08cqw .19cqw .07cqw #a99073,'+(.35+h*14)+'cqw '+(.75+h*31)+'cqw '+(1.45+h*13)+'cqw rgb(62 36 11 / '+(.24-h*.35)+')'
 })
}
// Grain and out-of-focus leaves are fixed on the table, independent from
// the moving paper. Render once to keep per-frame work on the compositor.
export function paper(){
 let seed=76254
 const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 const tile=document.createElement('canvas'),p=tile.getContext('2d')
 tile.width=tile.height=280
 const grain=p.createImageData(280,280)
 for(let i=0;i<grain.data.length;i+=4){
  const v=rand()*255
  grain.data[i]=grain.data[i+1]=grain.data[i+2]=v
  grain.data[i+3]=28
 }
 p.putImageData(grain,0,0)
 document.documentElement.style.setProperty('--grain','url('+tile.toDataURL()+')')
 const tree=document.querySelector('#garden'),c=tree.getContext('2d')
 tree.width=1520;tree.height=980
 function branch(x,y,angle,l,n){
  const ex=x+l*Math.cos(angle),ey=y+l*Math.sin(angle)
  c.beginPath();c.moveTo(x,y)
  c.quadraticCurveTo(x+(ex-x)*.43-6,y+(ey-y)*.57,ex,ey)
  c.lineWidth=1.2*n+2;c.strokeStyle='#7d684ec5';c.stroke()
  if(n>0){
   branch(ex,ey,angle-.2+rand()*.65,l*.74,n-1)
   branch(x+.67*(ex-x),y+.67*(ey-y),angle-.85+rand()*.2,l*.7,n-1)
  }
  if(n<3){
   for(let j=0;j<3;j++){
    c.save();c.translate(ex,ey);c.rotate(angle+j*1.35-1)
    c.scale(.44+rand()*.79,.28+rand()*.45)
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(23,-47,66,-28,131,-2)
    c.bezierCurveTo(80,21,33,45,0,0)
    c.fillStyle='rgba(102,88,60,'+(.32+rand()*.6)+')';c.fill();c.restore()
   }
  }
 }
 branch(-135,580,-.9,190,4)
 branch(93,-98,1.08,113,3)
 c.translate(1520,980);c.rotate(Math.PI)
 branch(-127,418,-.76,176,4)
}
