// Percentages of the upright source. Only crop when the rectangle is usable.
export function cropRect(box){
 if(!box)return null
 const {x,y,width,height}=box
 if(![x,y,width,height].every(Number.isFinite)||x<0||y<0||width<25||height<25||
    x+width>100||y+height>100||width===100&&height===100)return null
 return {x,y,width,height}
}

export function pixelRect(frame,w,h){
 const box=cropRect(frame)
 if(!box)return null
 const x=Math.round(w*box.x/100),y=Math.round(h*box.y/100)
 const width=Math.round(w*(box.x+box.width)/100)-x,height=Math.round(h*(box.y+box.height)/100)-y
 if(width<1||height<1)return null
 return {x,y,width,height}
}

// Render from the original draft copy each time. The checkout receives only
// the visible area, including for enlargement and offline downloads.
export async function cropPhoto(src,frame){
 if(!frame)return null
 const image=new Image()
 image.src=src;await image.decode()
 const rect=pixelRect(frame,image.naturalWidth,image.naturalHeight)
 if(!rect)return null
 const {x,y,width,height}=rect
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const ctx=canvas.getContext('2d')
 ctx.drawImage(image,x,y,width,height,0,0,width,height)
 for(const quality of [.88,.78,.68,.55]){
  const jpeg=canvas.toDataURL('image/jpeg',quality)
  if(jpeg.startsWith('data:image/jpeg;')&&jpeg.length<=src.length)return jpeg
 }
 return null
}
