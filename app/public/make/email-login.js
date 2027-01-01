import {de} from './locale.js?v=1'

const t=(english,german)=>de?german:english
const unavailable=()=>t('Sign-in is unavailable. Please try again in a moment.','Die Anmeldung ist gerade nicht möglich. Versuch es gleich noch einmal.')
const retryLater=()=>t('Too many requests. Please wait a few minutes before trying again.','Zu viele Anfragen. Bitte versuch es in ein paar Minuten noch einmal.')
const checkSpam=t('Check your spam folder for “Dear Memori” too.','Schau auch im Spamordner nach „Dear Memori“.')
const verifiedNext=()=>t('Verify your email using the link we sent, then sign in here.','Bestätige deine E-Mail-Adresse über den Link und melde dich dann hier an.')+' '+checkSpam

// Only Firebase receives passwords. The server independently verifies the ID
// token before issuing its own cookie. Nothing is written to browser storage.
export async function emailAction(apiKey,mode,{email,password,idToken,returnTo},signal){
 const post=async(path,body,provider=false)=>{
  const response=await fetch(provider?'https://identitytoolkit.googleapis.com/v1/accounts:'+path+'?key='+encodeURIComponent(apiKey):path,{
   method:'POST',headers:{'Content-Type':'application/json',...(provider?{'X-Firebase-Locale':de?'de':'en'}:{})},
   body:JSON.stringify(body),credentials:provider?'omit':'same-origin',referrerPolicy:'origin',cache:'no-store',redirect:'error',signal
  })
  const data=await response.json().catch(()=>null)
  if(response.ok&&data)return data
  // Do not display provider messages or disclose registered emails on reset.
  const code=provider?data?.error?.message?.split?.(/[ :]/)[0]:''
  if(mode==='reset'&&code==='EMAIL_NOT_FOUND')return {}
  if(response.status===429||code==='TOO_MANY_ATTEMPTS_TRY_LATER'||code==='QUOTA_EXCEEDED')throw Error('rate')
  if(code==='WEAK_PASSWORD'||code==='PASSWORD_DOES_NOT_MEET_REQUIREMENTS')throw Error('weak')
  if(code==='EMAIL_EXISTS')throw Error('signup')
  if(code==='INVALID_EMAIL')throw Error('address')
  if(['INVALID_LOGIN_CREDENTIALS','EMAIL_NOT_FOUND','INVALID_PASSWORD','USER_DISABLED'].includes(code))throw Error('credentials')
  throw Error('unavailable')
 }
 if(mode==='reset'){
  await post('sendOobCode',{requestType:'PASSWORD_RESET',email},true)
  return {reset:true}
 }
 if(mode==='verify'){
  await post('sendOobCode',{requestType:'VERIFY_EMAIL',idToken},true)
  return {sent:true}
 }
 const signup=mode==='signup'
 const result=await post(signup?'signUp':'signInWithPassword',{email,password,returnSecureToken:true},true)
 if(typeof result.idToken!=='string'||!result.idToken)throw Error('unavailable')
 const token={idToken:result.idToken}
 if(signup)return token
 const user=(await post('lookup',token,true)).users?.[0]
 if(!user||user.disabled)throw Error('unavailable')
 if(user.emailVerified!==true)return token
 const session=await post('/auth/email',{...token,returnTo})
 if(session.ok!==true||session.returnTo!==returnTo)throw Error('unavailable')
 return {signedIn:true}
}

function message(error){
 switch(error.message){
  case 'rate':return retryLater()
  case 'weak':return t('Choose a longer, stronger password.','Wähle ein längeres, stärkeres Passwort.')
  case 'signup':return t('Couldn’t create this account. Try signing in or resetting your password.','Dieses Konto konnte nicht erstellt werden. Versuch dich anzumelden oder dein Passwort zurückzusetzen.')
  case 'credentials':return t('Check your email and password or create an account.','Prüfe deine E-Mail-Adresse und dein Passwort oder erstelle ein Konto.')
  case 'address':return t('Check your email address.','Prüfe deine E-Mail-Adresse.')
  default:return unavailable()
 }
}

const actionButton=(mode,text)=>'<button type="button" data-mode="'+mode+'">'+text+'</button>'
export function emailForm(mode,google=''){
 const signup=mode==='signup',reset=mode==='reset',verify=mode==='verify'
 const title=reset?t('Reset your <em>password.</em>','Passwort <em>zurücksetzen.</em>'):
  verify?t('Verify your <em>email.</em>','E-Mail <em>bestätigen.</em>'):
  signup?t('Create an <em>account.</em>','Konto <em>erstellen.</em>'):t('Sign in with <em>email.</em>','Mit E-Mail <em>anmelden.</em>')
 const description=reset?t('We’ll send a link to reset your password.','Wir schicken dir einen Link, um dein Passwort zurückzusetzen.'):
  verify?t('Please verify your email before signing in.','Bestätige vor der Anmeldung deine E-Mail-Adresse.')+' '+checkSpam:
  signup?t('We’ll email you a link to verify your address.','Du erhältst per E-Mail einen Link zur Bestätigung deiner Adresse.'):
  t('To see your previous cards, use the same sign-in method as before.','Melde dich für frühere Karten mit derselben Methode wie damals an.')
 const submit=reset?t('Send reset link','Link senden'):verify?t('Send verification link','Bestätigungslink senden'):
  signup?t('Create account','Konto erstellen'):t('Sign in','Anmelden')
 const login=mode==='login'&&google
 const heading=login?t('Sign <em>in.</em>','Anmelden<em>.</em>'):title
 const tag=google?'h1':'h2'
 return '<'+tag+' id="emailHeading" tabindex="-1">'+heading+'</'+tag+'>'+
  (login?google+'<div class="loginOr">'+t('or','oder')+'</div>':'')+
  '<p id="emailHelp">'+(login?'':description)+'</p>'+
  '<form method="dialog" aria-describedby="emailHelp"><fieldset>'+
  (verify?'':'<label>'+t('Email address','E-Mail-Adresse')+'<input type="email" name="email" required maxlength="320" autocomplete="username" autocapitalize="none" spellcheck="false"></label>')+
  (reset||verify?'':'<label>'+t('Password','Passwort')+(signup?t(' (at least 10 characters)',' (mindestens 10 Zeichen)'):'')+
   '<input type="password" name="password" required '+(signup?'minlength="10" autocomplete="new-password"':'autocomplete="current-password"')+'></label>')+
  '<p class="accountAlert" role="alert"></p><button class="pill" type="submit">'+submit+'</button>'+
  '<div class="emailSwitch">'+(mode==='login'?actionButton('signup',t('Create an account','Konto erstellen'))+actionButton('reset',t('Forgot password?','Passwort vergessen?')):
   actionButton('login',t('Back to sign in','Zurück zur Anmeldung')))+'</div></fieldset></form>'
}

// The sign-in page and the inline session-recovery dialog use the same flow.
// Ignore a late reply if the sender already left this view.
export function mountEmail(content,apiKey,returnTo,google='',active=()=>content.isConnected){
 let email='',verificationToken,controller
 function render(mode,notice=''){
  if(mode!=='verify')verificationToken=undefined
  content.innerHTML=emailForm(mode,google)
  const form=content.querySelector('form'),fields=form.querySelector('fieldset'),alert=form.querySelector('.accountAlert')
  const help=content.querySelector('#emailHelp')
  if(notice)help.textContent=notice
  if(form.elements.email)form.elements.email.value=email
  for(const button of form.querySelectorAll('[data-mode]'))button.onclick=()=>render(button.dataset.mode)
  if(active())content.querySelector('#emailHeading').focus({preventScroll:true})
  form.onsubmit=async event=>{
   event.preventDefault()
   if(fields.disabled)return
   if(form.elements.email)email=form.elements.email.value.trim()
   const password=form.elements.password?.value
   fields.disabled=true
   alert.textContent=''
   const submit=form.querySelector('[type=submit]'),label=submit.textContent
   submit.textContent=t('One moment…','Einen Moment …')
   controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),30000)
   try{
    const result=await emailAction(apiKey,mode,{email,password,idToken:verificationToken,returnTo},controller.signal)
    if(!active())return
    if(result.signedIn){
     history.replaceState(null,'',returnTo)
     location.reload()
    }else if(result.reset){
     render('login',t('If there’s an account for this email, we’ve sent a password reset link.','Falls es ein Konto mit dieser Adresse gibt, haben wir dir einen Link zum Zurücksetzen geschickt.')+' '+checkSpam)
    }else if(result.idToken){
     verificationToken=result.idToken
     if(mode==='login')return render('verify')
     // A failure sending the first email must offer resend, not another signup.
     await emailAction(apiKey,'verify',{idToken:verificationToken},controller.signal)
     if(active())render('login',verifiedNext())
    }else if(result.sent)render('login',verifiedNext())
   }catch(error){
    if(!active())return
    if(mode==='signup'&&verificationToken)render('verify',t('Your account was created, but the email didn’t go through. Try sending the link again.','Dein Konto wurde erstellt, aber der Versand ist fehlgeschlagen. Fordere den Link erneut an.'))
    else alert.textContent=message(error)
   }finally{
    clearTimeout(timer)
    fields.disabled=false
    submit.textContent=label
   }
  }
 }
 render('login')
 return ()=>{
  controller?.abort()
  verificationToken=undefined
  email=''
 }
}

export function emailDialog(apiKey,returnTo){
 const dialog=document.createElement('dialog')
 dialog.className='accountSheet emailSheet'
 dialog.setAttribute('aria-labelledby','emailHeading')
 dialog.innerHTML='<button class="accountClose" type="button" aria-label="'+t('Close dialog','Dialog schließen')+'">×</button><div></div>'
 const dispose=mountEmail(dialog.querySelector('div'),apiKey,returnTo,'',()=>dialog.open)
 dialog.querySelector('.accountClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  dispose()
  dialog.replaceChildren()
  dialog.remove()
 }
 document.body.append(dialog)
 dialog.showModal()
 return dialog
}
