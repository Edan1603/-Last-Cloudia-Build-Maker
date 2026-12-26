const assert=require('node:assert/strict'),L=require('../engine.js'),db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
assert.equal(db.ruleCount,669);
const U=db.unitBy.get('Lenius Unbound');
const context=o=>({battle:L.battleState(o,U),wtypes:['staff'],weaponEls:['Earth'],atype:'robe',skillSet:[],mode:'MAG',els:['Earth'],race:U.race,shape:'one',boss:true,...o});
const scenarios=[context({}),context({boss:false,combo:49,hpNow:30,mpNow:0,alive:0,scenario:'SOLO_CHALLENGE',solo:true}),context({race:'God',broken:true,combo:100,hpNow:100,mpNow:100,kills:10,spacing:'far',elapsed:180,statuses:L.FLAG_KEYS.join(','),eventRates:Object.fromEntries(db.events.map(a=>[a.id,100]))})];
const tags=[...db.items.flatMap(i=>i[11]),...db.arks.flatMap(a=>a[4])];
const seen=new Set();
for(const [k,cs] of tags){
 assert(!cs.includes('x'));
 for(const q of cs.filter(v=>v.startsWith('q:'))){
 const id=q.split('#')[1];assert(!seen.has(id));seen.add(id);
 assert(!q.includes('undefined'));
 for(const c of scenarios){
 const v=L.condFactor(cs,c);assert(Number.isFinite(v)&&v>=0&&v<=2,q+' '+v);
 }
 }
}
assert.equal(seen.size,db.events.length);
const run=(i,o={},j=0)=>{const e=db.events.find(a=>a.id===i+'.'+j);return L.activation('q:'+e.key+'#'+e.id,context(o),[])};
assert.equal(run(9,{combo:49}),0);assert.equal(run(9,{combo:50}),1);
assert.equal(run(21,{boss:false}),0);assert.equal(run(21,{boss:true}),1);
assert.equal(run(47,{hpNow:30}),0);assert.equal(run(47,{hpNow:29}),1);
assert.equal(run(100,{kills:3}),.3);assert.equal(run(100,{kills:20}),1);
assert.equal(run(119,{badCount:3}),.5);assert.equal(run(583,{badCount:4}),.5);
assert.equal(run(10,{broken:false}),0);assert.equal(run(10,{broken:true}),1);
assert.equal(run(38,{race:'God'}),1);assert.equal(run(38,{race:'Knight'}),0);
assert.equal(run(152,{wtypes:['staff','staff']}),1);assert.equal(run(152,{wtypes:['staff','axe']}),0);
assert.equal(run(70),0);assert.equal(run(70,{eventRates:{'70.0':35}}),.35);
assert.equal(run(636,{eventRates:{'636.0':100}}),0);
assert.equal(run(442,{race:'God',eventRates:{'442.0':100}}),0);
assert.equal(run(526,{intNow:100,mndNow:100}),0);
assert.equal(run(526,{intNow:101,mndNow:100}),1);
assert.equal(run(526,{intNow:100,mndNow:100},2),1);
console.log('Verified',db.ruleCount,'entries,',seen.size,'tags,',seen.size*scenarios.length,'evaluations');