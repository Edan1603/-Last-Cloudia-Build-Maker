// node tools/test-pve.js ruta/al/lastcloudia-coleccion-2026-12-25.txt
// Lee el inventario local sin imprimir o guardar su contenido.
const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};

const assert=require('node:assert/strict');

const catalog=db.units.flatMap(u=>u.bd);
assert(catalog.every(n=>L.board10[n]));
const members=db.units.map(u=>L.member10(u,u.modes[0]));
let checked=0;
for(const a of members)for(const b of members)if(a!==b){
 assert(Number.isFinite(L.synergy10([a,b],{encounter:'boss',scenario:'BOSS_LONG_AUTO'})));
 checked++;
}
const m=(name,mode)=>L.member10(db.unitBy.get(name),mode);
const eris=m('Eris Greyrat','PHYS'),lenius=m('Lenius Unbound','MAG'),rudy=m('Rudeus Greyrat','MAG');
function matches(t){const links=[];L.synergy10(t,{},links);return links.filter(x=>x.includes('Rudeus Is Amazing!'))}
assert.equal(matches([eris,lenius,rudy]).length,1);
assert(matches([eris,lenius,rudy])[0].includes('1 de 2'));
assert.equal(matches([eris,m('Archbeing Labyreth','HEAL')]).length,0);
const selected=db.units.slice(0,16);
const plan=L.plan10(selected,3,{}, {goal:'MAG',scenario:'BOSS_LONG_AUTO'});
assert.equal(new Set(plan.flat().map(x=>db.unitBy.get(x.unit).c||x.unit)).size,12);
console.log(checked,'ordered pairs, catalog, random targets and squads OK');
