/* Each sheet, cutout row and the lid rotate on their own hinge in
   orthographic projection. Both the video renderer and browser use this scene. */
function makePaper(canvas, kind, createSurface, custom) {
 const c=canvas.getContext('2d'), pi=Math.PI, sin=Math.sin,cos=Math.cos
 const clamp=v=>Math.min(1,Math.max(0,v)), ease=v=>(v=clamp(v),v*v*(3-2*v))
 const theme={
 travel:['#2359a1','#baddf3','#ffcf59','For Mia','Love from Amalfi','Same beach next July?','I saved you the window seat.  Love, Sam'],
 birthday:['#bc322b','#ffd5cf','#ffe084','For Jo','Happy birthday, Jo!','You get the last cherry.','Breakfast at our bakery tomorrow?  Luca'],
 christmas:['#175542','#c9dfd9','#f6c350','For Liv','Merry Christmas, Liv!','The lights are on for you.','See you at the cabin on the 23rd.  Papa']
 }[kind]
 if(custom){theme[3]=custom.addressee||"For "+custom.name;theme[4]=custom.title;theme[5]=custom.first;theme[6]=custom.last}
 const [accent,pale,yellow,name,title,first,last]=theme,white='#fff7e2',red='#cf392c',green='#1a5b44',dark='#183756',blue='#266aa2'
 let seed=477
 function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const grain=createSurface(200,200),gc=grain.getContext('2d'),pixels=gc.createImageData(200,200)
 for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rand()*255;pixels.data[i+3]=24}
 gc.putImageData(pixels,0,0)
 const pat=c.createPattern(grain,'repeat')
 function save(x=0,y=0,rot=0,sx=1,sy=sx){c.save();c.translate(x,y);c.rotate(rot);c.scale(sx,sy)}
 const restore=()=>c.restore()
 function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function ellipse(x,y,r,s,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,s,0,0,pi*2);c.fill()}
 function disc(x,y,r,col){ellipse(x,y,r,r,col)}
 function path(d,col,sw=0){let obj=new Path2D(d);if(sw){c.strokeStyle=col;c.lineWidth=sw;c.stroke(obj)}else{c.fillStyle=col;c.fill(obj)}}
 function star(x,y,r,col,rot=0){save(x,y,rot,r);path('M0 -1 L.24 -.28 L.96 -.31 L.41 .16 L.6 .84 L0 .47 L-.59 .82 L-.4 .16 L-.96 -.3 L-.26 -.29 Z',col);restore()}
 function heart(x,y,r,col){save(x,y,0,r);path('M0 1C-2 -.25 -.6 -1.6 0 -.51C.75 -1.6 1.9 -.3 0 1',col);restore()}
 function text(str,x,y,size,color,face='Hand',max=665){c.fillStyle=color;c.font=size+'px '+face;c.textAlign='center';c.fillText(str,x,y,max)}
 function grad(x0,y0,x1,y1,a,b){let g=c.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g}
 function cast(blur,offset,opacity=.19){c.shadowColor='rgba(69,37,17,'+opacity+')';c.shadowBlur=blur*canvas.width/1100;c.shadowOffsetX=offset*.38*canvas.width/1100;c.shadowOffsetY=offset*canvas.width/1100}
 function tree(x,y,s,color){save(x,y,0,s);box(-5,-35,10,35,'#774330');path('M0 -205L-38 -134L-23 -136L-56 -72L-32 -79L-70 -18L-8 -26L0 -16L65 -23L35 -80L52 -75L22 -138L36 -132Z',color);path('M0 -205L0 -16L65 -23L35 -80L52 -75L22 -138L36 -132Z','#082e3445');for(let i=0;i<5;i++)disc(-i*6,-166+i*31,3.8,white);restore()}
 function sun(x,y,r){disc(x,y,r,'#ffb22f');disc(x-3,y-3,r-3,'#ffcd51')}
 function cherry(x,y,s){save(x,y,0,s);path('M0 -8Q-4 -46 30 -40',green,4);disc(0,0,19,'#9b121a');disc(-3,-3,16,'#ce2333');ellipse(-9,-7,4,2,white);restore()}
 function stamp(){
 save(242,-136,.058)
 box(-58,-65,116,130,white)
 for(let i=-54;i<55;i+=12){disc(i,65,3,accent);disc(i,-65,3,accent)}
 for(let i=-60;i<62;i+=12){disc(58,i,3,accent);disc(-58,i,3,accent)}
 box(-46,-52,92,104,pale)
 if(kind==='travel'){sun(15,-17,20);box(-46,12,92,40,blue);boat(-10,18,.48)}
 if(kind==='birthday'){box(-33,-1,66,34,white);box(-33,12,66,5,red);cherry(0,-11,.71)}
 if(kind==='christmas'){tree(0,44,.39,green);star(0,-37,10,yellow)}
 restore()
 for(let n=0;n<3;n++)path('M112 '+(-156+n*14)+'c38 17 74 -14 119 0','#351b206e',3)
 }
 function cover(){
 box(-355,-230,710,460,grad(-300,-230,260,230,accent,kind==='travel'?'#123664':kind==='birthday'?'#9e1312':'#103831'))
 box(-347,-220,694,438,pat);stamp()
 save(-6,7,-.082)
 text(name,-10,37,142,white)
 path('M-159 74Q-44 56 103 66',white,4);heart(133,66,16,white)
 restore()
 for(let [x,y,a] of [[-257,-130,15],[-213,-100,7],[262,81,12],[-233,124,10],[213,112,6],[-113,-165,8]])star(x,y,a,yellow,.13)
 }
 function boat(x,y,s=1){save(x,y,0,s);path('M-60 -13H63L42 3H-41Z','#be3728');box(-2,-110,4,99,dark);path('M-6 -107L-50 -21H-6Z',white);path('M5 -94L42 -22H5Z','#fff2c2');path('M2 -110L26 -104L2 -98Z',red);restore()}
 function house(x,y,w,h,color,windows){
 box(x-w/2,y-h,w,h,color)
 box(x+w*.16,y-h,w*.34,h,'#64313438')
 path('M'+(x-w*.58)+' '+(y-h)+' l'+(w*.58)+' '+(-w*.26)+' l'+(w*.58)+' '+w*.26+'Z','#ba4932')
 for(let j=0;j<windows;j++)for(let i=0;i<2;i++)box(x-w*.35+i*w*.38,y-h+10+j*22,8,13,j%2?'#225468':'#326b76')
 }
 function waves(y,col,phase){
 let d='M-330 0';for(let i=-330;i<=330;i+=5)d+='L'+i+' '+(y+6*sin(phase+i*.055)+3*sin(phase*2+i*.024))
 path(d+'L330 0Z',col)
 }
 function amalfi(row,T){
 if(row===0){
 path('M-330 0V-116 Q-265 -186 -220 -156T-24 -113 L96 -73 330 -153V0Z','#84b8bd')
 path('M-330 0V-71Q-251 -149 -167 -89T-20 -51L143 -147L330 -164V0Z','#568e85')
 box(-330,-58,660,58,'#63b2c7')
 for(let i=0;i<3;i++){save(-174+i*52,-201-(i%2)*18,.05*sin(T+i));path('M-16 -5Q-4 -5 0 3Q4 -6 15 -7',dark,2.4);restore()}
 }else if(row===1){
 path('M-68 0Q-48 -57 28 -112Q83 -172 132 -196Q230 -251 330 -242V0Z','#47745c')
 for(let [x,y,w,h,col] of [[245,-103,75,92,'#ffdb99'],[160,-116,54,93,white],[296,-95,58,77,'#df7846'],[211,-57,78,101,'#f19565'],[60,-48,66,90,'#ffd484'],[119,-51,69,67,white],[287,-4,82,103,'#ffcb71'],[148,-9,59,80,'#f79d65'],[3,-13,53,43,'#ffcb99'],[72,-7,63,59,'#ef8152']])house(x,y,w,h,col,Math.floor(h/28))
 box(99,-148,37,78,'#fff6d8');disc(117,-151,19,'#e4a32b');box(115,-179,4,13,white)
 waves(-26,'#268aaa',T)
 }else{
 save(-128+26*sin(T),-32+5*cos(T*2),.07*cos(T));boat(0,0,1.3);restore()
 waves(-38,blue,T+2);waves(-29,'#c7e9dd',T+2);waves(-23,'#459cb4',T+2)
 save(189,-22,.16);box(-3,-106,6,104,'#754a32');for(let i=0;i<7;i++){const a=i*pi/7,b=(i+1)*pi/7;c.beginPath();c.moveTo(0,-160);c.lineTo(-93*cos(a),-94-12*sin(a));c.lineTo(-93*cos(b),-94-12*sin(b));c.closePath();c.fillStyle=i%2?white:red;c.fill()}restore()
 }}
 function birthday(row,T){
 if(row===0){for(let i=0;i<31;i++){const x=-310+rand()*620,y=-34-rand()*194;save(x,y+9*sin(i+T),i+T);box(-4,-9,8,18,[accent,blue,'#efac23',green][i%4]);restore()}}
 if(row===1){
 for(let j=0;j<3;j++){
 let w=308-j*65,y=-j*67-3
 box(-w/2,y-67,w,67,grad(-w/2,0,w/2,0,'#ffdf78','#ed9221'))
 box(0,y-57,w/2,57,'#ac42141f')
 box(-w/2,y-31,w,7,'#c63125')
 box(-w/2-2,y-68,w+4,18,white)
 for(let i=0;i<9;i++)ellipse(-w/2+w/18+i*w/9,y-50,w/18,12,white)
 for(let x of [-w/2+17,w/2-17])cherry(x,y-78,.67)
 }
 box(-10,-284,20,81,white);for(let i=0;i<5;i++)path('M-10 '+(-266+15*i)+'l20 -15',red,6)
 save(0,-287,.12*sin(T*3),1,1+.1*sin(T*7));path('M0 0Q-31 -6 0 -49Q28 -7 0 0','#e98717');ellipse(0,-13,7,12,'#fff676');restore()
 }if(row===2){
 ellipse(0,-10,194,13,'#4286a4');ellipse(0,-15,192,9,'#94bfcb')
 for(let x of [-241,241]){save(x,-6,x<0?-.2:.2);box(-2,-144,5,144,'#76552b');path('M0 -144L66 -121L0 -101Z',x<0?red:blue);restore()}
 if(custom?.age){
  ellipse(0,-79,57,51,red);ellipse(0,-79,51,45,white)
  text(custom.age,0,-59,65,red,'Hand',89)
 }
 cherry(-155,-34,.91);cherry(94,-32,.76);star(187,-39,23,'#efb932',T*.17)
 }}
 function winter(row,T){
 if(row===0){for(let i=0;i<11;i++)tree(i*57-284,0,.49+rand()*.45,i%2?'#509280':'#8cb0a0')}
 if(row===1){
 box(-134,-139,268,140,'#a6241d');path('M-134 -136 L0 -240 L134 -136Z',red)
 box(73,-229,32,82,'#a4332c')
 path('M-161 -122L0 -246L161 -122','#703128',23)
 path('M-164 -131L0 -254L164 -131',white,19)
 for(let x of [-91,91,0]){
 let y=x?-95:-178;box(x-23,y,46,53,white);box(x-19,y+4,38,44,'#ffcb4b');box(x-2,y,4,53,white);box(x-22,y+23,44,4,white)
 }
 box(-31,-85,62,85,green);disc(0,-53,18,'#8fbd60');disc(0,-53,10,green);disc(0,-36,6,red)
 tree(-209,0,1.19,green);tree(227,0,.89,green);star(-209,-248,22,'#ecc353',.08*sin(T))
 }if(row===2){path('M-330 0V-31Q-211 -68 -102 -37Q35 -11 140 -34T330 -34 V0Z',white);tree(-265,0,.57,'#368567');tree(159,0,.74,'#23614e')
 for(let i=0;i<64;i++){let x=rand()*616-308,y=(rand()*255+T*255/pi/2)%255-270;disc(x+7*sin(T+i),y,1.5+rand()*3,white)}
 }}
 function draw(p,T=0,film=false){
 seed=399;c.setTransform(canvas.width/1100,0,0,canvas.height/940,0,0)
 c.clearRect(0,0,1100,940);if(film)box(0,0,1100,940,'#fff')
 c.lineJoin='round';c.lineCap='round'
 const step=(a,b)=>ease((p-a)/(b-a)),drop=clamp(p/.23),open=step(.31,.77),lean=.07+.85*step(.24,.75)
 const ang=open*2.15, base=cos(lean), lid=cos(ang+lean)
 const bounce=drop<1?0:Math.sin(clamp((p-.23)/.067)*pi)*23
 const Y=236+(drop*drop-1)*865+300*step(.18,.71)-bounce
 const rot=-.116+.09*open+.24*(1-drop)
 save(550+(1-drop)*94,Y,rot,1.07-.09*step(.24,.75)+.08*(1-drop))
 // Contact and ambient shadows follow the spine.
 save();cast(31,20,.25);box(-353,2,706,460*base,'#be9a6a');restore()
 save(0,0,0,1,base)
 box(-355,0,710,466,'#c5a676');box(-355,0,710,461,'#f3d9b8')
 box(-355,0,710,458,grad(0,0,0,349,'#ddc6a9','#fff6df'));box(-355,0,710,458,pat)
 if(open>.12){
 save();c.globalAlpha=.95*step(.58,.8)
 text(first,0,305,52,accent);text(last,0,375,37,dark)
 heart(0,420,12,red);restore()}
 restore()
 if(lid<-.002){
 save(0,0,0,1,-lid)
 save();cast(15,9,.15);box(-355,-458,710,459,white);restore()
 box(-331,-436,662,436,grad(0,-436,0,0,pale,white))
 if(kind==='travel'){sun(174,-260,52)}
 if(kind==='christmas')for(let i=0;i<47;i++)disc(rand()*622-311,-rand()*398-18,rand()*3+1,white)
 box(-355,-458,710,458,pat)
 box(-355,-163,710,164,grad(0,-163,0,1,'#55382400','#5538243d'))
 text(title,0,-347,kind==='birthday'?65:62,accent,'Hand',614)
 restore()
 }
 // Pop-up rows unfold from the valley, one physical hinge per depth.
 if(open>.26)for(let j=0;j<3;j++){
 const u=clamp((open-.26-j*.079)/(.74-j*.079)),v=ease(u),h=sin(v*1.52)
 if(h<.005)continue
 const y=[10,65,120][j]*base
 save(0,y);ellipse(0,7,327,16,'#62390719');restore()
 save(0,y,0,1,h);cast(10,6,.17)
 ;({travel:amalfi,birthday,christmas:winter}[kind])(j,T)
 restore()
 }
 if(lid>.002){
 save(0,230*lid,0,1,lid)
 save();cast(22,12,.21);box(-355,-230,710,460,accent);restore()
 cover()
 box(-355,-230,710,460,'rgba(39,24,7,'+(.18*open)+')')
 restore()
 }
 if(p>.73){
 let t=step(.73,1)
 for(let i=0;i<14;i++){const side=i%2?1:-1;const a= i*2.7
 star(side*(268+((i*33)%100+77)*t),-105+t*(sin(a)*308-75)+t*t*106, (10+i%4*3)*sin(t*pi*.8),[red,accent,'#f1b322'][i%3],t*3+a+.08*sin(T+i))}
 }
 restore()
 }
 return draw
}
if(typeof module!=='undefined')module.exports=makePaper
