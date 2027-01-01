import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './engine.js'
import {conversationRules} from './interview.js'
import {interviewBudget,interviewLimit} from '../public/make/interview-budget.js'
import {prepareStudio,designStudio} from './studio.js'
import {connectVoice} from './realtime.js'

const env={OPENAI_API_KEY:'test-only'}
const leaves={theme:'pine',lettering:'hand',motion:'fade',design:{motif:'botanical',cover:'print',album:'stack',turn:'fade'}}
const confetti={theme:'rose',lettering:'sans',motion:'auto',design:{motif:'celebration',cover:'split',album:'story',turn:'fold'}}

test('interview follows design changes without treating a tap as a turn or including photo data',async t=>{
 const calls=[],charges=[]
 t.mock.method(engine,'complete',async(_env,instructions,input)=>{
  calls.push({instructions,input})
  return {raw:JSON.stringify({action:'reply',message:'Was würdest du daran ändern?',showDesigns:true,
   alternative:'Welche Pflanze würde Jule sofort wiedererkennen?'})}
 })
 const messages=['Für wen?','Für Jule. Sie rettet meine Zimmerpflanzen, wenn ich unterwegs bin.']
 const ask=async template=>{
  const input=prepareStudio({language:'de',interview:true,messages,ratios:[1.2],deferPhotos:true,
   previews:['private photo'],template})
  const result=await designStudio(env,input,async kind=>charges.push(kind))
  assert.equal(result.question,messages.length===2?'Was würdest du daran ändern?':'Welche Pflanze würde Jule sofort wiedererkennen?')
  assert.equal(!!result.showDesigns,messages.length===2)
  return calls.at(-1).input
 }
 assert.equal((await ask()).styleHint,undefined)
 const selected=await ask({...leaves,comment:'private comment',design:{...leaves.design,photo:'private photo'}})
 assert.deepEqual(selected.styleHint,leaves)
 assert.match(selected.swatchDescription,/botanical/)
 assert.equal(selected.remainingQuestions,4)
 assert.deepEqual(selected.conversation,[{question:messages[0],answer:messages[1]}])
 assert.equal(selected.photoCount,1)
 messages.push('Was würdest du daran ändern?','Doch lieber das dritte, aber ohne Rot.')
 const changed=await ask(confetti)
 assert.deepEqual(changed.styleHint,confetti)
 assert.match(changed.swatchDescription,/party popper/)
 assert.equal(changed.remainingQuestions,3)
 assert.equal(changed.conversation.at(-1).answer,messages.at(-1))
 assert.equal((await ask(null)).styleHint,undefined)
 assert.doesNotMatch(JSON.stringify(calls),/private comment|private photo/)
 assert.ok(calls.every(call=>call.instructions.includes(conversationRules)))
 assert.deepEqual(charges,Array(4).fill('conversation'))
})

test('one question counts once across pauses, transcript fragments and casing changes',()=>{
 const turns=['For whom?','Mia.','A small detail?','Let me think.',' A SMALL detail… ','We sat on the stairs.','Unanswered?']
 const budget=interviewBudget(turns)
 assert.equal(interviewLimit,5)
 assert.equal(budget.asked,2)
 assert.equal(budget.remaining,3)
 assert.equal(budget.hasAsked('For whom?!'),true)
 assert.equal(budget.hasAsked('Unanswered?'),false)
 assert.equal(budget.hasAsked('We sat on the stairs.'),false)
})

// Replay provider decisions while exercising the real conversation, budget
// and handoff. No key, photo upload, model judgement or paid retry is needed.
function scenarios(t){
 const calls=[],charges=[]
 let decision
 t.mock.method(engine,'complete',async(_env,instructions,input,schema)=>{
  calls.push({instructions,input,schema})
  return {raw:JSON.stringify(decision)}
 })
 async function run(messages,reply,options){
  decision=reply
  const input=prepareStudio({interview:true,messages,ratios:[1.5,1.2],deferPhotos:true,...options})
  return designStudio(env,input,async kind=>charges.push(kind))
 }
 const step=(messages,action,message='',alternative='')=>run(messages,{action,message,alternative})
 const review=(messages,mode,reply,language='en')=>run(messages,reply,{review:mode,language,format:'html-v1'})
 return {calls,charges,step,review,run}
}

test('a spoken plan can be revised by text without discarding history or approving a generation',async t=>{
 const {run,calls,charges}=scenarios(t)
 const original={story:'Thank Nina for the trip.',design:'Start with a blue ferry ticket.'}
 const updated={...original,design:'Start with a red ferry ticket.'}
 const turns=['For whom?','Nina, after the trip.','What should change?','Make the ticket red.']
 const options={review:'auto',revisionPlan:{...original,private:'not part of the plan'}}
 assert.deepEqual(await run(turns,{action:'finish',...updated},options),{readyToWrite:true,plan:updated})
 assert.deepEqual(charges,['conversation'])
 const [{input}]=calls
 assert.deepEqual(input.revisionPlan,original)
 assert.equal(input.remainingQuestions,0)
 assert.equal(input.conversation.at(-1).answer,turns.at(-1))
 assert.equal(input.conversation[0].answer,turns[1])
 assert.equal(input.confirmedPlan,undefined)
 await assert.rejects(run(turns,{}, {...options,revisionPlan:{...original,story:'<b>bad</b>'}}),{status:422})
 await assert.rejects(run(turns,{}, {revisionPlan:original,finish:true}),{status:422})
 assert.equal(calls.length,1)
})

test('automatic finish returns the proposed story and design in one conversation call',async t=>{
 const {review,calls,charges}=scenarios(t)
 const turns=['For whom?','For Nina. Our first trip together. Use photo 2 on the front.']
 const plan={story:'I’ll tell Nina about our first trip.',design:'Photo 2 opens like a folded map.'}
 const result=await review(turns,'auto',{action:'finish',message:'',alternative:'',showDesigns:false,...plan})
 assert.deepEqual(result,{readyToWrite:true,plan})
 assert.deepEqual(charges,['conversation'])
 assert.equal(calls.length,1)
 const [{instructions,input,schema}]=calls
 assert.match(instructions,/Start in English/)
 assert.deepEqual(input.conversation,[{question:turns[0],answer:turns[1]}])
 assert.equal(input.photoCount,2)
 assert.equal(input.previews,undefined)
 for(const field of ['action','story','design'])assert.ok(schema.required.includes(field))
})

test('ending a German interview after a pause requests only a plan',async t=>{
 const {review,calls,charges}=scenarios(t)
 const turns=['Für wen?','Für Jule. Sie rettet meine Zimmerpflanzen.','Welche Farben?','…']
 const plan={story:'Wir danken Jule für die geretteten Pflanzen.',design:'Grüne Blätter rahmen die Fotos ein.'}
 assert.deepEqual(await review(turns,'auto',{},'de'),{waiting:true})
 assert.deepEqual(calls,[])
 assert.deepEqual(charges,[])
 assert.deepEqual(await review(turns,'now',plan,'de'),{readyToWrite:true,plan})
 assert.equal(calls.length,1)
 assert.deepEqual(charges,['conversation'])
 const [{instructions,input,schema}]=calls
 assert.match(instructions,/informal German/)
 assert.deepEqual(input.conversation.flatMap(({question,answer})=>[question,answer]),turns)
 assert.deepEqual(schema.properties,{story:{type:'string'},design:{type:'string'}})
 assert.deepEqual(schema.required,['story','design'])
 assert.equal(schema.additionalProperties,false)
})

for(const mode of ['auto','now'])test('invalid plans never start the writer with review='+mode,async t=>{
 const {review,calls,charges}=scenarios(t)
 const turns=['For whom?','For Nina.']
 const invalid=[{},{story:42,design:'Blue ink.'},{story:'   ',design:'Blue ink.'},{story:'For Nina.',design:''},
  {story:'For Nina.',design:'<i>Blue ink</i>'},{story:'x'.repeat(361),design:'Blue ink.'}]
 for(const plan of invalid){
  const reply=mode==='auto'?{action:'finish',message:'',alternative:'',showDesigns:false,...plan}:plan
  await assert.rejects(review(turns,mode,reply),{status:502})
 }
 assert.equal(calls.length,invalid.length)
 assert.deepEqual(charges,invalid.map(()=>'conversation'))
})

test('a rich opening can finish immediately without spending the question allowance',async t=>{
 const {step,calls,charges}=scenarios(t)
 const turns=['Who’s it for?','For Nina. Our first trip together. Use photo 2 on the front and leave out the airport row. Quiet and dry, please.']
 assert.deepEqual(await step(turns,'finish'),{readyToWrite:true})
 assert.deepEqual(charges,['conversation'])
 assert.equal(calls[0].input.remainingQuestions,4)
 assert.equal(calls[0].input.conversation[0].answer,turns[1])
})

test('a repeated opening cannot trigger generation, and a fresh alternative needs no retry',async t=>{
 const {step,calls,charges}=scenarios(t)
 const turns=['For whom?','Mia.']
 assert.deepEqual(await step(turns,'reply',' For whom! '),{waiting:true})
 const useful='What made you want to send Mia a card today?'
 assert.deepEqual(await step(turns,'reply','FOR WHOM?',useful),{question:useful})
 assert.deepEqual(charges,['conversation','conversation'])
 assert.equal(calls.length,2)
 assert.ok(calls[1].schema.required.includes('alternative'))
})

test('the fifth answer can pause and be corrected without a sixth question or a lost correction',async t=>{
 const {step,calls,charges}=scenarios(t)
 const turns=['For whom?','Felix.','Why today?','He helped me move.',
  'Which bit stuck with you?','The sofa got stuck on the landing.',
  'How do you two talk?','Deadpan. No jokes about the old flat.']
 const final='Which photo should open the card?'
 assert.deepEqual(await step(turns,'reply',final),{question:final})
 assert.deepEqual(await step([...turns,final,'…'],'finish'),{waiting:true})
 assert.equal(calls.length,1)
 turns.push(final,'Photo 1. Wait, let me think.')
 assert.deepEqual(await step(turns,'wait'),{waiting:true})
 turns.push(final,'Actually photo 2. I want soft pencil lines and no caption.')
 assert.deepEqual(await step(turns,'reply','Any other details?','How do you usually sign off?'),{readyToWrite:true})
 assert.deepEqual(calls.map(c=>c.input.remainingQuestions),[1,0,0])
 assert.deepEqual(calls.at(-1).input.conversation.flatMap(({question,answer})=>[question,answer]),turns)
 assert.deepEqual(charges,['conversation','conversation','conversation'])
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
