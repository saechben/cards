import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {designReport} from '../scripts/design-report.mjs'

const vote=(rating,reason,votes,extra={})=>({edition:'html-1',stage:'first',interaction:'fold',rating,reason,votes,...extra})
const rows=[vote('yes','personal',8),vote('almost','motion',2),vote('no','motion',2),
 vote('yes','words',2,{stage:'edited'}),vote('yes','unspecified',11,{edition:'scene-1'}),
 vote('no','words',1,{edition:'paper-1'})]

test('the design report counts votes by edition and stage and ranks only specified reasons',()=>{
 const output=designReport(rows)
 assert.match(output,/html-1\n  first   8\/12 yes \(66.7%\)   2 almost   2 no/)
 assert.match(output,/edited   2\/2 yes .*Limited data/)
 assert.match(output,/scene-1\n  first   11\/11 yes/)
 assert.match(output,/paper-1\n  first   0\/1 yes/)
 assert.match(output,/Top reasons for yes   personal \(8\)/)
 assert.match(output,/Top reasons for almost or no   motion \(4\)/)
 assert.match(output,/Next example to test\nhtml-1 · first · motion · fold/)
 assert.doesNotMatch(output,/unspecified|words \(/)
})

test('sparse or empty feedback avoids ranking and keeps the proposed example neutral',()=>{
 assert.match(designReport([]),/No card feedback/)
 const sparse=designReport([vote('no','photos',9),vote('yes','personal',15,{stage:'edited'}),vote('no','motion',2,{stage:'edited'})])
 assert.doesNotMatch(sparse,/photos \(|motion \(|Top reasons for almost or no/)
 assert.match(sparse,/too little specific feedback/)
})

test('stdin accepts Wrangler results without printing metadata or unexpected fields, even on failure',()=>{
 const run=data=>spawnSync(process.execPath,['scripts/design-report.mjs','--stdin'],{encoding:'utf8',input:JSON.stringify(data)})
 const good=run([{success:true,results:[{...rows[0],comment:'private'}],meta:{secret:'private'}}])
 assert.equal(good.status,0)
 assert.equal(good.stdout.trim(),designReport([rows[0]]))
 assert.doesNotMatch(good.stderr,/private/)
 for(const invalid of [[{success:false,results:rows}],[vote('yes','private',1)],[vote('no','words',1.5)]]){
  const failed=run(invalid)
  assert.equal(failed.status,1)
  assert.equal(failed.stdout,'')
  assert.doesNotMatch(failed.stderr,/private/)
 }
})

import {tally} from '../scripts/field-picks.mjs'
test('blind comparisons decode each shuffled order and preserve ties, negatives and skips',()=>{
 const form=(reversed,choices)=>({study:'html-1',rows:choices.map((choice,i)=>({
  story:i+1,choice,reason:'personal',order:reversed!==!!i?['free','studio']:['studio','free']}))})
 const votes=tally([form(false,['A','A']),form(true,['B','B']),form(false,['both','neither']),form(false,['skip','skip'])])
 assert.equal(votes[0].studio,2)
 assert.equal(votes[0].reasons.personal.studio,2)
 assert.equal(votes[1].free,2)
 assert.equal(votes[0].both,1)
 assert.equal(votes[1].neither,1)
 assert.equal(votes[0].skip,1)
 assert.equal(votes[1].reasons.personal.skip,0)
 assert.throws(()=>tally([form(true,['unknown','A'])]))
})
