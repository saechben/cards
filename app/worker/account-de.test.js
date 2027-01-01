import test from 'node:test'
import assert from 'node:assert/strict'

// This file runs in its own Node test process with the German document language.
test('German account, privacy and checkout text preserve names, prices and links',async t=>{
 const nodes=new Map()
 const element=key=>{
  if(!nodes.has(key))nodes.set(key,{querySelector:element,prepend(){}})
  return nodes.get(key)
 }
 let open
 const dialog={querySelector:element,setAttribute(){},showModal(){this.open=true}}
 const globals={
  location:{hash:'#create/chat'},window:{addEventListener(){}},
  document:{documentElement:{lang:'de'},body:{append(){}},getElementById:element,querySelector:element,
   querySelectorAll:()=>[],createElement:tag=>tag==='dialog'?dialog:{},addEventListener(event,fn){if(event==='click')open=()=>fn({target:{closest:()=>true}})}}
 }
 for(const [key,value] of Object.entries(globals)){
  globalThis[key]=value
  t.after(()=>delete globalThis[key])
 }
 const account=await import('../public/make/account.js?v=27')
 const {waitEstimate,building}=await import('../public/make/building.js')
 assert.match(waitEstimate(true,Date.now()),/Kleine Änderungen.*Sekunden.*5 Minuten/)
 assert.match(building(true,true,Date.now()-5*60000),/bis zu 8 Minuten.*nicht erneut senden/)
 const {shopHome,policy,agreement,gate,orderConfirmation}=await import('../public/make/shop.js')
 const counter={remaining:1,limit:2}
 const config={public:true,service:'walkthrough',account:{scope:'guest:test',name:'Guest'},supportEmail:'hello@example.test',
  usage:{cards:counter,voice:counter,resetAt:Date.now()+3600000}}
 account.initAccount(config)
 open()
 assert.match(account.accountControls(),/>Gast</)
 assert.match(account.sessionSignIn(),/Passwort für die Vorschau eingeben/)
 assert.match(dialog.innerHTML,/1 von 2/)
 assert.match(dialog.innerHTML,/Vorschau verlassen/)
 assert.match(element('.accountIdentity').textContent,/Entwürfe nicht mehr öffnen/)
 assert.doesNotMatch(dialog.innerHTML,/Sign out|Private preview|Guest|Remaining today/)
 shopHome(config)
 assert.equal(element('shopPrice').innerHTML,'')
 assert.equal(element('shopPrice').hidden,true)
 const privacy=policy('privacy',config)
 assert.match(privacy,/Gast-Cookie/)
 assert.match(privacy,/Freiwilliges Feedback/)
 assert.match(privacy,/320 Pixeln/)
 assert.match(privacy,/Gespeicherte Karten auf diesem Gerät/)
 assert.match(privacy,/href="mailto:hello@example.test"/)
 assert.doesNotMatch(privacy,/Stripe|Signing in|<address>/)
 assert.match(policy('terms',config),/deiner Einladung/)
 assert.equal(agreement(config),'')
 const live={...config,service:'live',price:199}
 assert.match(gate(live),/Mit Google anmelden/)
 assert.match(gate(live),/auth\/login\?returnTo=%2F%23create%2Fchat/)
 assert.match(agreement(live),/Verkaufsbedingungen/)
 assert.match(policy('terms',live),/CHF 1\.99/)
 for(const html of [gate(live),policy('terms',live),policy('privacy',live),agreement(live)]){
  assert.match(html,/href="\/impressum\?lang=de">Impressum/)
  assert.doesNotMatch(html,/<address>|noch nicht freigeschaltet|Einladung|Private Vorschau/)
 }
 const offer={...live,firstFree:true}
 shopHome(offer)
 assert.match(element('shopPrice').innerHTML,/erste Karte ist gratis.*CHF 1\.99 pro Karte/)
 const signedOut={...offer,account:null}
 dialog.open=false
 account.initAccount(signedOut)
 open()
 shopHome(signedOut)
 for(const html of [dialog.innerHTML,element('shopPrice').innerHTML,gate(signedOut)])
  assert.match(html,/erste Karte pro Google-Konto ist gratis.*Danach CHF 1\.99 pro Karte/)
 assert.match(gate(signedOut),/ohne Anmeldung öffnen.*Mit Google anmelden.*Drei Änderungen.*30 Tage/)
 const email={...signedOut,emailAuth:{apiKey:'web-key'}}
 assert.match(gate(email),/erste Karte gratis.*Mit Google anmelden.*Weiter mit E-Mail/)
 assert.match(policy('terms',email),/einmal pro Konto und bestätigter E-Mail-Adresse/)
 assert.match(policy('privacy',email),/direkt an Firebase Authentication.*Hashwert deiner bestätigten E-Mail-Adresse/)
 const {emailForm}=await import('../public/make/email-login.js?v=2')
 assert.match(emailForm('login'),/E-Mail-Adresse.*Passwort.*Anmelden.*Konto erstellen.*Passwort vergessen/)
 assert.match(emailForm('verify'),/Spamordner.*Dear Memori.*Bestätigungslink senden/)
 assert.match(emailForm('reset'),/Link senden/)
 assert.match(agreement(offer),/kostenlose Karte jetzt/)
 assert.doesNotMatch(agreement(offer),/Zahlung|Kauf/)
 assert.match(policy('terms',{...offer,firstFree:false}),/Speichern fehl.*einmal pro Google-Konto/)
 assert.match(policy('privacy',offer),/Stripe nicht zum Einsatz.*nach Ablauf oder Löschung/)
 const pilot={...live,offerEnabled:false,firstFree:false}
 shopHome(pilot)
 assert.match(element('shopPrice').innerHTML,/CHF 1\.99 pro Karte.*Erst ansehen/)
 assert.match(element('shopSupport').innerHTML,/href="\/impressum\?lang=de">Impressum/)
 assert.match(agreement(pilot),/im nächsten Schritt bei Stripe.*Fotos.*Überraschungen/)
 assert.doesNotMatch(policy('terms',pilot)+policy('privacy',pilot),/gratis|kostenlos|Angebot/i)
 assert.match(policy('terms',pilot),/CHF 1\.99.*Zahlung bei Stripe bestätigst.*30 Tage/)
 assert.match(orderConfirmation({state:'paid',service:'live',amount:199}),/Zahlung über CHF 1\.99 erhalten/)
 assert.match(orderConfirmation({state:'paid',service:'test',amount:199}),/CHF 1\.99 bestätigt.*nichts abgebucht/)
 location.hash='#terms/contact'
 assert.match(policy('terms',pilot),/Impressum.*href="\/impressum\?lang=de".*Bestellnummer.*Datenschutz/)
 const visitor={...pilot,service:'walkthrough',account:null,publicPreview:true}
 account.initAccount(visitor)
 shopHome(visitor)
 assert.match(element('shopPrice').innerHTML,/Geplant sind CHF 1\.99 pro Karte.*noch nicht begonnen/)
 assert.match(element('account').innerHTML,/href="\/\?signin=1".*Anmelden/)
 assert.match(gate(visitor),/nur eingeladene Personen.*Vorschaupasswort.*href="\/\?signin=1".*Beispielkarten/)
 assert.doesNotMatch(gate(visitor),/Google anmelden|Stripe|gratis/)
 assert.doesNotMatch(policy('terms',visitor)+policy('privacy',visitor),/impressum|<address>/)
 assert.match(policy('privacy',visitor),/hello@example.test.*OpenAI/)
 location.hash='#terms'
 assert.match(policy('terms',visitor),/Beispielkarten.*eingeladene Personen.*CHF 1\.99/)
})
