import {firstFree,googleSignIn,isWalkthrough} from './account.js?v=22'
import {de} from './locale.js?v=1'
const t=(english,german)=>de?german:english

const escapeText=value=>String(value??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const amount=config=>'CHF '+(config.price/100).toFixed(2)
const help=config=>config.supportEmail?'<a href="mailto:'+escapeText(config.supportEmail)+'">'+escapeText(config.supportEmail)+'</a>':''
function pricing(config){
 if(config.service==='disabled')return t('New orders are paused.','Neue Bestellungen sind gerade nicht möglich.')
 const test=config.service==='test'?t('Test checkout · No real payments','Testkauf · Keine echte Zahlung'):''
 if(!firstFree(config))return test||amount(config)+t(' per card · Preview before you pay',' pro Karte · Erst ansehen, dann bezahlen')
 const offer=config.account?t('Your first card is free','Deine erste Karte ist gratis'):t('First card free for new accounts','Erste Karte gratis für neue Konten')
 return offer+t(' · Then '+amount(config)+' per card',' · Danach '+amount(config)+' pro Karte')+(test?' · '+test:'')
}
export function shopHome(config){
 const price=document.getElementById('shopPrice'),contact=document.getElementById('shopSupport')
 const privatePreview=isWalkthrough(config)
 if(privatePreview){
  const copy=t('Create a personal digital card with your photos and stories.','Gestalte mit deinen Fotos und Geschichten eine persönliche digitale Karte.')
  document.querySelector('.hero .intro>p').textContent=copy
  document.querySelector('.siteFooter [href="#terms"]').textContent=t('Preview terms','Nutzungsbedingungen')
  for(const meta of document.querySelectorAll('meta[name="description"],meta[property="og:description"]'))meta.content=copy
 }
 price.textContent=privatePreview?'':pricing(config)
 price.hidden=!config.public||privatePreview
 contact.innerHTML=help(config)
}

export function gate(config){
 if(isWalkthrough(config))return t('<section class="shopGate"><h1>Private <em>preview.</em></h1><p>Sign in with the Google account on your invitation.</p>','<section class="shopGate"><h1>Private <em>Vorschau.</em></h1><p>Melde dich mit dem Google-Konto aus deiner Einladung an.</p>')+googleSignIn()+'</section>'
 if(config.service==='disabled')return t('<section class="shopGate"><h1>New cards are <em>paused.</em></h1><p>You can still open existing cards or browse examples.</p><a class="pill" href="#gallery">Explore cards</a></section>','<section class="shopGate"><h1>Wir machen kurz <em>Pause.</em></h1><p>Du kannst weiterhin deine Karten öffnen und dir Beispiele ansehen.</p><a class="pill" href="#gallery">Karten entdecken</a></section>')
 return t('<section class="shopGate"><h1>Make a card <em>together.</em></h1>','<section class="shopGate"><h1>Gestalten wir <em>deine Karte.</em></h1>')+
 t('<p>Sign in to add photos and tell your story by voice or text. Only you need an account. Whoever gets the link can open it with a tap.</p>','<p>Melde dich an, füge Fotos hinzu und erzähl deine Geschichte im Gespräch oder im Chat. Nur du brauchst ein Konto. Wer den Link bekommt, kann die Karte direkt öffnen.</p>')+
 googleSignIn()+
 '<p class="shopDetails">'+pricing(config)+t('<br>Three edits, a 30-day link and a download to keep.</p>','<br>Drei Änderungen, ein 30 Tage gültiger Link und ein Download zum Behalten.</p>')+
 '<div class="shopLinks"><a href="#privacy">'+t('Privacy','Datenschutz')+'</a><a href="#terms">'+t('Terms','Bedingungen')+'</a></div></section>'
}

export function agreement(config){
 if(isWalkthrough(config))return ''
 if(config.privateSandbox)return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>'+
  t('Upload this test card and its photos for 30 days. Only my signed-in test account can open the link. No real charge.',
    'Diese Testkarte mit Fotos für 30 Tage hochladen. Nur mein angemeldetes Testkonto kann den Link öffnen. Es wird nichts abgebucht.')+'</span></label>'
 const free=firstFree(config)
 return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>'+t('I agree to the <a target="_blank" rel="noopener" href="#terms">terms</a> and want '+
 (free?'my free card now.':'my card delivered immediately after payment.'),
 'Ich stimme den <a target="_blank" rel="noopener" href="#terms">Verkaufsbedingungen</a> zu und möchte '+
 (free?'meine kostenlose Karte jetzt erhalten.':'meine Karte sofort nach der Zahlung erhalten.'))+'</span></label>'+
 '<small class="terms">'+t('We upload your finished card and its photos. Anyone with the link can view it for 30 days. Download the HTML to keep it.',
 'Wir laden deine fertige Karte mit den verwendeten Fotos hoch. Alle mit dem Link können die Karte 30 Tage lang ansehen. Lade die HTML-Datei herunter, um die Karte zu behalten.')+' <a target="_blank" rel="noopener" href="#privacy">'+t('Privacy','Datenschutz')+'</a></small>'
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
 '<h2>One digital card</h2><p>If you see the offer after signing in, your first finished card is free. The offer applies once per account. You can preview a draft without using it. We count the card only when we save it online and issue your link. If saving fails, you can try again. Deleting the card or letting the link expire doesn’t renew the offer.</p>'+
 '<p>Each other card costs '+amount(config)+'. Every card includes a preview and up to three successful edits. There’s no subscription or physical delivery.</p>'+
 '<h2>Payment and delivery</h2><p>Your free card is ready immediately without payment details. Stripe handles paid orders. Once your free card is ready or payment is confirmed, you can copy your link or download the interactive HTML from My cards. The link works for 30 days from then unless you delete the card or receive a refund. Anyone with the link can see and copy the card. Download it before the link expires.</p>'+
 usage+
 '<h2>Problems with an order</h2><p>If a payment went through but you can’t open your card, check My cards and contact support with the order number. We’ll investigate delivery or refund requests. Your statutory rights remain unaffected.</p>'
 const data='<h2>Signing in</h2><p>'+(privatePreview?'The preview accepts a shared password or an invited Google account. A guest cookie identifies this browser for 30 days so you can reopen drafts after a session expires. Leaving the preview clears that cookie and disconnects those drafts. Google sign-in uses your name and email.':'Google verifies your identity. We use your account identifier to find your orders.')+' We use essential cookies and a server session lasting up to seven days to manage access and limit AI usage. Signing out ends the current session.</p>'+
 (privatePreview?'<h2>When something goes wrong</h2><p>We use Cloudflare to log technical events such as the step that failed, response time, status and a support code. Our diagnostic reports exclude your password, interview, photos and card contents.</p>':'')+
 '<h2>Optional feedback</h2><p>If you send feedback, we store your rating, optional reason and comment, interface language, submission time, design version, interaction type and whether you revised the card separately in Cloudflare. A random receipt prevents duplicates. We don’t attach your account, card or interview. Please leave out personal details.</p>'+
 '<h2>Reusable designs</h2><p>Classic cards contribute only colour, type, motion and layout choices to the shared template collection. Custom HTML stays out of that collection. These templates contain no photos, writing, drawings, names or account details.</p>'+
 '<h2>Your photos and interview</h2><p>This browser saves your draft, including photos and interview notes. Sign out on shared devices. To remove a draft, start a new card and delete it under Saved cards on this device. Clearing site data also clears drafts.</p>'+
 '<p>We send your conversation to OpenAI. Voice interviews stream audio to OpenAI. When we write or edit your card, we also send photo dimensions and small previews up to 320 pixels on the longest side for automatic framing. Your browser applies the crops. Hidden images, notes and gifts stay out of these requests. Avoid sharing sensitive details. We don’t save voice recordings.</p><p>If you reload during creation, this browser can reconnect to the same request. Cloudflare holds the result in memory until your browser confirms it was saved or for up to 10 minutes after completion.</p>'+
 (privatePreview?'<h2>Sharing by link</h2><p>Only when you create a link, your browser encrypts a copy of the finished card, including the photos it uses and any hidden images, notes or gifts. Cloudflare stores the encrypted copy and a record of the link ID, sender ID and expiry. The key is part of the link. Anyone with the full link can open and copy the card for 30 days without signing in. Disable the link in your preview before clearing your browser or leaving a guest session. Disabled and expired copies are queued for deletion. Copies people have already saved remain available.</p><h2>Your data</h2><p>Google, OpenAI and Cloudflare may process data outside Switzerland under their own privacy policies. Contact us for access, correction or deletion.</p>':
 '<h2>Card storage</h2><p>We store your finished card and its photos with Cloudflare. The hosted copy expires 30 days after we issue the free card or confirm payment. We queue expired copies for deletion.</p>'+
 '<p>Free cards don’t go through Stripe. After your first card is delivered, free or paid, we keep a record of your pseudonymous account ID and whether it was a test or live order. This record remains after the card expires or you delete it, so each account can use the offer only once.</p>'+
 '<h2>Paid orders</h2><p>Stripe receives your email and payment details. We don’t store payment card numbers. We close unpaid orders after 48 hours. If we can’t confirm the payment status, we may keep the card for up to five days from the start of checkout while we check again with Stripe. The card stays inaccessible until payment is confirmed. We retain limited technical counters and refund references for about 30 days.</p>'+
 '<h2>Sharing and control</h2><p>Anyone with a working link can view the card without signing in. Delete a hosted card from My cards to disable the link. Copies saved elsewhere remain available. Google, OpenAI, Cloudflare and Stripe may process data outside Switzerland under their own privacy policies. Contact us for access, correction, deletion or a report about a shared card.</p>')
 return privacy?data:terms
}

function germanPolicy(privacy,privatePreview,config){
 const usage='<h2>'+(privatePreview?'Was du verwenden darfst':'Was du teilen darfst')+'</h2><p>Verwende nur Bilder und Texte, die du teilen darfst. Lade keine rechtswidrigen, beleidigenden oder intimen Inhalte hoch. Nutze eine Karte weder zur Belästigung noch dazu, dich als jemand anderes auszugeben. Prüfe KI-generierte Inhalte auf Fehler.</p>'
 if(!privacy)return privatePreview?
  '<h2>Private Vorschau</h2><p>Mit deiner Einladung kannst du eine Karte gestalten, ansehen und bearbeiten. Deine Entwürfe bleiben in diesem Browser auf diesem Gerät gespeichert. Teile die Karte nur mit Menschen, denen du vertraust. Alle mit dem vollständigen Link können die fertige Karte 30 Tage lang öffnen, solange du den Link nicht vorher deaktivierst.</p>'+usage:
  '<h2>Eine digitale Karte</h2><p>Wenn du das Angebot nach der Anmeldung siehst, ist deine erste fertige Karte gratis. Die Vorschau zählt noch nicht. Du nutzt das Angebot erst, wenn wir die Karte online speichern und deinen Link erstellen. Schlägt das Speichern fehl, kannst du es erneut versuchen. Das Angebot gilt einmal pro Konto, auch wenn du die Karte löschst oder der Link abläuft.</p>'+
  '<p>Jede weitere Karte kostet '+amount(config)+'. Bei jeder Karte sind die Vorschau und bis zu drei erfolgreiche Änderungen enthalten. Es gibt kein Abo und keinen Postversand.</p>'+
  '<h2>Zahlung und Lieferung</h2><p>Für die kostenlose Karte brauchst du keine Zahlungsdaten. Bezahlte Bestellungen wickelt Stripe ab. Sobald deine kostenlose Karte bereitsteht oder die Zahlung bestätigt ist, kannst du unter „Meine Karten“ den Link kopieren oder die interaktive HTML-Datei herunterladen. Ab dann gilt der Link 30 Tage, sofern die Karte nicht gelöscht oder der Kaufpreis erstattet wird. Alle mit dem Link können die Karte ansehen und kopieren. Lade sie vor Ablauf des Links herunter.</p>'+
  usage+
  '<h2>Probleme mit einer Bestellung</h2><p>Du hast bezahlt und kannst deine Karte nicht öffnen? Schau unter „Meine Karten“ nach und melde dich mit der Bestellnummer bei uns. Wir prüfen Anfragen zur Lieferung oder Rückerstattung. Deine gesetzlichen Rechte bleiben unberührt.</p>'
 return '<h2>Anmeldung</h2><p>'+(privatePreview?'Du kannst die Vorschau mit einem gemeinsamen Passwort oder einem eingeladenen Google-Konto öffnen. Ein Gast-Cookie erkennt diesen Browser 30 Tage lang wieder. So kannst du deine Entwürfe auch nach Ablauf der Sitzung erneut öffnen. Wenn du „Vorschau verlassen“ wählst, löschen wir dieses Cookie und du verlierst den Zugriff auf die Entwürfe. Bei der Anmeldung über Google verwenden wir deinen Namen und deine E-Mail-Adresse.':'Google bestätigt deine Identität. Über deine Kontokennung finden wir deine Bestellungen.')+
  ' Um den Zugang zu verwalten und die KI-Nutzung zu begrenzen, verwenden wir notwendige Cookies und eine Sitzung auf dem Server, die bis zu sieben Tage dauert. Mit der Abmeldung endet die aktuelle Sitzung.</p>'+
  (privatePreview?'<h2>Wenn etwas nicht klappt</h2><p>Wir protokollieren bei Cloudflare technische Informationen wie den betroffenen Schritt, die Antwortzeit, den Status und einen Supportcode. Dein Passwort, das Interview, deine Fotos und der Karteninhalt sind in unseren Fehlerberichten nicht enthalten.</p>':'')+
  '<h2>Freiwilliges Feedback</h2><p>Wenn du uns Feedback sendest, speichern wir deine Bewertung, auf Wunsch einen Grund und einen Kommentar, die Sprache der Seite, den Zeitpunkt, die Designversion, die Art der Interaktion und ob du die Karte überarbeitet hast separat bei Cloudflare. Eine zufällige Kennung verhindert doppelte Einträge. Dein Konto, deine Karte und das Interview werden nicht verknüpft. Bitte lass persönliche Details weg.</p>'+
  '<h2>Vorlagen</h2><p>Bei klassischen Karten übernehmen wir nur Farben, Schrift, Bewegung und Layout in die gemeinsame Vorlagensammlung. Individuelles HTML bleibt davon ausgeschlossen. Fotos, Texte, Zeichnungen, Namen und Kontodaten sind darin nicht enthalten.</p>'+
  '<h2>Deine Fotos und dein Interview</h2><p>Dieser Browser speichert deinen Entwurf mit Fotos und Gesprächsnotizen. Melde dich auf gemeinsam genutzten Geräten ab. Um einen Entwurf zu löschen, beginne eine neue Karte und lösche den Entwurf unter „Gespeicherte Karten auf diesem Gerät“. Wenn du die Websitedaten löschst, werden auch die Entwürfe gelöscht.</p>'+
  '<p>Wir senden dein Gespräch an OpenAI. Beim Sprachinterview übertragen wir den Ton direkt an OpenAI. Wenn wir deine Karte erstellen oder bearbeiten, senden wir für den automatischen Bildausschnitt auch die Bildabmessungen und kleine Vorschaubilder mit höchstens 320 Pixeln an der längsten Seite an OpenAI. Dein Browser schneidet die Fotos zu. Versteckte Bilder, Nachrichten und Geschenke werden dabei nicht übertragen. Vermeide sensible Angaben. Wir speichern keine Sprachaufnahmen.</p><p>Wenn du die Seite während der Erstellung neu lädst, kann dieser Browser die Verbindung zur laufenden Anfrage wiederherstellen. Cloudflare hält das Ergebnis im Arbeitsspeicher, bis dein Browser das Speichern bestätigt oder seit der Fertigstellung zehn Minuten vergangen sind.</p>'+
  (privatePreview?'<h2>Per Link teilen</h2><p>Erst wenn du einen Link erstellst, verschlüsselt dein Browser eine Kopie der fertigen Karte mit den verwendeten Fotos und allen versteckten Bildern, Nachrichten oder Geschenken. Cloudflare speichert die verschlüsselte Kopie, die Link-ID, die Absender-ID und das Ablaufdatum. Der Schlüssel ist Teil des Links. Alle mit dem vollständigen Link können die Karte 30 Tage lang ohne Anmeldung öffnen und kopieren. Deaktiviere den Link in der Vorschau, bevor du Browserdaten löschst oder deine Gastsitzung beendest. Deaktivierte und abgelaufene Kopien werden zur Löschung vorgemerkt. Bereits gespeicherte Kopien bleiben erhalten.</p><h2>Deine Daten</h2><p>Google, OpenAI und Cloudflare können Daten außerhalb der Schweiz nach ihren eigenen Datenschutzbestimmungen verarbeiten. Für Auskunft, Berichtigung oder Löschung kannst du uns kontaktieren.</p>':
  '<h2>Speicherung der Karte</h2><p>Wir speichern deine fertige Karte und die verwendeten Fotos bei Cloudflare. Die Online-Kopie läuft 30 Tage nach Bereitstellung der kostenlosen Karte oder Bestätigung der Zahlung ab. Abgelaufene Kopien werden zur Löschung vorgemerkt.</p>'+
  '<p>Bei kostenlosen Karten kommt Stripe nicht zum Einsatz. Sobald wir deine erste Karte bereitstellen, ob gratis oder bezahlt, speichern wir deine pseudonyme Kontokennung und die Angabe, ob es eine Testbestellung war. Dieser Vermerk bleibt auch nach Ablauf oder Löschung der Karte bestehen, damit das Angebot nur einmal pro Konto genutzt werden kann.</p>'+
  '<h2>Kostenpflichtige Bestellungen</h2><p>Stripe erhält deine E-Mail-Adresse und Zahlungsangaben. Wir speichern keine Kreditkartennummern. Unbezahlte Bestellungen schließen wir nach 48 Stunden. Ist der Zahlungsstatus unklar, können wir die Karte ab Beginn des Kaufvorgangs bis zu fünf Tage aufbewahren und die Zahlung erneut bei Stripe prüfen. Bis zur Bestätigung bleibt die Karte gesperrt. Technische Nutzungszähler und Referenzen zu Erstattungen bewahren wir etwa 30 Tage auf.</p>'+
  '<h2>Deine Karte teilen</h2><p>Alle mit einem gültigen Link können die Karte ohne Anmeldung ansehen. Lösche die Karte unter „Meine Karten“, um den Link zu deaktivieren. Bereits gespeicherte Kopien bleiben erhalten. Google, OpenAI, Cloudflare und Stripe können Daten außerhalb der Schweiz nach ihren eigenen Datenschutzbestimmungen verarbeiten. Kontaktiere uns für Auskunft, Berichtigung oder Löschung oder um eine geteilte Karte zu melden.</p>')
}
