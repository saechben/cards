import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeTemplate} from './templates.js'

const picker=()=>import('../public/make/templates.js?test='+crypto.randomUUID())
const choices=html=>[...html.matchAll(/data-act="template:([^"]+)"/g)].map(m=>m[1]).filter(key=>key!=='auto')

test('starting designs work offline, default to the interview and preview three pages',async t=>{
 const {templatePicker,templateAt,loadTemplates}=await picker()
 const request=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
 const html=templatePicker()
 assert.match(html,/<details id="templates">/)
 assert.match(html,/data-act="template:auto" aria-pressed="true"/)
 assert.equal(templateAt('auto'),undefined)
 assert.equal(request.mock.callCount(),0)
 const keys=choices(html)
 assert.equal(new Set(keys).size,3)
 for(const key of keys){
  const entry=templateAt(key)
  assert.ok(entry)
  assert.deepEqual(normalizeTemplate(entry),entry)
  assert.ok(templatePicker(entry).includes('data-act="template:'+key+'" aria-pressed="true"'))
 }
 assert.equal(html.match(/type="radio" name="samplePage"/g).length,3)
 await loadTemplates()
 assert.equal(templatePicker(),html)
})

test('personal details, untrusted markup and duplicates never enter template choices',async t=>{
 const {templatePicker,templateAt,loadTemplates}=await picker()
 const first=choices(templatePicker())[0]
 const saved={theme:'sun',lettering:'hand',motion:'auto',design:{motif:'route',cover:'split',album:'stack',turn:'flip'}}
 const dirty={...saved,photos:['private'],title:'secret',design:{...saved.design,html:'<script>private</script>'}}
 const templates=[dirty,saved,templateAt(first),null,{...saved,theme:'<img>'},{...saved,design:{...saved.design,motif:'__proto__'}}]
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({templates}))
 await Promise.all([loadTemplates(),loadTemplates()])
 assert.equal(request.mock.callCount(),1)
 const [endpoint,options]=request.mock.calls[0].arguments
 assert.equal(endpoint,'/api/templates')
 assert.equal(options.body,undefined)
 const html=templatePicker()
 assert.doesNotMatch(html,/private|secret|<script|<img|__proto__/)
 assert.equal(templatePicker(dirty),templatePicker(saved))
 const keys=choices(html)
 assert.equal(keys.length,4)
 assert.equal(keys[0],first)
 assert.deepEqual(templateAt(keys[3]),saved)
 assert.equal(templateAt('constructor'),undefined)
 templateAt(keys[3]).design.motif='changed'
 assert.deepEqual(templateAt(keys[3]),saved)
})
