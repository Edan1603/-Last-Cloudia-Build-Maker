/* Motor del armador de builds de Last Cloudia.
   Mismas reglas que el revisor de las 38 builds de Edan (familias, buffs que no se suman, condiciones de equipo, elemento, tipo de daño).
   Funciona en el navegador (window.LCE) y en Node (module.exports) para pruebas. */
(function (root) {
  const ROLE = { PHYS: 'Skill DPS', HYB: 'Técnicas híbridas (STR + INT)', ULTI: 'Special/Ultimate', BREAK: 'Breaker', MAG: 'Mage', HEAL: 'Healer', SUPPORT: 'Buffer and Debuffer', TANK: 'Tanque' };
  const ALL_MODES = ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG', 'HEAL', 'SUPPORT', 'TANK'];
  const WEAPONS = ['sword', 'axe', 'spear', 'hammer', 'bow', 'machine', 'claw', 'staff'];
  const ATTIRE = ['armor', 'cloth', 'robe', 'skin'];
  const ES = { sword: 'espada', axe: 'hacha', spear: 'lanza', hammer: 'martillo', bow: 'arco', machine: 'máquina', claw: 'garra', staff: 'bastón',
    armor: 'armadura', cloth: 'ropa', robe: 'túnica', skin: 'piel', accessory: 'accesorio', crest: 'cresta' };
  const ELES = { Fire: 'fuego', Ice: 'hielo', Earth: 'tierra', Thunder: 'rayo', Light: 'luz', Dark: 'oscuridad', None: 'sin atributo' };

  // Devuelve solo roles respaldados por los ataques reales del personaje.
  // HYB requiere escalado STR + INT; MAG: personajes con magia de ataque según los datos.
  function availableModes(U) {
    if (!U) return [];
    const scales = Object.values(U.atk || {}).map(a => String(Array.isArray(a) ? a[3] : '').toUpperCase());
    const hasSTR = scales.some(x => /\bSTR\b/.test(x));
    const hasINT = scales.some(x => /\bINT\b/.test(x));
    return (U.modes || []).filter(m => {
      if (m === 'HYB') return hasSTR && hasINT;
      if (m === 'MAG') return true; // los datos ya marcan Mage solo a quien tiene magia de ataque
      return ALL_MODES.includes(m);
    });
  }

  // "Solo daño": la habilidad tiene que sumar daño al ataque de ese rol (si no, los SC quedan libres)
  function addsDamage(desc, mode) {
    const d = desc || '';
    if (mode !== 'BREAK' && /close to death|faint|in break|or break|can't be cast/i.test(d)) return false; // condicional o frena el ataque
    const other = { MAG: /physical|skill|special|regular|counter|pursuit|break/i, PHYS: /magic|special|regular|counter/i,
      HYB: /special|regular|counter/i, ULTI: /skill|magic|regular|counter/i }[mode];
    const own = { MAG: /magic/i, PHYS: /skill|physical/i, HYB: /skill|physical|magic/i, ULTI: /special/i }[mode];
    if (mode === 'ULTI' && /power of specials/i.test(d)) return true;
    return d.split(/(?<=\.)\s+|,\s+|\/\s*/).some(c => {
      if (!/damage|critical|\bSTR\b|\bINT\b/i.test(c) || /taken|reduc|cut HP|MP cost|recover|absorb/i.test(c)) return false;
      if (mode === 'MAG' && /\bSTR\b/.test(c) && !/\bINT\b|magic/i.test(c)) return false;
      if (mode === 'PHYS' && /\bINT\b/.test(c) && !/\bSTR\b|skill|physical/i.test(c)) return false;
      return !(other && other.test(c) && !own.test(c));
    });
  }

  // [versión anterior, versión mejorada]: para sumar un caso, agregar una línea
  const UPGRADES = [
    ['Dimension Wand, Negranze', 'Archon Wand Granezon'],
  ];

  function makeDB(d) {
    const db = { skills: d.skills, arks: d.arks, items: d.items, units: d.units, crests: d.crests, meta: d.meta };
    db.skillIdx = new Map(d.skills.map((s, i) => [s[0], i]));
    db.unitBy = new Map(d.units.map(u => [u.n, u]));
    db.itemBy = new Map(d.items.map(it => [it[0], it]));
    db.fill = new Set(d.meta.fill);
    // "buff a un atributo al azar" (ej. Game Master): en promedio toca 1 de 7 atributos
    const rnd = (desc, tags) => /random attribute/i.test(desc || '') ? tags.map(t => t[1].some(c => c.startsWith('e:')) ? [t[0], t[1], t[2] / 7, t[3] / 7] : t) : tags;
    db.arks = d.arks.map(a => { const t = rnd(a[2], a[0]==='Ancient Fairyland Mamanap'?a[4].map(([k,c,p,f])=>[k,c.filter(x=>x!=='x'),p,f]):a[4]); return t === a[4] ? a : [a[0], a[1], a[2], a[3], t]; });
    // efectos buenos y malos al azar (ej. Dealer Suit): no están garantizados, no suman al puntaje
    db.items = d.items.map(it => { const t = /happen at random/i.test(it[10] || '') ? [] : rnd(it[10], it[1]==='Forbidden Coin'?it[11].map(([k,c,p,f])=>[k,k==='brk'?c:c.concat('broken'),p,f]):it[11]); return t === it[11] ? it : it.slice(0, 11).concat([t], it.slice(12)); });
    db.itemBy = new Map(db.items.map(it => [it[0], it]));
    return db;
  }

  // ---------- puntaje de equipo y arcas ----------
  const TYPEW = {
    ULTI: { sp: 1, ph: 0.7, sk: 0.2, rg: 0.1, mg: 0 }, PHYS: { sk: 1, ph: 1, sp: 0.4, rg: 0.3, ct: 0.1 },
    HYB: { sk: 1, ph: 0.9, sp: 0.4, mg: 0.3, rg: 0.2 }, BREAK: { sk: 0.8, ph: 0.8, sp: 0.4, rg: 0.2 },
    MAG: { mg: 1, ma: 1, mns: 1, sp: 0 }, HEAL: { mh: 1 }, SUPPORT: { ms: 0.5 }, TANK: { ct: 0.5, sk: 0.2, ph: 0.2 }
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
      if (c==='broken' && !ctx.broken || c==='mns' && !ctx.nonstack) return 0;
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
        case 'dmg': v = (1-.85*(ctx.capped||0))* Math.min(Math.max(0, pct), 150) * typeFactor(conds, m); break;
        case 'cap': v = (1+2*(ctx.capped||0))* (Math.min(flat / 300, 25) + Math.min(pct, 60)) * typeFactor(conds, m); break;
        case 'wk': if(!ctx.weak) continue; v = pct * 0.6 * typeFactor(conds, m); break;
        case 'crit': case 'cdmg': v = m==='MAG'&&ctx.canCrit ? pct*(code==='crit'?1:0.35*(1-(ctx.capped||0))) : pct * ({ PHYS: 0.6, HYB: 0.6, ULTI: 0.3, BREAK: 0.4 }[m] || 0); break;
        case 'str': case 'int': case 'def': case 'mnd': case 'hp': case 'mp': v = (pct * 0.8 + flat / 25) * ((STATW[m] || {})[code] || 0); break;
        case 'tk': v = -pct * ({ TANK: 1, HEAL: 0.5, SUPPORT: 0.5 }[m] || 0.25); break;
        case 'brk': v = pct * (m === 'BREAK' ? 1 : 0.1); break;
        case 'heal': v = pct * ({ HEAL: 1, SUPPORT: 0.4 }[m] || 0); break;
        case 'healcap': v = (flat / 300) * ({ HEAL: 1, SUPPORT: 0.4 }[m] || 0); break;
        case 'attn': v = (flat || 1) * (m === 'TANK' ? 8 : -4); break;
        case 'guard': v = m === 'TANK' ? 8 : 0.5; break;
        case 'cast': v = Math.min(80-(ctx.castBase||0),-pct) * ({ MAG: 0.6, HEAL: 0.8, SUPPORT: 0.6 }[m] || 0); break;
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
    if (it[1]==='Forbidden Coin' && (!ctx.broken || ctx.breaker)) return -100000;
    let s=itemStats(it,ctx.mode)+tagScore(it[11],ctx);
    if(ctx.long && !ctx.external && ['MAG','HEAL','SUPPORT'].includes(ctx.mode)){
      if (/MP regeneration|gradually restore MP|restore HP and MP/i.test(it[10])) s+=ctx.auto?55:12;
      if (/occasionally restore .*MP/i.test(it[10])) s+=ctx.auto?15:4;
    }
    if(ctx.breaker) s+=it[11].filter(t=>t[0]==='brk'&&condFactor(t[1],ctx)).reduce((v,t)=>v+t[2]*2,0);
    if(ctx.farm && /steal|item drop/i.test(it[10])) s+=25;
    if (it[2]==='weapon' && ctx.shape==='two' && U.wp===it[3]) s+=15;
    if (it[7] === U.n) s += 25;
    if (it[2] === 'weapon' && U.wp && ctx.shape!=='two') s += it[3] === U.wp ? 30 : -15;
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
  const COND_RE = /when|while|at max|close to death|near death|if |after|for each|chance|defeating|is full|stack/i;
  function val(sk) { const m = sk[8].match(/\+(\d+)%/); const v = (m ? +m[1] : 5) / Math.max(1, sk[1]); return COND_RE.test(sk[8]) ? v * 0.5 : v; }
  // ---------- por qué: texto corto con lo que más aporta ----------
  const CL = { mg: 'magia', ma: 'magia de ataque', mh: 'curación', ms: 'magia de apoyo', mns: 'magia no acumulable', sk: 'técnicas', sp: 'especial', ph: 'daño físico', rg: 'ataque normal', ct: 'contraataque' };
  const CODE = { dmg: 'daño', cap: 'tope de daño', crit: 'crítico', cdmg: 'daño crítico', wk: 'daño a debilidad', heal: 'curación', healcap: 'tope de curación', cast: 'lanzamiento', sct: 'recarga de técnicas', gauge: 'barra del especial', tk: 'daño recibido', brk: 'break', str: 'STR', int: 'INT', def: 'DEF', mnd: 'MND', hp: 'HP', mp: 'MP', rev: 'revive', guard: 'guardia', attn: 'atención', idef: 'ignora DEF' };
  const ELN = { Fire: 'fuego', Ice: 'hielo', Earth: 'tierra', Thunder: 'rayo', Light: 'luz', Dark: 'oscuridad', None: 'sin atributo' };
  function tagText(t) {
    const [code, conds, pct, flat] = t;
    const types = conds.map(c => CL[c]).filter(Boolean).join('/');
    const el = conds.filter(c => c.startsWith('e:')).map(c => ELN[c.slice(2)]).join('/');
    const who = [types, el && 'de ' + el].filter(Boolean).join(' ');
    const name = code === 'dmg' ? (types ? types : 'daño') + (el ? ' de ' + el : '') : (CODE[code] || code) + (who ? ' (' + who + ')' : '');
    const v = pct ? (pct > 0 ? '+' : '') + pct + '%' : flat ? '+' + Math.round(flat).toLocaleString('es') : '';
    return (name + ' ' + v).trim() + (conds.includes('x') ? ' (con condición)' : '');
  }
  function whyTags(tags, ctx) {
    return tags.map(t => [tagScore([t], ctx), t]).filter(x => x[0] > 0.5).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => tagText(x[1])).join(' · ');
  }
  const MAINST = { MAG: [4, 'INT'], HEAL: [5, 'MND'], SUPPORT: [5, 'MND'], TANK: [3, 'DEF'], HYB: [4, 'INT'] };
  function whyItem(it, ctx) {
    const [k, n] = MAINST[ctx.mode] || [2, 'STR'];
    const st = it[6][k] ? n + ' ' + it[6][k] : '';
    return [st, whyTags(it[11], ctx)].filter(Boolean).join(' · ');
  }

  // ---------- armado ----------
  function build(db, unitName, mode, own, opts) {
    opts = opts || {};
    const U = db.unitBy.get(unitName);
    if (!U) throw new Error('Personaje no encontrado');
    const md = U.md[mode];
    const dmg = md[2];
    const warn = [];
    // si ya tiene la versión mejorada, la anterior no se usa: se gasta al mejorar
    const consumed = new Set(UPGRADES.filter(([, up]) => db.items.some(it => it[1] === up && own.items.has(it[0]))).map(([base]) => base));
    const ownItems = db.items.filter(it => own.items.has(it[0]) && !consumed.has(it[1]) && canEquip(U, it));
    const neutral = opts.el === 'None' && U.modes.includes('MAG');
    let els = neutral ? ['None'] : opts.el && U.els.includes(opts.el) ? [opts.el] : U.els.slice();
    const scenario=opts.scenario || (opts.focus==='farm'?'FARMING':'BOSS_SHORT');
    const waves=['MULTI_WAVE','FARMING','TOWER'].includes(scenario);
    const solo=scenario==='SOLO_CHALLENGE';
    const base={noAura:!!opts.noAura,mode,dmg,race:U.race,els,wtypes:[],atype:null,shape:'one',scenario,solo,waves,
      farm:scenario==='FARMING' && opts.loot, boss:!waves || !!opts.finalBoss, adds:waves||!!opts.adds,
      long:solo||['TOWER','BOSS_LONG_AUTO','BOSS_LONG_MANUAL'].includes(scenario),
      speed:['TIME_ATTACK','FARMING','BOSS_SHORT'].includes(scenario),
      auto:scenario==='BOSS_LONG_AUTO'||scenario==='FARMING',external:!solo && !!opts.external,
      weak:!!opts.weak && !neutral, broken:!!opts.broken, breaker:scenario==='BREAK_SPECIALIST'||mode==='BREAK',
      nonstack:mode==='MAG' && (opts.nonstack ?? (neutral && U.n==='Lenius Unbound'))};

    // ---------- equipo y arca (se eligen juntos; con sustitutos) ----------
    const lock = {...opts.lock};
    // Player observations are estimates; no universal damage formula is assumed.
    const num=(k,max=100)=>Math.max(0,Math.min(max,Number(opts[k])||0));
    const seconds=num('seconds',3600)||(base.long?180:60);
    const len=U.n==='Lenius Unbound' && mode==='MAG' && neutral;
    const traits=U.tr.map(t=>t[1]).join(' ');
    const innate=[...U.bd,...(opts.insight?U.ins:[])];
    const canCrit=mode==='MAG' ? (opts.magicCrit==='yes'||(opts.magicCrit!=='no'&&
      (/attack magic (?:to |can )?deal critical|magic attacks? can critical/i.test(traits)||innate.some(n=>/^(All|No-Attribute|Fire|Ice|Earth|Thunder|Dark|Light) Magic Critical/.test(n)&&(n.startsWith('All ')||els.some(e=>n.startsWith(e==='None'?'No-Attribute':e))))))) : ['PHYS','HYB','BREAK'].includes(mode);
    const hit=num('rawHit',1e9), ceiling=num('hitCap',1e9);
    const pressure=({never:0,sometimes:.25,often:.65,always:1})[opts.capState]??(ceiling&&hit>=ceiling?1:0);
    const capped=typeof pressure==='number'?pressure:0;
    Object.assign(base,{capped,canCrit,castBase:num('castBase',80)});
    const pursuit=(a,c)=>!a?'':a[0]==='Sandwyrm'&&mode==='MAG'&&c.els.length===1&&c.els[0]==='Earth'?'earth':
      a[0]==='Icy Guardian'&&canCrit&&mode!=='MAG'&&num('iceRes')<100?'ice':
      a[0]==="Heaven's Bow Star-Lord"&&canCrit?'crit':'';
    const synergy=(a,c)=>{
      const p=pursuit(a,c);
      const freq=opts.critBase==null||opts.critBase==='' ? .25:num('critBase')/100;
      const proc=p==='earth'?1:p?freq*(p==='ice'?1-num('iceRes')/100:1):0;
      const extend=a[0]==='Vell=de=Org'&&seconds>90&&(mode==='SUPPORT'||len&&opts.extendOK);
      return proc*(32+60*capped)+(extend?32:0);
    };
    // lo fijado solo vale si lo tiene marcado y lo puede usar (exclusivos solo su dueño)
    const byId = id => ownItems2.find(it=>it[0]===id);
    const exI = new Set(opts.excludeItems || []), exA = new Set(opts.excludeArks || []);
    const ownItems2=ownItems.filter(it=>!exI.has(it[0]) && (it[1]!=='Forbidden Coin'||(base.broken&&!base.breaker)));
    for(const [key,type] of [['w1','weapon'],['w2','weapon'],['armor','attire']])
      if(lock[key] && lock[key]!=='none' && byId(lock[key])?.[2]!==type) delete lock[key];
    if(lock.acc) lock.acc=[...new Set(lock.acc)].filter(id=>byId(id)?.[2]==='accessory');
    const weapons = ownItems2.filter(it => it[2] === 'weapon');
    const attire = ownItems2.filter(it => it[2] === 'attire');
    const accsAll = ownItems2.filter(it => it[2] === 'accessory');
    const allArks = db.arks.filter(a => own.arks.has(a[0]));
    // excluir un arca solo la saca del espacio de arca: sus habilidades se siguen pudiendo usar
    const ownArks = allArks.filter(a => !exA.has(a[0]));
    const rank = (arr, ctxf) => arr.map(it => [scoreItem(U, it, ctxf(it)), it]).filter(x=>x[0]>-99999).sort((a, b) => b[0] - a[0]);
    const arkScore = (a, c) => synergy(a,c) + tagScore(a[4], c) + ({ UR: 2, LR: 2, SSR: 1 }[a[1]] || 0);
    const dualOk = U.dw && !U.one && !['TANK', 'HEAL', 'SUPPORT', 'BREAK'].includes(mode);
    // arma un juego completo con un tipo de arma / armadura pedido (para probar arcas que piden equipo)
    function gearSet(wantW, wantA, forceDual=false) {
      const ws = wantW ? weapons.filter(it => it[3] === wantW) : weapons;
      const wr = rank(ws.length ? ws : weapons, it => ({ ...base, wtypes: [it[3]], shape: 'one' }));
      let w1 = (lock.w1 && byId(lock.w1)) || (wr.length ? wr[0][1] : null);
      const els2 = els.slice();
      const at = wantA ? attire.filter(it => it[3] === wantA) : attire;
      const ar = rank(at.length ? at : attire, it => ({ ...base, els: els2, wtypes: w1 ? [w1[3]] : [], atype: it[3], shape: 'one' }));
      let armor = (lock.armor && byId(lock.armor)) || (ar.length ? ar[0][1] : null), w2 = null;
      const sOne = (w1 ? scoreItem(U, w1, { ...base, els: els2, wtypes: [w1[3]], atype: armor && armor[3], shape: 'one' }) : 0) + (armor ? scoreItem(U, armor, { ...base, els: els2, wtypes: w1 ? [w1[3]] : [], atype: armor[3], shape: 'one' }) : 0);
      if (dualOk && w1 && !lock.armor && byId(lock.w2)!==w1 && lock.w2 && lock.w2 !== 'none' && byId(lock.w2)) { w2 = byId(lock.w2); armor = null; }
      else if (dualOk && w1 && !lock.armor && lock.w2 !== 'none' && !wantA) {
        // dos armas: se pierde la armadura y los bonos de "una sola arma"; se compara el juego completo
        const w2r = rank(weapons.filter(it => it !== w1), it => ({ ...base, els: els2, wtypes: [w1[3], it[3]], shape: 'two' }));
        if (w2r.length) {
          const sTwo = scoreItem(U, w1, { ...base, els: els2, wtypes: [w1[3], w2r[0][1][3]], shape: 'two' }) + w2r[0][0];
          if (forceDual || sTwo > sOne * 1.15) { w2 = w2r[0][1]; armor = null; }
        }
      }
      const c = { ...base, els: els2, wtypes: [w1, w2].filter(Boolean).map(it => it[3]), atype: armor ? armor[3] : null, shape: w2 ? 'two' : 'one' };
      const accR = rank(accsAll, () => c);
      let accs = accR.slice(0, 2).map(x => x[1]);
      if (lock.acc) accs = lock.acc.map(byId).filter(Boolean).concat(accs.filter(a => !lock.acc.includes(a[0]))).slice(0, 2);
      const total = [w1, w2, armor, ...accs].filter(Boolean).reduce((t, it) => t + scoreItem(U, it, c), 0);
      return { w1, w2, armor, accs, ctx: c, els: els2, total };
    }
    let G = gearSet(), ark = null;
    const lockedArk=ownArks.find(a=>a[0]===lock.ark);
    const eligible=lockedArk?[lockedArk]:ownArks;
    // Compare actual loadouts, including locked arks, before deciding on a robe or a second weapon.
    const shapes=new Set(['|']);
    if(dualOk) shapes.add('|dual');
    if(weapons.some(i=>i[3]==='staff') && attire.some(i=>i[3]==='robe')) shapes.add('staff|robe');
    for(const a of eligible) for(const [,cs] of a[4]){
      const w=cs.find(x=>x.startsWith('w:'))?.slice(2)||'', b=cs.find(x=>x.startsWith('a:'))?.slice(2)||'';
      if((w||b)&&(!w||U.eq.includes(w))&&(!b||U.eq.includes(b))) shapes.add(w+'|'+b);
    }
    let best=-Infinity;
    for(const shape of shapes){
      const [w,b]=shape.split('|'), g=shape==='|'?G:gearSet(w,b==='dual'?'':b,b==='dual');
      for(const a of eligible.length?eligible:[null]){
        const pro=pursuit(a,g.ctx);
        const rate=[g.w1,g.w2,g.armor,...g.accs].filter(Boolean).flatMap(it=>it[11]).reduce((v,[k,cs,p])=>v+(k==='crit'&&condFactor(cs,g.ctx)?p:0),0);
        const score=g.total+(a?arkScore(a,g.ctx):0)+(['ice','crit'].includes(pro)?Math.min(rate,100-num('critBase')):0);
        if(score>best){best=score;G=g;ark=a;}
      }
    }

    const { w1, w2, accs } = G; const armor = G.armor;
    els = G.els;
    const ctx = G.ctx;
    if (!w1) warn.push('No marcaste ningún arma que este personaje pueda usar.');
    if (!w2 && !armor) warn.push('No marcaste armadura, ropa ni túnica que pueda usar.');
    if (accs.length < 2) warn.push('Marcá más accesorios: la build usa dos.');
    if (!ark) warn.push('No marcaste ninguna arca.');
    const armorIt = armor;
    const lockedIds = [lock.w1, lock.w2, lock.armor, ...(lock.acc || [])].filter(x => x && x !== 'none');
    if (lockedIds.some(id => !byId(id)) || (lock.ark && !lockedArk)) warn.push('Algo que habías fijado no lo tenés marcado (o este personaje no lo puede usar): se eligió otra opción.');
    // sustitutos: las siguientes mejores opciones de cada espacio, con cuánto rinden comparadas
    const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
    function alts(list, chosen, cf, n) {
      const r = rank(list.filter(it => !chosen.includes(it)), cf).slice(0, n || 3);
      const ref = chosen[0] ? scoreItem(U, chosen[0], cf(chosen[0])) : 0;
      return r.map(([s, it]) => ({ id: it[0], name: it[1], r: it[4], pct: pct(s, ref), why: whyItem(it, cf(it)) }));
    }
    const subs = {
      w1: w1 ? alts(weapons, [w1], it => ({ ...ctx, wtypes: [it[3]].concat(w2 ? [w2[3]] : []) })) : [],
      w2: w2 ? alts(weapons, [w2, w1], it => ({ ...ctx, wtypes: [w1[3], it[3]] })) : [],
      armor: armorIt ? alts(attire, [armorIt], it => ({ ...ctx, atype: it[3] })) : [],
      acc: accs.length ? alts(accsAll, accs, () => ctx, 4) : [],
      ark: ark ? ownArks.filter(a => a !== ark).map(a => [arkScore(a, ctx), a]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([s, a]) => ({ id: a[0], name: a[0], r: a[1], pct: pct(s, arkScore(ark, ctx)), why: whyTags(a[4], ctx) })) : []
    };
    const why = {
      ark: ark ? whyTags(ark[4], ctx) : '', w1: w1 ? whyItem(w1, ctx) : '', w2: w2 ? whyItem(w2, ctx) : '',
      armor: armorIt ? whyItem(armorIt, ctx) : '', acc: accs.map(a => whyItem(a, ctx))
    };
    // qué conseguir: lo mejor del juego que no tiene, comparado con lo que usa
    const want = [];
    if (opts.wishlist !== false) {
      const allEq = db.items.filter(it => !own.items.has(it[0]) && canEquip(U, it));
      const cmp = (slot, list, cur, cf) => {
        if (!list.length) return;
        const b = rank(list, cf)[0]; const cs = cur ? scoreItem(U, cur, cf(cur)) : 0;
        if (b && b[0] > cs * 1.1 + 3) want.push({ slot, name: b[1][1], r: b[1][4], gain: cs > 0 ? Math.round((b[0] / cs - 1) * 100) : null, why: whyItem(b[1], cf(b[1])) });
      };
      cmp('Arma', allEq.filter(it => it[2] === 'weapon' && (!U.wp || it[3] === U.wp || !w1 || it[3] === w1[3])), w1, it => ({ ...ctx, wtypes: [it[3]] }));
      if (armorIt) cmp('Armadura', allEq.filter(it => it[2] === 'attire'), armorIt, it => ({ ...ctx, atype: it[3] }));
      cmp('Accesorio', allEq.filter(it => it[2] === 'accessory'), accs[1] || accs[0], () => ctx);
      const ba = db.arks.filter(a => !own.arks.has(a[0])).map(a => [arkScore(a, ctx), a]).sort((x, y) => y[0] - x[0])[0];
      const cs = ark ? arkScore(ark, ctx) : 0;
      if (ba && ba[0] > cs * 1.1 + 3) want.push({ slot: 'Arca', name: ba[1][0], r: ba[1][1], gain: cs > 0 ? Math.round((ba[0] / cs - 1) * 100) : null, why: whyTags(ba[1][4], ctx) });
    }

    // efectos automáticos del equipo
    const gearTags = [w1, w2, armorIt, ...accs].filter(Boolean).flatMap(it => it[11]).concat(ark ? ark[4] : []).filter(t=>condFactor(t[1],ctx));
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
    for (const a of allArks) for (const s of a[3]) { if (!teach.has(s)) teach.set(s, []); teach.get(s).push(a[0]); }

    const wt = ctx.wtypes, at = ctx.atype;
    function condOk(c) {
      if (!c) return true;
      if (c === 'one') return wt.length === 1;
      if (c.startsWith('one:')) return wt.length === 1 && wt[0] === c.slice(4);
      if (c.startsWith('w:')) return wt.includes(c.slice(2));
      if (c === 'twin') return wt.length === 2 && wt[0] === wt[1];
      if (c === 'two') return wt.length === 2;
      if (c.startsWith('a:')) return c==='a:none'?!at:at === c.slice(2);
      if (c==='noarmor') return !at;
      if (c === 'ks') return wt.includes('sword') && at === 'armor';
      if (c === 'sm') return wt.includes('sword') && at === 'cloth';
      if (c === 'so') return wt.includes('staff') && at === 'robe';
      if (c === 'guard') return U.guard || gGuard;
      return true;
    }
    const skip = md[1].filter(([i]) => { const e = db.skills[i][5]; return !e || e === 'Elem4' || els.includes(e); }).sort((x, y) => (opts.el && db.skills[y[0]][5] === opts.el) - (opts.el && db.skills[x[0]][5] === opts.el)).map(([i, why]) => [db.skills[i][0], why]);
    const limit = Math.min(130, opts.sc || 130);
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
    // lo que ya da su tablero (magias), sus rasgos y el resto del equipo (modo equipo): no repetir esos buffs
    for (const n of U.bm || []) { const i = db.skillIdx.get(n); if (i !== undefined) for (const g of db.skills[i][3]) chosenS.set(g, Math.max(db.skills[i][4] || 1, chosenS.get(g) || 0)); }
    for (const g of U.tb || []) { chosenP.add(g); chosenS.set(g, 2); }
    if (opts.party) { for (const [g, sc] of opts.party.S || []) chosenS.set(g, Math.max(sc, chosenS.get(g) || 0)); for (const g of opts.party.P || []) chosenP.add(g); }
    // habilidades de elemento: alternar entre los elementos elegidos (no llenar todo con el primero)
    const ELX = ['Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark', 'None'];
    const byEl = {}; const order = []; let slot = -1;
    for (const i of md[0]) { const e = db.skills[i][5]; if (ELX.includes(e) && !/Shield|Wall|Resist|Armor/.test(db.skills[i][0])) { (byEl[e] = byEl[e] || []).push(i); if (slot < 0) { slot = order.length; order.push(null); } } else order.push(i); }
    const rr = []; const lists = els.filter(e => byEl[e]).map(e => byEl[e].slice());
    while (lists.some(l => l.length)) for (const l of lists) if (l.length) rr.push(l.shift());
    // los bonos del elemento (elegido o propio del personaje) van primero en los roles de daño
    const DPS_EL = els.length === 1 && ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG'].includes(mode);
    const rest = slot < 0 ? order : order.slice(0, slot).concat(order.slice(slot + 1));
    let cand = opts.el ? rr.concat(rest) : DPS_EL ? rest.slice(0, 6).concat(rr, rest.slice(6)) : (slot < 0 ? order : order.slice(0, slot).concat(rr, order.slice(slot + 1)));
    if (neutral) { // los bonos sin atributo van primero
      const nn = db.skills.map((s, i) => i).filter(i => db.skills[i][5] === 'None' && db.skills[i][2] === 'P' && !/Shield|Wall|Ensemble/.test(db.skills[i][0]) && !U.bd.includes(db.skills[i][0]));
      cand = nn.concat(cand.filter(i => !nn.includes(i)));
    }

    // ---- enfoque y enemigo ----
    const DPS = ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG'].includes(mode);
    const farm=opts.focus==='farm'||base.farm;
    const soloDmg = (farm && DPS) || (DPS && (opts.focus || 'dmg') === 'dmg');
    const I = n => db.skillIdx.get(n);
    const has = n => { const i = I(n); return i !== undefined && teach.has(i) && !U.bd.includes(n) && !(opts.insight && U.ins.includes(n)); };
    const firstOf = arr => { for (const n of arr) if (has(n)) return [I(n)]; return []; };
    const allOf = arr => arr.filter(has).map(I);
    const trTxt = JSON.stringify(U.tr || '');
    // en "Solo daño" sobran el aguante (incluido Fast Vitality) y, yendo a la Ulti, los contraataques
    // bonos atados a un elemento que este ataque no usa (ej. magia de hielo en una build sin atributo)
    const otherElement = d => { const m = /\b(Fire|Ice|Water|Thunder|Earth|Wind|Light|Dark)\b[ -]?(attribute )?(attacks?|magic|damage)/i.exec(d || ''); return !!m && !els.some(x => x.toLowerCase() === m[1].toLowerCase()); };
    const noDmg = sk => isDef(sk) || sk[0] === 'Fast Vitality' || !addsDamage(sk[8], mode) || otherElement(sk[8]);
    const front = [], defFront = [];
    const r = opts.race;
    const proc=pursuit(ark,ctx), procCrit=proc==='crit'||proc==='ice';
    const sumTag=k=>gearTags.reduce((v,t)=>v+(t[0]===k?t[2]:0),0);
    const cast0=Math.min(80,num('castBase',80)+Math.max(0,-sumTag('cast')));
    const types=r?[r,...Object.keys(RACE_GROUP).filter(g=>RACE_GROUP[g].includes(r))]:[];
    const targetNames=types.flatMap(x=>mode==='MAG'?[x+' Geyser']:[x+' Slayer',x+' Buster']);
    const sourceText=[traits,...[w1,w2,armor,...accs].filter(Boolean).map(i=>i[10]),ark?.[2]].join(' ').toLowerCase();
    const covered=!!r&&(!!opts.antiReady||targetNames.some(n=>innate.includes(n)||sourceText.includes(n.toLowerCase()))||
      (len&&!!opts.elemWeak));
    const amplifier=n=>/^(Magic Snipe|Anti- ?Type (Boost|Breakthrough.*))$/i.test(n);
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
    const dropped = [], notes = [];
    const caster = ['MAG', 'HEAL', 'SUPPORT'].includes(mode);
    if (caster && !soloDmg) front.push(...allOf(['Goddess Kiss', "Archangel's Blessing", 'Pose of Honor']));
    else cand = cand.filter(i => !isMpRec(db.skills[i]));
    // daño físico que escala con INT
    if (['HYB', 'PHYS', 'ULTI', 'BREAK'].includes(mode) && (dmg === 'hyb' || mode === 'HYB' || /INT/.test(U.scal || ''))) front.push(...allOf(['Thaumaturgy Ring +', 'Thaumaturgy Ring']).filter(i => !U.bd.includes(db.skills[i][0])));
    if (/not be interrupted|can't be interrupted/i.test(trTxt)) { const i = I('Immovable Object'); cand = cand.filter(x => x !== i); if (md[0].includes(i)) skip.unshift(['Immovable Object', 'su rasgo ya hace que no lo interrumpan']); }
    if (farm) front.push(...(db.meta.farm || []).filter(i => teach.has(i) && !U.bd.includes(db.skills[i][0])));
    if (soloDmg) {
      cand = cand.filter(i => { if (noDmg(db.skills[i]) && !/Thaumaturgy/.test(db.skills[i][0])) { if (teach.has(i)) dropped.push(db.skills[i][0]); return false; } return true; });
      // completar con más habilidades de daño que enseñen sus arcas
      const extra = [...teach.keys()].filter(i => !cand.includes(i) && !front.includes(i) && isOff(db.skills[i], mode) && !noDmg(db.skills[i]) && !U.bd.includes(db.skills[i][0]) && !/Thaumaturgy/.test(db.skills[i][0]))
        .sort((x, y) => val(db.skills[y]) - val(db.skills[x]));
      cand = cand.concat(extra);
    } else cand = defFront.concat(cand);
    cand = front.concat(cand.filter(i => !front.includes(i)));
    cand = cand.filter((i, k) => cand.indexOf(i) === k);
    // magias que suben INT para el mago (si nadie del grupo ni su tablero ya las da)
    if (mode === 'MAG') cand = cand.concat(allOf(['Grand Aura', 'Aura Phaser']));
    // topes: si su rasgo ya le da un tope enorme, los Breakthrough rinden poco; van al final
    const capTr = Math.max(0, ...(trTxt.match(/damage cap \+[\d,]+/gi) || []).map(x => +x.replace(/\D/g, '')));
    if (capTr >= 30000) { const bt = cand.filter(i => /damage cap/i.test(db.skills[i][8]) && !/\+\d+%/.test(db.skills[i][8])); /* solo las que ÚNICAMENTE suben tope */ cand = cand.filter(i => !bt.includes(i)).concat(bt); notes.push('Su rasgo ya sube mucho el tope de daño: las habilidades que solo suben el tope quedan al final.'); }
    // insight desbloqueado: lo que da ya lo tiene
    if (opts.insight) cand = cand.filter(i => { if (U.ins.includes(db.skills[i][0])) { if (teach.has(i)) skip.unshift([db.skills[i][0], 'ya la da su Insight']); return false; } return true; });
    // lo que el jugador fijó o sacó a mano
    const ban = new Set((lock.ban || []).map(I).filter(x => x !== undefined));
    const forced = (lock.skills || []).map(I).filter(x => x !== undefined);
    for (const f of forced) if (!teach.has(f)) warn.push(`${db.skills[f][0]} no la enseña ninguna de tus arcas marcadas.`);
    cand = forced.filter(f => teach.has(f)).concat(cand.filter(i => !ban.has(i) && !forced.includes(i)));
    if (r) cand = cand.filter(i => { const bad = new RegExp('non-' + r + ' type', 'i').test(db.skills[i][8]); if (bad && teach.has(i)) skip.unshift([db.skills[i][0], 'no sirve contra ' + r]); return !bad; });
    // DP de mochila 0/1: el estado combina SC usados y máscara de espacios gratuitos.
    // Cada transición parte de la fila anterior. Los pesos son preferencias, no DPS.
    const fss = [], slots = opts.fss === false ? [] : [7,12,20];
    const sustain = caster && (ctx.long||seconds>90) && !ctx.external;
    const pool = new Set(cand);
    const extraNames = ['Magic Aura','Mad Mage','Staff Boost','Staff High Boost','Robe Boost','Robe Boost +','Robe High Boost +','Advanced Aim: Vitals','Critical Up','Critical Up II','Giant Purge','Giant Purge II','Giant Purge III','Spell Linkage','Reinforce','INT Plus'];
    if (mode==='MAG') allOf(extraNames).forEach(i=>pool.add(i));
    if (caster && !ctx.external && (ctx.long || ctx.waves)) allOf(['MP Up MAX','MP Up III','Goddess Kiss',"Archangel's Blessing",'Pose of Honor','Ale of Honor']).forEach(i=>pool.add(i));
    if (ctx.waves && !caster) allOf(['Pose of Glory']).forEach(i=>pool.add(i));
    if (ctx.breaker && !caster) allOf(['Breaker','Breaker II']).forEach(i=>pool.add(i));
    if(DPS&&r) allOf(['Anti- Type Boost',...(mode==='MAG'?['Magic Snipe']:[]),...targetNames]).forEach(i=>pool.add(i));
    if(proc) allOf(['Extra Attack Boost',...(procCrit?['Critical Up','Critical Up II','Critical Up III','Ardor','Auto Critical']:[])]).forEach(i=>pool.add(i));
    if(caster) allOf(['High Level Magic Chant',...(sustain?['MP Up','MP Up II','MP Up IV','Arcane Up','Arcane Up II','Arcane Up III','Arcane Up IV']:[])]).forEach(i=>pool.add(i));
    const castGain=i=>Number(/Casting speed \+(\d+)% for all magic/i.exec(db.skills[i][8])?.[1]||0);
    function merit(i) {
      const [n,c,k,groups,,el,,,d='']=db.skills[i];
      if (!teach.has(i)||ban.has(i)||!has(n)||check(i)||c<=0||U.bm.includes(n)) return 0;
      if (el==='Elem4' && !els.some(e=>['Fire','Ice','Earth','Thunder'].includes(e))) return 0;
      if (ctx.solo && /other all(?:y|ies)|allies? (?:alive|are)|another ally/i.test(d)) return 0;
      if (!ctx.boss && /boss monster|giant purge/i.test(n+' '+d)) return 0;
      if (!ctx.weak && /weak point|attribute weakness/i.test(d)) return 0;
      if (!ctx.broken && /during break|in break|in faint/i.test(d)) return 0;
      if (!ctx.adds && /when defeating|upon defeating|defeat an enemy/i.test(d)) return 0;
      if (!ctx.waves && /battle end|wave end/i.test(d)) return 0;
      if (targetNames.includes(n)) return covered?0:68*(1-.75*capped);
      if (/ (Geyser|Slayer|Buster)$/.test(n)&&!forced.includes(i)&&!/^Demon Slayers/.test(n)) return 0;
      if (amplifier(n)) return r&&DPS&&(mode==='MAG'||n!=='Magic Snipe')?25*(1-.8*capped):0;
      if (/^Extra Attack Boost/.test(n)) return proc?22:0;
      if (/^(Critical Up|Ardor$|Auto Critical$)/.test(n)){
        if(!canCrit||num('critBase')+sumTag('crit')>=100)return 0;
        if(procCrit)return (n==='Ardor'&&ctx.long?8:15)+c*(1+capped);
      }
      if(castGain(i))return caster&&(!len||seconds>num('buffTime',3600)||!num('buffTime',3600))?Math.min(80-cast0,castGain(i))*1.4:0;
      if (n==='Magic Aura' && ctx.noAura) return 0;
      if (n==='Goddess Kiss') return sustain && !ctx.auto ? 75 : 0;
      if (/^(Archangel's Blessing|Ale of Honor|Pose of Honor)$/.test(n)) return caster && !ctx.external && (n==='Pose of Honor'?ctx.adds:ctx.waves) ? (n==='Ale of Honor'?9:36) : 0;
      if (/^MP Up/.test(n)) return sustain ? 3+Number(/MP \+(\d+)/.exec(d)?.[1]||c)*1.6 : 0;
      if (mode==='MAG'&&sustain&&/^Arcane Up/.test(n))return 9+c*3;
      if (n==='Pose of Glory') return ctx.adds && /^(PHYS|HYB|BREAK)$/.test(mode)?30:0;
      if (ctx.breaker && /break (?:power|value)|^Breaker/i.test(n+' '+d) && !caster) return 65;
      if (ctx.farm && db.meta.farm.includes(i) && (!caster || !/SCT|movement/i.test(d))) return 32;
      if (soloDmg && /^(Fast Speed|Skald|Backfire|Moonlight|Fast Recast|High Level Magic Chant)/.test(n)) return 0;
      if (mode==='MAG') {
        if (otherElement(d)||/physical attack and Special|movement speed|SCT|when near death|close to death/i.test(d)) return 0;
        if (n==='Magic Aura') {
          const demand=num('mpCost',9999)*Math.ceil(seconds/(num('interval',600)||6));
          const supply=(U.st?.[1]||0)*(1+num('regenPct')*seconds/1000)+num('regenFlat',9999)*seconds/10;
          return (1-capped)*(sustain?(ctx.auto||demand*1.5>supply?0:24):64);
        }
        if (n==='Magic Snipe' && !r) return 0;
        if (/^Critical Up|Aim: Vitals/.test(n) && !canCrit) return 0;
        if (soloDmg && !(k==='P' && (/^(Magic Up|Arcane Up|INT Plus|Critical Up|Advanced Aim: Vitals|Aim: Vitals|Giant Purge|Staff (?:High |Mega )?Boost|Robe (?:High )?Boost|Spell Linkage|Mad Mage|Reinforce|Magic Snipe|No-Attribute Attack Raise)/i.test(n) || /(?:magic(?:al)? (?:attack )?(?:damage|power)|attack magic (?:damage|power)|^INT|^no-attributes? attack damage) \+/i.test(d) || (r && front.includes(i) && /Geyser/.test(n))))) return 0;
      } else if (soloDmg && noDmg(db.skills[i]) && !front.includes(i) && !/Thaumaturgy/.test(n)) return 0;
      let w=4+Math.min(30,Math.max(1,val(db.skills[i])*c)) + (front.includes(i)?13:0);
      if (ctx.boss && /^Giant Purge/.test(n)) w+=14;
      if (ctx.long && /Spell Linkage/.test(n)) w+=16;
      if (ctx.scenario==='TIME_ATTACK' && /battle start|at the start of battle|initial/i.test(d)) w+=16;
      if (ctx.speed && /battle start|at the start of battle/i.test(d)) w+=14;
      if (!soloDmg && isDef(db.skills[i])) w+=ctx.solo?22:6;
      if (!DPS) w+=Math.max(0,25-cand.indexOf(i));
      if(DPS&&capped){
        if(/damage cap|damage limit/i.test(d))w*=1+2*capped;
        else if(/damage \+|^Magic Up|^Attack Up/i.test(n+' '+d))w*=1-.85*capped;
        if(/restore.*SCT|recover.*SCT/i.test(d)&&mode!=='MAG')w+=18*capped;
      }
      if(mode==='SUPPORT'&&/all allies/i.test(d))w+=ctx.long?16:8;
      return w;
    }
    const candidates=[...pool].map(i=>[i,merit(i)]).filter(x=>x[1]>0)
      .sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    const stride=limit+1, size=stride*(1<<slots.length);
    // Las exclusiones de buffs se vuelven a comprobar al aplicar cada solución.
    // Si dos elecciones chocan se elimina la incompatible y se vuelve a resolver.
    function solve(list) {
      let dp=Array(size); dp[0]={value:0,prev:null};
      for(const [i,w] of list) {
        const cost=db.skills[i][1], next=dp.slice();
        const value=w+(forced.includes(i)?10000:0);
        for(let j=0;j<size;j++){
          const prev=dp[j]; if(!prev) continue;
          const mask=Math.floor(j/stride), v=prev.value+value;
          const put=(p,slot)=>{if(!next[p] || next[p].value<v) next[p]={value:v,prev,i,slot};};
          if(j%stride+cost<=limit) put(j+cost,-1);
          for(let k=0;k<slots.length;k++) if(cost<=slots[k] && !(mask&(1<<k))){
            put(j+stride*(1<<k),k); break; // siempre preferir el espacio libre más pequeño
          }
        }
        dp=next;
      }
      let best=0;
      dp.forEach((x,j)=>{if(x&&(x.value>dp[best].value || (x.value===dp[best].value && j%stride<best%stride))) best=j;});
      const path=[];
      for(let a=dp[best];a.prev;a=a.prev) path.push(a);
      return path.reverse();
    }
    const baseP=[...chosenP], baseS=[...chosenS];
    for(;;){
      const path=solve(candidates), conflicts=new Set();
      let anti=covered, casting=cast0;
      const provider=path.find(x=>targetNames.includes(db.skills[x.i][0]));
      for (const {i,slot} of path) {
        const name=db.skills[i][0];
        if((targetNames.includes(name)&&anti)||(amplifier(name)&&!covered&&!provider)||(castGain(i)&&casting>=80)){conflicts.add(i);continue;}
        if(check(i)){conflicts.add(i);continue;}
        add(i);
        if(targetNames.includes(name))anti=true;
        casting+=castGain(i);
        if(slot>=0){
          const [n,sc,,,,,,,d]=db.skills[i];total-=sc;
          fss.push({i,max:slots[slot],n,sc,arks:teach.get(i).slice(0,2),d});
        }
      }
      if(!conflicts.size) break;
      for(let j=candidates.length-1;j>=0;j--) if(conflicts.has(candidates[j][0])) candidates.splice(j,1);
      chosen.length=fss.length=total=0; chosenP.clear(); chosenS.clear();
      baseP.forEach(g=>chosenP.add(g));baseS.forEach(([g,v])=>chosenS.set(g,v));
    }
    fss.sort((a,b)=>a.max-b.max);
    for(const i of forced) if(!chosen.includes(i)) warn.push('⚠ '+db.skills[i][0]+' ×');

    const cut = { remove: [], left: total }; // la lista ya se arma con su SC
    // cresta
    const crest = pickCrest(db, U, mode, dmg, els, ctx, own);
    if (crest.none) warn.push('No marcaste ninguna cresta.');
    // insight
    const insHas = chosen.filter(i => U.ins.includes(db.skills[i][0])).map(i => db.skills[i][0]);
    const rows = chosen.filter(i => !fss.some(f => f.i === i)).map(i => ({ n: db.skills[i][0], sc: db.skills[i][1], arks: teach.get(i).slice(0, 2), d: db.skills[i][8] }))
      .sort((a, b) => a.n.localeCompare(b.n, 'en', { sensitivity: 'base' }));
    let acc = 0; rows.forEach(r => { acc += r.sc; r.acc = acc; });


    // ---------- stats (aprox.): sin buffs y en combate ----------
    // Lee los % de: equipo, arca, habilidades elegidas, pasivas del tablero, Insight (si lo tiene) y rasgos.
    // "Arma equipada STR +200%" multiplica solo el stat del arma; lo que depende de la pelea (stacks, cerca de la muerte...) va aparte.
    const SK6 = ['hp', 'mp', 'str', 'def', 'int', 'mnd'], SKU = ['HP', 'MP', 'STR', 'DEF', 'INT', 'MND'];
    const base6 = (U.st || [0, 0, 0, 0, 0, 0]).slice();
    const pieceStats = it => it ? it[6].map(v => v || 0) : [0, 0, 0, 0, 0, 0];
    const wStat = [w1, w2].reduce((a, it) => a.map((v, k) => v + pieceStats(it)[k]), [0, 0, 0, 0, 0, 0]);
    const aStat = pieceStats(armorIt);
    const flat = [0, 0, 0, 0, 0, 0], pctS = [0, 0, 0, 0, 0, 0], condS = [0, 0, 0, 0, 0, 0], wMul = [0, 0, 0, 0, 0, 0], aMul = [0, 0, 0, 0, 0, 0];
    const condSrc = [];
    for (const it of [w1, w2, armorIt, ...accs].filter(Boolean)) it[6].forEach((v, k) => flat[k] += v || 0);
    const crestStr = db.crests.stats[crest.name] || '';
    for (const m of crestStr.matchAll(/(HP|MP|STR|DEF|INT|MND) ([\d.]+)/g)) flat[SK6.indexOf(m[1].toLowerCase())] += +m[2].replace(/\./g, '');
    const addPct = (code, conds, pct) => { if(!condFactor(conds,ctx)) return; const k = SK6.indexOf(code); if (k >= 0 && pct) (conds.includes('x') ? condS : pctS)[k] += pct; };
    for (const it of [w1, w2, armorIt, ...accs].filter(Boolean)) for (const tg of it[11]) addPct(tg[0], tg[1], tg[2]);
    if (ark) for (const tg of ark[4]) addPct(tg[0], tg[1], tg[2]);
    const GEARCOND = /(?:when )?(?:equipped with )?only one weapon|one weapon is equipped/i;
    const BATTLE = /\bwhen\b|\bwhile\b|\bif\b|for each|stack|chance|after|close to death|near death|during|each time|every \d|per (?:hit|ally|enemy)|is full|at max|wave|battle start|defeat/i;
    function readStats(text, who) {
      for (const piece of String(text).split(/(?<=\.)\s+|\/\s+/)) {
        let p = piece;
        let gearOk = true;
        if (GEARCOND.test(p)) { gearOk = !w2; p = p.replace(GEARCOND, ''); }
        if (/clothes (?:are )?equipped|clothes equipped/i.test(p)) gearOk = gearOk && !!armorIt && armorIt[3] === 'cloth';
        if (/armor (?:is )?equipped|armor equipped/i.test(p) && !/equipped weapon/i.test(p)) gearOk = gearOk && !!armorIt && armorIt[3] === 'armor';
        if (/robes? (?:is |are )?equipped/i.test(p)) gearOk = gearOk && !!armorIt && armorIt[3] === 'robe';
        if (!gearOk) continue;
        const battle = BATTLE.test(p.replace(/battle end[^.]*/i, '').replace(/when (?:clothes|armor|robes?) (?:is |are )?equipped,?|(?:clothes|armor|robes?) equipped:?/gi, ''));
        const stackN = +((p.match(/(?:up to|max(?:imum)?(?: of)?)\s*(\d+)\s*(?:times|stacks)?/i) || [])[1] || 0);
        // "Equipped weapon STR +200%/ armor DEF +200%": multiplica solo esa pieza
        for (const m of p.matchAll(/(equipped weapon|weapon|armor)\s+((?:HP|MP|STR|DEF|INT|MND)(?:\s*(?:and|\/|,)\s*(?:HP|MP|STR|DEF|INT|MND))*)\s*\+(\d+)%/gi)) {
          const tgt = /armor/i.test(m[1]) ? aMul : wMul;
          for (const st of m[2].split(/\s*(?:and|\/|,)\s*/)) { const k = SKU.indexOf(st.toUpperCase()); if (k >= 0) (battle ? null : tgt)[k] += +m[3]; }
        }
        const rest = p.replace(/(equipped weapon|weapon|armor)\s+(?:HP|MP|STR|DEF|INT|MND)[^%]*%/gi, '');
        for (const m of rest.matchAll(/\b((?:HP|MP|STR|DEF|INT|MND)(?:\s*(?:and|\/|,)\s*(?:HP|MP|STR|DEF|INT|MND))*)\s*\+(\d+)%/g)) {
          if (/enem|all allies'|ally's|single ally/i.test(p) && !/self|own|unit's/i.test(p)) continue; // efectos sobre otros
          let v = +m[2]; if (battle && stackN > 1 && /stack|for each|each time/i.test(p)) v *= stackN;
          for (const st of m[1].split(/\s*(?:and|\/|,)\s*/)) { const k = SKU.indexOf(st.toUpperCase()); if (k < 0) continue; (battle ? condS : pctS)[k] += v; }
          if (battle) condSrc.push(`${who}: ${p.trim().slice(0, 140)}`);
        }
      }
    }
    for (const i of chosen) readStats(db.skills[i][8], db.skills[i][0]);
    for (const n of U.bd) { const i = db.skillIdx.get(n); if (i !== undefined && db.skills[i][2] === 'P') readStats(db.skills[i][8], n); }
    if (opts.insight) for (const n of U.ins) { const i = db.skillIdx.get(n); if (i !== undefined) readStats(db.skills[i][8], n); }
    for (const tr of U.tr || []) readStats(tr[1], tr[0]);
    const gearFlat = flat.map((v, k) => v + wStat[k] * wMul[k] / 100 + aStat[k] * aMul[k] / 100);
    const fin6 = base6.map((b, k) => Math.round((b + gearFlat[k]) * (1 + pctS[k] / 100)));
    const stats = { base: base6, gear: gearFlat.map(Math.round), pct: pctS, cond: condS, wMul, aMul, final: fin6, condSrc: [...new Set(condSrc)].slice(0, 12),
      battle: (buffPct, withCond) => base6.map((b, k) => Math.round((b + gearFlat[k]) * (1 + (pctS[k] + (withCond ? condS[k] : 0) + ([2, 3, 4, 5].includes(k) ? buffPct : 0)) / 100))) };
    // ---------- potencia: un número para comparar builds del mismo rol (no es daño real) ----------
    const skillPow = chosen.reduce((t, i) => t + (isOff(db.skills[i], mode) || ['HEAL', 'SUPPORT', 'TANK'].includes(mode) ? val(db.skills[i]) * db.skills[i][1] : 0), 0);
    const mainK = { MAG: 4, HEAL: 5, SUPPORT: 5, TANK: 3, HYB: 4 }[mode] || 2;
    const trPow = (U.tr || []).reduce((t, tr) => t + [...String(tr[1]).matchAll(/(?:damage|STR|INT|MND|healing)[^.+]{0,20}\+(\d+)%/gi)].reduce((a, m) => a + Math.min(+m[1], 300), 0), 0);
    const power = Math.round((G.total + (ark ? arkScore(ark, ctx) : 0)) * 2 + skillPow * 3 + fin6[mainK] / 20 + trPow * 1.5);
    // ---------- cómo jugarla ----------
    const A = U.atk || {}, play = [];
    const skl = ['skill1', 'skill2', 'skill3'].filter(k => A[k]).map(k => A[k]);
    const elOf = a => [a[1], ...(a[2] || [])].filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1).replace('Noattribute', 'None'));
    const fav = els.length ? skl.filter(a => elOf(a).some(e => els.includes(e))) : skl;
    if (mode === 'ULTI' && A.special) play.push(`Llená la barra y tirá el especial ${A.special[0]} apenas esté lista; usá ${skl.map(a => a[0]).join(', ') || 'las técnicas'} para cargarla mientras tanto.`);
    if (['PHYS', 'HYB', 'BREAK'].includes(mode) && skl.length) play.push(`Técnicas: ${(fav.length ? fav : skl).map(a => `${a[0]} (${elOf(a).join('/') || 'sin atributo'})`).join(', ')}. Usalas apenas se recarguen; si el enemigo es débil a un elemento, priorizá la de ese elemento.`);
    if (mode === 'BREAK') play.push('Su trabajo es romper la guardia: cuando el jefe quede en Break, que los atacantes tiren todo (técnicas y especiales).');
    if (mode === 'MAG') play.push(`Llevá magias de ataque de ${els.length ? els.map(e => ELN[e]).join(' o ') : 'su elemento'} y dejalas en automático; ${A.special ? 'el especial ' + A.special[0] + ' tiralo cuando el jefe quede en Break o con debuffs.' : ''}`.trim());
    if (mode === 'HEAL') play.push('Llevá curas en área y regeneración; dejá la IA en automático y mirá que nadie quede bajo de HP antes de los golpes fuertes del jefe.');
    if (mode === 'SUPPORT') play.push('Antes del golpe fuerte del jefe tirá los buffs (Phasers) y los debuffs al jefe; renovalos cuando se terminen.');
    if (mode === 'TANK') play.push('Ponete delante del jefe para atraer su atención; si tiene Guard, usalo en los golpes fuertes.');
    if (soloDmg && DPS) play.push('Va con "Solo daño": necesita que alguien del equipo cure o aguante.');
    if (opts.race) play.push(`Contra ${opts.race}: lleva su killer si tus arcas lo enseñan; las técnicas pegan más contra esa raza.`);
    const partyOut = { S: [], P: [] };
    for (const i of chosen) { const [n, sc, k, groups, scope, , , , d] = db.skills[i]; for (const g of groups) { if (k === 'M' && scope >= 2) partyOut.S.push([g, scope]); if (k === 'P' && /all allies/i.test(d)) partyOut.P.push(g); } }
    const selected=chosen.map(i=>db.skills[i][0]);
    const crit=Math.min(100,Math.max(0,num('critBase')+sumTag('crit')+chosen.reduce((t,i)=>t+Number(/^Critical hit rate \+(\d+)%/i.exec(db.skills[i][8])?.[1]||0),0)));
    const speed=Math.min(80,cast0+chosen.reduce((t,i)=>t+castGain(i),0));
    const cost=Math.ceil(num('mpCost',9999)*([...innate,...selected].includes('Magic Aura')?1.5:1));
    const maxMP=fin6[1], tick=Math.floor(maxMP*num('regenPct')/100+num('regenFlat',9999));
    let mp=maxMP,casts=0,attempts=0,next=10;
    if(cost&&mode==='MAG')for(let sec=0;sec<seconds;sec+=Math.max(1,num('interval',600)||6)){
      while(next<=sec){mp=Math.min(maxMP,mp+tick);next+=10;}
      attempts++;if(mp>=cost){mp-=cost;casts++;}
    }
    const duration=num('buffTime',3600)*(ark?.[0]==='Vell=de=Org'&&opts.extendOK?1.5:1);
    const analysis={effective:hit&&ceiling?Math.min(hit,ceiling):0,seconds,proc,crit,canCrit,speed,covered,anti:covered||selected.some(n=>targetNames.includes(n)),len,duration,casts,attempts,cost,tick,
      extra:proc&&num('procPct',1000)?+(num('procPct',1000)*(proc==='earth'?1:crit/100)*(proc==='ice'?1-num('iceRes')/100:1)*(selected.includes('Extra Attack Boost')?1.1:1)).toFixed(2):null};
    return { analysis, ctx, stats, power, play, notes, partyOut, chosenIdx: chosen.slice(), fss, subs, why, want, dropped: dropped.filter(n => !chosen.some(i => db.skills[i][0] === n)).slice(0, 12), soloDmg, unit: U, mode, dmg, els, ark, w1, w2, armor: armorIt, accs, crest, rows, total, limit, cut, skip: dedupe(skip).slice(0, 10), insight: insHas, warn };
  }
  // ---------- 3 versiones parecidas: cambia el arca y alguna pieza ----------
  function versions(db, unitName, mode, own, opts) {
    const first = build(db, unitName, mode, own, opts), out = [first];
    const alt = (arks, items) => {
      const r = build(db, unitName, mode, own, { ...opts, wishlist: false, excludeArks: (opts.excludeArks || []).concat(arks.filter(Boolean).map(x => x[0])), excludeItems: (opts.excludeItems || []).concat(items.filter(Boolean).map(x => x[0])) });
      r.want = first.want;
      const key = x => [x.ark, x.w1, x.w2, x.armor, ...x.accs].map(p => p ? p[0] : '').join('|');
      if (r.w1 && r.ark && !out.some(x => key(x) === key(r))) out.push(r);
    };
    alt([first.ark], [first.accs[1]]);
    alt([first.ark, out[1] && out[1].ark], [first.w1, first.accs[0]]);
    if (out.length < 3) alt([first.ark, out[1] && out[1].ark], [first.accs[0], first.armor]);
    return out;
  }

  // ---------- equipos: uno o varios escuadrones ----------
  const ENSEMBLE = { Fire: 'Fire Ensemble', Ice: 'Ice Ensemble', Earth: 'Stone Ensemble', Thunder: 'Thunder Ensemble', Light: 'Holy Ensemble', Dark: 'Shadow Ensemble', None: 'No-attribute Ensemble' };
  function buildTeam(db, squads, own, common) {
    common = common || {};
    const out = { squads: [], warn: [] };
    const seen = new Map();
    squads.forEach((sq, si) => sq.forEach(m => { const U = db.unitBy.get(m.unit); if (!U) return; const k = U.c || U.n; if (seen.has(k) && seen.get(k).sq !== si) out.warn.push(`${seen.get(k).n} y ${U.n} son variantes de ${k}: no pueden ir en escuadrones distintos.`); else if (seen.has(k)) out.warn.push(`${seen.get(k).n} y ${U.n} son el mismo personaje (${k}).`); else seen.set(k, { n: U.n, sq: si }); }));
    for (const sq of squads) {
      const members = sq.filter(m => db.unitBy.get(m.unit));
      const runOnce = extra => { const party = { S: [], P: [] }; const result=[];
        // Resolve party-wide buffs first while preserving display and lock indices.
        const priority=m=>m.mode==='SUPPORT'?2:m.mode==='HEAL'?1:0;
        members.map((m,k)=>({m,k})).sort((a,b)=>priority(b.m)-priority(a.m)).forEach(({m,k})=>{ const opts = { ...common, ...m.opts, lock: { ...(m.opts && m.opts.lock || {}), skills: [...((m.opts && m.opts.lock && m.opts.lock.skills) || []), ...((extra[k]) || [])] }, party }; const r = build(db, m.unit, m.mode, own, opts); party.S.push(...r.partyOut.S); party.P.push(...r.partyOut.P); result[k]=r; }); return result; };
      let res = runOnce({});
      // habilidades de grupo: si 2 o más pegan con el mismo elemento (o van al especial), las llevan juntos
      const extra = {}, notes = [];
      const teachAll = n => { const i = db.skillIdx.get(n); return i !== undefined && db.arks.some(a => own.arks.has(a[0]) && a[3].includes(i)); };
      const dps = res.map((r, k) => ['PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG'].includes(r.mode) ? k : -1).filter(k => k >= 0);
      for (const [el, sk] of Object.entries(ENSEMBLE)) {
        const ks = dps.filter(k => res[k].els.includes(el));
        if (ks.length >= 2 && teachAll(sk)) { ks.slice(0, 4).forEach(k => (extra[k] = extra[k] || []).push(sk)); notes.push(`${sk}: la llevan ${ks.map(k => res[k].unit.n).join(' y ')} (pegan con ${ELN[el]}).`); }
      }
      const ul = dps.filter(k => res[k].mode === 'ULTI');
      if (ul.length >= 2 && teachAll('Legend of Heroes')) { ul.forEach(k => (extra[k] = extra[k] || []).push('Legend of Heroes')); notes.push('Legend of Heroes: la llevan los que van al especial.'); }
      const ph = dps.filter(k => ['PHYS', 'HYB'].includes(res[k].mode));
      if (ph.length >= 2 && teachAll('Order of the Black Knights')) { ph.forEach(k => (extra[k] = extra[k] || []).push('Order of the Black Knights')); notes.push('Order of the Black Knights: la llevan los de técnicas.'); }
      if (common.race === 'God' && dps.length >= 2 && teachAll('Demon Slayers')) { dps.forEach(k => (extra[k] = extra[k] || []).push('Demon Slayers')); notes.push('Demon Slayers: contra Dioses, la llevan los atacantes.'); }
      if (Object.keys(extra).length) res = runOnce(extra);
      // sinergias de rasgos: uno pone un estado y otro pega más contra enemigos con ese estado
      const ST = ['Poison', 'Burn', 'Freeze', 'Paralysis', 'Blind', 'Silence', 'Stun', 'Sleep', 'Curse', 'Bleed', 'Weakness', 'Break', 'debuff'];
      const gives = r => ST.filter(x => new RegExp('(inflict|apply|applies|cause|give)[^.]{0,40}' + x, 'i').test(JSON.stringify(r.unit.tr) + ' ' + r.rows.map(y => y.d).join(' ')));
      const wants = r => ST.filter(x => new RegExp('(against|enemies with|enemy (is|has)|afflicted|in )[^.]{0,25}' + x, 'i').test(JSON.stringify(r.unit.tr)));
      res.forEach(a => res.forEach(b => { if (a === b) return; for (const x of gives(a)) if (wants(b).includes(x)) notes.push(`Sinergia: ${a.unit.n} pone ${x} y ${b.unit.n} pega más contra enemigos con ${x}.`); }));
      const roles = res.map(r => r.mode);
      const w = [];
      if (members.length >= 3 && !roles.includes('HEAL') && !roles.includes('SUPPORT')) w.push('Nadie cura ni da apoyo: si el jefe pega fuerte, sumá un curandero o elegí "Daño y aguante".');
      if (members.length >= 3 && !roles.includes('TANK') && !res.some(r => !r.soloDmg)) w.push('No hay tanque y todos van a solo daño: alguien tiene que aguantar.');
      // buffs de grupo que ya da un compañero
      const shared = [];
      res.forEach((r, k) => r.partyOut.S.forEach(([g]) => shared.push(`${g.toLowerCase()} (${r.unit.n})`)));
      out.squads.push({ members: res, notes, warn: w, shared: [...new Set(shared)] });
    }
    return out;
  }
  function dedupe(arr) { const s = new Set(); return arr.filter(([n]) => !s.has(n) && s.add(n)); }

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
        case 'MAG': return [elD,ctx.weak?'Magic Weak Point Boost':null,...(ctx.wtypes.includes('staff')?['Staff Boost','Staff Boost LB']:[]),'INT Up'];
        case 'HEAL': return ['Boost Healing', 'Healing LB', 'Boost Healing Magic Casting Speed'];
        case 'SUPPORT': return ['Boost Healing', 'Healing LB', 'Cut Magic Damage Taken'];
        case 'TANK': return ctx.atype === 'armor' ? ['Armor Cut Physical Damage Taken', 'Cut Special Damage Taken', 'HP Up'] : ['Cut Special Damage Taken', 'HP Up', 'DEF Up'];
      }
      return ['STR Up', 'HP Up', 'DEF Up'];
    };
    const order = CREST_ORDER[mode] || CREST_ORDER[dmg] || CREST_ORDER.phys;
    const owned = new Set([...own.crests]);
    // solo crestas marcadas: primero las recomendadas para el rol, después cualquier otra que tenga
    const list = order.concat(Object.keys(db.crests.stats).filter(c => !order.includes(c))).filter(c => owned.has(c));
    if (!list.length) return { name: '—', traits: [], stats: '', owned: false, none: true };
    let best = null;
    list.forEach((c, k) => {
      const w = want(c).filter(Boolean); const p = pool(c);
      const ok=[...new Set(w)].filter(t=>p.has(t)&&(!/Weak Point/.test(t)||ctx.weak)).slice(0,3);
      const sc = ok.length * 10 - k;
      if (!best || sc > best.sc) best = { sc, name: c, traits: ok, stats: db.crests.stats[c], owned: true };
    });
    return best;
  }

  // puntaje de cualquier pieza para un personaje (para el buscador de otras armas/equipo)
  function rateItems(db, U, items, ctx) { return items.map(it => [scoreItem(U, it, { ...ctx, wtypes: it[2] === 'weapon' ? [it[3]] : ctx.wtypes, atype: it[2] === 'attire' ? it[3] : ctx.atype }), it]); }
  function rateArks(db, arks, ctx) { return arks.map(a => [tagScore(a[4], ctx) + ({ UR: 2, LR: 2, SSR: 1 }[a[1]] || 0), a]); }
  // ---------- inventario híbrido: completa con el catálogo solo lo que falta ----------
  function augment(db, unitName, mode, own, opts) {
    const U = db.units.find(u => u.n === unitName);
    const out = { arks: new Set(own.arks), items: new Set(own.items), crests: new Set(own.crests) };
    let lock = { ...(opts.lock || {}) };
    for (const type of ['weapon', 'attire', 'accessory']) {
      const all = db.items.filter(it => it[2] === type && canEquip(U, it));
      const mine = all.filter(it => own.items.has(it[0]));
      if (db.items.some(it=>it[2]===type && own.items.has(it[0]))) continue;
      all.forEach(it => out.items.add(it[0]));

    }
    if (!Object.keys(db.crests.stats).some(c => own.crests.has(c))) Object.keys(db.crests.stats).forEach(c => out.crests.add(c));
    const catalog = () => db.arks.forEach(a => out.arks.add(a[0]));
    if (!db.arks.some(a => own.arks.has(a[0]))) catalog();

    return { own: out, opts: { ...opts, lock } };
  }

  const api = { augment, versions, rateItems, rateArks, buildTeam, RACES, RACE_GROUP, ROLE, ALL_MODES, availableModes, ES, ELES, makeDB, build, canEquip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LCE = api;
})(typeof window !== 'undefined' ? window : globalThis);
