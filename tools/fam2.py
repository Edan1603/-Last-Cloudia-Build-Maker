"""Familias de habilidades, grupos de buffs y clasificación (rebuild 2026-12-16)."""
import re, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boardmag import BMAG, BOARD_IDS

CAT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catinfo.json')))
for _n, _v in CAT.items():
    try:
        _v['sc'] = int(_v['sc'])
    except Exception:
        _v['sc'] = 0

ELS = ['Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark']
EL_ALIAS = {'Holy': 'Light', 'Shadow': 'Dark', 'Stone': 'Earth', 'Flame': 'Fire', 'No-Attribute': 'None', 'No-attribute': 'None', 'No-att.': 'None'}
WEAPONS = ['Sword', 'Axe', 'Spear', 'Hammer', 'Bow', 'Machine', 'Claw', 'Staff', 'Fist']
ROMAN = r'(?: (?:I{1,3}|IV|V|VI|MAX|\+))*'

def family(n):
    """Nombre de familia: quita niveles (I..V, MAX, +) y grados (High/Mega/Giga/Tera)."""
    s = n.strip()
    s = re.sub(r'^Transcend: ', 'Transcend ', s)
    s = re.sub(ROMAN + r'$', '', s)
    s = re.sub(r' \+$', '', s)
    # grados de Boost/Drive/Shield
    s = re.sub(r' (High|Mega|Giga|Tera|Terra)( Boost| Drive)', r'\2', s)
    s = re.sub(r'^(Fire|Ice|Earth|Thunder|Light|Dark|Elemental|No-attribute|No-Attribute) (High|Mega|Giga|Tera|Terra) ', r'\1 ', s)
    s = s.replace('No-att.', 'No-Attribute').replace('No-attribute', 'No-Attribute')
    # Favored Sword: Form II -> Favored Sword ; True Dual Wield -> Dual Wield
    s = re.sub(r'^Favored Sword(: Form.*)?$', 'Favored Sword', s)
    s = re.sub(r'^True Dual Wield$', 'Dual Wield', s)
    s = re.sub(r'^Sorcery Awaken$', 'Awaken', s)
    s = re.sub(r'^(Double|Triple) Impact$', 'Impact', s)
    s = re.sub(r'^Two-Handed (\w+) Boost$', r'Two-Handed \1 Boost', s)
    s = re.sub(r'^(Auto|Fast) (Grand |High |Ex |Advanced |Ultra-Advanced )?', r'\1 ', s)
    return s.strip()

# Familia "revivir" y "cerca de morir"
REVIVE = {'Decoy', 'Determination', 'Reincarnation'}

def fam_key(n):
    f = family(n)
    if n in REVIVE or f in REVIVE:
        return 'REVIVE'
    if f in ('Awaken',):
        return 'AWAKEN'
    return f

# Grupos de buffs (misma ID / mismo ícono = no se suman, gana el más fuerte)
BUFF_GROUP = {
    'B30000': 'BRAVE', 'B30002': 'BRAVE', 'B30200': 'AURA', 'B30202': 'AURA',
    'B30100': 'FORT', 'B30101': 'FORT', 'B30300': 'METIS', 'B30301': 'METIS',
    'B30400': 'CRIT', 'B30401': 'CRIT', 'B30500': 'VITALITY', 'B31000': 'SPEED',
    'B21000': 'HASTE', 'B50401': 'PROTECTION', 'B50402': 'MAGIC BARRIER',
    'B20000': 'REGEN', 'B21200': 'MP CIRCLE', 'B31200': 'RECAST',
    'B50428': 'ICE WALL', 'B50429': 'THUNDER WALL', 'B50430': 'FLAME WALL', 'B50431': 'STONE WALL',
    'B50432': 'SHADOW WALL', 'B50433': 'HOLY WALL', 'B50427': 'NOATTR WALL',
    'B82606': 'PHYS CAP BUFF 82606', 'B50424': 'PHYS +X 50424', 'B50408': 'THUNDER RAID', 'B50410': 'SHADOW RAID',
    'B30704': 'THUNDER RES BUFF', 'B30706': 'DARK RES BUFF', 'B30701': 'FIRE RES BUFF', 'B30702': 'ICE RES BUFF', 'B30703': 'EARTH RES BUFF',
    'D30050': 'BLAZER', 'D30150': 'DRAIN', 'D30250': 'LOSTOMA', 'D30350': 'NEMESIS', 'D30450': 'SHAKER',
    'D30750': 'WEAK', 'D31050': 'SLOW', 'D30650': 'ANNULA',
    'D10101': 'CIRCLE', 'D10102': 'CIRCLE', 'D10103': 'CIRCLE', 'D10104': 'CIRCLE', 'D10105': 'CIRCLE', 'D10106': 'CIRCLE',
}
# Buffs que da el RASGO de la unidad (no vienen como skill)
TRAIT_BUFFS = {
    'Phantom Thief Robin': {'CRIT', 'SPEED'},
    'Genius Archer Phal': {'HASTE'},
    # 2026-12-16 (revisión de rasgos con Goldmine traits.effectCodes):
    'Maiden of Binding, Sera': {'BRAVE'},        # STR +35% a todo el equipo (menos ella), se renueva cada 40 s con 50 MP (buff 30000)
    'Spirit Maiden Sera': {'VITALITY'},          # HP máx. +5000 a todo el equipo hasta que ella caiga (buff 30500)
    'Princess of the Great Tree, Famille': {'STONE WALL'},  # Stone Wall II automático al empezar (buff 50431)
}
# Lo mismo como "magia ya puesta" (alcance 2 = todo el equipo, 1 = solo él) para medir si una magia elegida aporta
TRAIT_SPELLS = {
    'Maiden of Binding, Sera': [('su rasgo (STR +35% a todo el equipo, se renueva cada 40 s)', 'BRAVE', 2)],
    'Spirit Maiden Sera': [('su rasgo (HP máx. +5.000 a todo el equipo mientras ella viva)', 'VITALITY', 2)],
    'Princess of the Great Tree, Famille': [('su rasgo (Stone Wall II automático al empezar)', 'STONE WALL', 2)],
    'Genius Archer Phal': [('su rasgo (Haste continuo)', 'HASTE', 1)],
    'Phantom Thief Robin': [('su rasgo (Critical y Speed continuos)', 'CRIT', 1), ('su rasgo (Critical y Speed continuos)', 'SPEED', 1)],
}
# Familias que el RASGO ya da (misma regla que el tablero)
TRAIT_FAMS = {
    'Prefect of God, Mauna': {'REVIVE': 'su rasgo (Revive sin límite de tiempo al empezar)'},
    'Princess of the Great Tree, Famille': {'Stone Wall': 'su rasgo (Stone Wall II automático al empezar)'},
}

def ids_of(n):
    if n in BOARD_IDS:
        return BOARD_IDS[n]
    v = CAT.get(n)
    return v['ids'] if v else []

def groups_of(n):
    g = set()
    for i in ids_of(n):
        if i in BUFF_GROUP:
            g.add(BUFF_GROUP[i])
    # por nombre, para skills de tablero sin ID cargada
    if not g:
        m = re.match(r'^(Auto|Fast) (Grand |High |Ex |Advanced |Ultra-Advanced )?(\w+(?: \w+)?)', n)
        if m:
            w = m.group(3)
            for k, gname in [('Brave','BRAVE'),('Aura','AURA'),('Fort','FORT'),('Metis','METIS'),('Critical','CRIT'),('Haste','HASTE'),('Protection','PROTECTION'),('Magic Barrier','MAGIC BARRIER'),('Regeneration','REGEN'),('Recast','RECAST'),('Speed','SPEED'),('Vitality','VITALITY'),('Circle','MP CIRCLE')]:
                if w.startswith(k):
                    g.add(gname)
    return g

def unit_auto(unit, U):
    """Todo lo automático de la unidad: tablero (pasivas+magias) e IDs de buffs."""
    names = set(U[unit]['bd']) | set(BMAG.get(unit, []))
    fams = {fam_key(x) for x in names} | set(TRAIT_FAMS.get(unit, {}))
    grps = set(TRAIT_BUFFS.get(unit, set()))
    for x in names:
        grps |= groups_of(x)
    return names, fams, grps

# Habilidades de grupo (necesitan aliados con la misma) y de farmeo
PARTY = {'Accomplices','Beast Alliance','Heroes\' Bonds','Demon Slayers','Shadow Ensemble','Thunder Ensemble','Pinky Swear','Resonance Barrier','The Seven Deadly Sins Captain','The Seven Deadly Sins Member','Order of the Black Knights','Legend of Heroes','Faith','Mysterial Power: Defense'}
FARM = {'EXP Up','EXP Up II','Gold Rush','Ale of Honor','Ale of Victory','Beastly Feast','Masquerade!','Independence'}
