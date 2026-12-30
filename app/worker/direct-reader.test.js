import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {validateDirect,directText} from '../public/make/direct.js'
import {directDocument} from '../public/make/direct-reader.js'
import {standalone} from '../public/make/card.js'
import {designTraits,feedbackPanel,sendFeedback} from '../public/make/feedback.js'

const photos=['data:image/jpeg;base64,/9j/AAAA','data:image/jpeg;base64,/9j/BBBB']
const direct={html:'<input type="checkbox" id="flip"><main><label for="flip">Open</label><img alt="Sun" src="photo:2"><svg viewBox="0 0 30 30"><path d="M0 6L20 21" fill="url(#ink)"/></svg><p>Our <i>last</i> stop.</p><img src=\'photo:1\' alt="Hill"></main>',
 css:'body:has(#flip:checked) main{transform:rotateY(180deg)}'}
const card={language:'en',name:'Jo',title:'Together',photos,direct,pages:[{title:'Together'},{text:'Our last stop.'}]}

test('the card gets the approved pixels in the right places, scripts and fetches are disabled',()=>{
 const html=directDocument(card,[])
 assert.match(html,/default-src 'none'; script-src 'none'; connect-src 'none'/)
 assert.ok(html.indexOf(photos[1])<html.indexOf(photos[0]))
 assert.doesNotMatch(html,/photo:|<script/)
 assert.deepEqual(validateDirect({...direct,privateField:'notes'},2),direct)
 assert.match(directText(direct),/Our last stop/)
 assert.equal(validateDirect({html:'<button popovertarget="gift">Gift</button><div id="gift" popover>Moon</div>',css:'body{color:black}'},0).css,'body{color:black}')
})

test('incomplete controls, invalid images, active content and unsupported styles fail early',()=>{
 const bad=[
  {html:direct.html.replace('for="flip"','for="lost"')},{html:direct.html.replace('photo:1','photo:2')},
  {html:direct.html.replace('photo:1','photo:10')},{html:direct.html.replace('photo:2','other')},
  {html:direct.html.replace('checkbox','text')},{html:direct.html.repeat(3)},{html:direct.html.slice(0,-2)},
  {html:'<div>Nothing to open</div>'},{html:'<button popovertarget="gift">Read</button>'},
  ...['<script>no</script>','<a href="other">Leave</a>','<form></form>','<iframe></iframe>','<div onclick="no"></div>','<meta>'].map(s=>({html:s+direct.html})),
  ...['@import "other";','div{background:url(other)}','</style>','@font-face{}'].map(s=>({css:s+direct.css}))]
 for(const change of bad)assert.throws(()=>validateDirect({...direct,...change},change.html?.includes('photo:')||!change.html?2:0),{status:422})
 assert.throws(()=>directDocument({...card,photos:['invalid',photos[1]]},[]))
})

test('the offline export creates the sandbox before writing the fragment and keeps sender extras in the parent',()=>{
 const record={...card,title:'</script> A title',stampPhoto:photos[0],pages:[card.pages[0],{...card.pages[1],egg:'Secret bit',surprise:'A picnic'}]}
 const exportHtml=standalone(record,[],'','')
 assert.equal(exportHtml.match(/<\/script>/g).length,1)
 const createElement=tag=>({tag,children:[],dataset:{},setAttribute(k,v){this[k]=v},append(...nodes){this.children.push(...nodes)},
  replaceChildren(...nodes){this.children=nodes},showModal(){this.open=true},
  set srcdoc(value){assert.equal(this.sandbox,'');this.document=value}})
 const main=createElement('main')
 runInNewContext(exportHtml.split('<script>')[1].split('</script>')[0],{document:{querySelector:()=>main,createElement}})
 const [root]=main.children,[frame,extras]=root.children
 assert.equal(frame.tag,'iframe')
 assert.equal(frame.sandbox,'')
 assert.equal(frame.referrerpolicy,'no-referrer')
 assert.doesNotMatch(frame.document,/Secret bit|A picnic/)
 assert.equal(frame.document,directDocument(card,[]))
 assert.equal(extras.children.length,2)
 extras.children[0].onclick()
 assert.equal(root.children.at(-1).children[1].textContent,'Secret bit')
})

test('design feedback is deliberately submitted and contains only fixed categories and the sender’s feedback',async()=>{
 const data={...card,remaining:2,turns:['private context'],id:'private',stampPhoto:photos[0]}
 const traits=designTraits(data)
 assert.deepEqual(traits,{edition:'html-1',stage:'edited',interaction:'fold'})
 assert.doesNotMatch(feedbackPanel(false,data),/private|Together|Our last stop|data:image/)
 let payload
 const form={elements:{rating:{value:'no'},reason:{value:'photos'},comment:{value:''}},dataset:traits,querySelector(){return {}}}
 await sendFeedback(form,async(action,body)=>{assert.equal(action,'feedback');payload=body;return {ok:true}})
 assert.deepEqual(payload,{id:payload.id,edition:'html-1',stage:'edited',interaction:'fold',rating:'no',reason:'photos',language:'en',comment:''})
 assert.notEqual(payload.id,data.id)
})
