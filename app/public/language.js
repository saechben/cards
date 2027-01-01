// Run before the homepage scripts render so the first frame uses the chosen language.
;(()=>{
 const choice=new URLSearchParams(location.search).get('lang')
 const explicit=choice==='de'||choice==='en'
 let saved
 try{saved=document.cookie.match(/(?:^|;\s*)dm-lang=(de|en)(?:;|$)/)?.[1]}catch{}
 const preferred=(navigator.languages||[navigator.language]).map(s=>s.toLowerCase().split('-')[0]).find(s=>s==='de'||s==='en')
 // Served pages have already been translated from the request's language preferences.
 document.documentElement.lang=explicit?choice:document.documentElement.dataset?.servedLang||saved||preferred||'en'
 if(explicit){
  try{document.cookie='dm-lang='+choice+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch{}
 }
 // The server can't see fragments. Mark private views before loading a card or order.
 if(!document.querySelector)return
 function protectPrivateView(){
  const tag=document.querySelector('meta[data-private-view]')
  if(!/^#(card|order|create|account|login|profile|purchase|cancel|login-error|password-error)(\/|$)/.test(location.hash)){
   tag?.remove()
   return
  }
  if(tag)return
  const meta=document.createElement('meta')
  meta.name='robots'
  meta.content='noindex, nofollow, noarchive, nosnippet'
  meta.dataset.privateView=''
  document.head.append(meta)
 }
 protectPrivateView()
 addEventListener('hashchange',protectPrivateView)
 addEventListener('pageshow',protectPrivateView)
})()
