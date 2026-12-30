import {de} from './locale.js?v=1'
const t=(english,german)=>de?german:english
const thanks=()=>'<div class="feedbackThanks" role="status"><svg aria-hidden="true"><use href="#heart"/></svg>'+
 t('Thanks for the feedback!','Danke für dein Feedback!')+'</div>'

// The sender sees this below the editing controls. The card reader and the
// exported document never include the form or its contents.
export function designTraits(card){
 const {direct,scene,pages,remaining}=card
 // Only coarse controls, never selectors, asset names, text or geometry.
 const folded=direct?/rotate[XY]\s*\(/i.test(direct.css):card.design?.turn==='fold'
 const sequence=direct?(direct.html.match(/<input\s[^>]*type\s*=\s*["']radio["']/gi)||[]).length>2:pages?.length>2
 const reveal=direct?/<details\b|\spopovertarget\s*=|:checked\b/i.test(direct.html+' '+direct.css):!!scene?.tab
 return {edition:direct?'html-1':scene?'scene-1':'paper-1',stage:remaining<3?'edited':'first',
  interaction:folded?'fold':sequence?'sequence':reveal?'reveal':'other'}
}
export function feedbackPanel(sent,card={}){
 if(sent)return thanks()
 const {edition,stage,interaction}=designTraits(card)
 const reasons=[['personal','Personal touch','Persönliche Note'],['words','Wording','Text'],['visuals','Design','Design'],
  ['motion','Movement','Bewegung'],['photos','Photos','Fotos'],['ease','Usability','Bedienung']]
 const option=(value,label,mouth)=>'<label><input type="radio" name="rating" value="'+value+'" required>'+
  '<span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">'+
  '<circle cx="12" cy="12" r="10"/><path d="M9 9v1M15 9v1 '+mouth+'"/></svg>'+label+'</span></label>'
 return '<form class="cardFeedback" method="post" data-edition="'+edition+'" data-stage="'+stage+'" data-interaction="'+interaction+'"><fieldset><legend>'+t('Would you send this card as it is?','Würdest du die Karte so verschicken?')+'</legend>'+
  '<div class="feedbackOptions">'+option('yes',t('Yes','Ja'),'M8 14Q12 20 16 14')+
  option('almost',t('Almost','Fast'),'M9 15h6')+option('no',t('No','Nein'),'M8 17Q12 11 16 17')+'</div>'+
  '<div class="feedbackDetails"><label class="mkField"><span class="positiveReason">'+t('What worked best?','Was gefällt dir am besten?')+'</span>'+
  '<span class="changeReason">'+t('What would you improve first?','Was würdest du zuerst ändern?')+'</span>'+
  '<select name="reason"><option value="">'+t('Choose one (optional)','Optional auswählen')+'</option>'+
  reasons.map(([value,en,german])=>'<option value="'+value+'">'+t(en,german)+'</option>').join('')+'</select></label>'+
  '<label class="mkField">'+t('Feedback for Dear Memori (optional)','Feedback an Dear Memori (optional)')+
  '<textarea name="comment" rows="2" maxlength="500" aria-describedby="feedbackHint" placeholder="'+
  t('What worked well? What would you change?','Was gefällt dir? Was würdest du ändern?')+'"></textarea></label>'+
  '<small id="feedbackHint">'+t('We receive your feedback, design version, interaction type and whether you edited the card. Leave out personal details.','Wir erhalten dein Feedback, die Designversion, die Art der Interaktion und ob du die Karte bearbeitet hast. Bitte lass Persönliches weg.')+'</small>'+
  '<button class="minor" type="submit">'+t('Send feedback','Feedback senden')+'</button></div></fieldset>'+
  '<small role="alert"></small></form>'
}

// Keep a separate retry key for the same response, never a draft or order ID.
export async function sendFeedback(form,request){
 const {rating,comment}=form.elements
 const fields=form.querySelector('fieldset'),error=form.querySelector('[role=alert]')
 if(fields.disabled||!rating.value)return false
 const payload={id:form.dataset.retryId??=crypto.randomUUID(),rating:rating.value,comment:comment.value.trim(),language:de?'de':'en'}
 const {edition,stage,interaction}=form.dataset
 if(edition)Object.assign(payload,{edition,stage,interaction,reason:form.elements.reason?.value||undefined})
 fields.disabled=true
 error.textContent=''
 try{
  const result=await request('feedback',payload,AbortSignal.timeout(12000))
  if(result?.ok!==true)throw Error()
  form.outerHTML=thanks()
  return true
 }catch(e){
  fields.disabled=false
  error.textContent=e.status===401?t('Sign in again to send feedback.','Melde dich erneut an, um Feedback zu senden.'):
   e.status===429?t('Please wait a minute and try again.','Warte bitte eine Minute und versuch es erneut.'):
   t('Couldn’t send your feedback. Please try again.','Dein Feedback konnte nicht gesendet werden. Versuch es erneut.')
  return false
 }
}
