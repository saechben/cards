// The server-rendered login screen and the client agree on the same precedence.
// The interface language never overrides a sender's chosen card language.
export const de=globalThis.document?.documentElement?.lang==='de'
export function requestLanguage(request){
 const query=new URL(request.url).searchParams.get('lang')
 if(query==='de'||query==='en')return query
 const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)dm-lang=(de|en)(?:;|$)/)?.[1]
 if(cookie)return cookie
 const languages=(request.headers.get('Accept-Language')||'').split(',').map(entry=>{
  const [locale,quality]=entry.trim().split(/;\s*q=/i)
  return {lang:locale.toLowerCase().split('-')[0],weight:quality===undefined?1:Number(quality)}
 })
 return languages.filter(x=>['de','en'].includes(x.lang)&&x.weight>0)
  .sort((a,b)=>b.weight-a.weight)[0]?.lang||'en'
}
