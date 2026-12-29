import {googleSignIn,isWalkthrough} from './account.js?v=21'

const escapeText=value=>String(value??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const amount=config=>'CHF '+(config.price/100).toFixed(2)
const help=config=>config.supportEmail?'<a href="mailto:'+escapeText(config.supportEmail)+'">'+escapeText(config.supportEmail)+'</a>':''
export function shopHome(config){
 const price=document.getElementById('shopPrice'),contact=document.getElementById('shopSupport')
 const privatePreview=isWalkthrough(config)
 if(privatePreview){
  const copy='Create a personal digital card with your photos and stories.'
  document.querySelector('.hero .intro>p').textContent=copy
  document.querySelector('.siteFooter [href="#terms"]').textContent='Preview terms'
  for(const meta of document.querySelectorAll('meta[name="description"],meta[property="og:description"]'))meta.content=copy
 }
 price.textContent=privatePreview?'Private preview · Drafts are saved in this browser.':config.public&&config.service==='test'?'Test checkout · no real payments':
  config.public&&config.service==='disabled'?'New orders are paused.':amount(config)+' per card · Preview before you pay'
 price.hidden=!config.public
 contact.innerHTML=help(config)
}

export function gate(config){
 if(isWalkthrough(config))return '<section class="shopGate"><h1>Private <em>preview.</em></h1><p>Sign in with the Google account on your invitation.</p>'+googleSignIn()+'</section>'
 if(config.service==='disabled')return '<section class="shopGate"><h1>New cards are <em>paused.</em></h1><p>You can still open existing cards or browse examples.</p><a class="pill" href="#gallery">Explore cards</a></section>'
 return '<section class="shopGate"><h1>Make a card <em>together.</em></h1>'+
 '<p>Sign in to add photos and tell your story by voice or text. Only you need an account. Whoever gets the link can open it with a tap.</p>'+
 googleSignIn()+
 '<p class="shopDetails">'+(config.service==='test'?'Test checkout · No charge':amount(config)+' · Pay once after preview')+'<br>Three edits, a 30-day link and a copy to keep.</p>'+
 '<div class="shopLinks"><a href="#privacy">Privacy</a><a href="#terms">Terms</a></div></section>'
}

export function agreement(config){
 if(isWalkthrough(config))return ''
 return '<label class="shopAgree"><input type="checkbox" id="acceptTerms"><span>I agree to the <a target="_blank" rel="noopener" href="#terms">terms</a> and want my card delivered immediately after payment.</span></label>'+
 '<small class="terms">Only your finished card and selected photos are uploaded at checkout. Anyone with the link can view it for 30 days. Download the HTML to keep it. <a target="_blank" rel="noopener" href="#privacy">Privacy</a></small>'
}
export function policy(page,config){
 const privatePreview=isWalkthrough(config)
 const seller=privatePreview?help(config):config.seller?'<address>'+escapeText(config.seller)+'<br>'+escapeText(config.address)+'<br>'+help(config)+'</address>':
  '<p>Live sales are closed.</p>'+help(config)
 const privacy=page==='privacy'
 const usage='<h2>What you can '+(privatePreview?'use':'share')+'</h2><p>Only use images and words you have permission to share. Don’t upload unlawful, abusive or intimate content, or use a card to impersonate or harass someone. Review AI-generated content for mistakes.</p>'
 const terms=privatePreview?'<h2>Private preview</h2><p>Use your invitation to create, preview and edit a card. Drafts are saved in this browser on this device.</p>'+usage:
 '<h2>One digital card</h2><p>The total is '+amount(config)+'. Preview the wording, images and surprises before paying. Up to three successful changes are included. There’s no subscription or physical delivery.</p>'+
 '<h2>Payment and delivery</h2><p>Stripe handles payment. Once payment is confirmed, you can copy your link or download the interactive HTML from My cards. Links work for 30 days after payment unless deleted or refunded. Anyone with the link can see and copy the card. Save a download before the link expires.</p>'+
 usage+
 '<h2>Problems with an order</h2><p>If a payment went through but you can’t open your card, check My cards and contact support with the order number. We’ll investigate delivery or refund requests. Your statutory rights remain unaffected.</p>'
 const data='<h2>Signing in</h2><p>'+(privatePreview?'The preview accepts a shared password or an invited Google account. A guest cookie identifies this browser for 30 days so you can reopen drafts after a session expires. Leaving the preview clears that cookie and disconnects those drafts. Google sign-in uses your name and email.':'Google verifies your identity. We use your account identifier to find your orders.')+' We use essential cookies and a server session lasting up to seven days to manage access and limit AI usage. Signing out ends the current session.</p>'+
 (privatePreview?'<h2>When something goes wrong</h2><p>We use Cloudflare to log technical events such as the step that failed, response time, status and a support code. Our diagnostic reports exclude your password, interview, photos and card contents.</p>':'')+
 '<h2>Your photos and interview</h2><p>This browser saves your draft, including photos and interview notes. Sign out on shared devices. To remove a draft, start a new card and delete it under Saved cards on this device. Clearing site data also clears drafts.</p>'+
 '<p>For AI writing and editing, we send OpenAI the conversation and photo dimensions. Voice interviews stream audio to OpenAI. If you opt in, OpenAI also receives small photo previews to help with framing. Hidden note and gift fields stay out of these requests. Avoid sharing sensitive details. We don’t save voice recordings.</p>'+
 (privatePreview?'<h2>Your data</h2><p>Google, OpenAI and Cloudflare may process data outside Switzerland under their own privacy policies. Contact us for access, correction or deletion.</p>':
 '<h2>Checkout and storage</h2><p>At checkout we store the finished card and its photos with Cloudflare. Stripe receives your email and payment details. We don’t store payment card numbers. We close unpaid orders after 48 hours. If we can’t confirm the payment status, we may keep the card for up to five days from the start of checkout while we check again with Stripe. The card stays inaccessible until payment is confirmed. The hosted card expires 30 days after payment. Expired records are queued for removal. We retain limited technical counters and refund references for about 30 days.</p>'+
 '<h2>Sharing and control</h2><p>Anyone with a working link can view the card without signing in. Delete a hosted card from My cards to disable the link. Copies saved elsewhere remain available. Google, OpenAI, Cloudflare and Stripe may process data outside Switzerland under their own privacy policies. Contact us for access, correction, deletion or a report about a shared card.</p>')
 return '<article class="shopPolicy"><a href="#story">← Home</a><h1>'+(privacy?'Your <em>privacy.</em>':privatePreview?'Preview <em>terms.</em>':'Terms of <em>sale.</em>')+'</h1>'+
 (privacy?data:terms)+(seller?'<h2>'+(privatePreview?'Contact':'Seller and contact')+'</h2>'+seller:'')+'<div class="shopLinks"><a href="#'+(privacy?'terms':'privacy')+'">'+(privacy?(privatePreview?'Preview terms':'Terms of sale'):'Privacy')+'</a></div></article>'
}
