// A clockwise toss from the upper right. Distances are envelope widths.
const contact=.61,stop=1.32
const rad=Math.PI/180

// For rotateZ · rotateY · rotateX, the lowest corner of a 3:2 envelope
// lies this far below its centre. Let the point of contact move as it rocks.
function corner(rx,ry){
 return .5*Math.abs(Math.sin(ry*rad))+Math.abs(Math.sin(rx*rad)*Math.cos(ry*rad))/3
}

function rock(s,angle,speed,frequency,damping){
 const phase=s*frequency
 return Math.exp(-damping*s)*(angle*Math.cos(phase)+
  (speed+damping*angle)/frequency*Math.sin(phase))
}

export function pose(t){
 if(t>=stop)return {x:0,y:0,z:0,rx:0,ry:0,rz:0,hover:0}
 if(t<contact){
  const u=Math.max(0,t)/contact,left=1-u,bank=Math.sin(Math.PI*u)
  const rx=-8-22*left-7*bank,ry=-11-12*left-13*bank
  // The hand gives the envelope a little lift. Its centre follows a
  // parabola until the leading corner skims the table.
  const z=.48+.22*u+(corner(-8,-11)-.70)*u*u
  return {x:.225+.72*left,y:-.26-.91*left,z,rx,ry,rz:-9-27*left,hover:Math.min(1,z/.43)}
 }
 const s=t-contact,u=s/(stop-contact)
 // The leading edge takes the impact first. Two slightly different
 // frequencies put the opposite edge down a few frames later.
 const settle=1-u**4*(5-4*u)
 const rx=rock(s,-8,(22+7*Math.PI)/contact,26,13)*settle
 const ry=rock(s,-11,(12+13*Math.PI)/contact,21,12)*settle
 const slide=(1-u)**2*(1-.68*u)
 const z=corner(rx,ry)
 return {x:.225*slide,y:-.26*slide,z,rx,ry,rz:-9*slide,hover:z/.43}
}
