// The seal is cast once. Its edge, pressed die, leaves and heart share a
// single relief, so shadows and reflected highlights follow the same light.
const N=448, R=N/2
const {abs,min,max,sin,cos,hypot,atan2,sqrt,exp,PI}=Math
const clamp=x=>max(0,min(1,x))
const smooth=t=>(t=clamp(t),t*t*(3-2*t))
const bell=t=>exp(-t*t)
const ridge=t=>max(0,1-t*t)
let master

// Two circular upper lobes taper into a point. Round the raised shoulders
// and leave a slim channel where the die pressed the wax out of the way.
function heart(x,y){
 x=sqrt(x*x+.00012)
 const t=max(0,(y+.16)/.415)
 const w=.33*(1-t*t*(2-t)),slope=.33/.415*t*(4-3*t)
 const d=t===0?.17-hypot(x-.16,y+.16):
  min(.01+x+y+.16,(w-x)/sqrt(1+slope*slope))
 const crown=.037*ridge(x/.37)*ridge((y+.08)/.41)
 return (.036+crown)*smooth((d+.018)/.058)-.004*bell((d+.02)/.014)
}

// Branches follow the circular die. Each pointed leaf folds around its vein.
function laurels(x,y,r){
 const a=atan2(x,y)
 let h=0
 for(const side of [-1,1]){
  const across=side*(r-.463)
  const along=a-(side===1?.12:.075)
  const node=Math.floor(along/.35)
  if(node<0||node>(side===1?5:4))continue
  const u=(along-node*.35)*.46
  const s=(u*.78+across*.625)/.081-1
  const v=(across*.78-u*.625)/.035
  const leaf=ridge(s)-abs(v)
  if(leaf>0)h=max(h,.028*sqrt(leaf)-.003*bell(v*7)*ridge(s))
 }
 if(a<1.96)h=max(h,.015*sqrt(ridge((r-.463)/(.014-a*.002))))
 const tip=(a-2.035)/.175
 h=max(h,.024*sqrt(max(0,ridge(tip)-abs(r-.463)/.031)))
 return h
}

function cast(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=N
 const ctx=canvas.getContext('2d')
 const pixels=ctx.createImageData(N,N),rgba=pixels.data
 const z=new Float32Array(N*N)
 let seed=217
 function grain(){seed=Math.imul(seed,1664525)+1013904223|0;return seed/4294967296}
 for(let row=0;row<N;row++)for(let col=0;col<N;col++){
  const i=row*N+col,x=(col+.5-R)/R,y=(row+.5-R)/R
  const r=sqrt(x*x+y*y),a=atan2(y,x)
  const edge=.921+.027*sin(3*a+.9)+.017*cos(5*a+.1)+.012*sin(9*a)+
   .008*cos(14*a+.5)+.004*sin(21*a)+.002*cos(37*a)
  if(r>=edge)continue
  rgba[4*i+3]=255*clamp((edge-r)*R)
  const ring=r+.012*x-.015*y+.0015*sin(6*a)
  const q=clamp((ring-.709)/(ring-r+edge-.709))
  const flow=.002*sin(17*x+3*sin(7*y))+.0015*sin(20*y+4*x)+.00045*cos(44*x-7*y+sin(28*y))
  let h=.073+.00019*grain()+flow*(.14+q)
  if(r<.61){
   if(r<.424)h+=heart(abs(x),y)
   if(r>.315)h+=laurels(abs(x),y,r)
  }else{
   h+=.015*bell((ring-.644)/.014)+.005*bell((ring-.679)/.008)
   h-=.007*bell((ring-.704)/.017)
   h+=(.076+.008*cos(6*a+1)+.005*sin(14*a))*sin(PI*q)**.77
   h-=.049*smooth((q-.82)/.2)
  }
  z[i]=h
 }
 // Small pinholes trapped in the wetter outer rim.
 for(let k=0;k<34;k++){
  const a=grain()*2*PI,r=.822+.11*grain(),size=1.5+5*grain()**2
  const cx=R*(1+r*cos(a)),cy=R*(1+r*sin(a))
  for(let y=Math.floor(cy-2*size);y<cy+2*size;y++)
   for(let x=Math.floor(cx-2*size);x<cx+2*size;x++){
    const d=hypot(x-cx,y-cy)/size
    z[y*N+x]-=size/R*(.55*bell(d*1.7)-.11*bell((d-.85)*4))
   }
 }
 for(let i=0;i<z.length;i++){
  if(!rgba[i*4+3])continue
  const dx=(z[i-1]-z[i+1])*R/2,dy=(z[i-N]-z[i+N])*R/2
  const nz=1/sqrt(1+dx*dx+dy*dy),nx=dx*nz,ny=dy*nz
  let shade=0
  for(let j=2;j<=32&&i>=j*(N+1);j*=2){
   shade=max(shade,(z[i-j*N-Math.round(.75*j)]-z[i])*R/j)
  }
  const light=1-.44*smooth((shade-.28)/1.07)
  const diffuse=max(0,-.48*nx-.64*ny+.6*nz)
  const key=max(0,-.268*nx-.358*ny+.894*nz)
  const fill=max(0,.393*nx+.498*ny+.773*nz)
  const gloss=(48*key**25+136*key**128)*light+58*fill**65+9*(1-nz)**2
  const body=(.46+.76*diffuse)*light+.39*(z[i]-.07)+.047*grain()
  rgba[4*i]=146*body+gloss
  rgba[4*i+1]=12*body**2+.81*gloss
  rgba[4*i+2]=34*body+.72*gloss
 }
 ctx.putImageData(pixels,0,0)
 return canvas
}

export function seal(){
 master??=cast()
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=N
 canvas.setAttribute('aria-hidden','true')
 canvas.getContext('2d').drawImage(master,0,0)
 return canvas
}
