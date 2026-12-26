// node tools/test-pve.js ruta/al/lastcloudia-coleccion-2026-12-25.txt
// Lee el inventario local sin imprimir o guardar su contenido.
const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};
const build=o=>L.build(db,'Lenius Unbound','MAG',own,{el:'None',scenario:'BOSS_LONG_MANUAL',race:'God',sc:100,...o});
const names=r=>r.rows.concat(r.fss).map(x=>x.n);
const assert=require('node:assert/strict');
const star="Heaven's Bow Star-Lord", lock={ark:star};
const q=build({lock,critBase:15,procPct:25});
assert.equal(q.analysis.proc,'crit');
assert(q.analysis.extra>0);
assert.equal(build({lock,magicCrit:'no'}).analysis.proc,'');
assert.equal(build({lock:{ark:'Sandwyrm'},el:'Earth'}).analysis.proc,'earth');
assert.equal(build({lock:{ark:'Sandwyrm'}}).analysis.proc,'');
assert.equal(build({lock:{ark:'Vell=de=Org'},extendOK:true,buffTime:90}).analysis.duration,135);
assert(!names(build({antiReady:true})).some(n=>/Geyser/.test(n)));
assert(!names(build({castBase:80})).includes('High Level Magic Chant'));
assert(!names(build({race:undefined})).includes('Magic Snipe'));
assert(build({mpCost:80,regenPct:25}).analysis.casts>build({mpCost:80}).analysis.casts);
assert.equal(build({capState:'always'}).ctx.capped,1);
let count=0;
for(const u of db.units)for(const mode of u.modes){
 const r=L.build(db,u.n,mode,own,{sc:80,scenario:'BOSS_LONG_AUTO',capState:'often',race:'Dragon'});
 assert(r.total<=80&&r.total>=0&&Number.isFinite(r.power),u.n);
 assert.equal(new Set(names(r)).size,names(r).length,u.n);
 assert(r.fss.length<=3&&r.fss.every(x=>x.sc<=x.max));
 assert(r.analysis.speed<=80);
 count++;
}
console.log('OK',count,'unit-role combinations');
assert.equal(build({rawHit:70000,hitCap:50000}).analysis.effective,50000);
const sup=db.units.find(u=>u.modes.includes('SUPPORT'));
const members=[{unit:'Lenius Unbound',mode:'MAG'},{unit:sup.n,mode:'SUPPORT'}];
const team=L.buildTeam(db,[members],own,{scenario:'BOSS_LONG_AUTO'}).squads[0];
assert.deepEqual(team.members.map(r=>r.unit.n),members.map(m=>m.unit));
console.log('OK team, cap');
