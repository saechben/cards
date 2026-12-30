// A loose envelope catches air once before the lower edge meets the desk.
// Coordinates use envelope widths, seconds, and CSS rotation angles.
export function envelopePose(kind,t){
 const {sin,cos,PI,abs}=Math,rad=PI/180
 const span=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)))

 // First the long edge strikes, then the paper slaps flat. Its tiny rebound
 // reverses pitch around the opposite edge. The centre never goes below it.
 if(kind==='drop'){
  if(t>=1.13)return {x:0,y:0,z:0,rx:0,ry:0,rz:0}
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

 const impact=1.18, settle=.63
 const rim=angle=>Math.abs(sin(angle*PI/180))/3 // half-height of a 3:2 envelope

 // A short skid slows under constant friction. The flight ends tangent to
 // the skid, so neither the sideways motion nor the spin snaps at contact.
 const brake=(time,duration)=>Math.max(0,1-time/duration)**2
 const arc=p=>4*p*(1-p)
 const age=t-impact
 if(age>=settle)return {x:0,y:0,z:0,rx:0,ry:0,rz:0,hover:0}
 let x,y,z,rx,ry,rz
 if(age<0){
  const u=Math.max(0,t)/impact
  const bank=sin(PI*u),sweep=bank*bank
  x=.17-.212*u-.087*sweep-.14*bank
  // The broad face brakes the descent as it banks back toward the viewer.
  const drop=u-.044*sin(2*PI*u)+.17*sweep
  z=rim(11)+.366*(1-u)*(.73*u+1)
  y=-1.22*(1-drop)-.55*rim(11)-.025
  rx=-33+22*u+42*sweep-4*sin(2*PI*u)
  ry=-27*cos(2*PI*u)*(1-u)*(1+.9*u)
  rz=-19+15*u+24*sweep
 }else{
  // Tip down around the touching edge. Two short flights lose energy
  // with each impact. Keep the lowest edge above the desk throughout.
  let lift=0
  if(age<.104){
   const p=age/.104
   rx=-11*(1-p)*(1+.76*p)
  }else if(age<.26){
   const rebound=arc((age-.104)/.156)
   rx=3.1*rebound
   lift=.006*rebound
  }else if(age<.35){
   const rebound=arc((age-.26)/.09)
   rx=-.85*rebound
   lift=.0015*rebound
  }else rx=0
  const slide=brake(age,.435)
  z=rim(rx)+lift
  x=-.042*slide
  y=-.55*z-.025*slide
  ry=0
  rz=-4*brake(age,settle)
 }
 return {x,y,z,rx,ry,rz,hover:Math.min(1,z/.43)}
}
