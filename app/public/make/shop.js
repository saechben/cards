import {googleSignIn,isWalkthrough} from './account.js?v=21'
import {de} from './locale.js?v=1'
const t=(english,german)=>de?german:english

const escapeText=value=>String(value??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const amount=config=>'CHF '+(config.price/100).toFixed(2)
const help=config=>config.supportEmail?'<a href="mailto:'+escapeText(config.supportEmail)+'">'+escapeText(config.supportEmail)+'</a>':''
export function shopHome(config){
 const price=document.getElementById('shopPrice'),contact=document.getElementById('shopSupport')
 const privatePreview=isWalkthrough(config)
 if(privatePreview){
  const copy=t('Create a personal digital card with your photos and stories.','Gestalte mit deinen Fotos und Geschichten eine persönliche digitale Karte.')
  document.querySelector('.hero .intro>p').textContent=copy
  document.querySelector('.siteFooter [href="#terms"]').textContent=t('Preview terms','Nutzungsbedingungen')
  for(const meta of document.querySelectorAll('meta[name="description"],meta[property="og:description"]'))meta.content=copy
 }
 price.textContent=privatePreview?'':config.public&&config.service==='test'?t('Test checkout · no real payments','Testkauf · Keine echte Zahlung'):
  config.public&&config.service==='disabled'?t('New orders are paused.','Neue Bestellungen sind gerade nicht möglich.'):amount(config)+t(' per card · Preview before you pay',' pro Karte · Erst ansehen, dann bezahlen')
 price.hidden=!config.public||privatePreview
 contact.innerHTML=help(config)
}

export function gate(config){
 if(isWalkthrough(config))return t('<section class="shopGate"><h1>Private <em>preview.</em></h1><p>Sign in with the Google account on your invitation.</p>','<section class="shopGate"><h1>Private <em>Vorschau.</em></h1><p>Melde dich mit dem Google-Konto aus deiner Einladung an.</p>')+googleSignIn()+'</section>'
 if(config.service==='disabled')return t('<section class="shopGate"><h1>New cards are <em>paused.</em></h1><p>You can still open existing cards or browse examples.</p><a class="pill" href="#gallery">Explore cards</a></section>','<section class="shopGate"><h1>Wir machen kurz <em>Pause.</em></h1><p>Du kannst weiterhin deine Karten öffnen und dir Beispiele ansehen.</p><a class="pill" href="#gallery">Karten entdecken</a></section>')
 return t('<section class="shopGate"><h1>Make a card <em>together.</em></h1>','<section class="shopGate"><h1>Gestalten wir <em>deine Karte.</em></h1>')+
 t('<p>Sign in to add photos and tell your story by voice or text. Only you need an account. Whoever gets the link can open it with a tap.</p>','<p>Melde dich an, füge Fotos hinzu und erzähl deine Geschichte im Gespräch oder im Chat. Nur du brauchst ein Konto. Wer den Link bekommt, kann die Karte direkt öffnen.</p>')+
 googleSignIn()+
 '<p class="shopDetails">'+(config.service==='test'?t('Test checkout · No charge','Testkauf · Kostenlos'):amount(config)+t(' · Pay once after preview',' · Einmalige Zahlung nach der Vorschau'))+t('<br>Three edits, a 30-day link and a copy to keep.</p>','<br>Drei Änderungen, ein 30 Tage gültiger Link und eine Kopie zum Behalten.</p>')+
 '<div class="shopLinks"><a href="#privacy">'+t('Privacy','Datenschutz')+'</a><a href="#terms">'+t('Terms','Bedingungen')+'</a></div></section>'
}

export function agreement(config){
 if(isWalkthrough(config))return ''
 return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>'+t('I agree to the <a target="_blank" rel="noopener" href="#terms">terms</a> and want my card delivered immediately after payment.',
 'Ich stimme den <a target="_blank" rel="noopener" href="#terms">Verkaufsbedingungen</a> zu und möchte meine Karte sofort nach der Zahlung erhalten.')+'</span></label>'+
 '<small class="terms">'+t('Only your finished card and selected photos are uploaded at checkout. Anyone with the link can view it for 30 days. Download the HTML to keep it.',
 'Beim Kauf laden wir nur deine fertige Karte und die ausgewählten Fotos hoch. Alle mit dem Link können die Karte 30 Tage lang ansehen. Lade die HTML-Datei herunter, um die Karte zu behalten.')+' <a target="_blank" rel="noopener" href="#privacy">'+t('Privacy','Datenschutz')+'</a></small>'
}
export function policy(page,config){
 const privatePreview=isWalkthrough(config)
 const seller=privatePreview?help(config):config.seller?'<address>'+escapeText(config.seller)+'<br>'+escapeText(config.address)+'<br>'+help(config)+'</address>':
  t('<p>Live sales are closed.</p>','<p>Der Verkauf ist noch nicht freigeschaltet.</p>')+help(config)
 const privacy=page==='privacy'
 return '<article class="shopPolicy"><a href="#story">← '+t('Home','Startseite')+'</a><h1>'+(privacy?t('Your <em>privacy.</em>','Dein <em>Datenschutz.</em>'):privatePreview?t('Preview <em>terms.</em>','Bedingungen für die <em>Vorschau.</em>'):t('Terms of <em>sale.</em>','<em>Verkaufsbedingungen.</em>'))+'</h1>'+
 (de?germanPolicy:englishPolicy)(privacy,privatePreview,config)+(seller?'<h2>'+(privatePreview?t('Contact','Kontakt'):t('Seller and contact','Verkäufer und Kontakt'))+'</h2>'+seller:'')+'<div class="shopLinks"><a href="#'+(privacy?'terms':'privacy')+'">'+(privacy?(privatePreview?t('Preview terms','Nutzungsbedingungen'):t('Terms of sale','Verkaufsbedingungen')):t('Privacy','Datenschutz'))+'</a></div></article>'
}

function englishPolicy(privacy,privatePreview,config){
 const usage='<h2>What you can '+(privatePreview?'use':'share')+'</h2><p>Only use images and words you have permission to share. Don’t upload unlawful, abusive or intimate content, or use a card to impersonate or harass someone. Review AI-generated content for mistakes.</p>'
 const terms=privatePreview?'<h2>Private preview</h2><p>Use your invitation to create, preview and edit a card. Drafts are saved in this browser on this device. Share only with people you trust. Anyone with the full link can open the finished card for 30 days unless you disable it earlier.</p>'+usage:
 '<h2>One digital card</h2><p>The total is '+amount(config)+'. Preview the wording, images and surprises before paying. Up to three successful changes are included. There’s no subscription or physical delivery.</p>'+
 '<h2>Payment and delivery</h2><p>Stripe handles payment. Once payment is confirmed, you can copy your link or download the interactive HTML from My cards. Links work for 30 days after payment unless deleted or refunded. Anyone with the link can see and copy the card. Save a download before the link expires.</p>'+
 usage+
 '<h2>Problems with an order</h2><p>If a payment went through but you can’t open your card, check My cards and contact support with the order number. We’ll investigate delivery or refund requests. Your statutory rights remain unaffected.</p>'
 const data='<h2>Signing in</h2><p>'+(privatePreview?'The preview accepts a shared password or an invited Google account. A guest cookie identifies this browser for 30 days so you can reopen drafts after a session expires. Leaving the preview clears that cookie and disconnects those drafts. Google sign-in uses your name and email.':'Google verifies your identity. We use your account identifier to find your orders.')+' We use essential cookies and a server session lasting up to seven days to manage access and limit AI usage. Signing out ends the current session.</p>'+
 (privatePreview?'<h2>When something goes wrong</h2><p>We use Cloudflare to log technical events such as the step that failed, response time, status and a support code. Our diagnostic reports exclude your password, interview, photos and card contents.</p>':'')+
 '<h2>Optional feedback</h2><p>If you send feedback, we store your rating, optional comment, interface language and submission time separately in Cloudflare. A random receipt prevents duplicates. We don’t attach your account, card or interview. Please leave out personal details.</p>'+
 '<h2>Reusable designs</h2><p>We save the colour, type, motion and layout choices of each generated card so other people can start with the same design. These templates contain no photos, writing, drawings, names or account details.</p>'+
 '<h2>Your photos and interview</h2><p>This browser saves your draft, including photos and interview notes. Sign out on shared devices. To remove a draft, start a new card and delete it under Saved cards on this device. Clearing site data also clears drafts.</p>'+
 '<p>We send your conversation to OpenAI. Voice interviews stream audio to OpenAI. When we write or edit your card, we also send photo dimensions and small previews up to 320 pixels on the longest side for automatic framing. Your browser applies the crops. Hidden images, notes and gifts stay out of these requests. Avoid sharing sensitive details. We don’t save voice recordings.</p>'+
 (privatePreview?'<h2>Sharing by link</h2><p>Only when you create a link, your browser encrypts a copy of the finished card, including the photos it uses and any hidden images, notes or gifts. Cloudflare stores the encrypted copy and a record of the link ID, sender ID and expiry. The key is part of the link. Anyone with the full link can open and copy the card for 30 days without signing in. Disable the link in your preview before clearing your browser or leaving a guest session. Disabled and expired copies are queued for deletion. Copies people have already saved remain available.</p><h2>Your data</h2><p>Google, OpenAI and Cloudflare may process data outside Switzerland under their own privacy policies. Contact us for access, correction or deletion.</p>':
 '<h2>Checkout and storage</h2><p>At checkout we store the finished card and its photos with Cloudflare. Stripe receives your email and payment details. We don’t store payment card numbers. We close unpaid orders after 48 hours. If we can’t confirm the payment status, we may keep the card for up to five days from the start of checkout while we check again with Stripe. The card stays inaccessible until payment is confirmed. The hosted card expires 30 days after payment. Expired records are queued for removal. We retain limited technical counters and refund references for about 30 days.</p>'+
 '<h2>Sharing and control</h2><p>Anyone with a working link can view the card without signing in. Delete a hosted card from My cards to disable the link. Copies saved elsewhere remain available. Google, OpenAI, Cloudflare and Stripe may process data outside Switzerland under their own privacy policies. Contact us for access, correction, deletion or a report about a shared card.</p>')
 return privacy?data:terms
}

function germanPolicy(privacy,privatePreview,config){
 const usage='<h2>'+(privatePreview?'Was du verwenden darfst':'Was du teilen darfst')+'</h2><p>Verwende nur Bilder und Texte, die du teilen darfst. Lade keine rechtswidrigen, beleidigenden oder intimen Inhalte hoch. Nutze eine Karte weder zur Belästigung noch dazu, dich als jemand anderes auszugeben. Prüfe KI-generierte Inhalte auf Fehler.</p>'
 if(!privacy)return privatePreview?
  '<h2>Private Vorschau</h2><p>Mit deiner Einladung kannst du eine Karte gestalten, ansehen und bearbeiten. Deine Entwürfe bleiben in diesem Browser auf diesem Gerät gespeichert. Teile die Karte nur mit Menschen, denen du vertraust. Alle mit dem vollständigen Link können die fertige Karte 30 Tage lang öffnen, solange du den Link nicht vorher deaktivierst.</p>'+usage:
  '<h2>Eine digitale Karte</h2><p>Der Gesamtpreis beträgt '+amount(config)+'. Prüfe vor dem Kauf die Texte, Bilder und Überraschungen in der Vorschau. Bis zu drei erfolgreiche Änderungen sind im Preis enthalten. Es gibt kein Abo und keinen Postversand.</p>'+
  '<h2>Zahlung und Lieferung</h2><p>Stripe wickelt die Zahlung ab. Sobald die Zahlung bestätigt ist, kannst du unter „Meine Karten“ den Link kopieren oder die interaktive HTML-Datei herunterladen. Der Link gilt ab Zahlung 30 Tage, sofern die Karte nicht gelöscht oder der Kaufpreis erstattet wird. Alle mit dem Link können die Karte ansehen und kopieren. Lade sie vor Ablauf des Links herunter.</p>'+
  usage+
  '<h2>Probleme mit einer Bestellung</h2><p>Du hast bezahlt und kannst deine Karte nicht öffnen? Schau unter „Meine Karten“ nach und melde dich mit der Bestellnummer bei uns. Wir prüfen Anfragen zur Lieferung oder Rückerstattung. Deine gesetzlichen Rechte bleiben unberührt.</p>'
 return '<h2>Anmeldung</h2><p>'+(privatePreview?'Du kannst die Vorschau mit einem gemeinsamen Passwort oder einem eingeladenen Google-Konto öffnen. Ein Gast-Cookie erkennt diesen Browser 30 Tage lang wieder. So kannst du deine Entwürfe auch nach Ablauf der Sitzung erneut öffnen. Wenn du „Vorschau verlassen“ wählst, löschen wir dieses Cookie und du verlierst den Zugriff auf die Entwürfe. Bei der Anmeldung über Google verwenden wir deinen Namen und deine E-Mail-Adresse.':'Google bestätigt deine Identität. Über deine Kontokennung finden wir deine Bestellungen.')+
  ' Um den Zugang zu verwalten und die KI-Nutzung zu begrenzen, verwenden wir notwendige Cookies und eine Sitzung auf dem Server, die bis zu sieben Tage dauert. Mit der Abmeldung endet die aktuelle Sitzung.</p>'+
  (privatePreview?'<h2>Wenn etwas nicht klappt</h2><p>Wir protokollieren bei Cloudflare technische Informationen wie den betroffenen Schritt, die Antwortzeit, den Status und einen Supportcode. Dein Passwort, das Interview, deine Fotos und der Karteninhalt sind in unseren Fehlerberichten nicht enthalten.</p>':'')+
  '<h2>Freiwilliges Feedback</h2><p>Wenn du uns Feedback sendest, speichern wir deine Bewertung, deinen optionalen Kommentar, die Sprache der Seite und den Zeitpunkt separat bei Cloudflare. Eine zufällige Kennung verhindert doppelte Einträge. Dein Konto, deine Karte und das Interview werden nicht verknüpft. Bitte lass persönliche Details weg.</p>'+
  '<h2>Vorlagen</h2><p>Wir speichern für jede erstellte Karte nur die Auswahl von Farben, Schrift, Bewegung und Layout als Vorlage. Andere können sie verwenden. Fotos, Texte, Zeichnungen, Namen und Kontodaten sind darin nicht enthalten.</p>'+
  '<h2>Deine Fotos und dein Interview</h2><p>Dieser Browser speichert deinen Entwurf mit Fotos und Gesprächsnotizen. Melde dich auf gemeinsam genutzten Geräten ab. Um einen Entwurf zu löschen, beginne eine neue Karte und lösche den Entwurf unter „Gespeicherte Karten auf diesem Gerät“. Wenn du die Websitedaten löschst, werden auch die Entwürfe gelöscht.</p>'+
  '<p>Wir senden dein Gespräch an OpenAI. Beim Sprachinterview übertragen wir den Ton direkt an OpenAI. Wenn wir deine Karte erstellen oder bearbeiten, senden wir für den automatischen Bildausschnitt auch die Bildabmessungen und kleine Vorschaubilder mit höchstens 320 Pixeln an der längsten Seite an OpenAI. Dein Browser schneidet die Fotos zu. Versteckte Bilder, Nachrichten und Geschenke werden dabei nicht übertragen. Vermeide sensible Angaben. Wir speichern keine Sprachaufnahmen.</p>'+
  (privatePreview?'<h2>Per Link teilen</h2><p>Erst wenn du einen Link erstellst, verschlüsselt dein Browser eine Kopie der fertigen Karte mit den verwendeten Fotos und allen versteckten Bildern, Nachrichten oder Geschenken. Cloudflare speichert die verschlüsselte Kopie, die Link-ID, die Absender-ID und das Ablaufdatum. Der Schlüssel ist Teil des Links. Alle mit dem vollständigen Link können die Karte 30 Tage lang ohne Anmeldung öffnen und kopieren. Deaktiviere den Link in der Vorschau, bevor du Browserdaten löschst oder deine Gastsitzung beendest. Deaktivierte und abgelaufene Kopien werden zur Löschung vorgemerkt. Bereits gespeicherte Kopien bleiben erhalten.</p><h2>Deine Daten</h2><p>Google, OpenAI und Cloudflare können Daten außerhalb der Schweiz nach ihren eigenen Datenschutzbestimmungen verarbeiten. Für Auskunft, Berichtigung oder Löschung kannst du uns kontaktieren.</p>':
  '<h2>Kauf und Speicherung</h2><p>Beim Kauf speichern wir die fertige Karte und ihre Fotos bei Cloudflare. Stripe erhält deine E-Mail-Adresse und Zahlungsangaben. Wir speichern keine Kreditkartennummern. Unbezahlte Bestellungen schließen wir nach 48 Stunden. Ist der Zahlungsstatus unklar, können wir die Karte ab Beginn des Kaufvorgangs bis zu fünf Tage aufbewahren und die Zahlung erneut bei Stripe prüfen. Bis zur Bestätigung bleibt die Karte gesperrt. Die online gespeicherte Karte läuft 30 Tage nach der Zahlung ab. Abgelaufene Einträge werden zur Löschung vorgemerkt. Technische Nutzungszähler und Referenzen zu Erstattungen bewahren wir etwa 30 Tage auf.</p>'+
  '<h2>Deine Karte teilen</h2><p>Alle mit einem gültigen Link können die Karte ohne Anmeldung ansehen. Lösche die Karte unter „Meine Karten“, um den Link zu deaktivieren. Bereits gespeicherte Kopien bleiben erhalten. Google, OpenAI, Cloudflare und Stripe können Daten außerhalb der Schweiz nach ihren eigenen Datenschutzbestimmungen verarbeiten. Kontaktiere uns für Auskunft, Berichtigung oder Löschung oder um eine geteilte Karte zu melden.</p>')
}
