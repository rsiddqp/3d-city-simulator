import test from 'node:test'
import assert from 'node:assert/strict'
import {START,move,distance} from '../src/geo.ts'
import {canDriveAt,stepDrive,laneIndex,BOOST_SPEED,MAX_FORWARD,type VehicleState} from '../src/driving.ts'
import {stepSkate,type SkateState} from '../src/skating.ts'
import {stickInput} from '../src/touch.ts'
import type {StreetSegment} from '../src/traffic.ts'

const road:StreetSegment={kind:'road',a:move(START,180,100),b:move(START,0,100),length:200,width:8,heading:0,key:'test'}
const open=()=>true
const go={throttle:1,steering:0,brake:false}
const car:VehicleState={position:START,speed:14,steering:0,heading:0}

test('analogue stick has a radial dead zone, normalized diagonals and signed reverse',()=>{
 assert.deepEqual(stickInput(.04,-.05),{forward:0,right:0})
 const {forward,right}=stickInput(1,-1)
 assert(Math.abs(Math.hypot(forward,right)-1)<1e-6)
 assert.equal(forward,right)
 assert.equal(stickInput(0,2).forward,-1)
 assert(stickInput(0,-.5).forward<.5)
})
test('drift requires a moving turn and rewards a clean release once',()=>{
 let c=car
 for(let i=0;i<30;i++)c=stepDrive(c,{...go,drift:true},.02,open)
 assert.equal(c.charge,0)
 for(let i=0;i<28;i++)c=stepDrive(c,{...go,steering:.7,drift:true},.02,open)
 assert(c.slip!>10&&c.charge!>=.44)
 assert.equal(stepDrive(c,{...go,brake:true},.02,open).boost,0)
 c=stepDrive(c,go,.02,open)
 assert(c.boost!>0&&c.charge===0)
 for(let i=0;i<29;i++)c=stepDrive(c,go,.02,open)
 assert(c.speed>MAX_FORWARD&&c.speed<=BOOST_SPEED)
 for(let i=0;i<170;i++)c=stepDrive(c,go,.02,open)
 assert.equal(c.boost,0);assert.equal(c.speed,MAX_FORWARD)
})
test('scraping a wall keeps the car and board moving on the safe side',()=>{
 const wall=move(START,90,.02)
 let c={...car,heading:16},board:SkateState={position:START,heading:16,speed:10}
 for(let i=0;i<30;i++){
  const result=stepDrive(c,go,.02,p=>p.lng<=wall.lng)
  assert(!result.hit&&result.position.lng<=wall.lng)
  c=result
  board=stepSkate(board,16,false,false,.02,p=>p.lng>wall.lng)
  assert(board.position.lng<=wall.lng)
 }
 assert(distance(c.position,START)>6&&c.speed>10)
 assert(distance(board.position,START)>4&&board.speed>5)
})
test('kerbs permit small overhangs but never bypass solid corners',()=>{
 const p=move(START,90,4.2),index=laneIndex([road])
 assert(canDriveAt(p,0,index.nearby(p),()=>false))
 assert(!canDriveAt(p,0,index.nearby(p),q=>q.lng>p.lng))
 assert(!canDriveAt(move(START,90,6),0,[road],()=>false))
})
test('late jump press is buffered until landing and a midair press cannot double jump',()=>{
 let board:SkateState={position:START,heading:0,speed:10,height:.24,vy:-3}
 board=stepSkate(board,0,false,false,.02,()=>false,true)
 assert(board.vy!<0)
 for(let i=0;i<5;i++)board=stepSkate(board,0,false,false,.02,()=>false)
 assert(board.vy!>0&&board.height!>0)
})
