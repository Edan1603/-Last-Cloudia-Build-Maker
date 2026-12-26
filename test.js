/* Pruebas automáticas del armador (node tools/test.js).
   1) Reglas: arma TODAS las builds (cada personaje × rol × enfoque, y varios elementos) con una colección de ejemplo
      y revisa que se cumplan las reglas. Si alguna falla, termina con error.
   2) Referencia: compara contra las 38 builds hechas a mano y muestra cuántas habilidades coinciden. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const L = require(path.join(ROOT, 'engine.js'));
const d = {};
for (const n of ['skills', 'arks', 'items', 'units', 'crests', 'meta']) d[n] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json')));
const db = L.makeDB(d);
const col = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample_collection.json')));
const own = { arks: new Set(col.arks), items: new Set(col.items), crests: new Set(col.crests) };
const teach = new Set(db.arks.filter(a => own.arks.has(a[0])).flatMap(a => a[3]).map(i => db.skills[i][0]));
const fails = [];
let n = 0;
const fail = (ctx, msg) => { if (fails.length < 60) fails.push(ctx + ': ' + msg); };
const PHYS = ['PHYS', 'HYB', 'ULTI', 'BREAK', 'TANK'];
for (const u of db.units) for (const m of L.ALL_MODES) for (const focus of ['dmg', 'tank', 'farm']) for (const el of [undefined, u.els[0], 'None']) {
  let r; const ctx = `${u.n} ${m} ${focus} ${el || 'todos'}`;
  try { r = L.build(db, u.n, m, own, { sc: 100, focus, el }); } catch (e) { fail(ctx, 'error: ' + e.message); continue; }
  n++;
  if (r.total > 100) fail(ctx, 'pasa del SC elegido (' + r.total + ')');
  const names = r.rows.concat(r.fss).map(x => x.n);
  if (r.fss.length > 3 || r.fss.some(x => x.sc > x.max)) fail(ctx, 'FSS mal armado');
  if (new Set(names).size !== names.length) fail(ctx, 'habilidad repetida');
  for (const x of names) {
    if (!teach.has(x)) fail(ctx, x + ' no la enseña ninguna arca marcada');
    if (u.bd.includes(x)) fail(ctx, x + ' ya está en su tablero');
  }
  for (const it of [r.w1, r.w2, r.armor, ...r.accs].filter(Boolean)) {
    if (!own.items.has(it[0])) fail(ctx, it[1] + ' no está en la colección');
    if (it[7] && it[7] !== u.n) fail(ctx, it[1] + ' es exclusivo de ' + it[7]);
  }
  if (r.ark && !own.arks.has(r.ark[0])) fail(ctx, 'arca no marcada: ' + r.ark[0]);
  if (r.w2 && r.armor) fail(ctx, 'dos armas y armadura a la vez');
  // buffs pasivos repetidos (mismo grupo)
  const seen = new Map();
  for (const x of names) { const s = db.skills[db.skillIdx.get(x)]; if (s[2] !== 'P') continue; for (const g of s[3]) { if (seen.has(g)) fail(ctx, `${x} y ${seen.get(g)} dan el mismo buff (${g})`); seen.set(g, x); } }
  // elemento: solo bonos del elemento que usa
  const els = r.els;
  for (const x of names) { const s = db.skills[db.skillIdx.get(x)]; const e = s[5]; if (e && e !== 'Elem4' && m !== 'TANK' && !els.includes(e) && !/Shield|Wall|Resist|Armor|Holy Enhance/.test(x)) fail(ctx, x + ' es de otro elemento (' + e + ')'); }
  // recuperar MP: nunca en físicos
  if (PHYS.includes(m)) for (const x of names) if (['Goddess Kiss', "Archangel's Blessing", 'Pose of Honor'].includes(x)) fail(ctx, x + ' (MP) en un físico');
  // cortes: lo que queda entra en el SC elegido
  if (r.cut.left > r.limit) fail(ctx, 'el corte no alcanza (' + r.cut.left + ' > ' + r.limit + ')');
}
// referencia: builds hechas a mano
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref_builds.json')));
let sum = 0, cnt = 0;
const rows = [];
for (const b of ref) {
  if (!db.unitBy.get(b.unit) || !db.unitBy.get(b.unit).md[b.mode]) continue;
  const el = b.els && b.els.length === 1 ? b.els[0] : undefined;
  const r = L.build(db, b.unit, b.mode, own, { sc: 130, focus: 'tank', el });
  const mine = new Set(r.rows.map(x => x.n));
  const hit = b.skills.filter(x => mine.has(x)).length;
  const p = Math.round(hit / Math.max(1, b.skills.length) * 100);
  sum += p; cnt++; rows.push(`${String(p).padStart(3)}%  ${b.unit} · ${b.mode}`);
}
console.log(`Reglas: ${n} builds armadas, ${fails.length} fallas.`);
fails.forEach(f => console.log('  FALLA ' + f));
console.log(`Referencia: coincide en promedio el ${Math.round(sum / Math.max(1, cnt))}% de las habilidades con las ${cnt} builds hechas a mano.`);
if (process.argv.includes('-v')) rows.forEach(x => console.log('  ' + x));
process.exitCode = fails.length ? 1 : 0;

// "Solo daño" para magos: nada de recuperación ni bonos solo físicos
{
  const E = require('../engine.js'), fs2 = require('fs'), dir = __dirname + '/../data/', d = {};
  for (const n of ['skills', 'arks', 'items', 'units', 'crests', 'meta']) d[n] = JSON.parse(fs2.readFileSync(dir + n + '.json'));
  const db = E.makeDB(d), all = { arks: new Set(d.arks.map(a => a[0])), items: new Set(d.items.map(i => i[0])), crests: new Set(Object.keys(d.crests.stats)) };
  let bad = 0, n = 0;
  for (const u of d.units.filter(u => u.modes.includes('MAG'))) for (const sc of [100, 130]) {
    const r = E.build(db, u.n, 'MAG', all, { sc, focus: 'dmg' }); n++;
    if (r.total > sc || r.rows.concat(r.fss).some(x => /Goddess Kiss|Archangel|Pose of Honor|High Drive|Mega Drive/.test(x.n) && !/magic/i.test(x.d))) bad++;
  }
  console.log('Solo daño (magos): ' + n + ' builds, ' + bad + ' fallas.');
  if (bad) process.exitCode = 1;
}
