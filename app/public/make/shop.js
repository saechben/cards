import {firstFree,signInOptions,imprintLink,isWalkthrough,isPublicPreview} from './account.js?v=29'
import {de} from './locale.js?v=1'
import {amount,firstCardOffer} from './pricing.js?v=3'
export {amount}
const t=(english,german)=>de?german:english

const escapeText=value=>String(value??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const help=config=>config.supportEmail?'<a href="mailto:'+escapeText(config.supportEmail)+'">'+escapeText(config.supportEmail)+'</a>':''
export function orderHelp(id,config){
 const order=/^[a-f0-9-]{36}$/i.test(id)?t('Order ','Bestellung ')+escapeText(id):''
 const contact=config?.supportEmail?t('Need help? ','Brauchst du Hilfe? ')+help(config):''
 return order||contact?'<small class="orderInfo">'+[order,contact].filter(Boolean).join('<br>')+'</small>':''
}
export function orderConfirmation(status){
 if(status.state==='free')return t('Your first card is free. Enjoy sharing it!','Deine erste Karte ist gratis. Viel Freude beim Verschenken!')
 if(status.state==='demo')return t('Demo complete. No payment was taken.','Demo abgeschlossen. Es wurde nichts abgebucht.')
 // A receipt can predate today's price. Never substitute a new quote.
 const total=Number.isSafeInteger(status.amount)&&status.amount>0?amount({price:status.amount}):''
 if(status.service==='live')return (total?t('Payment of '+total+' received.','Zahlung über '+total+' erhalten.'):t('Payment received.','Zahlung erhalten.'))+t(' Your card is ready.',' Deine Karte ist bereit.')
 return (total?t('Stripe test payment of '+total+' confirmed.','Stripe-Testzahlung über '+total+' bestätigt.'):t('Stripe test payment confirmed.','Stripe-Testzahlung bestätigt.'))+t(' No real charge.',' Es wurde nichts abgebucht.')
}
function pricing(config,home=false){
 if(isPublicPreview(config))return t('Planned price '+amount(config)+' per card · Sales haven’t opened yet','Geplant sind '+amount(config)+' pro Karte · Der Verkauf hat noch nicht begonnen')
 if(config.service==='disabled')return t('New orders are paused.','Neue Bestellungen sind gerade nicht möglich.')
 const test=config.service==='test'?t('Test checkout · No real payments.','Testkauf · Keine echte Zahlung.'):''
 const offer=firstFree(config)?firstCardOffer(de,amount(config),config.account,config.emailAuth):null
 const price=home?offer?.headline:offer?.html||
  amount(config)+(config.prepay?t(' per card · Review the plan before you pay',' pro Karte · Erst den Plan prüfen, dann bezahlen'):
   t(' per card · Preview before you send',' pro Karte · Erst ansehen, dann verschicken'))
 return [price,test].filter(Boolean).join(' · ')
}
export function shopHome(config){
 const price=document.getElementById('shopPrice'),contact=document.getElementById('shopSupport')
 const privatePreview=isWalkthrough(config)&&!isPublicPreview(config)
 if(isWalkthrough(config))document.querySelector('.siteFooter [href="#terms"]').textContent=t('Preview terms','Nutzungsbedingungen')
 if(privatePreview){
  const copy=t('Create a personal digital card with your photos and stories.','Gestalte mit deinen Fotos und Geschichten eine persönliche digitale Karte.')
  document.querySelector('.hero .intro>p').textContent=copy
  for(const meta of document.querySelectorAll('meta[name="description"],meta[property="og:description"]'))meta.content=copy
 }
 price.innerHTML=privatePreview||!config.public?'':pricing(config,true)
 price.hidden=!price.innerHTML
 contact.innerHTML=imprintLink(config)+help(config)
}

const shopLinks=config=>'<div class="shopLinks"><a href="#privacy">'+t('Privacy','Datenschutz')+'</a><a href="#terms">'+t('Terms','Bedingungen')+'</a>'+imprintLink(config)+'</div>'
export function gate(config){
 if(isPublicPreview(config))return '<section class="shopGate"><h1>'+t('Have an <em>invitation?</em>','Hast du eine <em>Einladung?</em>')+'</h1><p>'+
  t('Until checkout opens, only invited testers can create cards. Sign in with your preview password or invited Google account.',
    'Bis zum Verkaufsstart können nur eingeladene Personen Karten gestalten. Melde dich mit dem Vorschaupasswort oder dem eingeladenen Google-Konto an.')+'</p>'+
  '<a class="pill" href="/?signin=1">'+t('Sign in to the preview','Zur Vorschau anmelden')+'</a>'+
  '<p class="shopDetails"><a class="link" href="#gallery">'+t('Explore sample cards','Beispielkarten ansehen')+'</a></p>'+shopLinks(config)+'</section>'
 if(isWalkthrough(config))return t('<section class="shopGate"><h1>Private <em>preview.</em></h1><p>Sign in with the Google account on your invitation.</p>','<section class="shopGate"><h1>Private <em>Vorschau.</em></h1><p>Melde dich mit dem Google-Konto aus deiner Einladung an.</p>')+signInOptions(config)+'</section>'
 if(config.service==='disabled')return t('<section class="shopGate"><h1>New cards are <em>paused.</em></h1><p>You can still open existing cards or browse examples.</p><a class="pill" href="#gallery">Explore cards</a>','<section class="shopGate"><h1>Wir machen kurz <em>Pause.</em></h1><p>Du kannst weiterhin deine Karten öffnen und dir Beispiele ansehen.</p><a class="pill" href="#gallery">Karten entdecken</a>')+shopLinks(config)+'</section>'
 const free=firstFree(config)
 return t('<section class="shopGate"><h1>Make a card <em>together.</em></h1>','<section class="shopGate"><h1>Gestalten wir <em>deine Karte.</em></h1>')+
 '<p>'+(free?pricing(config):t('Sign in to add photos and tell your story by voice or text.',
   'Melde dich an, füge Fotos hinzu und erzähl deine Geschichte im Gespräch oder im Chat.'))+
 t(' Your recipient can open the link without signing in.',' Wer den Link bekommt, kann die Karte ohne Anmeldung öffnen.')+'</p>'+
 signInOptions(config)+
 '<p class="shopDetails">'+(free?'':pricing(config)+'<br>')+t('Three edits, a 30-day link and a download to keep.</p>','Drei Änderungen, ein 30 Tage gültiger Link und ein Download zum Behalten.</p>')+
 shopLinks(config)+'</section>'
}

export function agreement(config){
 if(isWalkthrough(config))return ''
 if(config.privateSandbox)return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>'+
  t('Upload this test card and its photos for 30 days. Only my signed-in test account can open the link. No real charge.',
    'Diese Testkarte mit Fotos für 30 Tage hochladen. Nur mein angemeldetes Testkonto kann den Link öffnen. Es wird nichts abgebucht.')+'</span></label>'
 const free=firstFree(config)
 const imprint=imprintLink(config,true)
 const confirmPayment=free?'':t('Confirm the purchase on Stripe’s next screen. ','Bestätige den Kauf im nächsten Schritt bei Stripe. ')
 return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>'+t('I agree to the <a target="_blank" rel="noopener" href="#terms">terms</a> and want '+
 (free?'my free card now.':'my card delivered immediately after payment.'),
 'Ich stimme den <a target="_blank" rel="noopener" href="#terms">Verkaufsbedingungen</a> zu und möchte '+
 (free?'meine kostenlose Karte jetzt erhalten.':'meine Karte sofort nach der Zahlung erhalten.'))+'</span></label>'+
 '<small class="terms">'+confirmPayment+t('Continuing uploads your card, photos and hidden surprises. Anyone with the link can open and copy it for 30 days. Download the HTML to keep it.',
 'Beim Fortfahren laden wir deine Karte mit Fotos und versteckten Überraschungen hoch. Alle mit dem Link können sie 30 Tage lang öffnen und kopieren. Lade die HTML-Datei zum Behalten herunter.')+' <a target="_blank" rel="noopener" href="#privacy">'+t('Privacy','Datenschutz')+'</a>'+(imprint?' · '+imprint:'')+'</small>'
}
export function policy(page,config){
 const privatePreview=isWalkthrough(config)
 const imprint=imprintLink(config)
 const seller=[imprint,help(config)].filter(Boolean).join(' · ')
 const privacy=page==='privacy',contact=page==='terms'&&globalThis.location?.hash==='#terms/contact'&&!!imprint
 const title=contact?t('Seller &amp; <em>contact.</em>','<em>Impressum.</em>'):privacy?t('Your <em>privacy.</em>','Dein <em>Datenschutz.</em>'):privatePreview?t('Preview <em>terms.</em>','Bedingungen für die <em>Vorschau.</em>'):t('Terms of <em>sale.</em>','<em>Verkaufsbedingungen.</em>')
 const links='<div class="shopLinks">'+(privacy?'':'<a href="#privacy">'+t('Privacy','Datenschutz')+'</a>')+
  (privacy||contact?'<a href="#terms">'+(privatePreview?t('Preview terms','Nutzungsbedingungen'):t('Terms of sale','Verkaufsbedingungen'))+'</a>':'')+'</div>'
 const visitor=isPublicPreview(config)
 const previewNotice=visitor?'<p>'+t('Everyone can browse the sample cards. Only invited testers can create their own. ','Die Beispielkarten sind für alle zugänglich. Eigene Karten können derzeit nur eingeladene Personen gestalten. ')+pricing(config)+'.</p>':''
 const details=contact?seller+(visitor?previewNotice:'<p>'+t('For help with an order, include the order number from My cards. Keep your card link and payment details private.','Bei Fragen zu einer Bestellung gib bitte die Bestellnummer aus „Meine Karten“ an. Behalte deinen Kartenlink und deine Zahlungsdaten für dich.')+'</p>'):
  (seller?'<h2>'+t('Contact','Kontakt')+'</h2><p>'+seller+'</p>':'')+
  (visitor&&!privacy?previewNotice:'')+(de?germanPolicy:englishPolicy)(privacy,privatePreview,config)
 return '<article class="shopPolicy"><a href="#story">← '+t('Home','Startseite')+'</a><h1>'+title+'</h1>'+details+(privacy?providers(privatePreview):'')+links+'</article>'
}

function providers(privatePreview){
 const links=[
  ['Google','https://policies.google.com/privacy?hl='+(de?'de':'en')],
  ['OpenAI','https://openai.com/policies/sub-processor-list/'],
  ['Cloudflare','https://www.cloudflare.com/privacypolicy/']
 ]
 if(!privatePreview)links.push(['Stripe','https://stripe.com/privacy'])
 return '<h2>'+t('Where data is processed','Wo Daten verarbeitet werden')+'</h2><p>'+
  t('Our providers may process data outside Switzerland, including in the United States. Follow the links for their locations and transfer policies.',
    'Unsere Dienstleister können Daten auch ausserhalb der Schweiz verarbeiten, unter anderem in den USA. Informationen zu Standorten und Datenübermittlungen findest du bei den jeweiligen Anbietern.')+'</p><p>'+
  links.map(([name,url])=>'<a href="'+url+'" rel="noopener noreferrer" target="_blank">'+name+'</a>').join(' · ')+'</p>'
}

// Legacy checkouts collect payment for an existing preview. The current
// storefront sells one generation and lets the sender finalize it later.
function creationTerms(config,usage){
 const offer=config.offerEnabled===false?'':'<p>'+t(
  'If you see the offer, your first card is free once per account and verified email address. You use the offer when we successfully create the card, even if you never share it. Deleting the card or letting it expire doesn’t renew the offer.',
  'Wenn du das Angebot siehst, ist deine erste Karte gratis. Das gilt einmal pro Konto und bestätigter E-Mail-Adresse. Sobald die Karte erfolgreich erstellt ist, hast du das Angebot genutzt, auch wenn du sie nie verschickst. Löschen oder Ablaufen der Karte erneuert das Angebot nicht.')+'</p>'
 return '<h2>'+t('One digital card','Eine digitale Karte')+'</h2>'+offer+
  '<p>'+t('A paid card costs '+amount(config)+' in total. You can make up to three successful edits. There’s no subscription or physical delivery.',
   'Eine kostenpflichtige Karte kostet insgesamt '+amount(config)+'. Bis zu drei erfolgreiche Änderungen sind enthalten. Es gibt kein Abo und keinen Postversand.')+'</p>'+
  '<h2>'+t('Payment and creation','Zahlung und Erstellung')+'</h2><p>'+t(
   'Review the story and design plan first. For a paid card, you place the order when you confirm payment on Stripe, before we create your card. You can cancel on Stripe before paying. Stripe sends the receipt to the email address you signed in with.',
   'Prüfe zuerst den Vorschlag für die Geschichte und die Gestaltung. Bei einer kostenpflichtigen Karte bestellst du mit deiner Zahlungsbestätigung bei Stripe. Erst danach erstellen wir deine Karte. Vor dem Bezahlen kannst du den Kauf bei Stripe abbrechen. Stripe schickt den Beleg an die E-Mail-Adresse, mit der du dich angemeldet hast.')+'</p>'+
  '<p>'+t('If creation fails, reopen the same draft in My cards and try again without another payment. Keep the draft in this browser so you can reuse your interview and photos.',
   'Schlägt das Erstellen fehl, öffne denselben Entwurf unter „Meine Karten“ und versuche es ohne weitere Zahlung erneut. Behalte den Entwurf in diesem Browser, damit du dein Interview und die Fotos weiterverwenden kannst.')+'</p>'+
  '<h2>'+t('Sharing and downloads','Teilen und Herunterladen')+'</h2><p>'+t(
   'Review your card and make any changes before creating the link. You have 30 days from creation or your latest successful edit to do this. If you save a private preview in My cards, it stays there for seven days. After that, use your saved browser draft.',
   'Prüfe die Karte und nimm deine Änderungen vor, bevor du den Link erstellst. Dafür hast du ab Erstellung oder der letzten erfolgreichen Änderung 30 Tage Zeit. Eine private Vorschau in „Meine Karten“ bleibt sieben Tage verfügbar. Danach brauchst du den in deinem Browser gespeicherten Entwurf.')+'</p>'+
  '<p>'+t('Once you create the link, anyone with it can open and copy the card for 30 days unless you delete it or receive a full refund. In My cards you can copy the link and download the interactive HTML file to keep.',
   'Sobald du den Link erstellst, können alle mit dem Link die Karte 30 Tage lang öffnen und kopieren. Der Zugriff endet früher, wenn du die Karte löschst oder eine vollständige Erstattung erhältst. Unter „Meine Karten“ kannst du den Link kopieren und die interaktive HTML-Datei zum Behalten herunterladen.')+'</p>'+
  usage+'<h2>'+t('Problems with an order','Probleme mit einer Bestellung')+'</h2><p>'+t(
   'If you were charged twice or cannot access a paid card, check My cards and email support with your order number. We’ll check the payment and delivery and review your refund request. Your statutory rights remain unaffected.',
   'Bei doppelter Abbuchung oder fehlendem Zugriff auf deine bezahlte Karte schau unter „Meine Karten“ nach und schreib uns eine E-Mail mit der Bestellnummer. Wir prüfen die Zahlung, die Lieferung und deinen Antrag auf Rückerstattung. Deine gesetzlichen Rechte bleiben unberührt.')+'</p>'
}

function creationStorage(config){
 const receipt=config.offerEnabled===false?t('To recognize returning buyers,','Um wiederkehrende Käufer zu erkennen,'):
  t('Free cards don’t go through Stripe. To limit the first card to one per account and verified email address,',
   'Bei Gratiskarten kommt Stripe nicht zum Einsatz. Damit es pro Konto und bestätigter E-Mail-Adresse nur eine Gratiskarte gibt,')
 return '<h2>'+t('Card storage','Speicherung der Karte')+'</h2><p>'+t(
  'When you create a link, we store the finished card, including its photos and hidden surprises, with Cloudflare. The hosted copy expires 30 days later. We queue expired copies for deletion.',
  'Wenn du einen Link erstellst, speichern wir deine fertige Karte mit den verwendeten Fotos und versteckten Überraschungen bei Cloudflare. Diese Kopie läuft nach 30 Tagen ab. Wir merken abgelaufene Kopien zur Löschung vor.')+'</p>'+
  '<p>'+receipt+' '+t('we keep your pseudonymous account ID, a hash of your verified email address and whether it was a test or live order. The record remains after your card expires or you delete it.',
   'speichern wir deine pseudonyme Kontokennung, einen Hashwert deiner bestätigten E-Mail-Adresse und die Angabe, ob es eine Testbestellung war. Dieser Vermerk bleibt auch nach Ablauf oder Löschung der Karte bestehen.')+'</p>'+
  '<h2>'+t('Paid orders','Kostenpflichtige Bestellungen')+'</h2><p>'+t(
   'Stripe receives your email and payment details. We don’t store payment card numbers. Stripe never receives your interview or photos. We link your payment to a draft ID so you can resume a paid order. We keep that record while you wait to create the card, for up to 30 days after creation or your latest successful edit, and while its share link is active. We retain limited technical counters and refund references for about 30 days.',
   'Stripe erhält deine E-Mail-Adresse und Zahlungsangaben. Wir speichern keine Kreditkartennummern. Stripe erhält weder Interview noch Fotos. Damit du nach der Zahlung weitermachen kannst, ordnen wir die Zahlung einer Entwurfskennung zu. Wir bewahren den Bestellvermerk bis zur Erstellung der Karte auf, danach bis zu 30 Tage ab Erstellung oder letzter erfolgreicher Änderung und solange der Kartenlink aktiv ist. Technische Nutzungszähler und Referenzen zu Erstattungen bewahren wir etwa 30 Tage auf.')+'</p>'
}

function englishPolicy(privacy,privatePreview,config){
 const usage='<h2>What you can '+(privatePreview?'use':'share')+'</h2><p>Only use images and words you have permission to share. Don’t upload unlawful, abusive or intimate content, or use a card to impersonate or harass someone. Review AI-generated content for mistakes.</p>'
 if(!privacy&&!privatePreview&&config.prepay)return creationTerms(config,usage)
 const terms=privatePreview?'<h2>Private preview</h2><p>Use your invitation to create, preview and edit a card. Drafts are saved in this browser on this device. Share only with people you trust. Anyone with the full link can open the finished card for 30 days unless you disable it earlier.</p>'+usage:
 '<h2>One digital card</h2>'+(config.offerEnabled===false?'':'<p>If you see the offer after signing in, your first finished card is free. The offer applies once per '+(config.emailAuth?'account':'Google account')+' and verified email address. You can preview a draft without using it. We count the card only when we save it online and issue your link. If saving fails, you can try again. Deleting the card or letting the link expire doesn’t renew the offer.</p>')+
 '<p>The total for one paid card is '+amount(config)+'. You can preview it and make up to three successful edits before ordering. There’s no subscription or physical delivery.</p>'+
 '<h2>Payment and delivery</h2><p>Review your card and make any corrections in the preview. Continuing to Stripe uploads this version. You place the order when you confirm payment on Stripe. For paid orders, Stripe sends a receipt to the email address you signed in with.</p>'+
 '<p>Once the order is confirmed, open My cards to copy the link or download the interactive HTML file. The link works for 30 days unless you delete the card or receive a refund. Anyone with the link can see and copy the card. Download it before the link expires.</p>'+
 usage+
 '<h2>Problems with an order</h2><p>You can cancel on Stripe before paying. Delivery starts as soon as payment is confirmed. If you were charged twice or cannot access a paid card, check My cards and email support with your order number. We’ll check the payment and delivery and review your refund request. A full refund closes the hosted link. Your statutory rights remain unaffected.</p>'
 const data='<h2>Signing in</h2><p>'+(privatePreview?'The preview accepts a shared password or an invited Google account. A guest cookie identifies this browser for 30 days so you can reopen drafts after a session expires. Leaving the preview clears that cookie and disconnects those drafts. Google sign-in uses your name and email.':config.emailAuth?'If you choose Google, Google provides your name and email. For email sign-in, your browser sends your email address and password directly to Google’s Firebase Authentication. Firebase manages the account, verification and password resets. Our server receives a sign-in token and uses the verified email and account ID. Google sign-in and email sign-in keep separate orders even if the addresses match. To reopen a card, use the method you used to create it.':'Google verifies your identity and provides your name and email. We use your account identifier to find your orders.')+' We use essential cookies and a server session lasting up to seven days to manage access and limit AI usage. Signing out ends the current session.</p>'+
 '<h2>When something goes wrong</h2><p>We use Cloudflare to log technical events such as the step that failed, response time, status and a support code. Our diagnostic reports exclude your password, interview, photos and card contents.</p>'+
 '<h2>Optional feedback</h2><p>If you send feedback, we store your rating, optional reason and comment, interface language, submission time, design version, interaction type and whether you revised the card separately in Cloudflare. A random receipt prevents duplicates. We don’t attach your account, card or interview. Please leave out personal details.</p>'+
 '<h2>Reusable designs</h2><p>Classic cards contribute only colour, type, motion and layout choices to the shared template collection. Custom HTML stays out of that collection. These templates contain no photos, writing, drawings, names or account details.</p>'+
 '<h2>Your photos and interview</h2><p>This browser saves your draft, including photos and interview notes. Sign out on shared devices. To remove a draft, start a new card and delete it under Saved cards on this device. Clearing site data also clears drafts.</p>'+
 '<p>OpenAI uses the interview, your design choices and photo dimensions to help create your card. For edits, we also send your request and the current design and text. Voice interviews and dictated edits send audio to OpenAI. Dear Memori does not keep voice recordings.</p><p>For automatic framing, we send small photo previews to OpenAI, up to 320 pixels on the longest side. Your browser applies the crops. The separate fields for a hidden image, note or gift stay out of these requests. Avoid sharing sensitive details.</p><p>If your connection drops or you reload during creation, this browser can reconnect to the same request. Cloudflare keeps the completed preview in memory for up to 30 minutes and removes it as soon as your browser confirms it was saved.</p>'+
 (privatePreview?'<h2>Sharing by link</h2><p>Only when you create a link, your browser encrypts a copy of the finished card, including the photos it uses and any hidden images, notes or gifts. Cloudflare stores the encrypted copy and a record of the link ID, sender ID and expiry. The key is part of the link. Anyone with the full link can open and copy the card for 30 days without signing in. Disable the link in your preview before clearing your browser or leaving a guest session. Disabled and expired copies are queued for deletion. Copies people have already saved remain available.</p><h2>Your data</h2><p>Contact us for access, correction or deletion.</p>':
 '<h2>Previews in your account</h2><p>When “Save privately in My cards” is checked, Cloudflare receives the resized photos and any hidden surprises when we start creating the card. Once the card is ready, we save that version in your account for seven days. A saved edit replaces the previous preview. The account copy excludes the interview transcript and original image files. Only you can open it. Remove it in My cards or turn off saving before creating your card. Removing a preview leaves browser drafts and delivered cards intact.</p>'+
 (config.prepay?creationStorage(config):
 '<h2>Card storage</h2><p>When you continue to checkout, we store the finished card with Cloudflare, including its photos and hidden surprises. The hosted copy expires 30 days after delivery. We queue expired copies for deletion.</p>'+
 '<p>'+(config.offerEnabled===false?'After your first delivery,':'Free cards don’t go through Stripe. After your first card is delivered, free or paid,')+' we keep a record of your pseudonymous account ID, a hash of your verified email address and whether it was a test or live order. This record remains after the card expires or you delete it, so we can identify returning buyers.</p>'+
 '<h2>Paid orders</h2><p>Stripe receives your email and payment details. We don’t store payment card numbers. We close unpaid orders after 48 hours. If we can’t confirm the payment status, we may keep the card for up to five days from the start of checkout while we check again with Stripe. The card stays inaccessible until payment is confirmed. We retain limited technical counters and refund references for about 30 days.</p>')+
 '<h2>Sharing and control</h2><p>Anyone with a working link can view the card without signing in. Delete a hosted card from My cards to disable the link. Copies saved elsewhere remain available. Contact us for access, correction, deletion or a report about a shared card.</p>')
 return privacy?data:terms
}

function germanPolicy(privacy,privatePreview,config){
 const usage='<h2>'+(privatePreview?'Was du verwenden darfst':'Was du teilen darfst')+'</h2><p>Verwende nur Bilder und Texte, die du teilen darfst. Lade keine rechtswidrigen, beleidigenden oder intimen Inhalte hoch. Nutze eine Karte weder zur Belästigung noch dazu, dich als jemand anderes auszugeben. Prüfe KI-generierte Inhalte auf Fehler.</p>'
 if(!privacy&&!privatePreview&&config.prepay)return creationTerms(config,usage)
 if(!privacy)return privatePreview?
  '<h2>Private Vorschau</h2><p>Mit deiner Einladung kannst du eine Karte gestalten, ansehen und bearbeiten. Deine Entwürfe bleiben in diesem Browser auf diesem Gerät gespeichert. Teile die Karte nur mit Menschen, denen du vertraust. Alle mit dem vollständigen Link können die fertige Karte 30 Tage lang öffnen, solange du den Link nicht vorher deaktivierst.</p>'+usage:
  '<h2>Eine digitale Karte</h2>'+(config.offerEnabled===false?'':'<p>Wenn du das Angebot nach der Anmeldung siehst, ist deine erste fertige Karte gratis. Die Vorschau zählt noch nicht. Du nutzt das Angebot erst, wenn wir die Karte online speichern und deinen Link erstellen. Schlägt das Speichern fehl, kannst du es erneut versuchen. Das Angebot gilt einmal pro '+(config.emailAuth?'Konto':'Google-Konto')+' und bestätigter E-Mail-Adresse, auch wenn du die Karte löschst oder der Link abläuft.</p>')+
  '<p>Eine kostenpflichtige Karte kostet insgesamt '+amount(config)+'. Vor der Bestellung kannst du dir die Vorschau ansehen und bis zu drei erfolgreiche Änderungen vornehmen. Es gibt kein Abo und keinen Postversand.</p>'+
  '<h2>Zahlung und Lieferung</h2><p>Prüfe deine Karte in der Vorschau und korrigiere sie bei Bedarf. Wenn du zu Stripe weitergehst, laden wir diese Version hoch. Du bestellst kostenpflichtig, sobald du die Zahlung bei Stripe bestätigst. Bei bezahlten Bestellungen schickt Stripe den Beleg an die E-Mail-Adresse, mit der du dich angemeldet hast.</p>'+
  '<p>Nach der Bestätigung kannst du unter „Meine Karten“ den Link kopieren oder die interaktive HTML-Datei herunterladen. Ab dann gilt der Link 30 Tage, sofern die Karte nicht gelöscht oder der Kaufpreis erstattet wird. Alle mit dem Link können die Karte ansehen und kopieren. Lade sie vor Ablauf des Links herunter.</p>'+
  usage+
  '<h2>Probleme mit einer Bestellung</h2><p>Vor dem Bezahlen kannst du den Kauf bei Stripe abbrechen. Die Lieferung beginnt mit der Zahlungsbestätigung. Bei doppelter Abbuchung oder fehlendem Zugriff auf deine bezahlte Karte schau unter „Meine Karten“ nach und schreib uns eine E-Mail mit der Bestellnummer. Wir prüfen die Zahlung, die Lieferung und deinen Antrag auf Rückerstattung. Bei einer vollständigen Rückerstattung wird der Link deaktiviert. Deine gesetzlichen Rechte bleiben unberührt.</p>'
 return '<h2>Anmeldung</h2><p>'+(privatePreview?'Du kannst die Vorschau mit einem gemeinsamen Passwort oder einem eingeladenen Google-Konto öffnen. Ein Gast-Cookie erkennt diesen Browser 30 Tage lang wieder. So kannst du deine Entwürfe auch nach Ablauf der Sitzung erneut öffnen. Wenn du „Vorschau verlassen“ wählst, löschen wir dieses Cookie und du verlierst den Zugriff auf die Entwürfe. Bei der Anmeldung über Google verwenden wir deinen Namen und deine E-Mail-Adresse.':config.emailAuth?'Bei der Anmeldung mit Google erhalten wir deinen Namen und deine E-Mail-Adresse. Bei der Anmeldung per E-Mail sendet dein Browser die E-Mail-Adresse und das Passwort direkt an Firebase Authentication von Google. Firebase verwaltet das Konto, bestätigt deine Adresse und setzt auf Wunsch das Passwort zurück. Unser Server erhält einen Anmeldenachweis und verwendet die bestätigte Adresse und die Kontokennung. Die Bestellungen bleiben bei den beiden Anmeldemethoden auch bei gleicher Adresse getrennt. Nutze für frühere Karten bitte dieselbe Methode wie damals.':'Google bestätigt deine Identität und übermittelt uns deinen Namen und deine E-Mail-Adresse. Über deine Kontokennung finden wir deine Bestellungen.')+
  ' Um den Zugang zu verwalten und die KI-Nutzung zu begrenzen, verwenden wir notwendige Cookies und eine Sitzung auf dem Server, die bis zu sieben Tage dauert. Mit der Abmeldung endet die aktuelle Sitzung.</p>'+
  '<h2>Wenn etwas nicht klappt</h2><p>Wir protokollieren bei Cloudflare technische Informationen wie den betroffenen Schritt, die Antwortzeit, den Status und einen Supportcode. Dein Passwort, das Interview, deine Fotos und der Karteninhalt sind in unseren Fehlerberichten nicht enthalten.</p>'+
  '<h2>Freiwilliges Feedback</h2><p>Wenn du uns Feedback sendest, speichern wir deine Bewertung, auf Wunsch einen Grund und einen Kommentar, die Sprache der Seite, den Zeitpunkt, die Designversion, die Art der Interaktion und ob du die Karte überarbeitet hast separat bei Cloudflare. Eine zufällige Kennung verhindert doppelte Einträge. Dein Konto, deine Karte und das Interview werden nicht verknüpft. Bitte lass persönliche Details weg.</p>'+
  '<h2>Vorlagen</h2><p>Bei klassischen Karten übernehmen wir nur Farben, Schrift, Bewegung und Layout in die gemeinsame Vorlagensammlung. Individuelles HTML bleibt davon ausgeschlossen. Fotos, Texte, Zeichnungen, Namen und Kontodaten sind darin nicht enthalten.</p>'+
  '<h2>Deine Fotos und dein Interview</h2><p>Dieser Browser speichert deinen Entwurf mit Fotos und Gesprächsnotizen. Melde dich auf gemeinsam genutzten Geräten ab. Um einen Entwurf zu löschen, beginne eine neue Karte und lösche den Entwurf unter „Gespeicherte Karten auf diesem Gerät“. Wenn du die Websitedaten löschst, werden auch die Entwürfe gelöscht.</p>'+
  '<p>Für die Gestaltung deiner Karte erhält OpenAI das Interview, deine Gestaltungswünsche und die Bildabmessungen. Bei Änderungen senden wir auch deinen Wunsch, das aktuelle Design und den Kartentext. Beim Sprachinterview und beim Diktieren von Änderungen übertragen wir den Ton an OpenAI. Dear Memori bewahrt keine Sprachaufnahmen auf.</p><p>Für den automatischen Bildausschnitt senden wir OpenAI kleine Vorschaubilder mit höchstens 320 Pixeln an der längsten Seite. Dein Browser schneidet die Fotos zu. Inhalte aus den separaten Feldern für versteckte Bilder, Nachrichten und Geschenke werden dabei nicht übertragen. Vermeide sensible Angaben.</p><p>Wenn die Verbindung abbricht oder du die Seite neu lädst, kann dieser Browser deine Vorschau erneut abrufen. Cloudflare hält die fertige Vorschau bis zu 30 Minuten im Arbeitsspeicher und entfernt sie, sobald dein Browser das Speichern bestätigt.</p>'+
  (privatePreview?'<h2>Per Link teilen</h2><p>Erst wenn du einen Link erstellst, verschlüsselt dein Browser eine Kopie der fertigen Karte mit den verwendeten Fotos und allen versteckten Bildern, Nachrichten oder Geschenken. Cloudflare speichert die verschlüsselte Kopie, die Link-ID, die Absender-ID und das Ablaufdatum. Der Schlüssel ist Teil des Links. Alle mit dem vollständigen Link können die Karte 30 Tage lang ohne Anmeldung öffnen und kopieren. Deaktiviere den Link in der Vorschau, bevor du Browserdaten löschst oder deine Gastsitzung beendest. Deaktivierte und abgelaufene Kopien werden zur Löschung vorgemerkt. Bereits gespeicherte Kopien bleiben erhalten.</p><h2>Deine Daten</h2><p>Für Auskunft, Berichtigung oder Löschung kannst du uns kontaktieren.</p>':
  '<h2>Vorschauen in deinem Konto</h2><p>Ist das private Speichern in „Meine Karten“ aktiviert, erhält Cloudflare beim Erstellen der Karte die verkleinerten Fotos und versteckten Überraschungen. Sobald die Karte fertig ist, speichern wir diese Version sieben Tage in deinem Konto. Eine gespeicherte Änderung ersetzt die bisherige Vorschau. Die Kopie im Konto enthält weder das Gesprächsprotokoll noch die Originaldateien der Fotos. Nur du kannst sie öffnen. Du kannst sie unter „Meine Karten“ entfernen oder das Speichern vor dem Erstellen abwählen. Lokale Entwürfe und bereits zugestellte Karten bleiben beim Entfernen erhalten.</p>'+
  (config.prepay?creationStorage(config):
  '<h2>Speicherung der Karte</h2><p>Beim Bestellvorgang speichern wir deine fertige Karte mit den verwendeten Fotos und versteckten Überraschungen bei Cloudflare. Die Online-Kopie läuft 30 Tage nach Bereitstellung ab. Abgelaufene Kopien werden zur Löschung vorgemerkt.</p>'+
  '<p>'+(config.offerEnabled===false?'Nach der ersten Lieferung':'Bei kostenlosen Karten kommt Stripe nicht zum Einsatz. Sobald wir deine erste Karte bereitstellen, ob gratis oder bezahlt,')+' speichern wir deine pseudonyme Kontokennung, einen Hashwert deiner bestätigten E-Mail-Adresse und die Angabe, ob es eine Testbestellung war. Dieser Vermerk bleibt auch nach Ablauf oder Löschung der Karte bestehen, damit wir wiederkehrende Käufer erkennen.</p>'+
  '<h2>Kostenpflichtige Bestellungen</h2><p>Stripe erhält deine E-Mail-Adresse und Zahlungsangaben. Wir speichern keine Kreditkartennummern. Unbezahlte Bestellungen schließen wir nach 48 Stunden. Ist der Zahlungsstatus unklar, können wir die Karte ab Beginn des Kaufvorgangs bis zu fünf Tage aufbewahren und die Zahlung erneut bei Stripe prüfen. Bis zur Bestätigung bleibt die Karte gesperrt. Technische Nutzungszähler und Referenzen zu Erstattungen bewahren wir etwa 30 Tage auf.</p>')+
  '<h2>Deine Karte teilen</h2><p>Alle mit einem gültigen Link können die Karte ohne Anmeldung ansehen. Lösche die Karte unter „Meine Karten“, um den Link zu deaktivieren. Bereits gespeicherte Kopien bleiben erhalten. Kontaktiere uns für Auskunft, Berichtigung oder Löschung oder um eine geteilte Karte zu melden.</p>')
}
