const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};
const assert=require('node:assert/strict');
const u=db.unitBy.get('Lenius Unbound'),run=(o={})=>L.build(db,u.n,'MAG',own,{el:'None',sc:100,...o});
const r=run(),names=r.accs.map(i=>i[1]);
console.log(names);
assert(names.includes('Ecclesia Shroud')&&names.includes('Forbidden Book, Nerrgimm'));
const val=(n,c)=>L.rateItems(db,u,db.items.filter(i=>i[1]===n),c)[0][0];
assert.equal(val('Forbidden Shroud',r.ctx),24);
assert.equal(val('Forbidden Shroud',{...r.ctx,els:['Fire']}),0);
for(const n of ['Pokkle Treasure Ship','Yule Present','Seal of Nethervows'])assert(val(n,r.ctx)<24,n);
const limited=L.build(db,u.n,'MAG',{...own,items:new Set(db.items.filter(i=>['Forbidden Shroud','Yule Present','Pokkle Treasure Ship','Forbidden Book, Nerrgimm'].includes(i[1])).map(i=>i[0]))},{el:'None'});
assert(limited.accs.some(i=>i[1]==='Forbidden Shroud'));
let count=0;for(const mode of ['MAG','PHYS','HYB','ULTI','BREAK','HEAL','SUPPORT','TANK']){
const unit=db.units.find(v=>v.modes.includes(mode)),result=L.build(db,unit.n,mode,own,{});const list=L.rateItems(db,unit,db.items.filter(i=>i[2]!=='crest'),result.ctx);
assert(list.every(([s])=>Number.isFinite(s)));count+=list.length;
}
console.log('Gear checks',count);