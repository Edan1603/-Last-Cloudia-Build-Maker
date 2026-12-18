"""Genera los datos compactos de la página (todas las unidades, arcas, equipo y habilidades SC)
a partir de lc_goldmine_raw.json (export de lastcloudia-goldmine.com, 17/12/2026).
Reusa las reglas del revisor de las 38 builds (rebuild/check.py, fam2.py, roles.py, crests.py)."""
import json, re, sys, os, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fam2 import family, fam_key, BUFF_GROUP, PARTY, FARM
import roles, crests

R = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'lc_goldmine_raw.json'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data') + '/'

def last(e):
    if not e: return None
    if isinstance(e, dict) and ('effectCodes' in e or 'origEffect' in e): return e
    if isinstance(e, dict):
        ks = sorted(e.keys(), key=lambda k: int(k) if str(k).isdigit() else 0)
        return e[ks[-1]] if ks else None
    if isinstance(e, list): return e[-1] if e else None

def desc(e):
    l = last(e)
    return ((l or {}).get('origEffect') or {}).get('description', '') or ''

def codes(e):
    l = last(e)
    return (l or {}).get('effectCodes') or []

# ---------- habilidades ----------
SKID = {}
byname = collections.defaultdict(list)
for s in R['SK']:
    SKID[str(s['_id'])] = s
    byname[s['name']].append(s)

def skill_ids(s):
    out = []
    for ec in codes(s.get('effect')):
        ef = ec.get('effects') or []
        bid = (ec.get('extraParams') or {}).get('buffID') or (ec.get('extraParams') or {}).get('buffId')
        if bid:
            if 'Apply Buff' in ef: out.append('B' + str(bid))
            if 'Apply Debuff' in ef: out.append('D' + str(bid))
    return sorted(set(out))

def best(name):
    c = byname.get(name, [])
    c = [x for x in c if x.get('sc') not in (None, 99)] or c
    return c[0] if c else None

# arcas -> nombres de habilidades que enseñan
ARKS = []
learnable = set()
for a in R['ARK']:
    names = []
    for l in a.get('learnableSkills') or []:
        s = SKID.get(str(l['id']))
        if s and s.get('sc') not in (None, 0, 99):
            names.append(s['name']); learnable.add(s['name'])
    ARKS.append({'n': a['name'], 'r': a.get('rarity'), 'd': desc(a.get('effect')), 'learn': sorted(set(names)), 'raw': a})

SC = {}   # catálogo SC: nombre -> info
for n in sorted(learnable):
    s = best(n)
    mi = s.get('magicInfo')
    SC[n] = {'n': n, 'sc': int(s['sc']), 'k': 'M' if mi else 'P', 'ids': skill_ids(s), 'd': desc(s.get('effect')),
             'el': (mi or {}).get('attribute'), 'ns': bool((mi or {}).get('isNonStackable')), 't': s.get('type') or []}

ALLSK = {}   # cualquier habilidad (para tablero): nombre -> ids, tipo, magia
for n, lst in byname.items():
    s = best(n)
    ALLSK[n] = {'ids': skill_ids(s), 'M': bool(s.get('magicInfo')), 't': s.get('type') or [], 'd': desc(s.get('effect'))}

def ids_of(n):
    return (SC.get(n) or ALLSK.get(n) or {}).get('ids', [])

def groups_of(n):
    g = {BUFF_GROUP[i] for i in ids_of(n) if i in BUFF_GROUP}
    if not g:
        m = re.match(r'^(Auto|Fast) (Grand |High |Ex |Advanced |Ultra-Advanced )?(\w+(?: \w+)?)', n)
        if m:
            w = m.group(3)
            for k, gname in [('Brave','BRAVE'),('Aura','AURA'),('Fort','FORT'),('Metis','METIS'),('Critical','CRIT'),('Haste','HASTE'),('Protection','PROTECTION'),('Magic Barrier','MAGIC BARRIER'),('Regeneration','REGEN'),('Recast','RECAST'),('Speed','SPEED'),('Vitality','VITALITY'),('Circle','MP CIRCLE')]:
                if w.startswith(k): g.add(gname)
    return g

def scope(n):
    d = (SC.get(n) or ALLSK.get(n) or {}).get('d', '')
    if re.search(r'^(Giga|MaCure|Grand Protection|Magic Castle|Healing Wind|Stardust|Heat Live|Tragic Requiem|Fanfare|Everdark|Funerary|Guardgod Anima|Unbound Mega Anima)|Phaser|Wall|Anima|Charisma', n) or re.search(r'[Aa]ll (allies|enemies)|entire party', d):
        return 2
    return 1

EL_WORDS = {'Fire':'Fire','Ice':'Ice','Earth':'Earth','Thunder':'Thunder','Light':'Light','Dark':'Dark','Holy':'Light','Shadow':'Dark','Stone':'Earth','Flame':'Fire'}
def el_of_skill(n):
    m = re.match(r'^(Fire|Ice|Earth|Thunder|Light|Dark|Holy|Shadow|Stone|Flame)\b', n)
    if m: return EL_WORDS[m.group(1)]
    if n.startswith('No-'): return 'None'
    if n.startswith('Elemental'): return 'Elem4'
    return None

MAG_ONLY = re.compile(r"^(Fire|Ice|Earth|Thunder|Light|Dark|Elemental|No-Attribute|No-attribute) (High |Mega |Giga |Tera )?Boost$|^(Fire|Ice|Earth|Thunder|Light|Dark) Critical$|Geyser$|^Giant Purge|^Staff (High )?Boost|^Magic Aura$|^Mad Mage$|^Spell Linkage$|^Magic Snipe$|^Magic Up|^Arcane Up|^Moonlight$|^Backfire|^Unclad Brain$|^Reinforce$|^Robe (High )?Boost|^INT Plus$|^Skald$|^High Level Magic Chant$|^Fast Aura$|^Auto (Grand )?Aura$|^Aura Phaser$")
PHYS_ONLY = re.compile(r' Drive$| High Drive$| Mega Drive$| Giga Drive$|Slayer$|Buster$|Saber$|^(Sword|Axe|Spear|Hammer|Machine|Claw|Bow) (High |Mega |Giga )?Boost$|^Two-Handed|^Favored Sword|Savage Strike|Unclad Power|^Attack Up|Fighting Spirit|^Pride|^Fury|Life Brave|Rising Brave|Backstab|Surprise Attack|Magleon$|Sky Lord|Poison Power|Berserker|One-Blade Breaker|Twin Wield|Instant Strike|Thaumaturgy')
ATTACK_MAG = {n for n, v in SC.items() if v['k'] == 'M' and 'attack' in v['t']}
DEBUFF_MAG = {n for n, v in SC.items() if v['k'] == 'M' and any(i.startswith('D') for i in v['ids'])}

def cond_of(s):
    """Condición de equipo que el navegador revisa con el equipo elegido."""
    m = re.match(r'^Two-Handed (Sword|Axe|Spear|Hammer|Bow|Claw|Machine)', s)
    if m: return 'one:' + m.group(1).lower()
    if s in ('Favored Sword', 'One-Blade Breaker', 'Instant Strike', 'Aragami Mitama', 'Torrent of Irresistible Force', 'Anti- Type Breakthrough'): return 'one'
    m = re.match(r'^(Sword|Axe|Spear|Hammer|Machine|Claw|Bow|Staff) (High |Mega |Giga )?Boost', s)
    if m: return 'w:' + m.group(1).lower()
    if s.startswith('Twin Wield Boost'): return 'twin'
    if s.startswith('Knight of Zero'): return 'two'
    for word, t in (('Armor', 'armor'), ('Clothes', 'cloth'), ('Robe', 'robe')):
        if re.match(rf'^{word} (High |Mega |Giga )?Boost', s): return 'a:' + t
    if s in ('Unclad Power', 'Unclad Brain', 'Naked Mind'): return 'noarmor'
    if s == "Knight's Mindset: Sword": return 'ks'
    if s == "Swordman's Mindset": return 'sm'
    if s == "Sorcerer's Mindset": return 'so'
    if s in ('Guard Charge', 'Heal Guard', 'Magic Guard', 'Spell Guard', 'Steel Guard', 'Vigilance'): return 'guard'
    if s.startswith('Dual Wield') or s.startswith('True Dual Wield'): return 'two'
    return ''

# ---------- efectos de equipo y arcas ----------
EFF = {'Update Damage':'dmg','Update Damage Cap':'cap','Update Damage Received':'tk','Update Break Damage':'brk','Update Critical Hit Rate':'crit',
       'Update Critical Damage':'cdmg','Update Attribute Weak Damage':'wk','Update Healing Power':'heal','Update Healing Cap':'healcap',
       'Update Casting Speed':'cast','Update Skill Charging Speed':'sct','Increase SCT':'sct','Increase Special Charge':'gauge',
       'Update Enemy Attraction':'attn','Enable Guard':'guard','Auto-Revive':'rev','Survive Lethal':'surv','Nullify Damage':'null',
       'Update Faint Damage Received':'faint','Regen HP':'regen','Heal MP':'mp','Regen MP':'mp','Update MP Cost':'mpc',
       'Update Special Damage':'dmg','Update Hunter Damage':'hunt','Ignore DEF':'idef'}
for st in ('STR','DEF','INT','MND','HP','MP'):
    for p in ('Update ', 'Update Base ', 'Update Core '):
        EFF[p + st] = st.lower()
def cond_tok(c):
    c = c or ''
    T = {'Attack Type: Physical':'ph','Attack Type: Magic':'mg','Attack Type: Special':'sp','Attack Type: Skill':'sk','Attack Type: All':'',
         'Attack Type: Regular':'rg','Attack Type: Counter':'ct','Singlewield':'one','Single Wield':'one','Dualwield':'two','Dual Wield':'two',
         'No Attire':'a:none','No Weapon':'w:none','Equipped: Attire':'a:any','Magic Type: Healing':'mh','Magic Type: Attack':'ma','Magic Type: Support':'ms',
         'Magic Type: Non-Stackable':'mns','Singlewield Sword':'one|w:sword','In Boss Wave':'','Equipped By Unit':'','Unit is Alive':'','Wave Start':'',
         'Attack Type: Breakable':'','Using Physical':'ph','Using Magic':'mg','Using Special':'sp','Using Skill':'sk'}
    if c in T: return T[c]
    m = re.match(r'^Attack Attribute: (.+)$', c)
    if m:
        e = m.group(1).strip().title()
        return 'e:' + ({'Neutral':'None','No Attribute':'None','None':'None','Holy':'Light','Shadow':'Dark'}.get(e, e))
    m = re.match(r'^(Equipped|Equip Combo): (\w+)$', c)
    if m:
        w = m.group(2).lower()
        return ('a:' if w in ('armor', 'cloth', 'robe', 'skin') else 'w:') + w
    m = re.match(r'^While Unit is (\w+)$', c)
    if m: return 'u:' + m.group(1).lower()
    return 'x'
def tags(e):
    out = []
    for ec in codes(e):
        v = ec.get('values') or {}
        def num(x):
            try: return float(str(x).replace('%', '').replace(',', '').replace('+', '').split()[0])
            except Exception: return 0.0
        mod = str(v.get('modifier') or '')
        pct = num(mod) if '%' in mod else 0.0
        flat = num(v.get('flat') or 0) + (num(mod) if mod and '%' not in mod else 0.0)
        conds = sorted({t for c in (ec.get('conditions') or []) for t in cond_tok(c).split('|') if t})
        xp = ec.get('extraParams') or {}
        if xp.get('perStack') and 'x' not in conds: conds.append('x')  # se acumula de a poco: vale menos
        for ef in ec.get('effects') or []:
            if ef == 'Apply Buff':
                bid = xp.get('buffID') or xp.get('buffId')
                g = BUFF_GROUP.get('B' + str(bid)) if bid else None
                if g:
                    dur = str(xp.get('buffDuration') or '')
                    kind = 'bc' if dur in ('-1',) else ('bs' if (xp.get('waveInfo') == 'Wave Start' or not [c for c in conds if c != 'x']) else '')
                    if kind and 'x' not in conds: out.append([kind + ':' + g, [], 0, 0])
                continue
            code = EFF.get(ef)
            if code: out.append([code, conds, pct, flat])
    return out

def stats(it):
    m = (it.get('stats') or {}).get('max') or {}
    return [m.get(k, 0) or 0 for k in ('hp', 'mp', 'str', 'def', 'int', 'mnd')]

# ---------- unidades ----------
UNITS = []
UID = {}
for u in R['U']:
    UID[str(u['_id'])] = u['name']
for u in R['U']:
    bd, bm, ns = [], [], []
    cap = 0
    bst = collections.Counter()
    for node in u.get('abilityBoard') or []:
        nd = node.get('node') or {}
        t = nd.get('type')
        if t in ('Passive', 'Skill', 'Magic'):
            s = SKID.get(str(nd.get('item')))
            if s: (bm if t == 'Magic' else bd).append(s['name'])
        if t == 'Stat':
            try: bst[str(nd.get('item')).lower()] += int(nd.get('value') or 0)
            except Exception: pass
        if t == 'SC Cap':
            try: cap += int(nd.get('value') or 0)
            except Exception: pass
    for node in u.get('insightSkills') or []:
        nd = node.get('node') or {}
        if nd.get('type') in ('Passive', 'Skill', 'Magic'):
            s = SKID.get(str(nd.get('item')))
            if s: ns.append(s['name'])
    traits, tbuffs, tspells, tfams, one = [], set(), [], set(), False
    for tk, tr in (u.get('traits') or {}).items():
        d = desc(tr.get('effects'))
        traits.append({'n': tr.get('name'), 'd': d})
        if re.search(r'only one weapon|one weapon (is )?equipped|Single ?wield', d, re.I): one = True
        party = bool(re.search(r'all allies|entire party|other party members', d, re.I))
        for ec in codes(tr.get('effects')):
            ef = ec.get('effects') or []; xp = ec.get('extraParams') or {}
            conds = [c for c in (ec.get('conditions') or []) if c and c not in ('Deduct MP', 'Wave Start', 'Battle Start', 'Attack Type: All', 'Unit is Alive')]
            if 'Auto-Revive' in ef and (xp.get('waveInfo') == 'Wave Start' or not conds):
                tfams.add('REVIVE')
            if 'Apply Buff' in ef and not conds:
                bid = xp.get('buffID') or xp.get('buffId')
                g = BUFF_GROUP.get('B' + str(bid)) if bid else None
                dur = str(xp.get('buffDuration') or '')
                if g and (dur in ('-1', '0') or xp.get('waveInfo') == 'Wave Start' or 'Deduct MP' in (ec.get('conditions') or [])):
                    tbuffs.add(g); tspells.append([g, 2 if party else 1])
    atks = {}
    for k, a in (u.get('attacks') or {}).items():
        if k == 'regular' or not a: continue
        atks[k] = {'n': a.get('name'), 't': a.get('type') or [], 'a': a.get('attribute'), 'sa': a.get('subAttributes') or [], 's': a.get('scaling'), 'd': desc(a.get('effects'))}
    UNITS.append({'id': str(u['_id']), 'n': u['name'], 'c': u.get('characterName'), 'race': u.get('type'), 'g': u.get('gender'), 'grp': u.get('group') or [],
                  'eq': u.get('equippables') or [], 'sc': (u.get('baseSC') or 0) + cap, 'bd': sorted(set(bd)), 'bm': sorted(set(bm)), 'ins': sorted(set(ns)),
                  'tr': traits, 'tb': sorted(tbuffs), 'ts': tspells, 'tf': sorted(tfams), 'one': one, 'atk': atks,
                  'st': [((u.get('stats') or {}).get('max') or {}).get(k, 0) + bst.get(k, 0) for k in ('hp', 'mp', 'str', 'def', 'int', 'mnd')],
                  'res': u.get('attributeResist') or {}, 'rel': u.get('releaseDate') or ''})

ELN = {'fire':'Fire','ice':'Ice','earth':'Earth','thunder':'Thunder','light':'Light','dark':'Dark','neutral':'None','none':'None'}
def unit_els(U):
    els = []
    for k in ('special', 'skill1', 'skill2', 'skill3'):
        a = U['atk'].get(k)
        if not a or 'attack' not in a['t']: continue
        for e in [a['a']] + list(a['sa']):
            e = ELN.get((e or '').lower())
            if e and e not in els: els.append(e)
    return els

def scal(U):
    s = [U['atk'][k]['s'] or '' for k in ('skill1', 'skill2', 'skill3', 'special') if k in U['atk'] and 'attack' in U['atk'][k]['t']]
    pure = sum(1 for x in s if x == 'STR')
    mix = sum(1 for x in s if 'INT' in x and x != 'INT')
    it = sum(1 for x in s if x == 'INT')
    if it > pure + mix: return 'mag'
    return 'hyb' if (mix + it) > pure or (mix and not pure) else 'phys'

CURATED = {}
try:
    from spec import SPEC
    for i in range(38):
        sp = SPEC[i]; m = {'LOOT': 'PHYS'}.get(sp['mode'], sp['mode'])
        CURATED.setdefault(sp['unit'], [])
        if m not in CURATED[sp['unit']]: CURATED[sp['unit']].append(m)
except Exception as e:
    print('sin curados', e)

def unit_modes(U):
    heal = sum(1 for x in U['bm'] if 'healing' in ALLSK.get(x, {}).get('t', [])) + sum(1 for a in U['atk'].values() if 'healing' in a['t'])
    sup = sum(1 for x in U['bm'] if 'support' in ALLSK.get(x, {}).get('t', []) and scope(x) == 2)
    atkmag = sum(1 for x in U['bm'] if 'attack' in ALLSK.get(x, {}).get('t', []))
    trd = ' '.join(t['d'] for t in U['tr'])
    tankn = sum(1 for x in U['bd'] if re.search(r'Guard|Knight Zone|Phalanx|Allure|Ruthful|Human Shield|Taunt|Provoke|Fortress', x))
    tankn += 3 if re.search(r'attention drawn \+|draw(s)? enemy attention|enemy attraction \+', trd, re.I) else 0
    brk = any(re.search(r'Break(er)?\b', x) for x in U['bd'])
    sc = scal(U)
    magic_kit = atkmag >= 2 and (sc != 'phys' or any(re.match(r'^(Magic Up|Arcane Up|Staff)', x) for x in U['bd']))
    has_atk = any('attack' in a['t'] for a in U['atk'].values())
    atkm = ['HYB' if sc in ('hyb', 'mag') else 'PHYS']
    if 'special' in U['atk'] and 'attack' in U['atk']['special']['t']: atkm.append('ULTI')
    if brk: atkm.append('BREAK')
    prim = []
    if heal >= 4: prim.append('HEAL')
    if tankn >= 4: prim.append('TANK')
    if sup >= 5: prim.append('SUPPORT')
    if magic_kit: prim.append('MAG')
    sec = []
    if heal >= 2 and 'HEAL' not in prim: sec.append('HEAL')
    if sup >= 3 and 'SUPPORT' not in prim: sec.append('SUPPORT')
    modes = prim + (atkm if has_atk else []) + sec
    modes = CURATED.get(U['n'], []) + modes
    seen = []
    for m in modes:
        if m not in seen: seen.append(m)
    return seen or ['PHYS'], sc

TPL = {
 'PHYS': roles.PHYS_CORE + roles.SKILL_DMG, 'HYB': roles.PHYS_CORE + roles.SKILL_DMG + ['Magic Up MAX', 'Magic Up IV', 'Combo Master II'],
 'ULTI': roles.SPECIAL + roles.PHYS_CORE + roles.SKILL_DMG, 'BREAK': ['Breaker', 'Break Boost', 'Break Flurry', 'One-Blade Breaker', 'Head Bash', 'Shockwave', 'Chance Drive'] + roles.PHYS_CORE + roles.SKILL_DMG,
 'MAG': roles.MAG_CORE, 'HEAL': roles.HEAL_CORE, 'SUPPORT': roles.SUPPORT_CORE, 'TANK': roles.TANK_CORE}

def prio(mode, els, sc):
    p = list(TPL[mode])
    if mode in ('PHYS', 'HYB', 'ULTI', 'BREAK'): p += roles.el_phys(els) + roles.SURV_DPS + roles.SCT
    if mode == 'MAG': p += roles.el_mag(els) + ['Decoy', 'Special Shield II', 'Royal Armor', 'Defense Up', 'Magic Defense Up MAX']
    if mode in ('HEAL', 'SUPPORT'): p += ['Holy Enhance']
    out = []
    for s in p + roles.FILL:
        if s and s not in out: out.append(s)
    return out

def unit_auto(U):
    names = set(U['bd']) | set(U['bm'])
    fams = {fam_key(x) for x in names} | set(U['tf'])
    for f in list(fams):
        if f in ('Elemental Drive', 'Elemental Boost', 'Elemental Attack Raise'):
            for e in ('Fire', 'Ice', 'Earth', 'Thunder'): fams.add(f"{e} {f.split(' ', 1)[1]}")
    grps = set(U['tb'])
    for x in U['bd']: grps |= groups_of(x)
    bspell = collections.defaultdict(list)
    for x in U['bm']:
        for g in groups_of(x): bspell[g].append((x, scope(x)))
    for g, s in U['ts']: bspell[g].append(('rasgo', s))
    return names, fams, grps, bspell

SKL = sorted(SC)                     # índice de habilidades
SKI = {n: i for i, n in enumerate(SKL)}

def candidates(U, mode, dmg, els):
    names, fams, grps, bspell = unit_auto(U)
    heal_mag = [x for x in U['bm'] if 'healing' in ALLSK.get(x, {}).get('t', [])]
    cand, skip = [], []
    for s in prio(mode, els, dmg):
        if s not in SC: continue
        why = None
        if s in names: why = 'la tiene en el tablero'
        # niveles distintos de una pasiva (Attack Raise I/II/V, Critical Up I/II...) se suman en el juego:
        # solo se excluye revivir (una sola vez) y lo que es buff o magia (eso lo controlan los grupos)
        elif fam_key(s) in fams and (fam_key(s) == 'REVIVE' or SC[s]['k'] != 'P' or groups_of(s)): why = 'tiene otra de la misma familia'
        elif s in PARTY: why = 'grupo'
        elif s in FARM: why = 'farmeo'
        elif dmg == 'phys' and MAG_ONLY.search(s): why = 'tipo'
        elif mode in ('MAG', 'HEAL', 'SUPPORT') and PHYS_ONLY.search(s): why = 'tipo'
        elif re.match(r'^Healing (High |Mega )?Boost$', s) and not heal_mag: why = 'tipo'
        elif mode in ('PHYS', 'HYB', 'ULTI', 'BREAK', 'MAG') and SC[s]['k'] == 'M' and s not in ATTACK_MAG and s not in DEBUFF_MAG: why = 'ia'
        else:
            v = SC[s]
            for g in sorted(groups_of(s)):
                if v['k'] == 'P' and g in grps: why = 'buff activo'; break
                if v['k'] == 'M' and any(bs >= scope(s) for _, bs in bspell.get(g, [])): why = 'ya sabe una igual'; break
        if why:
            if why in ('la tiene en el tablero', 'tiene otra de la misma familia', 'buff activo', 'ya sabe una igual'): skip.append([SKI[s], why])
            continue
        cand.append(SKI[s])
    return cand, skip

# ---------- salida ----------
import os
os.makedirs(OUT, exist_ok=True)
skills_out = [[n, SC[n]['sc'], SC[n]['k'], sorted(groups_of(n)), scope(n) if SC[n]['k'] == 'M' else 0, el_of_skill(n) or '', cond_of(n), fam_key(n), SC[n]['d'][:160]] for n in SKL]
ARK_IDX = {a['n']: i for i, a in enumerate(ARKS)}
arks_out = [[a['n'], a['r'], a['d'][:300], [SKI[s] for s in a['learn'] if s in SKI], tags(a['raw'].get('effect'))] for a in ARKS]
items_out = []
for it in R['EQ']['items']:
    if it.get('category') == 'skin': continue
    rs = it.get('restriction') or {}
    items_out.append([str(it['_id']), it['name'], it.get('category'), it.get('type'), it.get('rarity'), ELN.get((it.get('attribute') or '').lower(), ''),
                      stats(it), UID.get(str(rs.get('unitId') or ''), ''), rs.get('gender') or '', rs.get('group') or '', desc(it.get('effect'))[:260], tags(it.get('effect'))])
units_out = []
for U in UNITS:
    modes, sc = unit_modes(U)
    els = unit_els(U)
    md = {}
    for m in modes + [x for x in ('PHYS', 'ULTI', 'MAG', 'HEAL', 'SUPPORT', 'TANK', 'BREAK', 'HYB') if x not in modes]:
        dmg = 'mag' if m in ('MAG', 'HEAL', 'SUPPORT') else ('hyb' if (sc != 'phys' and m in ('HYB', 'ULTI')) else 'phys')
        c, sk = candidates(U, m, dmg, els + [e for e in ('Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark', 'None') if e not in els])  # todos: el usuario puede elegir otro elemento
        md[m] = [c, sk[:30], dmg]
    weapon_el = any((a['a'] or '').lower() == 'weapon' for a in U['atk'].values())
    txt = ' '.join(U['bd']) + ' ' + ' '.join(t['d'] for t in U['tr'])
    wc = {w: len(re.findall(r'\b' + w + r's?\b', txt, re.I)) for w in ('Sword', 'Axe', 'Spear', 'Hammer', 'Bow', 'Machine', 'Claw', 'Staff')}
    wbest = max(wc, key=wc.get)
    wpref = wbest.lower() if wc[wbest] >= 2 and wbest.lower() in U['eq'] else ''
    units_out.append({'id': U['id'], 'n': U['n'], 'c': U['c'], 'race': U['race'], 'g': U['g'], 'grp': U['grp'], 'eq': U['eq'], 'sc': U['sc'],
                      'els': els, 'wel': weapon_el, 'wp': wpref, 'modes': modes, 'scal': sc, 'one': U['one'],
                      'dw': any(fam_key(x) == 'Dual Wield' for x in U['bd']), 'iw': 'Imaginary Weapon' in U['bd'],
                      'guard': 'Guard' in U['bd'], 'bd': U['bd'], 'bm': U['bm'], 'ins': U['ins'], 'tb': U['tb'], 'tf': U['tf'],
                      'tr': [[t['n'], t['d'][:1500]] for t in U['tr']], 'atk': {k: [a['n'], a['a'], a['sa'], a['s']] for k, a in U['atk'].items()}, 'md': md,
                      'st': U['st'], 'res': U['res'], 'rel': U['rel']})
crest_out = {'common': crests.COMMON, 'own': crests.OWN, 'stats': crests.STATS}
meta = {'exported': R['exportedAt'], 'fill': [SKI[s] for s in roles.FILL if s in SKI], 'groups': sorted(set(BUFF_GROUP.values())),
        'farm': [SKI[s] for s in sorted(FARM) + ['Fast Speed', 'Blessed Speed', 'Accelerate'] if s in SKI]}
def dump(name, obj):
    with open(OUT + name, 'w') as f: json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
dump('skills.json', skills_out); dump('arks.json', arks_out); dump('items.json', items_out); dump('units.json', units_out)
dump('crests.json', crest_out); dump('meta.json', meta)
print('skills', len(skills_out), 'arks', len(arks_out), 'items', len(items_out), 'units', len(units_out))
for f in os.listdir(OUT): print(f, os.path.getsize(OUT + f))
