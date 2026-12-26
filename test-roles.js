const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};
const assert=require('node:assert/strict');
let count=0;
for(const m of ['PHYS','MAG','HYB','ULTI','BREAK','TANK','HEAL','SUPPORT']){
 const u=db.units.find(x=>x.modes.includes(m)),r=L.build(db,u.n,m,own,{sc:90});
 assert(L.rateArks(db,db.arks,r.ctx).every(([v])=>Number.isFinite(v)));
 for(const s of db.skills)assert(Number.isFinite(L.roleMerit(s,r.ctx,10)));
 for(const name of own.crests){
 const c=L.pickCrest(db,u,m,r.dmg,r.els,r.ctx,{crests:new Set([name])});
 assert(c.name===name&&Number.isFinite(c.sc)&&c.traits.length<=3);
 }
 count++;
}
const build=o=>L.build(db,'Lenius Unbound','MAG',own,{el:'None',...o});
const r=build({}),j=build({nonstack:false});
const score=(x,n)=>L.rateArks(db,db.arks.filter(a=>a[0]===n),x.ctx)[0][0];
assert(score(r,'Ancient Fairyland Mamanap')>score(j,'Ancient Fairyland Mamanap'));
assert(!r.crest.traits.some(n=>/Fire|Ice|Earth|Thunder|Weak Point/.test(n)));
assert.equal(L.roleMerit(db.skills.find(s=>s[0]==='Sword Boost'),r.ctx,12),0);
console.log(count,db.skills.length,db.arks.length,own.crests.size,r.ark[0],r.crest);
