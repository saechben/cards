import test from 'node:test'
import assert from 'node:assert/strict'
import {shopHome,policy} from '../public/make/shop.js'

const shop={public:true,prepay:true,price:199,account:{scope:'email:test'},offerEnabled:true,firstFree:false}

for(const service of ['live','test'])test(service+' explains one free generation, payment after review, and separate expiry dates',t=>{
 const config={...shop,service}
 const nodes={shopPrice:{},shopSupport:{}}
 globalThis.document={getElementById:name=>nodes[name]}
 t.after(()=>delete globalThis.document)
 shopHome(config)
 assert.doesNotMatch(nodes.shopPrice.innerHTML,/CHF|Review the plan before you pay/)
 assert.equal(nodes.shopPrice.hidden,service==='live')
 assert.equal(nodes.shopPrice.innerHTML.includes('No real payments'),service==='test')
 const terms=policy('terms',config)
 assert.match(terms,/once per account and verified email address.*successfully create.*even if you never share/)
 assert.match(terms,/CHF 1\.99.*three successful edits.*Review the story and design plan.*confirm payment on Stripe, before we create/)
 assert.match(terms,/same draft.*without another payment/)
 assert.match(terms,/30 days from creation.*seven days.*Once you create the link.*30 days/)
 const privacy=policy('privacy',config)
 assert.match(privacy,/seven days.*When you create a link.*30 days later.*draft ID/)
 assert.doesNotMatch(terms+privacy,/before ordering|preview a draft without using|checkout, we store the finished card|Delivery starts as soon as payment/)
 const noOffer={...config,offerEnabled:false}
 assert.doesNotMatch(policy('terms',noOffer)+policy('privacy',noOffer),/first card|\bfree\b/i)
})
