// The same allowlist is used by the uploader, local preview and R2 reader.
export const sampleVersion='v1'
const mime={mp4:'video/mp4',webp:'image/webp',jpg:'image/jpeg',json:'application/json'}
export function sampleType(path){
 const allowed=/^media\/(?:fan\.webp|(?:birthday|travel|christmas)\.(?:webp|jpg|mp4))$/.test(path)||
  /^gallery\/(?:stories\.json|[a-z0-9-]{1,48}\/(?:[0-6]\.webp|photo[0-3]\.webp|watch\.mp4))$/.test(path)
 return allowed?mime[path.split('.').at(-1)]:null
}
export async function serveSample(request,store,path){
 const type=sampleType(path)
 if(!type)return new Response('Not found',{status:404})
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405})
 const key=sampleVersion+'/'+path
 const headers=new Headers({'Content-Type':type,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=300'})
 const head=request.method==='HEAD'
 let object
 try{
  object=head?await store.head(key):await store.get(key,{range:request.headers})
 }catch(e){
  if(!String(e.message).endsWith('(10039)'))throw e
  const info=await store.head(key)
  if(info)headers.set('Content-Range','bytes */'+info.size)
  return new Response(null,{status:416,headers})
 }
 if(!object)return new Response('Sample missing',{status:404})
 headers.set('ETag',object.httpEtag)
 if(request.headers.get('If-None-Match')===object.httpEtag)return new Response(null,{status:304,headers})
 const {range,size}=object
 // R2 can report the full object as a range even without a Range request.
 if(range&&request.headers.has('Range')){
  const length=range.length??Math.min(range.suffix,size)
  const offset=range.offset??size-length
  headers.set('Content-Range','bytes '+offset+'-'+(offset+length-1)+'/'+size)
  headers.set('Content-Length',String(length))
 }else headers.set('Content-Length',String(size))
 return new Response(head?null:object.body,{status:headers.has('Content-Range')?206:200,headers})
}
