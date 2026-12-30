import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameWork,FrameQuality} from '../src/frame-work.ts'
test('budgeted tasks yield, alternate, and cancel without running abandoned work',()=>{
 const queue=new FrameWork(),log:string[]=[];let tick=0
 function* job(key:string){for(let i=0;i<5;i++){log.push(key+i);tick++;yield}}
 queue.schedule('a',job('a'));queue.schedule('b',job('b'))
 queue.run(3,()=>tick);assert.deepEqual(log,['a0','b0','a1'])
 assert(queue.has('a'));queue.cancel('a');queue.run(10,()=>tick);assert.deepEqual(log,['a0','b0','a1','b1','b2','b3','b4']);assert(!queue.has('a'));assert(!queue.has('b'))
})
for(const target of [30,60] as const)test('auto graphics uses sustained frame rates and recovery hysteresis at '+target+' fps',()=>{
 const q=new FrameQuality(target)
 const run=(seconds:number,fps:number)=>{for(let i=0;i<seconds*fps;i++)q.update(1000/fps)}
 run(4,target);q.update(110);run(2,target)
 assert.equal(q.preset,'Medium')
 run(4,target/2)
 assert.equal(q.preset,'Low')
 run(12,target);assert.equal(q.preset,'Low')
 run(30,target);assert.equal(q.preset,'High')
 run(3,target/2);assert.equal(q.preset,'Medium')
})
test('a late worker result cannot commit a cancelled geography job',async()=>{
 const queue=new FrameWork(),events:string[]=[]
 function* task(id:string){yield Promise.resolve();events.push(id)}
 queue.schedule('roads',task('old'));queue.run()
 queue.schedule('roads',task('new'));queue.run()
 await Promise.resolve()
 queue.run()
 assert.deepEqual(events,['new'])
})
