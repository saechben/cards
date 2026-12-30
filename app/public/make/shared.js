import {normalizeChoreography} from './choreography.js'
import {normalizeScene} from './scene.js'
import {validateDirect} from './direct.js'
import {paperLayout} from './layout.js'

const id=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const secret=/^[A-Za-z0-9_-]{43}$/
export const validLink=link=>typeof link?.id==='string'&&id.test(link.id)&&typeof link.key==='string'&&secret.test(link.key)
export function parseLink(fragment){
 const [id,key,...extra]=fragment.split('.')
 return !extra.length&&validLink({id,key})?{id,key}:null
}
function check(ok){if(!ok)throw Error('Invalid card')}
// A single canvas JPEG, separate from the album. Check the JPEG markers
// and canonical padding without decoding the entire picture in the Worker.
export function validStampPhoto(value){
 const prefix='data:image/jpeg;base64,'
 if(typeof value!=='string'||value.length>400000||!value.startsWith(prefix+'/9j/'))return false
 const data=value.slice(prefix.length)
 if(data.length<12||data.length%4!==0||!/^[a-zA-Z0-9+/]+={0,2}$/.test(data))return false
 const tail=data.slice(-8),bytes=atob(tail)
 return bytes.endsWith('\xff\xd9')&&btoa(bytes)===tail
}
const strings=(value,names,max=180)=>Object.fromEntries(names.filter(name=>value[name]!=null).map(name=>{
 check(typeof value[name]==='string'&&value[name].length<=max)
 return [name,value[name]]
}))

// Apply the same small allowlist before encryption and after decryption.
// A sender can construct their own link, so even a decrypted file is untrusted.
export function recipientCard(input){
 check(input?.stationery==='postcard-v1'&&Array.isArray(input.pages)&&input.pages.length>=2&&input.pages.length<=14)
 check(Array.isArray(input.photos)&&input.photos.length<=12)
 const card=strings(input,['name','title','sign','theme','language','lettering','motion','stationery'])
 check(card.name&&card.title)
 if(input.stampPhoto!==undefined){
  check(validStampPhoto(input.stampPhoto))
  card.stampPhoto=input.stampPhoto
 }
 card.signOnLetter=input.signOnLetter===true
 const cue=normalizeChoreography(input.choreography,input.pages.length)
 if(cue)card.choreography=cue
 const scene=normalizeScene(input.scene)
 if(scene)card.scene=scene
 if(input.design)card.design=strings(input.design,['cover','album','motif','turn'],24)
 if(input.artwork){
  check(typeof input.artwork==='string'&&input.artwork.length<=1400&&/^M[MLQCZ0-9.,\s]+$/.test(input.artwork))
  card.artwork=input.artwork
 }
 const photoAt=index=>{
  const photo=input.photos[index]
  check(typeof photo==='string'&&photo.length<=1600000&&photo.startsWith('data:image/jpeg;base64,')&&!/[^a-zA-Z0-9+/=]/.test(photo.slice(23)))
  return photo
 }
 const used=[]
 card.photos=[]
 if(input.direct!==undefined){
  // HTML references photo numbers independently of the fallback pages.
  card.direct=validateDirect(input.direct,input.photos.length)
  card.photos=Array.from(input.photos,(_,i)=>photoAt(i))
 }
 card.pages=input.pages.map(page=>{
  check(['cover','note','line','album','route','gift','end'].includes(page.type))
  const p=strings(page,['type','title','text','action','egg','surprise','effect','turn'],800)
  check(Array.isArray(page.pics)&&page.pics.length<=4)
  p.pics=page.pics.map(index=>{
   check(Number.isInteger(index)&&index>=0&&index<input.photos.length)
   if(card.direct)return index
   if(!used.includes(index)){
    used.push(index);card.photos.push(photoAt(index))
   }
   return used.indexOf(index)
  })
  if(page.html){
   const {slots}=paperLayout(page.html)
   check(slots.every(s=>s==='text'||s==='title'||Number(s)<=p.pics.length))
   p.html=page.html
  }
  if(page.captions){
   check(Array.isArray(page.captions)&&page.captions.length===p.pics.length&&page.captions.every(s=>typeof s==='string'&&s.length<=100))
   p.captions=page.captions
  }
  return p
 })
 return card
}

// Only the encrypted bytes go to the server. Each snapshot has a fresh
// independent key. The URL fragment is read locally by the recipient.
const cipher=(raw,usage)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[usage])
export async function sealCard(input){
 const data=new TextEncoder().encode(JSON.stringify(recipientCard(input)))
 if(data.byteLength+28>12500000)throw Object.assign(Error('Too large'),{status:413})
 const raw=crypto.getRandomValues(new Uint8Array(32))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await cipher(raw,'encrypt'),data)
 const body=new Uint8Array(12+encrypted.byteLength)
 body.set(iv);body.set(new Uint8Array(encrypted),12)
 const key=btoa(String.fromCharCode(...raw)).replaceAll('+','-').replaceAll('/','_').slice(0,-1)
 return {body,key}
}
export async function unsealCard(bytes,key){
 check(secret.test(key)&&bytes.byteLength>=32&&bytes.byteLength<=12500000)
 const raw=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0))
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},await cipher(raw,'decrypt'),bytes.slice(12))
 return recipientCard(JSON.parse(new TextDecoder().decode(data)))
}
