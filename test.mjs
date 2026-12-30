import assert from 'node:assert/strict'
import {W,H,idx,wrap,track,at,detect,select} from './focus.mjs'
import net from './weights.mjs'
assert.equal(wrap(182),-178)
assert.equal(idx(-1,0),W-1)
assert.equal(idx(W,0),0)
const path=track([179,-179,-174].map((yaw,t)=>({t,targets:[{yaw,pitch:2,score:1}]})),{yaw:0,pitch:0})
assert(Math.abs(at(path,.5).yaw)>176)
assert.equal(at(path,-1).yaw,path[0].yaw)
assert.equal(at(path,8).yaw,path[2].yaw)
assert.deepEqual(select(path,7,15),[[0,7]])
assert.deepEqual(select(path,78,0),[[0,78]])
const cuts=select(path,24,15)
assert.equal(cuts.length,3)
assert.equal(cuts.reduce((s,[a,b])=>s+b-a,0),15)
assert(cuts.every(([a,b],i)=>a>=0&&b<=24&&(!i||a>=cuts[i-1][1])))
const rgb=new Uint8ClampedArray(W*H*4)
assert.deepEqual(detect(rgb,null,net),[])
for(let y=27;y<37;y++)for(let x=-5;x<5;x++)rgb.set([255,70,18,255],4*idx(x,y))
const target=detect(rgb,null,net)[0]
assert(target&&Math.abs(target.yaw)>170&&Math.abs(target.pitch)<8)
console.log('PASS · projection seam, tracking, highlights and synthetic focal point')
