# Magias del tablero (aprendidas automáticamente) por unidad, Goldmine 2026-12-16
BMAG = {
"Advocate of God, Labyreth": "Everdark Anima|Cure All|Giga Weak|High Resurrection|Ancient Heal|Giga High Nemesis|Ex Lostoma|Giga High Drain|Ether Slip",
"Arkh, King of Dragons": "Dragon King's Mega Charisma|Dragonic Burst",
"Dark Holy Knight Ruuto": "",
"Demon Lord Balezar": "Demon Lord's High Charisma|Devil Gaze|Abyss Gate Omega|Black Hole",
"Demon Lord Judecca-Samekh": "Despair's High Charisma",
"Demon Lord Mem-Tolomea": "Star's Lull|Shadow Menace|Grand Haste|Restirring Samsara",
"Demongunner Lilebette": "Ether Link",
"Genius Archer Phal": "Thunderbolt|Intermediate Magic Circles|Lightning Gauge|Advanced Magic Circles|Valza Riser",
"Gilbert": "Levin Sky Charisma",
"Goddess of Mercy, Lilaha": "",
"Godlyfair Demonknight, Degrogue": "",
"Granadas": "Imperial Guard's Charisma|Roar|Immovable Stance",
"Knight of God, Mauna": "Order to Charge|Knight of God Charisma",
"Leena the Warlock": "Heal|MaCure Blindness|Cure Stun|Intermediate Magic Circles|Resurrection|Cure Silence|MaCure Poison|Star Heal|Advanced Magic Circles|God Heal|MaCure Stun|Cure All|Stardust Heal|Auto Resurrection",
"Lenius Unbound": "Switch Chant: Dis|Switch Chant: Omni|Catenated Volcanic Fall|High Languid|Stargazer|Catenated Overfrost|Catenated Twin Cyclones|Catenated Omega Spark|Lost Element|Unbound Mega Anima",
"Maiden of Binding, Sera": "God Heal|Spirit Maiden's Charisma|Cure All|High Resurrection|Magic Castle|Grand Protection|Erase|Starlight Heal|High Vitality Phaser",
"Meliodas": "Captain's Mega Charisma",
"Merlin": "",
"Mysterious Poet Lucia": "Bohemian|Giga Weak|Stardust Heal|Stone Wall III|Ex Brave|Fanfare High Anima|Ex Fort|Flame Wall III|Thunder Wall III|Ice Wall III|Magna Exciter|Giga High Shaker",
"Phantom Thief Robin": "Darkness|Intermediate Magic Circles|Haste|Critical",
"Prefect of God, Garland": "Guardgod Anima",
"Prefect of God, Mauna": "Starlight Heal|Cure All|God Heal|High Resurrection|Funerary Anima|Astral Layer|Photon Circle|Magic Castle II",
"Princess of the Great Tree, Famille": "",
"Rudeus Greyrat": "Cumulonimbus|God Heal|Disturb Magic|Absolute Zero|Big Bang|Nether Tempest",
"Spirit Maiden Sera": "Erase|Ancient Heal|High Resurrection|Grand Protection II|Stone Wall II|Giga Vitality Phaser|Starlight Heal|Ex Brave|Ex Aura|Magic Castle II|Flame Wall II|Last Etherion",
"Spirit Maiden Theria": "God Heal|Cure All|No-Attribute Wall|Grand Protection|High Resurrection|Erase|Stone Wall II|Thunder Wall II|Starlight Heal|Magic Castle II|Holy Wall II|Shadow Wall II|Flame Wall II|Ice Wall II|Auto Resurrection",
"Telestío": "Physical Limit Cycloconversion|Giga Shade|Ex Drain|Elemental Circle",
}
BMAG = {k: [x for x in v.split('|') if x] for k, v in BMAG.items()}
# IDs de buff/debuff de skills de tablero/insight (Goldmine lakeEffect)
BOARD_IDS_RAW = """Everdark Anima=D2030650; Giga Weak=D30750; Auto Recast=B31200; Giga High Nemesis=D30350; Ex Lostoma=D30250; Devil's Barrier=B50516; Giga High Drain=D30150; Auto Metis=B30301; Auto Advanced Circle=B21200; Auto High Magic Barrier=B50402; Ether Slip=D80250; Shadow Armor II=B50432; Long Draco-imperial Bond=B30002,B30101; Auto Critical=B30401; Auto Grand Haste=B21000; Dragon King's Mega Charisma=B2082604; Awaken II=B30000,B30100,B30300,B31000; Abnegator Stance=B30101; Auto High Protection=B50401; Transcend: Chaos Armor=B50432,B50433; Demon Lord's High Charisma=B2050411; Auto Haste=B21000; Auto Ultra-Advanced Circle=B21200; Indomitable Spirit=B50421; Demon Lord's Majesty=B30002,B30101,B30202; Despair's High Charisma=B2050415; Thunder Armor II=B50429; Ethos of the Strong=B30002; Shadow Menace=D82656,D50459,D50353; Grand Haste=B21000; Restirring Samsara=B50516; Final Hour=B31453; Auto Ex Brave=B30002; Commander's Mark=B30000,B30100; Reserve Code=B20000,B21200; Intermediate Magic Circles=B21200; Fast Critical=B30400; Advanced Magic Circles=B21200; Auto Grand Brave=B30002; Insight: Rayslinger=B50602,B30401; Guildmaster=B30500; Levin Sky Charisma=B2050407; Explosive Blast=B30000; Auto Grand Fort=B30101; Fulminator=B81726; Instabolt=B21000; Imperial Guard's Charisma=B2030100; Stone Armor=B50431; Immovable Stance=B81669; Auto Fort=B30101; Order to Charge=D81747; Rebel Banner Pose=B50400; Knight of God Charisma=B2082603; Auto Protection=B50401; Auto Resurrection=B20500; Grand Protection II=B50401; Magic Castle II=B50402; Flame Wall II=B50430; Ice Wall II=B50428; Stone Wall II=B50431; Thunder Wall II=B50429; Holy Wall II=B50433; Shadow Wall II=B50432; Auto Grand Metis=B30301; Insight: Heal Shield=B50801; High Languid=D30150,D30350; Eternal Circulation=B30701,B30702,B30703,B30704; Auto Ex Aura=B30202; Lost Element=B99900024; Unbound Mega Anima=D2050457; Spirit Maiden's Charisma=B2021300; Magic Castle=B50402; Grand Protection=B50401; High Vitality Phaser=B30500; Yata no Kagami=D30050,D30150,D30250; Heavenly Chakra=B20000,B21200; Boar Hat Owner=B30002,B30101; Captain's Mega Charisma=B2050418; Genius beyond Man's Knowing=B30202; "Absolute Cancel"=B30000,B30100,B30200; "Perfect Cube"=B50200; Sorcery Awaken II=B30200,B30100,B30300,B31000; Transcend: Weapon Wall II=B50430,B50428,B50431,B50429,B50433,B50432; Bohemian=B82617; Stone Wall III=B50431; Ex Brave=B30000; Fanfare High Anima=D2030055; Ex Fort=B30100; Flame Wall III=B50430; Thunder Wall III=B50429; Ice Wall III=B50428; Auto Grand Aura=B30202; Magna Exciter=B50424; Wall of Sound=B50516; Giga High Shaker=D30450; Joyous Prelude=B30500; Tragic Requiem=D30050,D30150,D30250,D30350; Haste=B21000; Critical=B30400; Guardgod Anima=D2031450; Invictus=B30100,B30300; Sigil of Protection=B50430,B50428,B50431,B50429,B50433,B50432; Self-healing=B20000; Auto Aura=B30202; Funerary Anima=D2030151; Godly Body=B30601,B30604,B30606,B30605,B30602,B30603; Viridian Graft=D81455; Yggdrasil's Oracle=B50421,B82608; The Man-God's Advice=B50242; Disturb Magic=D50350,D31250; Absolute Zero=D30350; Big Bang=D30050; Nether Tempest=D30150; A Sword in Your Heart=B50428,B50429,B50430,B50431; Giga Vitality Phaser=B30500; Kagura Formation=B30301,B21200; Ex Aura=B30200; Amaterasu's Authority=B31200; No-Attribute Wall=B50427; Hymn of Resolve=B30100,B30300; Physical Limit Cycloconversion=B82606; Giga Shade=D21350; Ex Drain=D30150; Surplus Energy Magidiffusion=B50428,B50429,B50430,B50431; Elemental Circle=D10106; Conjury Barrier=B30301,B50401"""
BOARD_IDS = {}
for part in BOARD_IDS_RAW.split('; '):
    k, v = part.rsplit('=', 1)
    BOARD_IDS[k.strip()] = v.split(',')
