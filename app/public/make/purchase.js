import {de} from './locale.js?v=1'
import {amount} from './pricing.js?v=2'

const t=(english,german)=>de?german:english
export const prepay=config=>config?.prepay===true&&config.public&&config.account&&!config.privateSandbox&&['test','live'].includes(config.service)
export const firstCreation=(config,creation)=>creation?creation.state==='free_ready'||creation.state==='starting'&&creation.free:config.firstFree
export function planPrice(config,creation){
 if(!prepay(config))return ''
 if(creation?.state==='funded')return t('Already paid. Creating this card won’t charge you again.','Schon bezahlt. Für diese Karte zahlst du nicht noch einmal.')
 if(firstCreation(config,creation))return t('Your first card is free. No payment details needed.','Deine erste Karte ist gratis. Du brauchst keine Zahlungsdaten.')
 if(config.service==='test')return t('Test payment only. No real charge.','Testzahlung. Es wird nichts abgebucht.')
 return t('One card for '+amount(config)+', including three edits. Pay after the interview.','Eine Karte für '+amount(config)+' inklusive drei Änderungen. Du bezahlst nach dem Interview.')
}
export function planAction(config,creation){
 if(!prepay(config)||creation?.state==='funded')return t('Create my card','Karte gestalten')
 if(firstCreation(config,creation))return t('Create my free card','Gratiskarte gestalten')
 return (config.service==='test'?t('Test checkout','Testzahlung'):t('Continue to Stripe','Weiter zu Stripe'))+' · '+amount(config)
}
export function planTerms(config,creation){
 if(!prepay(config))return ''
 const detail=creation?.state==='funded'||firstCreation(config,creation)?planPrice(config,creation):
  (config.service==='test'?planPrice(config,creation)+' ':'')+
  t('Three edits included. We’ll start creating your card when you return from Stripe.','Drei Änderungen inklusive. Wir gestalten deine Karte, sobald du von Stripe zurückkommst.')
 if(creation?.state==='funded')return '<p class="planQuote">'+detail+'</p>'
 return '<div class="planQuote"><p>'+detail+'</p><label><input id="creationTerms" type="checkbox"><span>'+
  t('I agree to the <a target="_blank" rel="noopener" href="#terms">terms</a> and want my card created right away.',
    'Ich stimme den <a target="_blank" rel="noopener" href="#terms">Bedingungen</a> zu und möchte meine Karte sofort erstellen lassen.')+
  '</span></label></div>'
}
export function finishPanel(creation){
 const done=['free','paid'].includes(creation.state)
 const label=done?t('Open my card','Meine Karte öffnen'):t('Get link & download','Link und Download erhalten')
 return '<div class="deliveryReady"><p>'+
  (done?t('Your card is ready.','Deine Karte ist fertig.'):creation.state==='free_ready'?
   t('Your first card is free.','Deine erste Karte ist gratis.'):t('Paid. No further charge.','Bezahlt. Es fallen keine weiteren Kosten an.'))+'</p>'+
  (done?'':'<small>'+t('This finishes your edits and saves this version for sharing. Anyone with the link can open and copy it for 30 days.',
   'Damit schließt du die Bearbeitung ab. Alle mit dem Link können diese Version 30 Tage lang öffnen und kopieren.')+'</small>')+
  '<button class="pill" data-act="deliver" type="button">'+label+'</button></div>'
}
export function validPurchase(info){
 const valid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)
 if(!valid(info?.id)||!valid(info.draft)||!['pending','free_ready','funded','free','paid'].includes(info.state))return false
 if(!info.url)return true
 try{
  const u=new URL(info.url)
  return info.state==='pending'&&u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password
 }catch{return false}
}
