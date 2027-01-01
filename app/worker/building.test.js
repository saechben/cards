import test from 'node:test'
import assert from 'node:assert/strict'

const minute=60000,started=1700000000000
function setup(t){
 t.mock.timers.enable({apis:['Date','setTimeout'],now:started})
 const registry=new Map()
 globalThis.customElements={get:name=>registry.get(name),define:(name,element)=>registry.set(name,element)}
 globalThis.HTMLElement=class {}
 t.after(()=>{delete globalThis.customElements;delete globalThis.HTMLElement})
 return registry
}

test('card wait estimates follow the original job across reloads and stop on exit',async t=>{
 const registry=setup(t)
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
  assert.doesNotMatch(legacy,/<script>|aria-valuenow/)
  assert.match(building(true,true,missing),/data-start="" data-edit>Small edits/)
 }
})

test('illustrative progress resumes at the same stage, stops on exit and never signals completion',async t=>{
 const registry=setup(t)
 const {building,waitEstimate}=await import('../public/make/building.js?progress')
 function mount(html){
  const [,start,edit]=html.match(/<dm-build-progress data-start="(\d*)"( data-edit)?>/)
  const meter=new (registry.get('dm-build-progress'))()
  const track={setAttribute(name,value){this[name]=String(value)}}
  const stage={set innerHTML(value){this.textContent=value.replace(/<\/?span>/g,'')}}
  const fill={style:{}}
  meter.dataset=edit?{start,edit:''}:{start}
  meter.querySelector=selector=>({'.buildingTrack':track,'.buildingFill':fill,'.buildingStage':stage})[selector]
  meter.connectedCallback()
  return {meter,stage,track,fill}
 }
 const html=building()
 assert.match(html,/role="progressbar" aria-label="Estimated progress".*aria-valuenow="3"/)
 assert.match(html,/Thinking about your story/)
 assert.doesNotMatch(waitEstimate(true,started),/progressbar/)
 const fresh=mount(html)
 t.mock.timers.tick(minute)
 assert.match(fresh.stage.textContent,/Sketching the design/)
 const firstWidth=parseFloat(fresh.fill.style.width)
 assert.ok(firstWidth>3&&firstWidth<90)
 fresh.meter.disconnectedCallback()
 t.mock.timers.tick(1.5*minute)
 assert.equal(parseFloat(fresh.fill.style.width),firstWidth)
 const resumed=building(true,false,started)
 assert.match(resumed,/Writing the opening lines/)
 const active=mount(resumed),revision=mount(building(true,true,started))
 assert.ok(parseFloat(active.fill.style.width)>firstWidth)
 assert.ok(resumed.includes('width:'+active.fill.style.width))
 assert.match(revision.stage.textContent,/Fine-tuning the details/)
 t.mock.timers.tick(2.5*minute)
 assert.equal(revision.track['aria-valuenow'],'90')
 assert.ok(Number(active.track['aria-valuenow'])<90)
 t.mock.timers.tick(minute)
 assert.equal(active.track['aria-valuenow'],'90')
 assert.match(active.stage.textContent,/Waiting for the preview/)
 t.mock.timers.tick(3*minute)
 for(const {track,fill} of [active,revision]){
  assert.equal(track['aria-valuenow'],'96')
  assert.equal(fill.style.width,'96%')
 }
 assert.match(building(true,false,started),/aria-valuenow="96"/)
})
