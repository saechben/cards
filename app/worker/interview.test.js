import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './engine.js'
import {conversationRules} from './interview.js'
import {prepareStudio,designStudio} from './studio.js'
import {connectVoice} from './realtime.js'

const env={OPENAI_API_KEY:'test-only'}
const leaves={theme:'pine',lettering:'hand',motion:'fade',design:{motif:'botanical',cover:'print',album:'stack',turn:'fade'}}
const confetti={theme:'rose',lettering:'sans',motion:'auto',design:{motif:'celebration',cover:'split',album:'story',turn:'fold'}}

test('interview follows design changes without treating a tap as a turn or including photo data',async t=>{
 const calls=[],charges=[]
 t.mock.method(engine,'complete',async(_env,instructions,input)=>{
  calls.push({instructions,input})
  return {raw:JSON.stringify({action:'reply',message:'Was würdest du daran ändern?'})}
 })
 const messages=['Für wen?','Für Jule. Sie rettet meine Zimmerpflanzen, wenn ich unterwegs bin.']
 const ask=async template=>{
  const input=prepareStudio({language:'de',interview:true,messages,ratios:[1.2],deferPhotos:true,
   previews:['private photo'],template})
  const result=await designStudio(env,input,async kind=>charges.push(kind))
  assert.equal(result.question,'Was würdest du daran ändern?')
  return calls.at(-1).input
 }
 assert.equal((await ask()).styleHint,undefined)
 const selected=await ask({...leaves,comment:'private comment',design:{...leaves.design,photo:'private photo'}})
 assert.deepEqual(selected.styleHint,leaves)
 assert.deepEqual(selected.conversation,[{question:messages[0],answer:messages[1]}])
 assert.equal(selected.photoCount,1)
 messages.push('Was würdest du daran ändern?','Doch lieber das dritte, aber ohne Rot.')
 const changed=await ask(confetti)
 assert.deepEqual(changed.styleHint,confetti)
 assert.equal(changed.conversation.at(-1).answer,messages.at(-1))
 assert.equal((await ask(null)).styleHint,undefined)
 assert.doesNotMatch(JSON.stringify(calls),/private comment|private photo/)
 assert.ok(calls.every(call=>call.instructions.includes(conversationRules)))
 assert.deepEqual(charges,Array(4).fill('conversation'))
})

test('voice gets the same personal and visual brief and distinguishes selection from finishing',async t=>{
 let session
 t.mock.method(globalThis,'fetch',async(_url,{body})=>{
  session=JSON.parse(body.get('session'))
  return new Response('v=0\r\nm=audio')
 })
 await connectVoice(env,'v=0\r\nm=audio','local','de')
 assert.ok(session.instructions.includes(conversationRules))
 assert.match(conversationRules,/styleHint/)
 assert.match(conversationRules,/Herbarium/)
 assert.match(conversationRules,/wait silently/i)
 assert.match(session.instructions,/styleHint.*silently/i)
 assert.deepEqual(session.tools.map(tool=>tool.name),['finish_interview','wait_for_user'])
})
