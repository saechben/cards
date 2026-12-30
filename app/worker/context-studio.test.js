import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareStudio,designStudio} from './studio.js'
import {templateFor} from './templates.js'

const style={theme:'pine',lettering:'hand',motion:'auto',design:{motif:'none',cover:'print',album:'story',turn:'slide'}}
const response={...style,name:'Lee',sign:'Sam',question:'',language:'en',title:'One cold hand',coverPhoto:1,
 hello:'Lee,',letter:'I still think you put him up to it.',albums:[],finale:'',artwork:'',letterArt:'',framing:[]}
const carry={arrival:'drop',page:2,action:'carry',ink:'rose',durationMs:850,
 path:'M 10 76 Q 46 58 67 82 Q 96 66 148 79',mark:'M 9 27 L 6 9 Q 13 1 17 9 L 21 16 Q 30 9 25 21 L 21 27 Z'}
const none={arrival:'none',page:0,action:'none',ink:'ink',durationMs:1000,path:'',mark:''}
const turn={...none,arrival:'drift',action:'turn',page:2,durationMs:1500}
const messages=['What stands out?','On our walk the dog made off with my mitten.']

function writer(t){
 const calls=[],charges=[]
 let reply
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  calls.push(JSON.parse(body))
  return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(reply)}]}]})
 })
 async function send(choreography,changes={},input={}){
  reply={...response,...changes,choreography}
  const request=prepareStudio({messages,interview:true,finish:true,ratios:[1.5],...input})
  return designStudio({OPENAI_API_KEY:'mock'},request,async kind=>charges.push(kind))
 }
 return {calls,charges,send}
}

test('one writing request sees the interview and preview and returns private motion outside the swatch',async t=>{
 const {calls,charges,send}=writer(t)
 const photo='data:image/jpeg;base64,/9j/QQ=='
 const card=await send(carry,{},{previews:[photo],template:{...style,choreography:none}})
 assert.equal(calls.length,1)
 assert.equal(charges.length,1)
 const [context,image]=calls[0].input[0].content
 assert.equal(JSON.parse(context.text).interviewContext[0].answer,messages[1])
 assert.deepEqual(JSON.parse(context.text).styleHint,style)
 assert.equal(image.image_url,photo)
 const schema=calls[0].text.format.schema
 assert.ok(schema.required.includes('choreography'))
 assert.equal(schema.properties.choreography.additionalProperties,false)
 assert.deepEqual(schema.properties.choreography.properties.action.enum,['trace','carry','wash','turn','none'])
 assert.deepEqual(card.choreography,carry)
 assert.deepEqual(templateFor(card),style)
})

test('revision keeps validated movement and can retarget it or explicitly quiet the card',async t=>{
 const {calls,send}=writer(t)
 const original=await send(carry)
 const revise=(cue,current,request,changes)=>send(cue,changes,{current,messages:[request],context:messages})
 const edited=await revise(undefined,{...original,choreography:{...carry,private:'skip'}},'Shorter.',{letter:'Guilty.'})
 assert.deepEqual(JSON.parse(calls[1].input).current.choreography,carry)
 assert.deepEqual(edited.choreography,carry)
 const later={...carry,page:3}
 const longer=await revise(later,edited,'Save the reveal for the ending.',{finale:'The mitten came back. Eventually.'})
 assert.deepEqual(longer.choreography,later)
 const quiet=await revise(none,longer,'Skip the animation.')
 assert.deepEqual(quiet.choreography,none)
 assert.equal(calls.length,4)
})

test('a quiet paper turn survives a saved draft and a text revision until motion is switched off',async t=>{
 const {calls,charges,send}=writer(t)
 const original=await send(turn)
 assert.deepEqual(original.choreography,turn)
 const current=JSON.parse(JSON.stringify(original))
 const edited=await send(undefined,{letter:'Thank you for sitting with me.'},{current,messages:['Make the note shorter.'],context:messages})
 assert.deepEqual(JSON.parse(calls[1].input).current.choreography,turn)
 assert.deepEqual(edited.choreography,turn)
 const still=await send(none,{motion:'still'},{current:edited,messages:['No movement at all.'],context:messages})
 assert.equal(still.motion,'still')
 assert.equal(still.choreography,undefined)
 assert.equal(calls.length,3)
 assert.equal(charges.length,3)
})

test('invalid cues and motion overrides keep the letter without a paid retry',async t=>{
 const {calls,charges,send}=writer(t)
 const cases=[[{...carry,page:3},'auto'],[{...carry,mark:'outside the frame'},'auto'],[carry,'fade'],[carry,'still'],
  [{...turn,mark:carry.mark},'auto'],[turn,'fade'],[turn,'still']]
 for(const [cue,motion] of cases){
  const result=await send(cue,{motion})
  assert.equal(result.choreography,undefined)
  assert.equal(result.pages[1].text,response.letter)
  assert.equal(result.motion,motion)
  assert.equal(result.usage.attempts,1)
 }
 assert.equal(calls.length,cases.length)
 assert.equal(charges.length,cases.length)
})
