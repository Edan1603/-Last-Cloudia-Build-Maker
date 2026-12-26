// node tools/test-pve.js ruta/al/lastcloudia-coleccion-2026-12-25.txt
// Lee el inventario local sin imprimir o guardar su contenido.
const L=require('../engine.js'), fs=require('node:fs');
const db=L.makeDB(Object.fromEntries(['skills','units','items','arks','meta','crests'].map(n=>[n,require('../data/'+n+'.json')])));
const own={arks:new Set(db.arks.map(a=>a[0])),items:new Set(db.items.map(a=>a[0])),crests:new Set(Object.keys(db.crests.stats))};
const build=o=>L.build(db,'Lenius Unbound','MAG',own,{el:'None',scenario:'BOSS_LONG_MANUAL',race:'God',sc:100,...o});
const names=r=>r.rows.concat(r.fss).map(x=>x.n);
const assert=require('node:assert/strict');
const roster=['Godentomber Shida','Lenius Unbound','Archprefect of God, Yuda','Arkh, King of Dragons','Emperor Lonardo','Benimaru','Hinata Sakaguchi',"Moment's Archbeing, Megius",'Telestío, God of Ruin','Lougseus, God of Ruin: Worldcleaver','Archbeing Labyreth','Leena the Warlock','Summoner Leena','Demon Lord Judecca-Samekh','Demon Lord Mem-Tolomea','Spirit Maiden Sera'];
for(const name of roster){
 const u=db.unitBy.get(name),mode=u.modes[0];
 const r=L.build(db,name,mode,own,{battery:true,race:'Dragon',sc:100});
 assert(r.analysis.profile,name);
 if(r.w2&&!u.dw)assert(names(r).includes('Dual Wield'));
 assert(!(r.armor&&r.w2));
 assert(r.total<=100);
 for(const i of [r.w1,r.w2,r.armor,...r.accs].filter(Boolean))assert(L.canEquip(u,i));
}
const coin=db.items.find(i=>i[1]==='Anthropos Coin'),bad=db.items.find(i=>i[1]==='Forbidden Coin');
for(const it of [coin,bad]){
 const tags=it[11];
 assert(tags.filter(t=>t[0]==='dmg'||t[0]==='cap').every(t=>!L.condFactor(t[1],{broken:false})&&L.condFactor(t[1],{broken:true})));
 assert(L.condFactor(tags.find(t=>t[0]==='brk')[1],{broken:false}));
}
for(const broken of [false,true]){
 const r=build({broken,lock:{acc:[coin[0]]}});
 assert(r.accs.includes(coin));
 const x=build({broken,lock:{acc:[bad[0]]}});
 assert.equal(x.accs.includes(bad),broken);
}
const ar=(name,k)=>db.arks.find(a=>a[0]===name)[4].find(t=>t[0]===k)[1];
for(const staff of [false,true])for(const robe of [false,true])for(const nonstack of [false,true]){
 const c={wtypes:staff?['staff']:[],atype:robe?'robe':null, nonstack};
 assert.equal(!!L.condFactor(ar('Ancient Fairyland Mamanap','int'),c),staff&&robe);
 assert.equal(!!L.condFactor(ar('Ancient Fairyland Mamanap','dmg'),c),nonstack);
}
assert(L.condFactor(ar('Groundwrither','brk'),{wtypes:['spear']}));
assert(!L.condFactor(ar('Groundwrither','brk'),{wtypes:['staff']}));
assert(!L.condFactor(ar('Compass','sct'),{wtypes:['sword']}));
assert(L.condFactor(ar('Compass','sct'),{wtypes:['sword','claw']}));
for(const n of ['Godentomber Shida','Telestío, God of Ruin','Leena the Warlock']){
 const u=db.unitBy.get(n);
 for(const inv of [own,{...own,arks:new Set()}]){
 const r=L.build(db,n,u.modes[0],inv,{battery:true,lock:{ban:['Dual Wield']}});
 assert(!r.w2);
 }
}
assert(!names(build({})).includes('Dual Wield'));
assert(!L.build(db,'Emperor Lonardo','PHYS',own,{sc:130}).rows.some(x=>x.n==='Dusk'));
for(const it of db.items)for(const t of it[11])assert(Number.isFinite(L.condFactor(t[1],{els:['None'],wtypes:['staff'],atype:'robe',shape:'one'})));
console.log('OK',roster.length,'variants, coins, paired equipment, crests and restricted inventory');
for(const crest of Object.keys(db.crests.stats)){
 const r=L.build(db,'Archprefect of God, Yuda','MAG',{...own,crests:new Set([crest])},{castBase:80,weak:false});
 assert.equal(r.crest.name,crest);
 assert(!r.crest.traits.some(n=>/Casting Speed|Weak Point/.test(n)));
 assert(r.crest.traits.every(n=>db.crests.common.includes(n)||db.crests.own[crest].includes(n)));
}
for(const a of db.arks)for(const t of a[4])assert(Number.isFinite(L.condFactor(t[1],{els:['Earth'],wtypes:['staff'],atype:'robe',shape:'one'})));
console.log('OK catalog and 10 individual crests');
