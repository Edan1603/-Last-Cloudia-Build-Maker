// node tools/test-pve.js ruta/al/lastcloudia-coleccion-2026-12-25.txt
// Lee el inventario local sin imprimir o guardar su contenido.
const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};

const assert=require('node:assert/strict');
const banned=['Fist High Boost','Backstab','Dog Eat Dog','Dog Eat Dog II','Holy Light on a Dark Night',"Runner's High"];
const r=L.build(db,'Dark Holy Knight Ruuto','PHYS',own,{el:'Light',race:'Dragon',scenario:'BOSS_LONG_MANUAL',encounter:'boss',lock:{skills:banned},sc:100});
assert(r.w1);
assert(![...r.rows,...r.fss].some(x=>banned.includes(x.n)));
for(const n of ['Archbeing Labyreth','Emperor Lelouch'])assert(L.availableModes(db.unitBy.get(n)).includes('SUPPORT'));
const t=L.buildTeam(db,[[{unit:'Eris Greyrat',mode:'PHYS'},{unit:'Lenius Unbound',mode:'MAG'}],[{unit:'Emperor Lelouch',mode:'SUPPORT'}],[{unit:'Archbeing Labyreth',mode:'SUPPORT'}]],own,{scenario:'BOSS_LONG_AUTO'});
assert.equal(new Set(t.squads.flatMap(s=>s.members.map(m=>m.ark[0]))).size,4);
assert(t.squads[0].notes.some(n=>n.includes('Eris → Lenius Unbound')));
console.log('OK teams v9');
