// node tools/test-pve.js ruta/al/lastcloudia-coleccion-2026-12-25.txt
// Lee el inventario local sin imprimir o guardar su contenido.
const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const keys=require('../data/keys.json');
if(!process.argv[2])throw Error('Pasá como argumento el TXT LC2 del 25/12/2026');
const src=fs.readFileSync(process.argv[2],'utf8').trim();
if(!/^LC2\.[rz]/.test(src))throw Error('Se esperaba LC2');
const raw=Buffer.from(src.slice(5),'base64url');
const b=src[4]==='z'?require('node:zlib').inflateRawSync(raw):raw;
let off=8;
const v={};
for(const [j,k] of ['u','a','i','c'].entries()){
 const n=b.readUInt16BE(2*j);
 v[k]=keys[k].slice(0,n).filter((_,i)=>b[off+(i>>3)]&1<<(i%8));
 off+=Math.ceil(n/8);
}
if([v.u.length,v.a.length,v.i.length,v.c.length].join()!=='136,172,329,9'||b[off+v.u.indexOf('Lenius Unbound')]!==13)throw Error('Se necesita la colección de referencia del 25/12 y su catálogo');
const own={items:new Set(v.i),arks:new Set(v.a),crests:new Set(v.c)};
const build=(scenario,o={})=>L.build(db,'Lenius Unbound','MAG',own,{el:'None',scenario,...o});
const report=n=>console.log(n+' builds y comprobaciones de condiciones correctas');
const scenes=['BOSS_SHORT','BOSS_LONG_MANUAL','BOSS_LONG_AUTO','MULTI_WAVE','TOWER','FARMING','BREAK_SPECIALIST','TIME_ATTACK','SOLO_CHALLENGE'];
let count=0;
function assert(ok,label){if(!ok) throw Error(label);}
const names=r=>r.rows.concat(r.fss).map(x=>x.n);
const includes=(r,n)=>names(r).includes(n);
const check=(r,sc,inv)=>{
  count++;
  assert(r.total===r.rows.reduce((s,x)=>s+x.sc,0)&&r.total<=sc,'SC');
  assert(new Set(names(r)).size===names(r).length,'duplicate');
  assert(r.fss.length<=3&&r.fss.every(x=>x.sc<=x.max),'FSS');
  assert(!r.w2||!r.armor,'dual');
  assert(!r.ark||inv.arks.has(r.ark[0]),'ark');
  assert(r.crest.none||inv.crests.has(r.crest.name),'crest');
  for(const x of r.rows.concat(r.fss)) assert(!r.unit.bd.includes(x.n)&&x.arks.some(a=>inv.arks.has(a)),'skill '+x.n);
  for(const x of [r.w1,r.w2,r.armor,...r.accs].filter(Boolean))assert(inv.items.has(x[0])&&L.canEquip(r.unit,x),'gear');
};
const cases=[['Lenius Unbound','MAG'],['Rudeus Greyrat','MAG'],['Demon Lord Judecca-Samekh','ULTI'],['Demon Lord Judecca-Samekh','PHYS']];
for(const m of ['TANK','HEAL','SUPPORT','BREAK','HYB']){let u=db.units.find(u=>L.availableModes(u).includes(m));if(u)cases.push([u.n,m]);}
for(const [n,m] of cases)for(const scenario of scenes)for(const sc of [100,120,130])for(const focus of ['dmg','tank']){
 const r=L.build(db,n,m,own,{scenario,sc,focus,el:n==='Lenius Unbound'?'None':undefined});
 check(r,sc,own);
 if(m==='MAG'&&focus==='dmg')for(const bad of ['No-attribute High Drive','Pose of Glory','Fast Speed','Skald'])assert(!includes(r,bad),bad);
}
const coin=db.items.find(x=>x[1]==='Forbidden Coin')[0];
const lock={ark:'Ancient Fairyland Mamanap',w1:'108049',armor:'203035',acc:[coin]};
const a=build('BOSS_SHORT',{lock}), b=build('BOSS_SHORT',{lock,broken:true});
assert(!a.accs.some(x=>x[0]===coin)&&b.accs.some(x=>x[0]===coin),'coin');
assert(!build('BREAK_SPECIALIST',{broken:true,lock}).accs.some(x=>x[0]===coin),'break');
assert(!a.crest.traits.some(x=>x.includes('Weak Point')),'weak');
assert(!includes(a,'Fast Recast')&&!includes(a,'Goddess Kiss'),'short');
assert(includes(build('BOSS_LONG_MANUAL'),'Goddess Kiss'),'manual');
assert(!includes(build('BOSS_LONG_AUTO'),'Goddess Kiss'),'auto');
assert(!includes(build('BOSS_LONG_MANUAL',{external:true}),'Goddess Kiss'),'external');
assert(includes(build('MULTI_WAVE'),"Archangel's Blessing"),'waves');
assert(!includes(build('BOSS_SHORT',{noAura:true}),'Magic Aura'),'aura');
const double=build('BOSS_SHORT',{lock:{ark:lock.ark,w1:lock.w1,w2:'108047'}});
assert(double.w2&&!double.armor,'double');
const score=r=>L.rateArks(db,[r.ark],r.ctx)[0][0];
assert(score(a)>score(double),'Mamanap equipment');
assert(score(a)>score(build('BOSS_SHORT',{lock,nonstack:false})),'nonstack');
const empty={items:new Set(),arks:new Set(),crests:new Set()};
const h=L.augment(db,'Lenius Unbound','MAG',empty,{el:'None'});
check(L.build(db,'Lenius Unbound','MAG',h.own,h.opts),130,h.own);
report(count);