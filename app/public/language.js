// Run before the homepage scripts render so the first frame uses the chosen language.
;(()=>{
 const choice=new URLSearchParams(location.search).get('lang')
 const explicit=choice==='de'||choice==='en'
 let saved
 try{saved=document.cookie.match(/(?:^|;\s*)dm-lang=(de|en)(?:;|$)/)?.[1]}catch{}
 const preferred=(navigator.languages||[navigator.language]).map(s=>s.toLowerCase().split('-')[0]).find(s=>s==='de'||s==='en')
 document.documentElement.lang=explicit?choice:saved||preferred||'en'
 if(explicit){
  try{document.cookie='dm-lang='+choice+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch{}
 }
})()
