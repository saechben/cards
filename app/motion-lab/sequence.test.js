import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,scenes} from './sequence.js'

const rad=Math.PI/180
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} vs ${b}`)
for(const [id,scene] of scenes.entries()){
 const [,open,turn,photos,end]=scene.marks
 test(scene.name+' comes to rest without crossing the table',()=>{
  const pose=scene.pose(open)
  for(const key of ['x','y','z','rx','ry','rz'])near(pose[key],0)
  for(let t=0;t<=open;t+=.002){
   const {z,rx,ry}=scene.pose(t)
   const bottom=z-Math.abs(Math.sin(ry*rad))*.5-Math.abs(Math.sin(rx*rad)*Math.cos(ry*rad))/3
   assert.ok(bottom>-.000001)
  }
 })
 test(scene.name+' hands off the insert at the same position, angle and size',()=>{
  const cut=open+.68*(turn-open)
  const before=sample(id,cut-1e-9),after=sample(id,cut+1e-9)
  assert.ok(!before.cleared&&after.cleared)
  near(before.env.x,after.card.x)
  near(before.env.y-before.env.scale*.9825*2/3,after.card.y)
  near(before.env.scale*.94,after.card.scale)
  near(before.env.rz,after.card.rz)
 })
 test(scene.name+' plays and scrubs deterministically through every chapter',()=>{
  const last=sample(id,end)
  for(let t=0;t<end;t+=.005){
   const frame=sample(id,t)
   for(const plane of [frame.env,frame.card,...frame.prints])assert.ok(Object.values(plane).every(Number.isFinite))
   if(frame.cleared){
    const {rx,ry,scale,z}=frame.card
    const rim=scale*(Math.abs(Math.sin(rx*rad))/3+Math.abs(Math.sin(ry*rad)*Math.cos(rx*rad))*.5)
    assert.ok(z>=rim-.000001)
   }
  }
  assert.equal(sample(id,turn).flip,0)
  assert.equal(sample(id,photos).flip,1)
  assert.ok(last.showPhotos&&!last.envelopeVisible)
  assert.deepEqual(sample(id,end),last)
 })
}
