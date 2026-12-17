/* Motor del armador de builds de Last Cloudia.
   Mismas reglas que el revisor de las 38 builds de Edan (familias, buffs que no se suman, condiciones de equipo, elemento, tipo de daño).
   Funciona en el navegador (window.LCE) y en Node (module.exports) para pruebas. */
(function (root) {
  const ROLE = {
    PHYS: 'Daño físico (técnicas)', HYB: 'Técnicas híbridas (STR + INT)', ULTI: 'Ulti (todo al especial)', BREAK: 'Break',
    MAG: 'Magia de ataque', HEAL: 'Curación', SUPPORT: 'Soporte (buffs y debuffs)', TANK: 'Tanque'
  };
  const ALL_MODES = ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG', 'HEAL', 'SUPPORT', 'TANK'];
  const WEAPONS = ['sword', 'axe', 'spear', 'hammer', 'bow', 'machine', 'claw', 'staff'];
  const ATTIRE = ['armor', 'cloth', 'robe', 'skin'];
  const ES = { sword: 'espada', axe: 'hacha', spear: 'lanza', hammer: 'martillo', bow: 'arco', machine: 'máquina', claw: 'garra', staff: 'bastón',
    armor: 'armadura', cloth: 'ropa', robe: 'túnica', skin: 'piel', accessory: 'accesorio', crest: 'cresta' };
  const ELES = { Fire: 'fuego', Ice: 'hielo', Earth: 'tierra', Thunder: 'rayo', Light: 'luz', Dark: 'oscuridad', None: 'sin atributo' };

  function makeDB(d) {
    const db = { skills: d.skills, arks: d.arks, items: d.items, units: d.units, crests: d.crests, meta: d.meta };
    db.skillIdx = new Map(d.skills.map((s, i) => [s[0], i]));
    db.unitBy = new Map(d.units.map(u => [u.n, u]));
    db.itemBy = new Map(d.items.map(it => [it[0], it]));
    db.fill = new Set(d.meta.fill);
    // "buff a un atributo al azar" (ej. Game Master): en promedio toca 1 de 7 atributos
    const rnd = (desc, tags) => /random attribute/i.test(desc || '') ? tags.map(t => t[1].some(c => c.startsWith('e:')) ? [t[0], t[1], t[2] / 7, t[3] / 7] : t) : tags;
    db.arks = d.arks.map(a => { const t = rnd(a[2], a[4]); return t === a[4] ? a : [a[0], a[1], a[2], a[3], t]; });
    db.items = d.items.map(it => { const t = rnd(it[10], it[11]); return t === it[11] ? it : it.slice(0, 11).concat([t], it.slice(12)); });
    db.itemBy = new Map(db.items.map(it => [it[0], it]));
    return db;
  }

  // ---------- puntaje de equipo y arcas ----------
  const TYPEW = {
    ULTI: { sp: 1, ph: 0.7, sk: 0.2, rg: 0.1, mg: 0 }, PHYS: { sk: 1, ph: 1, sp: 0.4, rg: 0.3, ct: 0.1 },
    HYB: { sk: 1, ph: 0.9, sp: 0.4, mg: 0.3, rg: 0.2 }, BREAK: { sk: 0.8, ph: 0.8, sp: 0.4, rg: 0.2 },
    MAG: { mg: 1, ma: 1, mns: 0.6, sp: 0.2 }, HEAL: { mh: 1 }, SUPPORT: { ms: 0.5 }, TANK: { ct: 0.5, sk: 0.2, ph: 0.2 }
  };
  const GENERIC = { ULTI: 0.8, PHYS: 0.9, HYB: 0.9, BREAK: 0.7, MAG: 0.9, HEAL: 0.1, SUPPORT: 0.2, TANK: 0.3 };
  const STATW = {
    ULTI: { str: 1 }, PHYS: { str: 1 }, BREAK: { str: 1 }, HYB: { str: 0.7, int: 0.7 }, MAG: { int: 1 },
    HEAL: { mnd: 1, int: 0.3 }, SUPPORT: { mnd: 0.6, int: 0.5, def: 0.4 }, TANK: { def: 1, hp: 0.6, mnd: 0.5 }
  };
  const ATK_TYPES = ['sp', 'sk', 'ph', 'mg', 'rg', 'ct', 'ma', 'mh', 'ms', 'mns'];

  function condFactor(conds, ctx) {
    let f = 1, els = [];
    for (const c of conds) {
      if (ATK_TYPES.includes(c)) continue;
      if (c.startsWith('e:')) { els.push(c.slice(2)); continue; }
      if (c.startsWith('w:')) { const w = c.slice(2); if (w === 'none' ? ctx.wtypes.length : !ctx.wtypes.includes(w)) return 0; continue; }
      if (c.startsWith('a:')) { const a = c.slice(2); if (a === 'none' ? ctx.atype : a === 'any' ? !ctx.atype : ctx.atype !== a) return 0; continue; }
      if (c === 'one') { if (ctx.shape !== 'one') return 0; continue; }
      if (c === 'two') { if (ctx.shape !== 'two') return 0; continue; }
      if (c.startsWith('u:')) { if (ctx.race !== c.slice(2)) return 0; continue; }
      if (c === 'x') f *= 0.4;
    }
    if (els.length && !els.some(e => ctx.els.includes(e))) return 0;
    return f;
  }
  function typeFactor(conds, mode) {
    const t = conds.filter(c => ATK_TYPES.includes(c));
    if (!t.length) return GENERIC[mode];
    return Math.max(...t.map(c => (TYPEW[mode][c] || 0)));
  }
  function tagScore(tags, ctx) {
    const m = ctx.mode; let s = 0; const perEl = {};
    for (const [code, conds, pct, flat] of tags) {
      const cf = condFactor(conds, ctx); if (!cf) continue;
      const tagEls = conds.filter(c => c.startsWith('e:')).map(c => c.slice(2)).filter(e => ctx.els.includes(e));
      let v = 0;
      switch (code) {
        case 'dmg': v = Math.min(Math.max(0, pct), 150) * typeFactor(conds, m); break;
        case 'cap': v = (Math.min(flat / 300, 25) + Math.min(pct, 60)) * typeFactor(conds, m); break;
        case 'wk': v = pct * 0.6 * typeFactor(conds, m); break;
        case 'crit': case 'cdmg': v = pct * ({ PHYS: 0.6, HYB: 0.6, ULTI: 0.3, BREAK: 0.4 }[m] || 0); break;
        case 'str': case 'int': case 'def': case 'mnd': case 'hp': case 'mp': v = (pct * 0.8 + flat / 25) * ((STATW[m] || {})[code] || 0); break;
        case 'tk': v = -pct * ({ TANK: 1, HEAL: 0.5, SUPPORT: 0.5 }[m] || 0.25); break;
        case 'brk': v = pct * (m === 'BREAK' ? 1 : 0.1); break;
        case 'heal': v = pct * ({ HEAL: 1, SUPPORT: 0.4 }[m] || 0); break;
        case 'healcap': v = (flat / 300) * ({ HEAL: 1, SUPPORT: 0.4 }[m] || 0); break;
        case 'attn': v = (flat || 1) * (m === 'TANK' ? 8 : -4); break;
        case 'guard': v = m === 'TANK' ? 8 : 0.5; break;
        case 'cast': v = -pct * ({ MAG: 0.6, HEAL: 0.8, SUPPORT: 0.6 }[m] || 0); break;
        case 'sct': v = Math.abs(pct) * ({ PHYS: 0.6, HYB: 0.6, BREAK: 0.6, SUPPORT: 0.4, HEAL: 0.3 }[m] || 0.1); break;
        case 'gauge': v = pct * (m === 'ULTI' ? 1 : 0.2); break;
        case 'rev': case 'surv': case 'null': v = m === 'TANK' ? 8 : 4; break;
        case 'regen': case 'mp': v = 3; break;
        case 'idef': v = { PHYS: 8, HYB: 8, ULTI: 8, BREAK: 6 }[m] || 0; break;
        default: v = code.startsWith('b') ? 3 : 0;
      }
      // un golpe tiene un solo elemento: los bonos de elementos distintos no se suman, cuenta el mejor
      if (tagEls.length) { for (const e of tagEls) perEl[e] = (perEl[e] || 0) + v * cf; }
      else s += v * cf;
    }
    const pe = Object.values(perEl);
    return s + (pe.length ? Math.max(0, ...pe) : 0);
  }
  function itemStats(it, mode) {
    const [hp, mp, str, def, int, mnd] = it[6];
    switch (mode) {
      case 'HYB': return (str + int) / 14;
      case 'MAG': return int / 10;
      case 'HEAL': return mnd / 10 + int / 40;
      case 'SUPPORT': return mnd / 14 + int / 20 + def / 30;
      case 'TANK': return def / 9 + hp / 150 + mnd / 20;
      default: return str / 10;
    }
  }
  function canEquip(U, it) {
    const t = it[3];
    if (it[2] === 'crest') return false;
    if (it[2] === 'weapon' && !(U.eq.includes(t) || U.iw)) return false;
    if (it[2] === 'attire' && !U.eq.includes(t)) return false;
    if (it[7] && it[7] !== U.n) return false;
    if (it[8] && U.g && it[8].toLowerCase() !== U.g.toLowerCase()) return false;
    if (it[9] && !U.grp.includes(it[9])) return false;
    return true;
  }
  function scoreItem(U, it, ctx) {
    let s = itemStats(it, ctx.mode) + tagScore(it[11], ctx);
    if (it[7] === U.n) s += 25;
    if (it[2] === 'weapon' && U.wp && it[3] === U.wp) s += 30;
    if (it[5] && it[2] === 'weapon' && ctx.els.length && !ctx.els.includes(it[5]) && !U.wel) s -= 3;
    return s;
  }

  // ---------- enfoque: qué es aguante y qué es daño ----------
  const RACE_GROUP = { Human: ['Soldier', 'Knight', 'Sniper', 'Sorcerer'], Brute: ['Beast', 'Plant', 'Insect', 'Bird', 'Fish', 'Creature'], Divinity: ['God', 'Dragon', 'Spirit', 'Undead'] };
  const WALL_FOR = { Earth: 'FLAME WALL', Fire: 'ICE WALL', Thunder: 'STONE WALL', Ice: 'THUNDER WALL', Dark: 'HOLY WALL', Light: 'SHADOW WALL', None: 'NOATTR WALL' };
  const RACES = ['Beast', 'Bird', 'Creature', 'Dragon', 'Fish', 'God', 'Insect', 'Knight', 'Machine', 'Plant', 'Sniper', 'Soldier', 'Sorcerer', 'Spirit', 'Stone', 'Undead'];
  const DEF_RE = /damage taken|Damage from|damage received|Resist|nullify|autorevive|revive|DEF \+|MND \+|HP \+|HP regeneration|regeneration|recovers? .*HP|HP recovery|not be interrupted|guard|Survive|Battle end|absorb|movement speed|Protection|Magic Barrier|enemy attention|Shield|Wall|Armor|faint/i;
  const OFF_RE = /STR|INT|damage \+|damage cap|Critical hit|critical|casting speed|SCT|Skill stock|stock|Special gauge|anti-/i;
  // recuperar MP: no es aguante para magos, curanderos y soporte (lo necesitan para seguir lanzando)
  function isMpRec(sk) { return sk[2] === 'P' && /MP/.test(sk[8]) && /recover|absorb|restore|Regenerate MP/i.test(sk[8]) && !/Exhaust|all MP|MP 0|Guard|Counter|reviving/i.test(sk[8]); }
  function isDef(sk) { if (isMpRec(sk)) return false; const t = sk[0] + ' ' + sk[8]; return DEF_RE.test(t) && !OFF_RE.test(sk[8]); }
  function isOff(sk, mode) {
    const [n, sc, k, groups, , , , , d] = sk;
    if (k !== 'P' || isDef(sk) || groups.length) return false;
    if (/at least two allies|all allies|party|Killer|Slayer|Buster|Geyser|Saber|Shield|tasty|non-.* type|Imaginary|Equip$/i.test(n + ' ' + d)) return false;
    if (mode === 'MAG') return /magic|INT|casting/i.test(d) && !/physical|STR|Skill \d|skill|Special|regular attack|Counter|heal|recovery/i.test(d);
    if (mode === 'HYB') return /damage|STR|INT|critical|SCT|skill/i.test(d) && !/heal|recovery|magic casting/i.test(d);
    return /physical|STR|skill|Skill|Special|critical|SCT|damage/i.test(d) && !/magic|INT|heal|recovery/i.test(d);
  }
  function val(sk) { const m = sk[8].match(/\+(\d+)%/); return (m ? +m[1] : 5) / Math.max(1, sk[1]); }

  // ---------- armado ----------
  function build(db, unitName, mode, own, opts) {
    opts = opts || {};
    const U = db.unitBy.get(unitName);
    if (!U) throw new Error('Personaje no encontrado');
    const md = U.md[mode];
    const dmg = md[2];
    const warn = [];
    const ownItems = db.items.filter(it => own.items.has(it[0]) && canEquip(U, it));
    let els = opts.el ? [opts.el] : U.els.slice();
    const base = { mode, dmg, race: U.race, els, wtypes: [], atype: null, shape: 'one' };

    // arma principal
    const weapons = ownItems.filter(it => it[2] === 'weapon');
    const rank = (arr, ctxf) => arr.map(it => [scoreItem(U, it, ctxf(it)), it]).sort((a, b) => b[0] - a[0]);
    const wr = rank(weapons, it => ({ ...base, wtypes: [it[3]], shape: 'one' }));
    const w1 = wr.length ? wr[0][1] : null;
    if (!w1) warn.push('No marcaste ningún arma que este personaje pueda usar.');
    if (!opts.el && w1 && U.wel && w1[5] && !els.includes(w1[5])) els.push(w1[5]);
    // segundo espacio: armadura o segunda arma
    const attire = ownItems.filter(it => it[2] === 'attire');
    const wt1 = w1 ? [w1[3]] : [];
    const ar = rank(attire, it => ({ ...base, els, wtypes: wt1, atype: it[3], shape: 'one' }));
    let armor = ar.length ? ar[0] : null, w2 = null;
    const dualOk = U.dw && !U.one && !['TANK', 'HEAL', 'SUPPORT', 'MAG', 'BREAK'].includes(mode);
    if (dualOk && w1) {
      const w2r = rank(weapons.filter(it => it !== w1), it => ({ ...base, els, wtypes: [w1[3], it[3]], shape: 'two' }));
      if (w2r.length && (!armor || w2r[0][0] > armor[0] * 1.1)) { w2 = w2r[0][1]; armor = null; }
    }
    if (!w2 && !armor) warn.push('No marcaste armadura, ropa ni túnica que pueda usar.');
    const armorIt = armor ? armor[1] : null;
    const ctx = { ...base, els, wtypes: [w1, w2].filter(Boolean).map(it => it[3]), atype: armorIt ? armorIt[3] : null, shape: w2 ? 'two' : 'one' };
    const accs = rank(ownItems.filter(it => it[2] === 'accessory'), () => ctx).slice(0, 2).map(x => x[1]);
    if (accs.length < 2) warn.push('Marcá más accesorios: la build usa dos.');
    const ownArks = db.arks.filter(a => own.arks.has(a[0]));
    const arkR = ownArks.map(a => [tagScore(a[4], ctx) + ({ UR: 2, LR: 2, SSR: 1 }[a[1]] || 0), a]).sort((x, y) => y[0] - x[0]);
    const ark = arkR.length ? arkR[0][1] : null;
    if (!ark) warn.push('No marcaste ninguna arca.');

    // efectos automáticos del equipo
    const gearTags = [w1, w2, armorIt, ...accs].filter(Boolean).flatMap(it => it[11]).concat(ark ? ark[4] : []);
    const gCont = new Set(), gStart = new Set();
    let gRev = false, gGuard = false;
    for (const [code] of gearTags) {
      if (code.startsWith('bc:')) gCont.add(code.slice(3));
      if (code.startsWith('bs:')) gStart.add(code.slice(3));
      if (code === 'rev') gRev = true;
      if (code === 'guard') gGuard = true;
    }

    // habilidades que enseñan sus arcas
    const teach = new Map();
    for (const a of ownArks) for (const s of a[3]) { if (!teach.has(s)) teach.set(s, []); teach.get(s).push(a[0]); }

    const wt = ctx.wtypes, at = ctx.atype;
    function condOk(c) {
      if (!c) return true;
      if (c === 'one') return wt.length === 1;
      if (c.startsWith('one:')) return wt.length === 1 && wt[0] === c.slice(4);
      if (c.startsWith('w:')) return wt.includes(c.slice(2));
      if (c === 'twin') return wt.length === 2 && wt[0] === wt[1];
      if (c === 'two') return wt.length === 2;
      if (c.startsWith('a:')) return at === c.slice(2);
      if (c === 'noarmor') return at !== 'armor';
      if (c === 'ks') return wt.includes('sword') && at === 'armor';
      if (c === 'sm') return wt.includes('sword') && at === 'cloth';
      if (c === 'so') return wt.includes('staff') && at === 'robe';
      if (c === 'guard') return U.guard || gGuard;
      return true;
    }
    const skip = md[1].filter(([i]) => { const e = db.skills[i][5]; return !e || e === 'Elem4' || els.includes(e); }).sort((x, y) => (opts.el && db.skills[y[0]][5] === opts.el) - (opts.el && db.skills[x[0]][5] === opts.el)).map(([i, why]) => [db.skills[i][0], why]);
    const chosen = [], chosenP = new Set(), chosenS = new Map();
    let total = 0;
    function check(i) {
      const [n, sc, k, groups, scope, el, cond, fam] = db.skills[i];
      if (el && el !== 'Elem4' && mode !== 'TANK' && !els.includes(el) && !(n === 'Holy Enhance' && (mode === 'HEAL' || mode === 'SUPPORT')) && !/Shield|Wall|Resist|Armor/.test(n)) return 'elemento';
      if (!condOk(cond)) return 'equipo';
      if (fam === 'REVIVE' && gRev) return 'equipo-revive';
      for (const g of groups) {
        if (k === 'P') {
          if (gCont.has(g) || (gStart.has(g) && n.startsWith('Fast '))) return 'equipo-buff';
          if (chosenP.has(g)) return 'repetido';
        } else {
          const prev = chosenS.get(g);
          if (prev !== undefined && prev >= scope) return 'repetido';
        }
      }
      return null;
    }
    function add(i) {
      const [n, sc, k, groups, scope] = db.skills[i];
      chosen.push(i); total += sc;
      for (const g of groups) { if (k === 'P') chosenP.add(g); else chosenS.set(g, Math.max(scope, chosenS.get(g) || 0)); }
    }
    // habilidades de elemento: alternar entre los elementos elegidos (no llenar todo con el primero)
    const ELX = ['Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark', 'None'];
    const byEl = {}; const order = []; let slot = -1;
    for (const i of md[0]) { const e = db.skills[i][5]; if (ELX.includes(e) && !/Shield|Wall|Resist|Armor/.test(db.skills[i][0])) { (byEl[e] = byEl[e] || []).push(i); if (slot < 0) { slot = order.length; order.push(null); } } else order.push(i); }
    const rr = []; const lists = els.filter(e => byEl[e]).map(e => byEl[e].slice());
    while (lists.some(l => l.length)) for (const l of lists) if (l.length) rr.push(l.shift());
    // si el usuario eligió un elemento, sus bonos van primero: es lo que pidió potenciar
    const rest = slot < 0 ? order : order.slice(0, slot).concat(order.slice(slot + 1));
    let cand = opts.el ? rr.concat(rest) : (slot < 0 ? order : order.slice(0, slot).concat(rr, order.slice(slot + 1)));

    // ---- enfoque y enemigo ----
    const DPS = ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG'].includes(mode);
    const soloDmg = DPS && (opts.focus || 'dmg') === 'dmg';
    const I = n => db.skillIdx.get(n);
    const has = n => { const i = I(n); return i !== undefined && teach.has(i); };
    const firstOf = arr => { for (const n of arr) if (has(n)) return [I(n)]; return []; };
    const allOf = arr => arr.filter(has).map(I);
    const trTxt = JSON.stringify(U.tr || '');
    const front = [], defFront = [];
    const r = opts.race;
    if (r) {
      const grp = Object.keys(RACE_GROUP).filter(g => RACE_GROUP[g].includes(r));
      if (mode === 'MAG') front.push(...firstOf([r + ' Geyser', ...grp.map(g => g + ' Geyser')]), ...allOf(['Magic Snipe']));
      else if (DPS) front.push(...firstOf([r + ' Buster', r + ' Slayer', ...grp.map(g => g + ' Slayer')]), ...allOf([r + ' Saber', 'Anti- Type Boost', 'Anti- Type Breakthrough IV', 'Anti- Type Breakthrough III', 'Anti- Type Breakthrough II', 'Anti- Type Breakthrough']));
      defFront.push(...allOf([r + ' Shield II', r + ' Shield']));
    }
    const ee = opts.enemyEl;
    if (ee) {
      const en = ee === 'None' ? 'No-Attribute' : ee;
      defFront.push(...allOf([en + ' Shield II', en + ' Shield']));
      const g = WALL_FOR[ee]; // grupo de muro que protege de ese elemento
      if (g) defFront.push(...firstOf(db.skills.map(x => x[0]).filter(n => db.skills[I(n)][3].includes(g) && /Armor II$|Armor$|^Fast .*Wall II$|^Fast .*Wall$/.test(n)).sort((x, y) => db.skills[I(y)][1] - db.skills[I(x)][1])));
    }
    const et = opts.enemyType;
    if (et === 'ph' || et === 'both') defFront.push(...allOf(['Resist Damage', 'Defense Up MAX', 'Defense Up IV', 'Physical Weak Point Shield']));
    if (et === 'mg' || et === 'both') defFront.push(...allOf(['Resist Magic', 'Magic Defense Up MAX', 'Magic Defense Up IV', 'Magic Weak Point Shield', ...(mode === 'MAG' || mode === 'HEAL' ? ['Defensive Casting'] : [])]));
    const dropped = [];
    const caster = ['MAG', 'HEAL', 'SUPPORT'].includes(mode);
    if (caster) front.push(...allOf(['Goddess Kiss', "Archangel's Blessing", 'Pose of Honor']));
    else cand = cand.filter(i => !isMpRec(db.skills[i]));
    // daño físico que escala con INT
    if (['HYB', 'PHYS', 'ULTI', 'BREAK'].includes(mode) && (dmg === 'hyb' || mode === 'HYB' || /INT/.test(U.scal || ''))) front.push(...allOf(['Thaumaturgy Ring +', 'Thaumaturgy Ring']).filter(i => !U.bd.includes(db.skills[i][0])));
    if (/not be interrupted|can't be interrupted/i.test(trTxt)) { const i = I('Immovable Object'); cand = cand.filter(x => x !== i); if (md[0].includes(i)) skip.unshift(['Immovable Object', 'su rasgo ya hace que no lo interrumpan']); }
    if (soloDmg) {
      cand = cand.filter(i => { if (isDef(db.skills[i])) { if (teach.has(i)) dropped.push(db.skills[i][0]); return false; } return true; });
      // completar con más habilidades de daño que enseñen sus arcas
      const extra = [...teach.keys()].filter(i => !cand.includes(i) && !front.includes(i) && isOff(db.skills[i], mode) && !U.bd.includes(db.skills[i][0]) && !/Thaumaturgy/.test(db.skills[i][0]))
        .sort((x, y) => val(db.skills[y]) - val(db.skills[x]));
      cand = cand.concat(extra);
    } else cand = defFront.concat(cand);
    cand = front.concat(cand.filter(i => !front.includes(i)));
    cand = cand.filter((i, k) => cand.indexOf(i) === k);
    if (r) cand = cand.filter(i => { const bad = new RegExp('non-' + r + ' type', 'i').test(db.skills[i][8]); if (bad && teach.has(i)) skip.unshift([db.skills[i][0], 'no sirve contra ' + r]); return !bad; });
    for (const i of cand) {
      if (!teach.has(i) || chosen.includes(i)) continue;
      const sc = db.skills[i][1];
      if (total + sc > 130) continue;
      const why = check(i);
      if (why) { if (why.startsWith('equipo-')) skip.push([db.skills[i][0], why === 'equipo-revive' ? 'su equipo ya le da Revive' : 'su equipo ya le da ese buff']); continue; }
      add(i);
    }
    // cerrar justo en 130 cambiando un relleno
    if (total < 130) {
      for (const f of chosen.filter(i => db.fill.has(i)).reverse()) {
        const need = 130 - total + db.skills[f][1];
        const g = cand.concat(md[0]).find(i => (db.fill.has(i) || cand.includes(i)) && teach.has(i) && !chosen.includes(i) && db.skills[i][1] === need && !(soloDmg && isDef(db.skills[i])));
        if (g === undefined) continue;
        chosen.splice(chosen.indexOf(f), 1); total -= db.skills[f][1];
        if (!check(g)) { add(g); break; } else { add(f); }
      }
    }
    // cortes para su SC
    const limit = Math.min(130, opts.sc || 130);
    const cut = cuts(db, chosen, limit);
    // cresta
    const crest = pickCrest(db, U, mode, dmg, els, ctx, own);
    // insight
    const insHas = chosen.filter(i => U.ins.includes(db.skills[i][0])).map(i => db.skills[i][0]);
    const rows = chosen.map(i => ({ n: db.skills[i][0], sc: db.skills[i][1], arks: teach.get(i).slice(0, 2), d: db.skills[i][8] }))
      .sort((a, b) => a.n.localeCompare(b.n, 'en', { sensitivity: 'base' }));
    let acc = 0; rows.forEach(r => { acc += r.sc; r.acc = acc; });
    if (total < 126) warn.push(`Con tus arcas solo se llegan a ${total} SC útiles: marcá más arcas para completar.`);
    if (total < 130) warn.push(soloDmg ? `Con tus arcas no alcanzan habilidades de daño para llegar a 130 (quedó en ${total}). Si querés completar, probá "Daño y aguante".` : `Con tus arcas quedó en ${total} de 130.`);
    return { dropped: dropped.filter(n => !chosen.some(i => db.skills[i][0] === n)).slice(0, 12), soloDmg, unit: U, mode, dmg, els, ark, w1, w2, armor: armorIt, accs, crest, rows, total, limit, cut, skip: dedupe(skip).slice(0, 10), insight: insHas, warn };
  }
  function dedupe(arr) { const s = new Set(); return arr.filter(([n]) => !s.has(n) && s.add(n)); }

  function cuts(db, chosen, target) {
    const n = chosen.length;
    const total = chosen.reduce((a, i) => a + db.skills[i][1], 0);
    const need = total - target;
    if (need <= 0) return { remove: [], left: total };
    let best = new Map([[0, [0, []]]]);
    chosen.forEach((i, k) => {
      const sc = db.skills[i][1], w = (n - k) ** 2;
      for (const [t, [c, items]] of [...best.entries()]) {
        const nt = t + sc, nc = c + w;
        if (!best.has(nt) || nc < best.get(nt)[0]) best.set(nt, [nc, items.concat(i)]);
      }
    });
    let pick = null;
    for (const [t, [c, items]] of best) if (t >= need) { const cost = c + 3 * (t - need); if (!pick || cost < pick[0]) pick = [cost, t, items]; }
    return { remove: pick[2].map(i => db.skills[i][0]).sort((a, b) => a.localeCompare(b)), left: total - pick[1] };
  }

  const CREST_ORDER = {
    phys: ['Crest: Jala', 'Crest: Dara', 'Crest: Ravahna', "Crest: C'rto", 'Crest: Evalaad', 'Crest: Lambda', 'Crest: P-Eater'],
    hyb: ["Crest: C'rto", 'Crest: Evalaad', 'Crest: D-Mortu', 'Crest: Jala', 'Crest: Dara'],
    mag: ['Crest: G-Reaper', 'Crest: D-Mortu', "Crest: C'rto", 'Crest: Evalaad'],
    HEAL: ['Crest: P-Eater', 'Crest: Pavla', 'Crest: G-Reaper'], SUPPORT: ['Crest: Pavla', 'Crest: P-Eater', 'Crest: D-Mortu'],
    TANK: ['Crest: Lambda', 'Crest: Pavla', 'Crest: Ravahna']
  };
  const WB = { sword: 'Sword', axe: 'Axe', spear: 'Spear', hammer: 'Hammer', bow: 'Bow', machine: 'Machine', claw: 'Claw', staff: 'Staff' };
  function pickCrest(db, U, mode, dmg, els, ctx, own) {
    const pool = c => new Set(db.crests.common.concat(db.crests.own[c] || []));
    const wb = WB[ctx.wtypes[0]];
    const want = c => {
      const p = pool(c); const el = els.find(e => p.has(e + ' Damage'));
      const elD = el ? el + ' Damage' : null;
      switch (mode) {
        case 'ULTI': return ['Special Damage', 'Special Breakthrough', elD || (dmg === 'phys' ? 'STR Up' : 'INT Up')];
        case 'PHYS': return [elD || 'Physical Weak Point Boost', wb ? wb + ' Boost' : 'Critical Damage', 'STR Up'];
        case 'HYB': return ['Physical Weak Point Boost', elD || 'Magic Weak Point Boost', 'INT Up'];
        case 'BREAK': return ['Breaker', 'Break LB', elD || 'STR Up'];
        case 'MAG': return ['Magic Weak Point Boost', ctx.wtypes.includes('staff') ? 'Staff Boost' : (elD || 'Boost Attack Magic Casting Speed'), 'INT Up'];
        case 'HEAL': return ['Boost Healing', 'Healing LB', 'Boost Healing Magic Casting Speed'];
        case 'SUPPORT': return ['Boost Healing', 'Healing LB', 'Cut Magic Damage Taken'];
        case 'TANK': return ctx.atype === 'armor' ? ['Armor Cut Physical Damage Taken', 'Cut Special Damage Taken', 'HP Up'] : ['Cut Special Damage Taken', 'HP Up', 'DEF Up'];
      }
      return ['STR Up', 'HP Up', 'DEF Up'];
    };
    const order = CREST_ORDER[mode] || CREST_ORDER[dmg] || CREST_ORDER.phys;
    const owned = new Set([...own.crests]);
    let best = null;
    order.forEach((c, k) => {
      const w = want(c).filter(Boolean); const p = pool(c);
      const ok = w.filter(t => p.has(t));
      const sc = ok.length * 10 - k + (owned.size ? (owned.has(c) ? 6 : -100) : 0);
      if (!best || sc > best.sc) best = { sc, name: c, traits: ok, stats: db.crests.stats[c], owned: owned.has(c) };
    });
    return best;
  }

  const api = { RACES, RACE_GROUP, ROLE, ALL_MODES, ES, ELES, makeDB, build, canEquip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LCE = api;
})(typeof window !== 'undefined' ? window : globalThis);
