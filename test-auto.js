const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};
const assert=require('node:assert/strict');
const list=db.events.filter(e=>L.AUTO_KEYS.has(e.key));
assert.equal(list.length,238);assert.equal(new Set(list.map(x=>x.source)).size,160);
const sample=(n,m,o={})=>L.build(db,n,m,own,{sc:90,...o});
const alice=sample('Demonplate Alice','PHYS',{lock:{w1:'106092'}});
assert.equal(alice.w1[0],'106092');
assert.equal(alice.ctx.inferred.weights.Demonplate,1);
assert(alice.analysis.activeRules.some(([i,f])=>i==='16.0'&&f===1));
const off=sample('Demonplate Alice','PHYS',{lock:{w1:'106092'},eventRates:{'16.0':0}});
assert.equal(off.analysis.ruleSources['16.0'],'manual');
assert(off.analysis.activeRules.some(([i,f])=>i==='16.0'&&f===0));
const mage=o=>sample('Lenius Unbound','MAG',{el:'None',...o});
const sr=mage({scenario:'BOSS_SHORT'}),lr=mage({scenario:'BOSS_LONG_MANUAL'}),strict=mage({strictAuto:true});
assert(sr.ctx.inferred.weights.ramp<lr.ctx.inferred.weights.ramp);
assert.equal(strict.ctx.inferred.weights.ramp,0);
const x=sr.ctx;
for(const sc of ['BOSS_SHORT','BOSS_LONG_AUTO','BOSS_LONG_MANUAL','MULTI_WAVE','TOWER','FARMING','BREAK_SPECIALIST','TIME_ATTACK','SOLO_CHALLENGE']){
 const r=mage({scenario:sc});
 for(const e of list){
 const k=e.key,id=e.id,inf=r.ctx.inferred;
 assert(Object.hasOwn(inf.weights,k)&&inf.modes[k],k);
 const v=L.activation('q:'+k+'#'+id,r.ctx,[]);
 assert(Number.isFinite(v)&&v>=0&&v<=1,k);
 }
}
assert.equal(sample('Merlin','ULTI').ctx.inferred.weights.Infinity,1);
const u=db.unitBy.get('Lenius Unbound');
function check(o,skills=[]){return L.inferPvE(db,u,x,o,180,skills,[1200,100,400,300,850,180]).weights;}
assert.equal(check({},['Mysterial Power: Defense']).mysterial,1);
assert.equal(check({}).mysterial,0);
assert.equal(check({}).intHigher,1);assert.equal(check({}).mndHigher,0);
assert.equal(check({fishHeld:200}).fishStock,1/45);
assert.equal(check({fishHeld:9000}).fishStock,1);
assert.equal(check({}).fishStock,0);
assert.equal(check({}).leftMate,0);
const team=L.buildTeam(db,[[{unit:u.n,mode:'MAG'},{unit:'Demonplate Alice',mode:'PHYS'}]],own,{scenario:'BOSS_LONG_AUTO'});
assert(team.squads[0].members[0].ctx.inferred.weights.femaleAllies>0);
console.log('Auto OK: 238 effects x 9 scenarios = 2142 evaluations');