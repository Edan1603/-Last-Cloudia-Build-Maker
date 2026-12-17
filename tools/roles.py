"""Plantillas de prioridad por rol (de mayor a menor valor por SC). El asignador descarta solo lo que no cumple reglas."""
EL_ENH = {'Fire': 'Fire Enhance', 'Ice': 'Ice Enhance', 'Thunder': 'Thunder Enhance', 'Earth': 'Stone Enhance', 'Light': 'Holy Enhance', 'Dark': 'Shadow Enhance'}
ATK_RAISE_NAME = {'None': 'No-Attribute Attack Raise'}

def el_phys(els):
    out = []
    for e in els:
        if e == 'None':
            out += ['No-Attribute Attack Raise II', 'No-attribute High Drive', 'No-Attribute Attack Raise']
            continue
        out += [f'{e} Attack Raise III', f'{e} Attack Raise II', f'{e} Mega Drive', f'{e} High Drive', EL_ENH.get(e, ''), f'{e} Attack Raise',
                f'{e} WP Breakthrough III', f'{e} WP Breakthrough II', f'{e} Chance II', f'{e} WP Boost', f'{e} Drive', f'{e} WP Breakthrough', f'{e} Chance']
    if len([e for e in els if e in ('Fire', 'Ice', 'Earth', 'Thunder')]) >= 2:
        out = ['Elemental Drive'] + out
    return [x for x in out if x]

def el_mag(els):
    out = []
    for e in els:
        if e == 'None':
            out += ['No-Attribute Attack Raise II', 'No-Attribute Attack Raise']
            continue
        out += [f'{e} Attack Raise III', f'{e} Attack Raise II', f'{e} High Boost', EL_ENH.get(e, ''), f'{e} Critical', f'{e} Attack Raise', f'{e} WP Boost', f'{e} Boost', f'{e} Chance II', f'{e} Chance']
    if len([e for e in els if e in ('Fire', 'Ice', 'Earth', 'Thunder')]) >= 2:
        out = ['Elemental Boost'] + out
    return [x for x in out if x]

PHYS_CORE = ['Savage Strike', 'Attack Up MAX', 'Attack Up IV', 'Critical Up III', 'Advanced Aim: Vitals', 'Physical Weak Point Boost',
             'Fighting Spirit IV', 'Aim: Vitals', 'Critical Up II', 'Auto Haste', 'Fast Haste', 'Auto Grand Brave', 'Fast Grand Brave', 'Fast Brave',
             'Fast Critical', 'Attack Up III', 'Quick Trigger', 'Proud Force', "Lougseus' Revelation", 'Attack Up II', 'Critical Up', 'Attack Up',
             'Fighting Spirit III', 'Pose of Glory', 'Blessed Speed', 'Fast Speed']
SKILL_DMG = ['Giant Killing II', 'Sharp Eyes', 'Skill 1 Breakthrough II', 'Skill 2 Breakthrough II', 'Skill 2 Boost', 'Skill 3 Boost', 'Giant Killing',
             'Skill 1 Breakthrough', 'Crisis Grin', 'Dog Eat Dog', 'Living on the Edge']
SPECIAL = ['Special Boost II', 'Special Breakthrough II', 'Special Boost', 'Giant Killing II', 'Giant Killing', 'Circulation']
SURV_DPS = ['Decoy', 'Proud Force', 'Pose of Victory', 'Special Shield II', 'Illusion', 'Royal Armor', 'HP Up MAX', 'Fast Vitality', 'Fast Protection', 'Fast Magic Barrier']
SCT = ['Quick Trigger', 'Pirate\'s Feast', 'Skill Charge 1', 'Skill Charge 2', 'Skill Charge 3', 'Pose of Glory', 'Ale of Glory', 'Spirit Breath']
MAG_CORE = ['Magic Up MAX', 'Magic Up IV', 'Magic Aura', 'Giant Purge II', 'Mad Mage', 'High Level Magic Chant', 'Spell Linkage', 'Fast Recast', 'Arcane Up II', 'Moonlight',
            'Magic Up III', 'Auto Grand Aura', 'Fast Aura', 'Giant Purge', 'Magic Snipe', 'Arcane Up', 'Magic Up II', 'Backfire II', 'Reinforce', 'Magic Up',
            'Immovable Object', "Archangel's Blessing", 'MP Up MAX', 'Pose of Honor', 'Fast Magic Circle', 'Skald', 'Defensive Casting', 'Goddess Kiss']
HEAL_CORE = ['Healing Mega Boost', 'Healing High Boost', 'Holy Enhance', "Liones Princess' Blessing", 'High Level Magic Chant', 'Fast Recast', 'Healing Boost',
             'Magic Defense Up MAX', 'Immovable Object', "Archangel's Blessing", 'MP Up MAX', 'Fast Magic Circle', 'Heat Live', 'Grand Regeneration',
             'High Resurrection', 'Defensive Casting', 'Giant Shield II', 'Special Shield II', 'Royal Armor', 'Decoy', 'Sorcery Awaken', 'Beast Repellent',
             'Quick Trigger', 'Stock Skill 1', 'Brave Phaser', 'Fort Phaser', 'Metis Phaser',
             'Magic Defense Up IV', 'Resolve Up III', 'Skald', 'Pose of Honor', 'MP Up IV', 'Fast Metis', 'Fast Vitality', 'Fast Speed']
TANK_CORE = ['Legendary Knighthood', 'Allure', "Knight's Mindset: Sword", 'Armor Mega Boost', 'Giant Shield II', 'Special Shield II', 'Cloak of Majesty II', 'Royal Armor', "Guardgod's Scaleplate", 'Anti- Type Shield II',
             'Defense Up MAX', 'HP Up MAX', 'Magic Defense Up MAX', 'Physical Damage Healing II', 'Magical Damage Healing II', "C's World",
             'Auto High Protection', 'Auto High Magic Barrier', 'Fast Grand Fort', 'Defense Up IV', 'HP Up IV', 'Illusion', 'Decoy', 'Awaken',
             'Guard', 'Steel Guard', 'Grand Guard', 'Guard Charge', 'Heal Guard', 'Spell Guard', 'Vigilance', 'Guard: Vitals', 'Patience II',
             'Durability', 'Terror Jail', "Lougseus' Protection", 'Magic Weak Point Shield', 'Extra Attack Shield', 'Stun Resist', 'Faint Resist',
             'Concentration', 'Resolve Up III', 'HP Up III', 'Defense Up III', 'Armor High Boost', 'Fast Metis', 'Fast Vitality', 'Pose of Victory']
SUPPORT_CORE = ['Heat Live', 'Giga Weak', 'Giga High Blazer', 'Giga Drain', 'Giga Nemesis', 'Giga Lostoma', 'Brave Phaser', 'Aura Phaser',
                'Fort Phaser', 'Metis Phaser', 'Critical Phaser', 'Speed Phaser', 'Annula Melth', 'High Level Magic Chant', 'Fast Recast',
                'Immovable Object', "Archangel's Blessing", 'MP Up MAX', 'Fast Magic Circle', 'Giant Shield II', 'Special Shield II',
                'Magic Defense Up MAX', 'Royal Armor', 'Decoy', 'Beast Repellent', 'Pose of Honor', 'Fast Speed', 'Fast Vitality']
FILL = ['Fast Speed', 'Fast Vitality', 'Accelerate', 'Pose of Glory', 'Pose of Victory', 'Attack Up', 'Defense Up', 'Magic Defense Up', 'MP Up', 'HP Up',
        'Critical Up', 'Fast Metis', 'Fast Fort', 'Fast Protection', 'Fast Magic Barrier', 'Fast Magic Circle', 'Fury', 'Patience', 'Tranquility', 'Blind Resist',
        'Curse Resist', 'Silence Resist', 'Illness Resist', 'Faint Resist', 'Concentration', 'Grand Guard', 'Rapid Recovery']
