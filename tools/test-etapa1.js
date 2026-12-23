/* Pruebas de regresión de la etapa 1: node tools/test-etapa1.js */
const fs = require('fs');
const L = require('../engine.js');
const d = {};
for (const n of ['skills', 'arks', 'items', 'units', 'crests', 'meta']) d[n] = JSON.parse(fs.readFileSync(__dirname + '/../data/' + n + '.json'));
const db = L.makeDB(d);
const get = n => db.unitBy.get(n);
const cases = [
  ['Demon Lord Judecca-Samekh', ['ULTI', 'PHYS', 'BREAK']],
  ['Arkh, King of Dragons', ['PHYS', 'ULTI', 'BREAK']],
  ['Telestío', ['HYB', 'ULTI']],
  ['Telestío, God of Ruin', ['HYB', 'ULTI']]
];
for (const [name, expected] of cases) {
  const actual = L.availableModes(get(name));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${name}: roles ${actual}; expected ${expected}`);
}
const j = get('Demon Lord Judecca-Samekh');
if (j.els.length !== 1 || j.els[0] !== 'Thunder') throw new Error('Judecca must remain Thunder-only');
const t = get('Telestío');
if (t.els.length !== 4) throw new Error('Telestío must retain its four elements');
const fsText = fs.readFileSync(__dirname + '/../i18n.js', 'utf8');
if (!fsText.includes("fDmg: 'Damage Only'")) throw new Error('English focus label is not Damage Only');
console.log('Etapa 1: 7 comprobaciones correctas.');
