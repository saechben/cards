import test from 'node:test'
import assert from 'node:assert/strict'

test('card wait estimates follow the original job across reloads and stop on exit',async t=>{
 const minute=60000,started=1700000000000
 t.mock.timers.enable({apis:['Date','setTimeout'],now:started})
 const registry=new Map()
 globalThis.customElements={get:name=>registry.get(name),define:(name,element)=>registry.set(name,element)}
 globalThis.HTMLElement=class {}
 t.after(()=>{delete globalThis.customElements;delete globalThis.HTMLElement})
 const {building,waitEstimate}=await import('../public/make/building.js')
 function mount(html){
  const [,tag,start,edit,message]=html.match(/<(dm-build-estimate) data-start="(\d*)"( data-edit)?>([^<]+)</)
  const element=new (registry.get(tag))()
  element.dataset={start}
  if(edit)element.dataset.edit=''
  element.textContent=message
  element.connectedCallback()
  return element
 }

 const fresh=building()
 assert.match(fresh,/role="status"/)
 assert.match(fresh,/keep this tab open/)
 const initial=mount(fresh)
 assert.match(initial.textContent,/about 6 minutes in total/)
 t.mock.timers.tick(4*minute)
 initial.disconnectedCallback()
 const resumed=building(true,false,started)
 assert.match(resumed,/Your draft is saved/)
 const active=mount(resumed)
 const edit=building(true,true,started)
 assert.match(edit,/Updating <em>your card/)
 assert.match(edit,/Small edits can take seconds.*5 minutes for a redesign/)
 assert.ok(edit.includes(waitEstimate(true,started)))
 const revision=mount(edit)
 t.mock.timers.tick(minute-1)
 assert.match(revision.textContent,/5 minutes/)
 t.mock.timers.tick(1)
 assert.match(revision.textContent,/still working.*up to 8 minutes in total/)
 assert.match(building(true,true,started),/up to 8 minutes/)
 t.mock.timers.tick(minute-1)
 assert.match(active.textContent,/about 6 minutes in total/)
 t.mock.timers.tick(1)
 assert.match(active.textContent,/still working.*up to 8 minutes in total/)
 assert.match(initial.textContent,/about 6 minutes in total/)
 assert.match(revision.textContent,/up to 8 minutes/)
 t.mock.timers.tick(2*minute)
 assert.match(active.textContent,/longer than expected/)
 assert.match(revision.textContent,/longer than expected/)
 assert.match(building(true,true,started),/longer than expected/)
 assert.match(building(true,false,started),/longer than expected/)
 for(const missing of [undefined,Date.now()+1,'<script>']){
  const legacy=building(true,false,missing)
  assert.match(legacy,/data-start="">Allow about/)
  assert.doesNotMatch(legacy,/<script>/)
  assert.match(building(true,true,missing),/data-start="" data-edit>Small edits/)
 }
})
