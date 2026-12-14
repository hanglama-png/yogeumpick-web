import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './src/worker.js'
const read=p=>fs.readFileSync('public/'+p,'utf8')
const cs=JSON.parse(read('data/carriers-meta.json'))
assert.equal(cs.length,48)
assert.equal(new Set(cs.filter(c=>c.logo).map(c=>c.logo)).size,43)
for(const c of cs)if(c.logo)assert(fs.statSync('public'+c.logo).size>100)
for(const n of ['sim','hero','qos'])assert(fs.statSync('public/assets/'+n+'.webp').size<250000)
const guide=read('guide/index.html').replace(/<[^>]*>|\s/g,'')
assert(guide.length>=5000)
const plans=JSON.parse(read('data/plans-live.json')).plans
for(const p of plans){
 assert(p.fee===null||p.fee>0)
 if(!p.fee)assert.equal(p.total,null)
 if(p.total)assert.equal(p.total,p.life||p.months>=12?p.fee*12:p.months*p.fee+(12-p.months)*p.after)
}
assert.equal((await worker.fetch(new Request('https://mvnopick.com/api/sync'),{})).status,401)
console.log('OK',plans.length,'plans,',guide.length,'guide characters')
