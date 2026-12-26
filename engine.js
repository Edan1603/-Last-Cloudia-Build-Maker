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
    for(const u of db.units)if(['Archbeing Labyreth','Emperor Lelouch'].includes(u.n)&&!u.modes.includes('SUPPORT'))u.modes.push('SUPPORT');
    db.skillIdx = new Map(d.skills.map((s, i) => [s[0], i]));
    db.unitBy = new Map(d.units.map(u => [u.n, u]));
    db.itemBy = new Map(d.items.map(it => [it[0], it]));
    db.fill = new Set(d.meta.fill);
    // "buff a un atributo al azar" (ej. Game Master): en promedio toca 1 de 7 atributos
    const rnd = (desc, tags) => /random attribute/i.test(desc || '') ? tags.map(t => t[1].some(c => c.startsWith('e:')) ? [t[0], t[1], t[2] / 7, t[3] / 7] : t) : tags;
    db.arks=d.arks.map(a=>[...a.slice(0,4),rnd(a[2],arkRules(a)),...a.slice(5)]);
    // efectos buenos y malos al azar (ej. Dealer Suit): no están garantizados, no suman al puntaje
    db.items=d.items.map(it=>[...it.slice(0,11),/happen at random/i.test(it[10]||'')?[]:rnd(it[10],itemRules(it)),...it.slice(12)]);
    db.itemBy = new Map(db.items.map(it => [it[0], it]));
    attachRules(db);
    // Separate possible outcomes from unconditional stats and guaranteed buff groups.
    for(const it of db.items){
      const random=/randomly cast either|or Metis at random|STR[,/] DEF[,/] INT[,]? or MND/i.test(it[10]);
      if(!random)continue;
      it[11]=it[11].filter(([k,c,p])=>!k.startsWith('bs:')&&!(p<0&&['str','def','int','mnd'].includes(k))).map(([k,c,p,f])=>
        ['str','def','int','mnd','tk'].includes(k)?[k,c.concat('lottery'),p,f]:[k,c,p,f]);
    }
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

  function signature(v){let h=0;for(const c of JSON.stringify(v))h=(Math.imul(h,31)+c.charCodeAt(0))|0;return h;}
  const FLAG_KEYS=["ail","Poison","Illness","Curse","Blind","Stun","airborne","same","afflicted","selfPoison","selfFreeze","selfBlind","ground","selfAir","enemyGuard","s3","targetNear","near","bossLow","allyKO","guard","counter","critical","casting","skill","revived","evaded","hit","lethal","heal","inflictAil","inflict","clean","front","weakLight","weakThunder","moreHP","lowerHP","closest","flinch","untargeted","allyCast","still","stockMax","firstSkill","firstMagic","faintSelf","extraTaken","sealed","dead","specialHit","enemySpecial","noWeak","pursuit"];
  const book={
 "101020": [
  411,
  "yes",
  -1728778174
 ],
 "101022": [
  410,
  "level",
  904990652
 ],
 "101027": [
  315,
  "hits",
  1167852953
 ],
 "101036": [
  313,
  "swords",
  2122355538
 ],
 "101046": [
  317,
  "random",
  839438066
 ],
 "101054": [
  407,
  "pursuit",
  -20677030
 ],
 "101056": [
  408,
  "Slayer",
  -865467253
 ],
 "101064": [
  406,
  "demon",
  1275718556
 ],
 "101076": [
  307,
  "kills10",
  655093039
 ],
 "101077": [
  404,
  "pursuit/high70",
  -1889297080
 ],
 "101079": [
  432,
  "near",
  -165295007
 ],
 "101080": [
  405,
  "full",
  -1056510405
 ],
 "101081": [
  311,
  "near",
  214013665
 ],
 "101084": [
  403,
  "level",
  -760907906
 ],
 "101086": [
  8,
  "random",
  -740443880
 ],
 "101096": [
  431,
  "ail",
  300383247
 ],
 "101101": [
  306,
  "ail",
  -157064138
 ],
 "101113": [
  305,
  "counter",
  -1160163123
 ],
 "101114": [
  125,
  "God",
  -123739318
 ],
 "101119": [
  303,
  "targetLow",
  1615959188
 ],
 "101120": [
  304,
  "debuff",
  -1121470749
 ],
 "101123": [
  122,
  "hits",
  -1673122087
 ],
 "101124": [
  123,
  "heal",
  1891636621
 ],
 "101127": [
  124,
  "ail",
  -532243745
 ],
 "101133": [
  119,
  "debuffs",
  -185321575
 ],
 "101134": [
  302,
  "boss",
  700993251
 ],
 "101136": [
  120,
  "God/evade",
  2031776137
 ],
 "101137": [
  121,
  "pursuit",
  454101949
 ],
 "101138": [
  118,
  "Slayer",
  1123901165
 ],
 "101146": [
  402,
  "enemyGuard",
  812225060
 ],
 "101149": [
  117,
  "FixedTarget",
  -296279089
 ],
 "101164": [
  301,
  "level",
  1123477021
 ],
 "101171": [
  116,
  "kills",
  152667066
 ],
 "101172": [
  300,
  "near",
  -159640256
 ],
 "101174": [
  401,
  "rear",
  412071585
 ],
 "101176": [
  7,
  "kill",
  -1692176656
 ],
 "101184": [
  115,
  "ail",
  1794227214
 ],
 "101189": [
  299,
  "skill",
  -802503960
 ],
 "101191": [
  139,
  "Recharge",
  -1447090174
 ],
 "101194": [
  400,
  "Dragon",
  934114858
 ],
 "101195": [
  114,
  "consecutive",
  -1676815166
 ],
 "101199": [
  298,
  "maleOther",
  954495856
 ],
 "101201": [
  112,
  "debuff",
  -881220191
 ],
 "101202": [
  113,
  "boss",
  -426955773
 ],
 "101208": [
  297,
  "inflictAil",
  -1335612293
 ],
 "101222": [
  399,
  "Dragon",
  -1860417673
 ],
 "101223": [
  111,
  "Soldier,Fish,Dragon,Stone",
  1975307348
 ],
 "101227": [
  6,
  "boss",
  1805225007
 ],
 "101228": [
  296,
  "selfAir",
  1970053678
 ],
 "101235": [
  110,
  "boss",
  1295092859
 ],
 "101236": [
  295,
  "rear",
  1482402455
 ],
 "101245": [
  109,
  "near",
  -1601711009
 ],
 "101252": [
  294,
  "OL",
  2115543874
 ],
 "101258": [
  108,
  "boss",
  -1490652708
 ],
 "101260": [
  143,
  "Demonplate",
  -516699467
 ],
 "101262": [
  104,
  "skill",
  -1240070160
 ],
 "101263": [
  11,
  "Atrophy",
  1996467682
 ],
 "101266": [
  105,
  "broken",
  2094146699
 ],
 "101268": [
  106,
  "time180",
  -2015120864
 ],
 "101272": [
  107,
  "maleOther",
  -1909493632
 ],
 "101274": [
  293,
  "GoldenDango",
  -138651366
 ],
 "101275": [
  292,
  "ail/Poison",
  423488222
 ],
 "101278": [
  103,
  "inflictAil",
  439357813
 ],
 "101295": [
  141,
  "StarsLull",
  468356130
 ],
 "101296": [
  102,
  "airborne",
  140107858
 ],
 "101300": [
  5,
  "boss",
  838756105
 ],
 "101302": [
  101,
  "guard",
  783304268
 ],
 "101305": [
  321,
  "boss",
  -56909823
 ],
 "101306": [
  160,
  "boss",
  759925187
 ],
 "101307": [
  158,
  "boss",
  -371825822
 ],
 "101313": [
  316,
  "boss",
  -1293261379
 ],
 "101314": [
  149,
  "boss",
  795916661
 ],
 "101315": [
  146,
  "guard",
  -861793756
 ],
 "101316": [
  17,
  "Demonplate",
  -1377908131
 ],
 "102020": [
  290,
  "tasty",
  613128090
 ],
 "102022": [
  291,
  "kills10",
  663940499
 ],
 "102026": [
  100,
  "kills10",
  963908952
 ],
 "102029": [
  398,
  "level",
  1397045782
 ],
 "102035": [
  99,
  "Knight",
  -849379097
 ],
 "102037": [
  289,
  "ail",
  1381759633
 ],
 "102038": [
  397,
  "ail",
  -285589790
 ],
 "102040": [
  286,
  "combo100",
  -1843866007
 ],
 "102041": [
  287,
  "Stone",
  -1918387558
 ],
 "102042": [
  97,
  "Stone",
  1074881772
 ],
 "102043": [
  4,
  "Stone",
  1927515824
 ],
 "102048": [
  98,
  "ail",
  890372601
 ],
 "102050": [
  288,
  "distance",
  1014966721
 ],
 "102052": [
  20,
  "boss",
  -1038344954
 ],
 "103002": [
  435,
  "desert",
  -660485384
 ],
 "103016": [
  430,
  "Vazard",
  1634865602
 ],
 "103024": [
  285,
  "airborne",
  -353864629
 ],
 "103026": [
  396,
  "undeadBoss",
  -1313248590
 ],
 "103044": [
  96,
  "Fish",
  -205209397
 ],
 "103047": [
  284,
  "ail",
  -884716479
 ],
 "103053": [
  94,
  "Soldier",
  -986915834
 ],
 "103056": [
  95,
  "Soldier,Sorcerer",
  -445791354
 ],
 "103057": [
  283,
  "distance",
  -1930846799
 ],
 "103061": [
  93,
  "critChance",
  -456135422
 ],
 "103070": [
  92,
  "distance",
  -407411486
 ],
 "104035": [
  395,
  "Plant",
  -940873097
 ],
 "104042": [
  282,
  "broken",
  324943089
 ],
 "104049": [
  138,
  "yes",
  -131236976
 ],
 "104050": [
  131,
  "skill",
  552729856
 ],
 "105001": [
  436,
  "Beast",
  -520884426
 ],
 "105011": [
  394,
  "Bird",
  166305602
 ],
 "105014": [
  392,
  "high50",
  1805040777
 ],
 "105015": [
  393,
  "critical",
  1251954337
 ],
 "105027": [
  89,
  "critical",
  -1244647881
 ],
 "105030": [
  90,
  "boss",
  -1759689242
 ],
 "105032": [
  91,
  "distance",
  800207707
 ],
 "105033": [
  280,
  "brute",
  -750173809
 ],
 "105035": [
  3,
  "boss",
  -341972393
 ],
 "105036": [
  281,
  "ail",
  -550168571
 ],
 "106014": [
  413,
  "distance",
  -229253057
 ],
 "106015": [
  278,
  "Undead",
  217373662
 ],
 "106021": [
  279,
  "demon",
  2051348671
 ],
 "106047": [
  277,
  "combo50",
  -141336837
 ],
 "106050": [
  88,
  "LockOn",
  464925500
 ],
 "106056": [
  391,
  "Plant",
  1805491079
 ],
 "106061": [
  87,
  "far",
  1032112418
 ],
 "106063": [
  275,
  "distance",
  2134612758
 ],
 "106065": [
  276,
  "boss",
  -1547926176
 ],
 "106070": [
  272,
  "distance",
  -333048168
 ],
 "106072": [
  273,
  "enemyGuard",
  666018423
 ],
 "106077": [
  142,
  "Demonplate",
  -773852940
 ],
 "106078": [
  84,
  "combo50",
  -1209044185
 ],
 "106079": [
  85,
  "WitchTime",
  1160461124
 ],
 "106080": [
  274,
  "distance",
  -1157974421
 ],
 "106082": [
  86,
  "boss",
  4932035
 ],
 "106087": [
  26,
  "distance",
  -438067569
 ],
 "106091": [
  150,
  "ail",
  1131579358
 ],
 "106092": [
  16,
  "Demonplate",
  -13115672
 ],
 "107010": [
  390,
  "full",
  516887669
 ],
 "107011": [
  270,
  "Poison",
  1781465423
 ],
 "107015": [
  412,
  "resistDeath",
  -137091457
 ],
 "107020": [
  83,
  "godBoss",
  148399171
 ],
 "107023": [
  271,
  "clawIce",
  94727787
 ],
 "107028": [
  389,
  "kill",
  -1185597781
 ],
 "107035": [
  269,
  "combo50",
  -960973905
 ],
 "107036": [
  388,
  "combo50",
  505215466
 ],
 "107040": [
  384,
  "level",
  -82751494
 ],
 "107042": [
  267,
  "ail",
  -1819851994
 ],
 "107043": [
  320,
  "ail",
  1146741693
 ],
 "107048": [
  385,
  "kill",
  662593209
 ],
 "107049": [
  386,
  "combo50",
  -819529894
 ],
 "107052": [
  387,
  "enemyGuard",
  1991425635
 ],
 "107054": [
  268,
  "level",
  518616827
 ],
 "107059": [
  82,
  "combo50",
  -693283597
 ],
 "107064": [
  262,
  "boss",
  617186564
 ],
 "107072": [
  263,
  "MPcost",
  1318952698
 ],
 "107075": [
  80,
  "ail",
  -420216170
 ],
 "107077": [
  264,
  "combo100",
  -339071001
 ],
 "107082": [
  81,
  "buff",
  1872643597
 ],
 "107083": [
  265,
  "Illness",
  1919210072
 ],
 "107086": [
  266,
  "Exsanguinate",
  561854923
 ],
 "107088": [
  156,
  "combo50",
  1043120473
 ],
 "107092": [
  154,
  "boss",
  -200027930
 ],
 "108015": [
  429,
  "level",
  1221907960
 ],
 "108038": [
  382,
  "distance",
  831515889
 ],
 "108043": [
  383,
  "kill",
  -578654479
 ],
 "108066": [
  79,
  "ail/kill",
  317294277
 ],
 "108071": [
  78,
  "distance",
  2006373331
 ],
 "108073": [
  381,
  "Bird",
  -1112769521
 ],
 "108075": [
  260,
  "level",
  1048555919
 ],
 "108084": [
  261,
  "consecutive",
  1053108299
 ],
 "108109": [
  259,
  "fallen",
  -1201323991
 ],
 "108120": [
  15,
  "castTime",
  1797188467
 ],
 "201017": [
  426,
  "guardChance",
  1067593212
 ],
 "201019": [
  427,
  "level",
  439351392
 ],
 "201022": [
  428,
  "thunderHit",
  1649469023
 ],
 "201028": [
  258,
  "counterChance",
  212853202
 ],
 "201036": [
  23,
  "revived",
  -1773010990
 ],
 "201054": [
  380,
  "ground",
  -748269682
 ],
 "201064": [
  256,
  "mob",
  -175613027
 ],
 "201065": [
  378,
  "mob",
  915307292
 ],
 "201067": [
  257,
  "boss",
  -2123672643
 ],
 "201068": [
  379,
  "boss",
  -1900468965
 ],
 "201079": [
  252,
  "mob/near",
  1670846173
 ],
 "201083": [
  253,
  "level",
  1576777501
 ],
 "201088": [
  377,
  "front",
  -1807282669
 ],
 "201091": [
  77,
  "boss",
  890757304
 ],
 "201096": [
  254,
  "boss",
  -525655164
 ],
 "201098": [
  255,
  "boss",
  -149557846
 ],
 "201102": [
  249,
  "Undead,God,Sorcerer",
  -1021000621
 ],
 "201104": [
  75,
  "mob/near",
  565141519
 ],
 "201118": [
  250,
  "guard",
  -1469583364
 ],
 "201120": [
  76,
  "guard",
  -1552645031
 ],
 "201121": [
  251,
  "boss",
  -1316970162
 ],
 "201126": [
  1,
  "revived",
  884872159
 ],
 "201127": [
  145,
  "lethal",
  -1796112087
 ],
 "202020": [
  246,
  "distance",
  560805121
 ],
 "202021": [
  247,
  "male",
  1084261422
 ],
 "202023": [
  248,
  "maleOther",
  -2108696003
 ],
 "202040": [
  244,
  "evade",
  1244275026
 ],
 "202043": [
  376,
  "casting",
  2027181467
 ],
 "202045": [
  245,
  "chance",
  207545261
 ],
 "202049": [
  243,
  "target",
  -1110656012
 ],
 "202052": [
  425,
  "lethal",
  853409804
 ],
 "202061": [
  309,
  "yes",
  1238307227
 ],
 "202067": [
  373,
  "evade",
  -484649525
 ],
 "202069": [
  374,
  "demon",
  -1915643037
 ],
 "202070": [
  375,
  "demon/near",
  1940173300
 ],
 "202073": [
  314,
  "God",
  -663444700
 ],
 "202093": [
  372,
  "level",
  -1012119559
 ],
 "202096": [
  312,
  "yes",
  -30030435
 ],
 "202108": [
  371,
  "low",
  -177011603
 ],
 "202115": [
  242,
  "boss",
  827565869
 ],
 "202116": [
  73,
  "demon",
  -2087940873
 ],
 "202117": [
  74,
  "demon",
  1345564869
 ],
 "202125": [
  70,
  "evade",
  724819411
 ],
 "202129": [
  71,
  "distance",
  1234781122
 ],
 "202131": [
  240,
  "boss",
  118386
 ],
 "202133": [
  241,
  "boss",
  322391668
 ],
 "202140": [
  72,
  "casting",
  1904575539
 ],
 "202144": [
  69,
  "divine",
  258190302
 ],
 "202146": [
  239,
  "boss",
  -1276001527
 ],
 "202156": [
  236,
  "distance",
  2097931189
 ],
 "202159": [
  67,
  "boss",
  2049057521
 ],
 "202160": [
  237,
  "antiBoss",
  52192336
 ],
 "202162": [
  135,
  "yes",
  -969458230
 ],
 "202165": [
  68,
  "boss",
  692288865
 ],
 "202166": [
  238,
  "distance",
  1837180312
 ],
 "202168": [
  2,
  "distance",
  85569214
 ],
 "202169": [
  370,
  "mob/targetNear",
  -1289207109
 ],
 "202171": [
  235,
  "mob",
  -1263316862
 ],
 "202172": [
  66,
  "broken",
  264248870
 ],
 "202176": [
  137,
  "moreHP",
  1119250476
 ],
 "202178": [
  232,
  "Geass",
  -1221809449
 ],
 "202192": [
  233,
  "maleOther",
  1287282152
 ],
 "202193": [
  234,
  "boss",
  204041458
 ],
 "202199": [
  63,
  "distance",
  -168352835
 ],
 "202200": [
  318,
  "counter",
  -1457785002
 ],
 "202201": [
  64,
  "boss",
  -1874139505
 ],
 "202202": [
  65,
  "anti",
  1941180908
 ],
 "202203": [
  13,
  "yes",
  1093730911
 ],
 "202211": [
  62,
  "yes",
  1235021677
 ],
 "202214": [
  24,
  "mob",
  659703982
 ],
 "202215": [
  153,
  "lethal",
  -651825364
 ],
 "202218": [
  19,
  "ail",
  -619090410
 ],
 "202221": [
  140,
  "yes",
  97316985
 ],
 "202223": [
  14,
  "moreHP",
  -1561257989
 ],
 "202224": [
  134,
  "yes",
  -1342892894
 ],
 "202225": [
  133,
  "yes/counter",
  -1567979074
 ],
 "203015": [
  424,
  "level",
  873219292
 ],
 "203022": [
  369,
  "lethal",
  1676658842
 ],
 "203026": [
  61,
  "gender",
  227886784
 ],
 "203029": [
  367,
  "revived",
  -1773010990
 ],
 "203032": [
  368,
  "God",
  136916795
 ],
 "203053": [
  60,
  "ail/revived/revived/revived/revived",
  -355170485
 ],
 "203054": [
  231,
  "nearRange",
  9843123
 ],
 "203062": [
  227,
  "maleHeal",
  -1694936953
 ],
 "203067": [
  228,
  "casting",
  -365893606
 ],
 "203070": [
  229,
  "level",
  -1459933121
 ],
 "203073": [
  58,
  "nearRange",
  -321663064
 ],
 "203076": [
  230,
  "boss",
  -1800836713
 ],
 "203081": [
  59,
  "casting",
  1440320996
 ],
 "203085": [
  225,
  "debuff",
  489672101
 ],
 "203098": [
  226,
  "casting",
  -1171543468
 ],
 "203106": [
  148,
  "lethal",
  -287226864
 ],
 "203110": [
  147,
  "boss",
  74158100
 ],
 "203112": [
  126,
  "hp",
  -1377328537
 ],
 "300070": [
  434,
  "airborne",
  -631647150
 ],
 "300140": [
  422,
  "water",
  -617967448
 ],
 "300160": [
  423,
  "Dragon",
  1747098068
 ],
 "300170": [
  366,
  "hp30",
  -1220092433
 ],
 "300300": [
  421,
  "attackMagic",
  776836247
 ],
 "300360": [
  224,
  "chest",
  -77350716
 ],
 "300470": [
  409,
  "Stun",
  -2069815079
 ],
 "300500": [
  420,
  "Dragon",
  257345980
 ],
 "300540": [
  365,
  "inedible",
  -1184882793
 ],
 "300710": [
  419,
  "SoulSpark",
  -1688715862
 ],
 "300730": [
  222,
  "half",
  339238340
 ],
 "300740": [
  223,
  "near",
  -1229707959
 ],
 "300760": [
  364,
  "half",
  -1581842430
 ],
 "300770": [
  416,
  "surviveChance",
  1485650492
 ],
 "300830": [
  417,
  "mountain",
  781846122
 ],
 "300890": [
  418,
  "distance",
  -1334826312
 ],
 "300950": [
  308,
  "evaded",
  1396139548
 ],
 "300960": [
  360,
  "Explode",
  1949957129
 ],
 "300990": [
  361,
  "fireHit",
  -736821845
 ],
 "301000": [
  362,
  "iceHit",
  -1550919288
 ],
 "301010": [
  363,
  "darkHit",
  -1718053141
 ],
 "301120": [
  358,
  "lethal",
  -1281203303
 ],
 "301130": [
  221,
  "chance",
  -2012001015
 ],
 "301150": [
  359,
  "inflict",
  1252948316
 ],
 "301260": [
  356,
  "low",
  48011668
 ],
 "301310": [
  357,
  "near",
  402926475
 ],
 "301390": [
  355,
  "heal",
  344429964
 ],
 "301490": [
  220,
  "half",
  -1774621958
 ],
 "301500": [
  354,
  "Undead",
  1234154023
 ],
 "301600": [
  218,
  "half",
  1574462686
 ],
 "301730": [
  219,
  "bossLow",
  -456685570
 ],
 "301840": [
  310,
  "near",
  -1072914442
 ],
 "301930": [
  349,
  "God",
  1908673782
 ],
 "301940": [
  350,
  "God",
  -2003056290
 ],
 "302000": [
  351,
  "earthHit",
  1980298609
 ],
 "302010": [
  352,
  "lightHit",
  1599448381
 ],
 "302020": [
  353,
  "thunderHit",
  1475482955
 ],
 "302090": [
  348,
  "half",
  -593164352
 ],
 "302340": [
  347,
  "level",
  -1784119140
 ],
 "302590": [
  213,
  "Illness/Curse",
  -1199601950
 ],
 "302600": [
  214,
  "boss",
  -1582350552
 ],
 "302620": [
  215,
  "near",
  -472625346
 ],
 "302630": [
  216,
  "boss",
  -520993492
 ],
 "302660": [
  346,
  "fullMP",
  -1191689181
 ],
 "302740": [
  217,
  "lethal",
  -1281203303
 ],
 "302770": [
  54,
  "ail",
  302301034
 ],
 "302840": [
  344,
  "revived",
  1303003125
 ],
 "302850": [
  55,
  "revived",
  -2104442624
 ],
 "302950": [
  56,
  "human",
  790294558
 ],
 "302960": [
  57,
  "lethal",
  1884646693
 ],
 "302980": [
  345,
  "hit",
  -861002529
 ],
 "302990": [
  211,
  "target",
  155723832
 ],
 "303000": [
  212,
  "target",
  -698723062
 ],
 "303070": [
  52,
  "boss/twoAllies",
  902466132
 ],
 "303110": [
  209,
  "allAlive",
  -1950984128
 ],
 "303150": [
  210,
  "near",
  2051475748
 ],
 "303170": [
  343,
  "revived",
  -87079785
 ],
 "303180": [
  53,
  "revived/revived/target",
  1819245948
 ],
 "303250": [
  50,
  "ail",
  1182609344
 ],
 "303270": [
  51,
  "lethal",
  1954166614
 ],
 "303280": [
  207,
  "fallen",
  2042073940
 ],
 "303320": [
  208,
  "allyRevive",
  -785598673
 ],
 "303370": [
  342,
  "distance",
  -2099637145
 ],
 "303390": [
  204,
  "lethal",
  -179799725
 ],
 "303450": [
  10,
  "broken",
  -20909448
 ],
 "303460": [
  49,
  "Explode",
  856131678
 ],
 "303510": [
  205,
  "lethal",
  -89438952
 ],
 "303520": [
  206,
  "DT",
  -649190264
 ],
 "303610": [
  200,
  "near",
  702949718
 ],
 "303620": [
  46,
  "debuff/inflict",
  -406411067
 ],
 "303640": [
  47,
  "low/chance",
  -1926102209
 ],
 "303660": [
  48,
  "heal",
  -509261410
 ],
 "303710": [
  201,
  "SandWeapon/SandWall",
  1336685171
 ],
 "303750": [
  339,
  "mob/boss",
  -1278705785
 ],
 "303770": [
  340,
  "God",
  -1536323476
 ],
 "303780": [
  202,
  "afflicted",
  1925385338
 ],
 "303790": [
  319,
  "afflicted",
  234523092
 ],
 "303820": [
  203,
  "OL",
  -295223068
 ],
 "303830": [
  341,
  "strongest",
  596751683
 ],
 "303900": [
  195,
  "boss/rear",
  -1367366077
 ],
 "303910": [
  336,
  "boss",
  -1900468965
 ],
 "303920": [
  337,
  "rear",
  -1288186532
 ],
 "303930": [
  12,
  "broken",
  -1802646223
 ],
 "304000": [
  196,
  "God",
  1007062711
 ],
 "304030": [
  338,
  "God",
  -622043820
 ],
 "304050": [
  197,
  "broken",
  450939522
 ],
 "304080": [
  198,
  "kill",
  -14182083
 ],
 "304090": [
  199,
  "boss/Alchemy",
  925933742
 ],
 "304150": [
  194,
  "level",
  612625736
 ],
 "304300": [
  190,
  "near",
  -41802774
 ],
 "304336": [
  191,
  "FoamDeluge",
  -114123578
 ],
 "304337": [
  333,
  "distance",
  -1773290597
 ],
 "304338": [
  334,
  "lowestRes",
  585511880
 ],
 "304339": [
  45,
  "half",
  1022545261
 ],
 "304340": [
  192,
  "near",
  2059267068
 ],
 "304344": [
  193,
  "mob",
  -1236566518
 ],
 "304346": [
  335,
  "near",
  917083196
 ],
 "304350": [
  184,
  "Decay",
  1200545881
 ],
 "304351": [
  44,
  "Sorcerer",
  -489203369
 ],
 "304354": [
  185,
  "Wall",
  -1854352537
 ],
 "304356": [
  186,
  "machineAllies",
  258593374
 ],
 "304357": [
  187,
  "afflicted",
  258829473
 ],
 "304359": [
  188,
  "brute",
  -1536258386
 ],
 "304361": [
  189,
  "Fear",
  -415983911
 ],
 "304391": [
  178,
  "afflicted",
  -1050584564
 ],
 "304392": [
  179,
  "kick",
  1114180491
 ],
 "304393": [
  180,
  "counter",
  769385397
 ],
 "304395": [
  181,
  "Chocolat",
  215711287
 ],
 "304396": [
  331,
  "sameElement",
  -1106811682
 ],
 "304397": [
  41,
  "lethal",
  -1572812966
 ],
 "304398": [
  42,
  "SandWeapon/SandWall",
  2117295064
 ],
 "304400": [
  182,
  "airborne/selfAir",
  -944361704
 ],
 "304401": [
  183,
  "human",
  1412704927
 ],
 "304403": [
  332,
  "mob",
  2005573927
 ],
 "304405": [
  43,
  "near",
  418629094
 ],
 "304408": [
  128,
  "activeHeal",
  622421529
 ],
 "304409": [
  38,
  "divine",
  -1414367559
 ],
 "304410": [
  329,
  "targetNear",
  -1817303738
 ],
 "304413": [
  176,
  "mob",
  -1321545847
 ],
 "304414": [
  330,
  "distance",
  -2115396023
 ],
 "304415": [
  39,
  "afflicted",
  -931872870
 ],
 "304417": [
  40,
  "rear",
  -1746720818
 ],
 "304420": [
  177,
  "Machine",
  -1158560114
 ],
 "304426": [
  173,
  "airborne",
  1110314310
 ],
 "304430": [
  326,
  "dragonAllies",
  1872263748
 ],
 "304432": [
  327,
  "distance",
  -659351098
 ],
 "304433": [
  35,
  "broken",
  -311374420
 ],
 "304434": [
  152,
  "twin",
  -1434638764
 ],
 "304435": [
  174,
  "boss",
  -1708051757
 ],
 "304436": [
  328,
  "selfAir",
  -1501603545
 ],
 "304437": [
  36,
  "near",
  601176638
 ],
 "304439": [
  37,
  "mob",
  -185638797
 ],
 "304444": [
  175,
  "distance",
  -146238311
 ],
 "304451": [
  168,
  "horror",
  1422652845
 ],
 "304453": [
  169,
  "undeadAllies",
  -2110030788
 ],
 "304459": [
  170,
  "Therion",
  -1232848753
 ],
 "304461": [
  31,
  "OL",
  20604003
 ],
 "304464": [
  171,
  "OrderToCharge",
  -1998071354
 ],
 "304465": [
  32,
  "FoamDeluge",
  -89007262
 ],
 "304469": [
  21,
  "boss",
  -321879357
 ],
 "304473": [
  33,
  "Decay",
  -957521693
 ],
 "304474": [
  34,
  "Wall",
  1240840994
 ],
 "304476": [
  172,
  "mob",
  981316593
 ],
 "304479": [
  166,
  "boss/Ace/Ace",
  1588347603
 ],
 "304484": [
  167,
  "distance",
  -767217108
 ],
 "304485": [
  127,
  "combo50",
  237337797
 ],
 "304493": [
  30,
  "Chocolat",
  1097637131
 ],
 "304495": [
  163,
  "time60",
  1575817158
 ],
 "304497": [
  323,
  "brute",
  -1865205595
 ],
 "304498": [
  164,
  "Exsanguinate/debuffs",
  -299077889
 ],
 "304500": [
  324,
  "leftMate",
  1492091376
 ],
 "304501": [
  325,
  "rightMate",
  702080136
 ],
 "304504": [
  25,
  "Judgment",
  466653353
 ],
 "304507": [
  165,
  "bruteChance",
  -1079471438
 ],
 "304516": [
  155,
  "CrossingSouls",
  -1522153594
 ],
 "304522": [
  29,
  "DT",
  -1921560593
 ],
 "304525": [
  144,
  "lethal",
  1715052962
 ],
 "304529": [
  28,
  "Fear",
  1063504925
 ],
 "304531": [
  433,
  "boss",
  -1784730661
 ],
 "304532": [
  415,
  "boss",
  1450764437
 ],
 "304533": [
  322,
  "boss",
  168770477
 ],
 "304534": [
  162,
  "boss",
  -792846444
 ],
 "304539": [
  27,
  "boss",
  -250218897
 ],
 "304549": [
  151,
  "lethal",
  358769157
 ],
 "304550": [
  161,
  "slow/distance",
  2135985217
 ],
 "304551": [
  159,
  "boss",
  750756216
 ],
 "304554": [
  157,
  "boss",
  -380481930
 ],
 "304559": [
  22,
  "OrderToCharge",
  -550802353
 ],
 "304566": [
  0,
  "allyKO",
  -1865511357
 ],
 "304568": [
  18,
  "mns",
  312733010
 ],
 "304572": [
  136,
  "arena",
  1515698561
 ],
 "304575": [
  132,
  "Infinity",
  99590723
 ],
 "304579": [
  129,
  "allAlive/alone",
  275182748
 ],
 "304580": [
  130,
  "lethal",
  1838868542
 ],
 "304582": [
  9,
  "combo50",
  -797364081
 ],
 "1300010": [
  414,
  "mountain",
  781846122
 ],
 "The Seven Deadly Sins": [
  437,
  "sins/time40",
  -529942856
 ],
 "Scourgesand Obel Greina": [
  438,
  "defense/stoneBuff",
  647774140
 ],
 "Godentomber Absael": [
  439,
  "same",
  -255950370
 ],
 "Fellowship without End": [
  440,
  "staffCrit/soldierAlive/castTime",
  426972191
 ],
 "Labyrinth Death Match": [
  441,
  "far/boss/bossTypes/close/close",
  2082328879
 ],
 "Lougseus Invades": [
  442,
  "mysticalDemon",
  -386288550
 ],
 "Phantom Tower: Drill Den": [
  443,
  "mob",
  129028318
 ],
 "Surfside Summer Girls": [
  444,
  "female",
  722640871
 ],
 "Demonseye Keep": [
  445,
  "demonGod",
  -530842765
 ],
 "Akras Summoners' Hall": [
  446,
  "boss/mpHalf",
  178303918
 ],
 "Six Heroes of Legend": [
  447,
  "boss/divine/boss",
  1111340371
 ],
 "Original Wonders": [
  448,
  "humanAllies/topStr/topDef/topInt/topMnd",
  -2001464412
 ],
 "Shinobi Hollow": [
  449,
  "far/skillKill",
  -505582270
 ],
 "Lords of Demonium": [
  450,
  "closest/closest/kills5",
  -790565359
 ],
 "Antigod Labyreth": [
  451,
  "staffOnly",
  -175469088
 ],
 "Tempest's 4 Heavenly Kings": [
  452,
  "cooking/near",
  853300201
 ],
 "Rimuru vs Hinata": [
  453,
  "demon",
  588041384
 ],
 "Lougsarium": [
  454,
  "start20",
  78236014
 ],
 "Bionomic Laboratory": [
  455,
  "modulator",
  1449277090
 ],
 "Forge of Phaetus": [
  456,
  "weaponCount",
  -2007197552
 ],
 "Lay of the Raiju Slayers": [
  457,
  "boss",
  -794608135
 ],
 "Witch of Greed, Echidna": [
  458,
  "time40",
  -1525283807
 ],
 "Yule Roswaal Mansion": [
  459,
  "yes/allyCast",
  227248969
 ],
 "Spirit Knight and Great Spirit": [
  460,
  "far",
  -952167989
 ],
 "Rainforest Remnants": [
  461,
  "healStacks",
  1527349753
 ],
 "Overnight Campout": [
  462,
  "distance",
  -975589786
 ],
 "Atelier Ryza": [
  463,
  "humanAllies",
  40036688
 ],
 "Theopolis Magnus": [
  464,
  "mysterial",
  -1830731093
 ],
 "Demonshot Etherdiver": [
  465,
  "s3/lethal",
  834137940
 ],
 "Magura Nagura the Toxic": [
  466,
  "selfPoison/ailStacks/ailStacks",
  -1956028297
 ],
 "Takemikazuchi": [
  467,
  "near/boss",
  609970219
 ],
 "Trails in the Showdown": [
  468,
  "boss/boss/chance",
  147906393
 ],
 "Whereabouts of Light": [
  469,
  "brute",
  675387111
 ],
 "Marine Catastrophes": [
  470,
  "inflictAil",
  1204358687
 ],
 "Corrupt Dragon, Nidhogg": [
  471,
  "spiritKO",
  28693535
 ],
 "Groundwrither": [
  472,
  "breaks",
  264518488
 ],
 "Sky Fortress Damocles": [
  473,
  "same",
  -1558652734
 ],
 "Order of the Helius": [
  474,
  "payHP/target/target/godAllies",
  906713364
 ],
 "Outworld Ancient Library": [
  475,
  "ramp/spendStock",
  -1560597835
 ],
 "Guardgod Yuda Nys": [
  476,
  "notHumanSelf/revived",
  -935216105
 ],
 "Pandemonium": [
  477,
  "different",
  -1594155659
 ],
 "Mechagod Asuratron": [
  478,
  "demon",
  -549900654
 ],
 "House of Light and Fire": [
  479,
  "swordArmorTime/lethal",
  -18072021
 ],
 "Aldanian Empire": [
  480,
  "one/Plant,Creature/Plant,Creature/boss",
  192328650
 ],
 "Zable Fahr": [
  481,
  "spellHP",
  -532934267
 ],
 "Great War of Theodemonium": [
  482,
  "Beast",
  386761179
 ],
 "Crown Contest": [
  483,
  "fireWeapon/fireWeapon/Soldier,Knight/lethal",
  646716325
 ],
 "Compass": [
  484,
  "kills5",
  -2050423880
 ],
 "Four Advocates of Lilaha": [
  485,
  "godAllies",
  250818964
 ],
 "Tsukuyomi": [
  486,
  "neutralWeak",
  -539695954
 ],
 "Crows' Christmas": [
  487,
  "intDown/ramp",
  656872292
 ],
 "Three Sages": [
  488,
  "sorcerers",
  1182543141
 ],
 "The Bloody Valkyrie": [
  489,
  "Undead,God,Sorcerer",
  1124079469
 ],
 "Pleiades": [
  490,
  "axeOnly/axeOnly/Undead",
  -2086122102
 ],
 "Glacial Archfiend Xenobas": [
  491,
  "moreHP",
  -372689455
 ],
 "Dark Halloween Night": [
  492,
  "darkWeapon",
  -1204793
 ],
 "Star Reader Country": [
  493,
  "weaponElement",
  -811984874
 ],
 "Lougseus Sealed": [
  494,
  "sealed/sealed/shield/target",
  -1357659956
 ],
 "City of Conjury, St. Palm": [
  495,
  "clean",
  -1782675831
 ],
 "Unite!": [
  496,
  "different",
  -516930956
 ],
 "Seraphic Gate": [
  497,
  "onlyGod",
  -1487675935
 ],
 "Seaside Drive": [
  498,
  "perWeapon",
  -308342728
 ],
 "Heroic Spirits' Vacation": [
  499,
  "spearOnly/spearOnly/far",
  570717471
 ],
 "Firedrake Adeath, Agnius": [
  500,
  "ailCount",
  -720871038
 ],
 "Sequestered City": [
  501,
  "fullGauge/breakEvent",
  -1398936617
 ],
 "Zardstead": [
  502,
  "dragonAllies",
  -819986194
 ],
 "Green Hill Zone": [
  503,
  "full/hitStacks",
  705577930
 ],
 "VS. Eggman": [
  504,
  "specialHit/combo100/speedProc",
  -2021254292
 ],
 "Liberators": [
  505,
  "boss/godBoss/boss",
  -387877092
 ],
 "Thunderstorm Aragami": [
  506,
  "arena/human",
  1824239020
 ],
 "Lilaha Amgelle": [
  507,
  "alliesDead",
  1674757117
 ],
 "Kairos Zobra": [
  508,
  "human/distance/distance/gauge/lowGauge",
  295008812
 ],
 "Elmaria Farm": [
  509,
  "noWeak",
  -32970013
 ],
 "Soul Blade": [
  510,
  "divine",
  804839863
 ],
 "Atziluth Hypercirculator": [
  511,
  "ail/flinch",
  1678972726
 ],
 "Wings of Freedom": [
  512,
  "humanAllies",
  -1623493024
 ],
 "Doomsday Titan": [
  513,
  "combo100/revived/revived",
  -233511091
 ],
 "Valentine Beat": [
  514,
  "extraTaken/ramp/ramp",
  480400043
 ],
 "Individual Drive": [
  515,
  "airborne/ground",
  1769485222
 ],
 "World Tour": [
  516,
  "waves3",
  1391037787
 ],
 "Welcome to a New Era": [
  517,
  "broken",
  1493789910
 ],
 "Chronos": [
  518,
  "lethal",
  1460370773
 ],
 "Demon Lord Karma-Noug": [
  519,
  "chance/front/front",
  -1321791512
 ],
 "Midwinter's Eve Dash": [
  520,
  "changedClose",
  1872978165
 ],
 "Disintegration": [
  521,
  "boss",
  376756379
 ],
 "Veldora's Journal": [
  522,
  "half",
  -631823047
 ],
 "Bunker": [
  523,
  "captain/combo50",
  -1693457054
 ],
 "Trick Night Capriccio": [
  524,
  "horror/ail",
  982994753
 ],
 "Rotswyrm Heldire": [
  525,
  "close/inflictAil",
  -1493521067
 ],
 "Symbol of Annihilation": [
  526,
  "intHigher/intHigher/mndHigher/mndHigher/distance",
  -105377990
 ],
 "Lacuer Armory Contest": [
  527,
  "same/counterChance/nearRange/nearRange/counter",
  -47066304
 ],
 "All-Father, Odin": [
  528,
  "ramp/casting",
  -515210088
 ],
 "Einherjar": [
  529,
  "living",
  -880851388
 ],
 "Heat Wave Wars": [
  530,
  "ramp",
  2098056659
 ],
 "Summer Day Chronicles": [
  531,
  "untargeted",
  -321711266
 ],
 "Thrall of God, Apropolika": [
  532,
  "far",
  1084027783
 ],
 "Interstellar Ship Experion": [
  533,
  "distance",
  -905022840
 ],
 "Order of the Black Knights": [
  534,
  "blackKnights/blackKnights/debuff",
  -1468594702
 ],
 "Summoned Spirits": [
  535,
  "debuffs10",
  -18916506
 ],
 "Mechagod Metatron": [
  536,
  "lowerHP",
  -1000805759
 ],
 "Celestial": [
  537,
  "hits50",
  1412784565
 ],
 "Father and the Homunculi": [
  538,
  "creatures",
  1775325400
 ],
 "Human Transmutation": [
  539,
  "machine/stockLow/target/target",
  -164673497
 ],
 "Gallant Fire, Imperial Ice": [
  540,
  "high50/belowHalf/belowHalf/lethal",
  1542485817
 ],
 "Archbeing Mia Lumaire": [
  541,
  "weakThunder/weakLight",
  -2078101826
 ],
 "Sweet Granzelian Rock": [
  542,
  "ramp/ramp/buff",
  -2108250545
 ],
 "One Of A Kind": [
  543,
  "yes/airborne/selfAir",
  815303390
 ],
 "Let's Hit The Climax!": [
  544,
  "targetNear",
  -190600319
 ],
 "Bahamut the Imperator": [
  545,
  "solo",
  733377526
 ],
 "Cloud God Murda Yuvvis": [
  546,
  "stockMax",
  -337263639
 ],
 "Brave Vesperia": [
  547,
  "human/nonhumanAllies/lethal",
  -1809060038
 ],
 "Ultra Kronos": [
  548,
  "swordGuard/swordNear/swordAllies/target/target",
  555422181
 ],
 "Battle of Eldrant": [
  549,
  "specials",
  -1055217794
 ],
 "Antigod Samael": [
  550,
  "poisoned/afflicted",
  -2144552491
 ],
 "Halloween Night Drive": [
  551,
  "motion",
  1043936588
 ],
 "Master of Sands": [
  552,
  "hitStacks",
  -700189828
 ],
 "Prefects of God": [
  553,
  "revived",
  -1574556721
 ],
 "Devil May Cry 5": [
  554,
  "demon",
  52380060
 ],
 "Duel at the Qliphoth": [
  555,
  "same",
  -1066256620
 ],
 "Pantorbane": [
  556,
  "debuff",
  47440611
 ],
 "Divine Beast Baalmeight": [
  557,
  "otherGods/otherGods/afflicted/reverence",
  -1023320242
 ],
 "Simmering Sunshine": [
  558,
  "HydroShell",
  -1426873260
 ],
 "Phantom Crows": [
  559,
  "fallen",
  1378295464
 ],
 "Apel Nexus the Icebound": [
  560,
  "allyCast/selfFreeze/afflicted",
  2035219083
 ],
 "Lougseus, God of Ruin (2nd Form)": [
  561,
  "solo",
  -825488334
 ],
 "Dreadwyrm Galanova": [
  562,
  "threeAlive",
  -1818940788
 ],
 "Holy War": [
  563,
  "enemySpecial",
  197175377
 ],
 "White Monolith": [
  564,
  "thunderStacks",
  1565216201
 ],
 "Archbeing El'dravahna": [
  565,
  "ramp",
  -1624415466
 ],
 "Aldana Imperial Order": [
  566,
  "knights/knights/lethal",
  -824024981
 ],
 "Maylymare": [
  567,
  "ail/combo100/target",
  -722941874
 ],
 "Sworn Ally (My Bestie)": [
  568,
  "sameArk/allyRevive",
  861379518
 ],
 "Harvest Festival": [
  569,
  "creatures",
  216452461
 ],
 "Durandal Reborn": [
  570,
  "ramp",
  -2123151357
 ],
 "Valentine's Night": [
  571,
  "maleSelf/maleSelf/female/female",
  2113321260
 ],
 "Eren vs. the Female Titan": [
  572,
  "enemyGuard/liveParty/guard/enemySpecial",
  -219668758
 ],
 "The Resisters of Titans": [
  573,
  "scout/boss",
  -1387511268
 ],
 "Harmattancraft, St. Rose": [
  574,
  "bossSoldiers",
  -1602381699
 ],
 "Amaterasu": [
  575,
  "heals10",
  820246137
 ],
 "Santa Girls": [
  576,
  "buffs10",
  -1241590906
 ],
 "Flammie & Vuscav": [
  577,
  "manaStacks",
  -1251133504
 ],
 "Jack-o'-Lantern": [
  578,
  "kills4/kills4/deaths4/deaths4",
  -354287629
 ],
 "Council of Ten": [
  579,
  "humanTypes",
  112135123
 ],
 "Aldana Institute of Magic": [
  580,
  "sorcerers/kills10",
  -398496063
 ],
 "Divine Soldier Gannon": [
  581,
  "hit",
  -359239761
 ],
 "Machine Lifeforms": [
  582,
  "machineAllies/allyKO/allyKO",
  316101601
 ],
 "A Beautiful Songstress": [
  583,
  "debuffs/kill/kill",
  -804360515
 ],
 "Emil Head": [
  584,
  "afflicted",
  -445247331
 ],
 "Vaahs, Occulted God": [
  585,
  "plainHit",
  1622074394
 ],
 "Saika Guild": [
  586,
  "differentAllies",
  -1274704181
 ],
 "Paradise Rubel": [
  587,
  "copies/copies/diffGender",
  536197878
 ],
 "Lougseus, God of Ruin": [
  588,
  "ramp",
  -1791972191
 ],
 "Hagiopolis of Adan": [
  589,
  "high50/half/half",
  -856213189
 ],
 "Tide Beast Megalodon": [
  590,
  "combo5",
  874944923
 ],
 "Mindscape -God of Ruin-": [
  591,
  "near/alliesDead",
  1460603081
 ],
 "Kagutsuchi": [
  592,
  "near",
  1129612484
 ],
 "Guardians": [
  593,
  "God/godBoss",
  -1926799841
 ],
 "Game Master": [
  594,
  "fishStock",
  1592562864
 ],
 "Four Lords of Ruin": [
  595,
  "fourGods",
  -741221335
 ],
 "100 Nights and 1000 Skies": [
  596,
  "faintSelf",
  1384546404
 ],
 "Empire of Might": [
  597,
  "Stone",
  -1998653713
 ],
 "Maidens' Lovely Banquet": [
  598,
  "femaleAllies/femaleSupport/femaleSupport",
  -875361141
 ],
 "Devil May Cry Mobile Office": [
  599,
  "airCombo/kill/style7/style6/style5/style4/style3/style2/style1",
  -362666764
 ],
 "Ancient Ruins of St. Maurius": [
  600,
  "machineRamp",
  -1579360877
 ],
 "Radia's Starry Calamity": [
  601,
  "debuffs",
  1892217708
 ],
 "Phantom Tower": [
  602,
  "fallen",
  1966822679
 ],
 "White Christmas": [
  603,
  "allyKO",
  2044003340
 ],
 "Killing Machines": [
  604,
  "sharedType/specialTypes",
  1255147846
 ],
 "Banquet of the Nether": [
  605,
  "costume/tastyKill",
  -1862596323
 ],
 "From Zero": [
  606,
  "FromZero/FromZero/target",
  -1090156800
 ],
 "Ghost Hime Ogetsu": [
  607,
  "random",
  1871132588
 ],
 "Great War of Ruin": [
  608,
  "God",
  -1363807357
 ],
 "The Conqueror Of Flames": [
  609,
  "fireUnits",
  353182260
 ],
 "Galiano Falls": [
  610,
  "iceUnits",
  -1784677866
 ],
 "Imperator El'dravahna": [
  611,
  "ramp",
  -204539388
 ],
 "Unchained Beast": [
  612,
  "cleansed/cleansed/cleansed",
  1221759424
 ],
 "Apparition Gate Yudliare": [
  613,
  "dead",
  304412768
 ],
 "The Silver-Grey Swordsman": [
  614,
  "firstSkill/size",
  234331989
 ],
 "Blaze Garden": [
  615,
  "partyTypes",
  936033679
 ],
 "Ancient Weapon Lougahn": [
  616,
  "boss",
  321712608
 ],
 "Gorde War": [
  617,
  "human/human/near/near",
  -1202191966
 ],
 "The Spring of Sulfuric Acid": [
  618,
  "kill",
  1222990180
 ],
 "Stone World": [
  619,
  "Beast,Bird,Stone,Fish,Soldier,Knight,Sorcerer,Sniper/afflicted",
  -1132983339
 ],
 "Militia of the Departed": [
  620,
  "deadUndead/lethal",
  1116495881
 ],
 "Dimensional Rift": [
  621,
  "foreign",
  -1758692594
 ],
 "The Sword of Corpses": [
  622,
  "killStacks",
  -1972716319
 ],
 "Birth of the Rivazard": [
  623,
  "AstralRay",
  -570865483
 ],
 "Bell Tower of Guidance": [
  624,
  "near",
  -1675020821
 ],
 "White Knight's Vacation": [
  625,
  "fullGauge",
  1721562662
 ],
 "Ghost of Zeluen": [
  626,
  "Curse/target/target/target/target",
  -940960177
 ],
 "Divine Beast, Loug Mekia": [
  627,
  "firstMagic",
  -1464149381
 ],
 "Manmade Ether": [
  628,
  "ramp/full",
  763327618
 ],
 "Abandoned City of the Sea": [
  629,
  "emptyMP",
  2093709879
 ],
 "Hidden Pokkle Plains": [
  630,
  "near",
  -1651511773
 ],
 "Foreign Land Megrona": [
  631,
  "nonHumanBoss/soldiers",
  -2032969188
 ],
 "Aldana Colosseum": [
  632,
  "ramp",
  -1116313280
 ],
 "Great Temple Maja": [
  633,
  "ramp",
  -1057635299
 ],
 "Phoenix Blow": [
  634,
  "kill",
  839032110
 ],
 "Moonlit Murder": [
  635,
  "Blind",
  -803417030
 ],
 "FINAL FANTASY Adventure": [
  636,
  "arena",
  1245881090
 ],
 "Secret of Mana": [
  637,
  "mixedGender/swordBuffs",
  -1896626508
 ],
 "Trials of Mana": [
  638,
  "night",
  -233388434
 ],
 "Archangel Smile": [
  639,
  "surviveChance",
  1859196634
 ],
 "Aldanian Warriors": [
  640,
  "maleSelf/near",
  954827812
 ],
 "Geist Training Mountain": [
  641,
  "fourEnemies/startStacks",
  1380517847
 ],
 "Broken Sword at the Shore": [
  642,
  "water",
  -1446352106
 ],
 "Egg of Remy the Firebird": [
  643,
  "heat",
  1625156560
 ],
 "Granada Wharf": [
  644,
  "weaponArmor/town",
  2037871271
 ],
 "Knights of Blue Lights": [
  645,
  "knights",
  153909913
 ],
 "Fairies Forest": [
  646,
  "near/magicSurvive",
  -2021519623
 ],
 "Sylmiria Torch": [
  647,
  "Undead/Grudge",
  -246617495
 ],
 "Sorcerer's Eden": [
  648,
  "selfSorcerer",
  1366708994
 ],
 "House of the Witch": [
  649,
  "human",
  -1015381700
 ],
 "Flower of Falnia": [
  650,
  "forest/still",
  -111426087
 ],
 "Beast Falls": [
  651,
  "afflicted",
  -631260795
 ],
 "Crystal Castle": [
  652,
  "nonHuman",
  623999456
 ],
 "Thundercloud Zellania": [
  653,
  "debuff/dragonPresent",
  -610149288
 ],
 "Beast Hunter": [
  654,
  "fauna/oneEnemy",
  -531336306
 ],
 "Mirror Armor Mizel": [
  655,
  "counterChance/guardChance",
  198538829
 ],
 "Maiden's Prayer": [
  656,
  "maleSelf/female/female/otherSelf",
  1798078574
 ],
 "Flaming Hero": [
  657,
  "solo",
  258940817
 ],
 "Cavern Ale": [
  658,
  "selfBlind",
  -1930232651
 ],
 "Magic Mirror Pomram": [
  659,
  "femaleTarget/near",
  -1519626877
 ],
 "Bloody Moon": [
  660,
  "ail",
  1151587121
 ],
 "Miracle of Gorde": [
  661,
  "guard",
  595923411
 ],
 "Shrine of Heresy": [
  662,
  "counterChance/allyKO/allyKO",
  -362040595
 ],
 "Divine Beast Hunter": [
  663,
  "nonHumanBoss/hits/lightHit",
  -241061606
 ],
 "Dragon Treasure Reynicle": [
  664,
  "breakEvent",
  -28059195
 ],
 "Pirate Ship Legnis": [
  665,
  "femaleKO",
  -930285722
 ],
 "Golem Core": [
  666,
  "guard",
  1308534640
 ],
 "Heaven's Bow Star-Lord": [
  667,
  "antiWeak",
  -549288190
 ],
 "March of the Saints": [
  668,
  "mpChance",
  482442566
 ]
};
  function attachRules(db){
    db.events=[];
    const done=new Set();
    for(const a of [...db.items,...db.arks]){
      const ark=a.length<10,j=ark?4:11,entry=book[a[0]];
      if(!entry||a[2]==='crest')continue;
      const [i,recipe,stamp]=entry;
      const desc=ark?a[2]:a[10],name=ark?a[0]:a[1];
      if(signature([desc,a[j]])!==stamp){db.events.push({name,desc,changed:true});continue;}
      done.add(i);
      const spec=recipe.split('/');
      let idx=0,sourceIndex=0;
      const cond=(key,k,p,f,c=[])=>{
        const id=i+'.'+idx++;
        db.events.push({name,desc,id,key,k,p,f,source:a[0],ark});
        return [k,c.concat('q:'+key+'#'+id),p,f];
      };
      a[j]=a[j].map(([k,c,p,f])=>{
        if(!c.includes('x')){
          if([13,135].includes(i)&&k==='cap'||i===480&&k==='hp')return cond('boss',k,p,f,c);
          if(i===439&&c.includes('one'))return cond('God',k,p,f,c);
          if(i===648&&k==='mnd')return null;
          if(i===271)return null;
          return [k,c,p,f];
        }
        const key=spec.length===1?spec[0]:spec[sourceIndex++];
        if(!key)throw Error('Rule '+i);
        c=c.filter(v=>v!=='x');
        if(['tk','dmg'].includes(k)&&f>=1000)k='cap';
        if(i===524&&p===-25||i===240)k='tk';
        if(i===271){c=['ph'];p=6;}
        if(i===648)p=-5;
        if(i===456)p=80;
        if(i===483&&c.includes('one'))f=5000;
        if(i===658)c=c.filter(x=>x!=='x');
        if(k==='mp'&&![650,656].includes(i)||i===650&&key==='still')k='recoverMP';
        if(i===390){p=0;f=30;}
        if(i===658)c=[];
        if(i===659&&k==='recoverMP')p=0;
        if(i===61&&k==='hp')c=[];
        if(i===518&&k==='surv')c=[];
        if(i===13||i===62||i===135||i===140)c=['ph','mg'];
        if(i===134)c=['ph','ct'];
        if(i===138)c=['ph'];
        return cond(key,k,p,f,c);
      }).filter(Boolean);
      if(i===451)a[j].push(cond('weak','cap',0,5000,['mg']));
      if(i===93)a[j].push(cond('critChance','cap',0,15000,['one','ph']));
      if(i===519)a[j].push(cond('chance','cap',0,35000,['ph']));
    }
    db.ruleCount=done.size;
    db.itemBy=new Map(db.items.filter(it=>it[2]!=='crest').map(it=>[it[0],it]));
  }
  // Explicit predicates on normalized tags. An unknown event never grants a bonus.
  function battleState(o,U){
    const flags=new Set((o.statuses||'').toString().split(',').filter(f=>FLAG_KEYS.includes(f)));
    const opt=(key,max=100)=>o[key]==null||o[key]===''?null:Math.max(0,Math.min(max,Number(o[key])||0));
    const hp=opt('hpNow'),mp=opt('mpNow'),enemy=opt('enemyHP'),hits=opt('combo',9999),kill=opt('kills',999),time=opt('elapsed',3600);
    const race=o.race||'',self=U.race.toLowerCase(),sex=U.g?.toLowerCase();
    const human=['Knight','Sniper','Sorcerer','Soldier'],divine=['Spirit','Undead','Dragon','God'],demon=['Beast','Creature','Spirit','Undead'],brute=['Beast','Plant','Insect','Bird','Fish','Creature'];
    const pos=o.spacing,g=opt('specialNow'),n=opt('enemies',999),party=o.scenario==='SOLO_CHALLENGE'?[self]:o.teamTypes||[self,...String(o.partyRaces||'').toLowerCase().split(/[, ]+/).filter(Boolean).slice(0,3)], count=x=>party.filter(t=>t===x.toLowerCase()).length;
    const allies=o.scenario==='SOLO_CHALLENGE'?0:opt('alive',3),dead=opt('fallen',3),level=opt('unitLevel',120);
    const ratio=(x,d)=>Math.min(1,(x||0)/d);
    const ail=flags.has('ail')||['Poison','Illness','Curse','Blind','Stun'].some(k=>flags.has(k));
    return {race,self,flags,count,n,party,hp,mp,int:opt('intNow',99999),mnd:opt('mndNow',99999),style:opt('styleRank',7),manual:o.eventRates||{},states:{
      kills6:ratio(kill,6),debuffs8:ratio(opt('badCount',99),8),debuffs6:ratio(opt('badCount',99),6),selfDebuffs:ratio(opt('ownBad',99),5),lowHeals:ratio(opt('lowHeals',99),10),specialsUsed:ratio(opt('specialsUsed',99),3),yes:1,arena:0,target:0,divine:divine.includes(race),human:human.includes(race),demon:demon.includes(race),brute:brute.includes(race),
      horror:['Undead','Spirit','Creature'].includes(race),nonHuman:!!race&&!human.includes(race),
      same:race.toLowerCase()===self,different:!!race&&race.toLowerCase()!==self,notHumanSelf:!human.some(x=>x.toLowerCase()===self),
      selfSorcerer:self==='sorcerer',stoneBuff:self==='stone',Vazard:U.n==='Vazard',
      maleSelf:sex==='male',female:sex==='female',otherSelf:!!sex&&!['male','female'].includes(sex),gender:['male','female'].includes(sex),
      male:o.targetSex==='male',maleOther:['male','other'].includes(o.targetSex),femaleTarget:o.targetSex==='female',
      hp:ratio(hp,100),full:hp===100,half:hp!=null&&hp<=50,belowHalf:hp!=null&&hp<50,high50:hp>=50,high70:hp>=70,low:hp!=null&&hp<30,hp30:hp!=null&&hp<=30,
      targetLow:enemy!=null&&enemy<30,fullMP:mp===100,mpHalf:mp>=50,MPcost:mp>=2,payHP:hp>10,spellHP:hp>5,
      fullGauge:g===100,gauge:ratio(g,100),lowGauge:g!=null?1-g/100:0,
      level:ratio(level,100),combo50:hits>=50,combo100:ratio(hits,100),combo5:hits!=null&&hits<=5,hits50:ratio(hits,50),
      kill:kill>0,kills10:ratio(kill,10),kills5:ratio(kill,5),kills4:ratio(kill,4),
      time40:ratio(time,40),time60:ratio(time,60),time180:ratio(time,180),start20:time!=null&&time<20,
      distance:pos==='far'?1:0,far:pos==='far',nearRange:pos==='close',close:pos==='close',
      ail:ail||opt('ailCount',6)>0,debuff:flags.has('debuff')||opt('badCount',99)>0,debuffs10:ratio(opt('badCount',99),10),ailCount:ratio(opt('ailCount',6),2),
      buff:opt('goodCount',99)>0,buffs10:ratio(opt('goodCount',99),10),
      airCombo:flags.has('airborne')&&hits>=50,afflicted:flags.has('afflicted')||flags.has('selfPoison')||flags.has('selfFreeze')||flags.has('selfBlind'),
      ground:flags.has('ground')&&!flags.has('selfAir'),s3:flags.has('s3'),enemyGuard:flags.has('enemyGuard'),
      oneEnemy:n===1,fourEnemies:n>=4,twoAllies:allies>=2,threeAlive:allies===3,alone:allies===0,allAlive:allies>=1&&dead===0,
      fallen:ratio(dead,3),allyKO:dead>0||flags.has('allyKO'),alliesDead:dead>0&&allies===0,living:ratio(allies,3),
      humanAllies:ratio(party.filter(t=>human.some(h=>h.toLowerCase()===t)).length,3),dragonAllies:ratio(count('Dragon'),4),
      sorcerers:ratio(count('Sorcerer'),4),godAllies:ratio(count('God'),4),fourGods:count('God')===4,creatures:ratio(count('Creature'),4),
      partyTypes:ratio(new Set(party).size,15),differentAllies:ratio(party.filter(t=>t!==self).length,3),
      waves3:ratio(opt('waveN',99),3),breaks:ratio(opt('breakCount',99),3),breakEvent:opt('breakCount',99)>0,
      heals10:ratio(opt('heals',99),10),ailStacks:ratio(opt('ailProcs',99),10),motion:ratio(Math.floor(opt('moving',999)/2),10),
      stockLow:opt('stock',99)!=null&&opt('stock',99)<=1,specialTypes:ratio(opt('stock',99),10),
      weakThunder:flags.has('weakThunder'),weakLight:flags.has('weakLight'),anti:!!o.antiReady,
      attackMagic:o.role==='MAG',defense:ratio(Math.floor(opt('defNow',99999)/1000),10),
      night:o.field==='night',mountain:o.field==='mountain',town:o.field==='town',water:o.field==='water',desert:o.field==='desert',forest:o.field==='forest',heat:o.field==='heat',foreign:o.field==='foreign'
    }};
  }
  const AUTO_KEYS=new Set('random Atrophy castTime Demonplate OrderToCharge Fear DT Chocolat OL FoamDeluge Decay Wall SandWeapon SandWall chance Explode evade WitchTime LockOn critChance consecutive FixedTarget Slayer hits Infinity Recharge StarsLull CrossingSouls slow Exsanguinate bruteChance Ace undeadAllies Therion kick Alchemy allyRevive chest maleHeal Geass counterChance tasty GoldenDango leftMate rightMate lowestRes strongest earthHit lightHit thunderHit fireHit iceHit darkHit inedible resistDeath surviveChance SoulSpark guardChance sins staffCrit mysticalDemon demonGod topStr topDef topInt topMnd skillKill cooking mysterial spiritKO ramp spendStock swordArmorTime neutralWeak intDown shield hitStacks speedProc changedClose captain intHigher mndHigher blackKnights nonhumanAllies swordAllies poisoned reverence HydroShell thunderStacks knights sameArk liveParty scout manaStacks deaths4 humanTypes plainHit copies diffGender fishStock femaleAllies femaleSupport machineRamp sharedType costume tastyKill FromZero fireUnits iceUnits cleansed size deadUndead AstralRay emptyMP soldiers mixedGender startStacks magicSurvive Grudge dragonPresent fauna femaleKO mpChance'.split(' '));
  function inferPvE(db,u,x,o,seconds,skills,stats){
    const b=x.battle, flags=b.flags, s=b.states, cap=n=>Math.min(1,Math.max(0,Number(n)||0));
    const modes={},weights={},has=re=>skills.some(k=>re.test(k)),team=x.solo?[]:(o._friends||[]), other=x.solo?[]:b.party.slice(1);
    const races=team.length?team.map(t=>t.race):other,party=[u.race.toLowerCase(),...races];
    const count=r=>party.filter(t=>t===r).length;
    const female=team.filter(v=>v.g==='female').length, alive=x.solo?0:o.alive==null||o.alive===''?races.length:+o.alive;
    const set=(keys,v,m='auto')=>{for(const k of keys.split(' ')){weights[k]=cap(v);modes[k]=m;}};
    const est=(k,v)=>set(k,o.strictAuto?0:v,o.strictAuto?'off':'estimate');
    const known=(k,v)=>set(k,v?1:0);
    const observed=k=>o[k]!==''&&o[k]!=null;
    const duration=observed('elapsed')?+o.elapsed:seconds/(x.waves?3:1);
    const tempo=cap(duration/90),hit=observed('combo')?cap(+o.combo/100):cap(duration*(x.mode==='MAG'?1:2)/100);
    const magic=x.mode==='MAG',physical=['PHYS','HYB','BREAK'].includes(x.mode),press=x.boss?.65:.35;
    const spells=Math.ceil(duration/Math.max(1,+o.interval||6));
    const attacked=flags.has('hit')?1:cap(press*tempo+(x.solo?.35:.1));
    const special=observed('specialsUsed')?Number(+o.specialsUsed>0):x.mode==='ULTI'?.8:tempo*.55;
    const enemyEl=String(o.enemyEl||'').toLowerCase(),trait=JSON.stringify(u.tr);
    const dead=flags.has('dead'),own=(name)=>u.n===name;
    const names=team.flatMap(t=>t.skills),items=team.flatMap(t=>t.items);
    known('Atrophy',own('Jeanne'));known('OrderToCharge',/Order to Charge/i.test(trait));
    if(own('Demonplate Alice'))known('Demonplate',!dead);
    else est('Demonplate',/Demonplate/.test(trait)?x.boss?.4:.2:0);
    est('Fear',own('Diablo')?cap(.2+tempo*.45):0);
    if(observed('specialsUsed'))set('DT CrossingSouls',dead?0:special);else est('DT CrossingSouls',dead?0:special);
    if(b.hp!=null)known('Chocolat',s.full);else est('Chocolat',x.long?.35:.7);
    est('OL',own('Alphen')?Math.min(.6,hit*.75):tempo*.45);
    est('FoamDeluge LockOn',cap(.15+hit*.45));est('Decay',s.close?1:s.far?0:.45);
    known('Wall',has(/Wall( II)?$/i)||names.some(n=>/Wall( II)?$/i.test(n)));
    const sand=flags.has('skill')?1:observed('elapsed')&&+o.elapsed===0?0:x.mode==='TANK'?.25:.7;
    if(flags.has('skill')||observed('elapsed')&&+o.elapsed===0){set('SandWeapon',sand);set('SandWall',1-sand);}else{est('SandWeapon',sand);est('SandWall',1-sand);}
    est('Explode',special);est('WitchTime evade',s.evaded||flags.has('evaded')?1:attacked*(has(/Evade|Mirage|Illusion/)? .35:.12));
    est('FixedTarget',flags.has('untargeted')?0:flags.has('debuff')?.9:.4);
    est('Slayer',x.mode==='ULTI'?.8:tempo*.45);
    if(x.boss||dead)known('Infinity',!dead);else est('Infinity',special);
    est('Recharge',attacked*.35);est('StarsLull',tempo*.45);est('slow',has(/Slow|Speed Down/)? .8:x.debuff?.4:0);
    est('Exsanguinate',/Exsanguinate/i.test(trait)||names.some(v=>/Exsanguinate/i.test(v))?.6:0);
    known('Ace',!dead&&(!flags.has('lethal')||duration>=40));
    est('Therion',o.s1Only?1:cap(8/Math.max(8,Number(o.interval||6)*3)));
    known('kick',own('Chun-Li')&&physical);known('Alchemy',/Alchemy/.test(trait)&&physical);
    est('Geass',/Lelouch/.test(u.n)?.55:0);est('GoldenDango',o.s1Only?.5:.18);
    known('leftMate',items.includes('Kithdrake Medallion (Left)'));known('rightMate',items.includes('Kithdrake Medallion (Right)'));
    known('swordAllies',false);set('swordAllies',team.filter(t=>t.weapons.includes('sword')).length/3);
    known('sins',names.some(n=>/Seven Deadly Sins (Captain|Member)/.test(n)));
    known('mysticalDemon mysterial',has(/^Mysterial Power/));known('cooking',has(/Shion.s Cooking is Terrible/));
    known('blackKnights',skills.includes('Order of the Black Knights'));known('scout',skills.includes('Scout Regiment'));
    known('HydroShell',skills.includes('Hydro Shell'));known('SoulSpark',skills.includes('Soul Spark'));
    known('AstralRay',skills.includes('Astral Ray'));known('FromZero',skills.includes('From Zero'));
    known('Grudge',has(/Grudge/));known('costume',has(/^Mimicry /));
    known('demonGod',['beast','creature','undead','spirit'].includes(party[0])||has(/Mimicry .(Beast|Creature|Undead|Spirit)/));
    const vals=stats.slice(2,6),max=Math.max(...vals);
    for(const [i,k] of ['topStr','topDef','topInt','topMnd'].entries())known(k,vals[i]===max&&vals.filter(v=>v===max).length===1);
    const int=b.int??stats[4],mnd=b.mnd??stats[5];
    known('intHigher',int>mnd);known('mndHigher',int<=mnd);
    const strongest=team.every(a=>a.str<stats[2]);
    known('strongest',team.length===3&&strongest);known('captain',strongest);
    known('reverence',party[0]==='god'&&team.filter(a=>a.race==='god').every(a=>a.str<stats[2]));
    const human=['soldier','sorcerer','knight','sniper'];
    set('nonhumanAllies',party.filter(r=>!human.includes(r)).length/4);
    set('humanTypes',new Set(party.filter(r=>human.includes(r))).size/4);
    set('undeadAllies',count('undead')/4);set('soldiers',count('soldier')/4);set('knights',count('knight')/4);
    set('liveParty',(alive+1)/4);set('femaleAllies',female/3);set('diffGender',team.filter(t=>t.g!==u.g).length/3);
    const sexes=new Set([u.g,...team.map(t=>t.g)]);
    known('mixedGender',sexes.size===3);known('dragonPresent',count('dragon'));known('fauna',party.some(r=>/^(beast|bird|fish|dragon)$/.test(r)));
    known('femaleSupport',team.some(t=>t.g==='female'&&['HEAL','SUPPORT'].includes(t.mode)));
    known('sameArk',team.some(t=>t.ark==='Sworn Ally (My Bestie)'));
    set('copies',(1+team.filter(t=>t.ark==='Paradise Rubel').length)/4);
    for(const el of ['Fire','Ice'])set(el.toLowerCase()+'Units',(+u.els.includes(el)+team.filter(t=>t.els.includes(el)).length)/4);
    const fallen=x.solo?0:Math.min(3,+o.fallen||Number(s.allyKO)||0);
    set('deaths4',fallen/4);set('deadUndead',(fallen+count('undead'))/4);
    est('femaleKO',fallen&&female?female/Math.max(1,team.length):0);est('spiritKO',fallen&&races.includes('spirit')?.5:0);
    est('allyRevive',fallen&&has(/Revive|Resurrection|Reviv/)? .65:0);
    est('maleHeal',team.length?team.filter(t=>t.g==='male').length/team.length:Number(u.g==='male'));
    const ramp=duration<=60?duration/120:1-30/duration;
    est('ramp swordArmorTime',ramp);est('machineRamp',ramp*(1-attacked*.5));
    est('spendStock',magic?Math.min(1,3/spells):0);
    est('castTime',magic?(1-cap((+o.castBase||x.castBase||0)/80))*(x.nonstack?.35:.6):0);
    est('consecutive',magic?cap((spells-1)/10):hit);
    est('hits',hit);est('hitStacks',attacked*tempo);est('startStacks',cap((+o.waveN||1)/3));
    est('manaStacks',has(/Mana Magic|Mana Power|Mana Burst/)?cap(spells/10):0);
    const mp=b.mp??(stats[1]>0?100*Math.max(0,1-(+o.mpCost||0)*spells/stats[1]):100);
    est('emptyMP',cap(1-mp/25));est('random',.25);est('chance',.15);
    est('critChance',x.canCrit===false?0:cap((observed('critBase')?+o.critBase:10)/100)*.25);
    est('bruteChance',attacked*.15);est('counterChance',flags.has('counter')?.3:attacked*.1);
    est('guardChance',flags.has('guard')?.25:u.guard||has(/Guard/)?attacked*.12:0);
    est('resistDeath surviveChance',flags.has('lethal')?.5:attacked*.05);
    est('magicSurvive',flags.has('lethal')?.25:attacked*.03);
    est('mpChance speedProc',attacked*.15);est('shield',attacked*.2);est('staffCrit',.25);
    for(const el of ['fire','ice','light','dark','earth','thunder'])est(el+'Hit',el===enemyEl?attacked*.2:0);
    est('thunderStacks',enemyEl==='thunder'?attacked*ramp:0);
    const res=Object.entries(u.res||{}),low=Math.min(...res.map(a=>a[1]));
    set('lowestRes',enemyEl&&u.res?.[enemyEl]===low?1/res.filter(a=>a[1]===low).length:0);
    est('plainHit',x.weak||o.antiReady||flags.has('critical')?0:1-cap((observed('critBase')?+o.critBase:10)/100));
    known('neutralWeak',!!o.weak);est('intDown',has(/Lostoma|Blazer.*Magic/)?.7:x.debuff?.35:0);
    est('poisoned',flags.has('Poison')||s.selfPoison?.5:has(/Poison/)? .25:0);
    est('cleansed',s.afflicted&&has(/Cure|Cleanse|Recovery|Yggdrasil/)? .5:0);
    const many=x.waves||x.adds||b.n>1;
    est('size',x.boss?.85:.3);est('changedClose',many&&physical?.45:0);
    est('sharedType',Math.min(6,b.n|| (many?3:1))/6);est('skillKill',s.kill?1:many&&physical?.65:0);
    est('chest',x.farm?.55:x.waves?.15:0);
    // No inferred fish inventory or edible classification without evidence.
    set('fishStock',Math.floor((+o.fishHeld||0)/200)/45,observed('fishHeld')?'auto':'unknown');
    const food=o.foodEnemy||'';
    set('tasty tastyKill',food==='tasty'&&(s.kill||many)?1:0,food?'auto':'unknown');
    set('inedible',food==='inedible'&&(s.kill||many)?1:0,food?'auto':'unknown');
    return {weights,modes,roland:own('Ascended Roland')};
  }
  function activation(c,x,cs){
    const [key,id]=c.slice(2).split('#'),b=x.battle;
    if(!b)return 0;
    const w=x.wtypes||[],e=x.weaponEls||[],r=b.race,s=b.states;
    if(key==='arena'||key==='target')return 0;
    if(key==='bossLow')return +(!!x.boss&&b.flags.has('bossLow')&&(b.hp==null||b.hp<=15));
    if(key==='clean'&&s.afflicted)return 0;
    if(key==='emptyMP'&&b.mp!=null&&b.mp===100)return 0;
    if(key==='front'&&x.rear)return 0;
    if(key==='demonGod'&&r!=='God')return 0;
    if(key==='sameArk'&&x.solo)return 0;
    if(key==='antiWeak'&&x.weak)return 1;
    if(key==='swordNear'&&w.length!==1)return 0;
    if(key==='swordAllies'&&x.solo)return 0;
    if(key==='onlyGod'&&b.self!=='god')return 0;
    if(key==='otherGods'&&x.solo)return 0;
    if(key==='neutralWeak'&&!x.els?.includes('None'))return 0;
    if(key==='changedClose'&&s.far)return 0;
    if(AUTO_KEYS.has(key)&&x.inferred){
      if(key==='Demonplate'&&x.inferred.roland&&w.length!==1)return 0;
      if(key==='mysticalDemon'&&!s.demon||key==='staffCrit'&&!w.includes('staff')||key==='swordArmorTime'&&(!w.includes('sword')||x.atype!=='armor')||key==='machineRamp'&&!w.includes('machine')||key==='bruteChance'&&!s.brute)return 0;
      if((key==='SandWeapon'||key==='GoldenDango')&&w.length!==1)return 0;
      if(key==='SandWall'&&w.length!==1&&!Object.hasOwn(b.manual,id))return 1;
      if(Object.hasOwn(b.manual,id))return Math.min(1,Math.max(0,Number(b.manual[id])/100))||0;
      if(id==='261.0')return x.otherSpells/10||0;
      return x.inferred.weights[key]||0;
    }
    if(key==='same'&&b.flags.has('same'))return 1;
    if(key==='kills')return s.kills6;
    if(key==='killStacks')return s.kills10;
    if(key==='debuffs')return id.startsWith('601.')?s.selfDebuffs:id.startsWith('583.')?s.debuffs8:s.debuffs6;
    if(key==='healStacks')return s.lowHeals;
    if(key==='specials')return s.specialsUsed;
    if(key==='s3')return +b.flags.has('s3');
    if(key==='activeHeal')return +b.flags.has('heal');
    if(key==='Judgment')return +(x.guideUnit==='100481'&&b.flags.has('skill'));
    if(key==='cooking'||key==='scout'||key==='blackKnights'||key==='mysterial'||key==='mysticalDemon'){
      const n={cooking:"Shion's Cooking is Terrible",scout:'Scout Regiment',blackKnights:'Order of the Black Knights'}[key];
      const ok=n?x.skillSet.includes(n):x.skillSet.some(n=>n.startsWith('Mysterial Power'));
      if(key==='mysticalDemon'&&!s.demon)return 0;
      if(ok)return 1;
    }
    if(key==='modulator')return +!!x.gearNames?.includes('Bionomic Modulator');
    if(key==='pursuit')return +(b.flags.has('pursuit')||!!x.procActive);
    if(key==='staffCrit'&&!w.includes('staff'))return 0;
    if(key==='demonGod'&&r!=='God')return 0;
    if(key==='machineAllies'&&b.party.length)return id.startsWith('582.')?Math.min(1,(b.count('machine')+(r==='Machine'?b.n:0))/6):Math.min(1,(b.count('machine')-(b.self==='machine'?1:0))/3);
    if(key==='bossTypes'&&b.party.length)return x.boss?Math.min(1,new Set(b.party).size/6):0;
    if(key==='onlyGod'&&b.party.length)return +(b.self==='god'&&b.count('god')===1);
    if(key==='soldierAlive'&&b.party.length)return +(b.count('soldier')>Number(b.self==='soldier'));
    if(key==='otherGods'&&b.party.length)return Math.max(0,b.count('god')-Number(b.self==='god'))/3;
    if(key==='bossSoldiers'&&b.party.length)return x.boss?Math.max(0,b.count('soldier')-Number(b.self==='soldier'))/3:0;
    if(key==='sameElement'&&e.includes('None'))return 0;
    if(key==='intHigher'&&b.int!=null&&b.mnd!=null)return +(b.int>b.mnd);
    if(key==='mndHigher'&&b.int!=null&&b.mnd!=null)return +(b.int<=b.mnd);
    if(key==='style'+key.slice(-1))return +(s.kill&&b.style===Number(key.slice(-1)));
    if(key==='costume'&&x.skillSet.some(n=>n.startsWith('Mimicry [')))return 1;
    if(key==='swordNear'&&w[0]!=='sword')return 0;
    if(key==='boss')return +!!x.boss;
    if(key==='mob')return +!x.boss;
    if(key==='godBoss')return +!!(x.boss&&r==='God');
    if(key==='undeadBoss')return +(x.boss&&r==='Undead');
    if(key==='nonHumanBoss')return +(x.boss&&s.nonHuman);
    
    if(key==='broken')return +!!x.broken;
    if(key==='rear')return +!!x.rear;
    if(key==='mns')return x.mode==='MAG'&&x.nonstack?1:0;
    if(key==='attackMagic')return +(x.mode==='MAG');
    if(key==='solo')return +!!x.solo;
    if(key==='one')return +(w.length===1);
    if(key==='twin')return +(w.length===2&&w[0]===w[1]);
    if(key==='swords')return +(w.length===2&&w.every(v=>v==='sword'));
    if(key.endsWith('Only'))return +(w.length===1&&w[0]===key.slice(0,-4));
    if(key==='machine')return +w.includes('machine');
    if(key==='weaponArmor')return +(w.length>0&&x.atype==='armor');
    if(key==='weaponCount')return w.filter(v=>['sword','axe','hammer'].includes(v)).length/2;
    if(key==='perWeapon')return w.length;
    if(key==='fireWeapon'||key==='darkWeapon')return +e.includes(key==='fireWeapon'?'Fire':'Dark');
    if(key==='clawIce')return +(w.includes('claw')||e.includes('Ice')) + +w.some((v,i)=>v==='claw'&&e[i]==='Ice');
    if(key==='sameElement'||key==='weaponElement')return +(e.some(v=>cs.includes('e:'+v))&&(key!=='sameElement'||e.length===2&&e[0]===e[1]));
    if(key==='antiWeak')return +(s.anti||x.weak);
    if(key==='antiBoss')return +(s.anti&&x.boss);
    if(key==='weak')return +!!x.weak;
    if(key==='front'&&x.rear||key==='swordArmorTime'&&(!w.includes('sword')||x.atype!=='armor')||key==='machineRamp'&&!w.includes('machine'))return 0;
    if(key==='swordBuffs')return w.includes('sword')?s.buffs10*10/6>1?1:s.buffs10*10/6:0;
    if(key==='swordGuard')return +(w.length===1&&w[0]==='sword'&&s.enemyGuard);
    if(key==='swordNear')return +(w.length===1&&w[0]==='sword'&&b.flags.has('targetNear'));
    if(key==='airborne')return +b.flags.has('airborne');
    if(key==='bossTypes'&&!x.boss||key==='bossSoldiers'&&!x.boss||key==='bruteChance'&&!s.brute)return 0;
    
    if(key==='same'&&b.flags.has('same'))return 1;
    if(key==='different'&&b.flags.has('same'))return 0;
    if(key.includes(',')||['God','Dragon','Knight','Soldier','Plant','Stone','Fish','Machine','Undead','Sorcerer','Bird','Beast'].includes(key))return +key.split(',').includes(r);
    if(Object.hasOwn(s,key))return Number(s[key])||0;
    if(b.flags.has(key))return 1;
    return Math.min(1,Math.max(0,Number(b.manual[id]||0)/100))||0;
  }

  function condFactor(conds, ctx) {
    let f = 1, els = [];
    for (const c of conds) {
      if (c==='broken' && !ctx.broken || c==='mns' && !ctx.nonstack) return 0;
      if(c==='adds'&&!ctx.adds)return 0;
      if(c==='rear'&&!ctx.rear||c==='boss'&&!ctx.boss)return 0;
      if(c==='pair'&&(ctx.wtypes.length!==2||!ctx.wtypes.every(w=>['sword','machine'].includes(w))))return 0;
      if(c.startsWith('either:')&&!c.slice(7).split('|').some(w=>ctx.wtypes.includes(w)))return 0;
      if(c==='weaponElement'&&!conds.some(x=>x.startsWith('e:')&&ctx.weaponEls?.includes(x.slice(2))))return 0;
      if (ATK_TYPES.includes(c)) continue;
      if (c.startsWith('e:')) { els.push(c.slice(2)); continue; }
      if (c.startsWith('w:')) { const w = c.slice(2); if (w === 'none' ? ctx.wtypes.length : !ctx.wtypes.includes(w)) return 0; continue; }
      if (c.startsWith('a:')) { const a = c.slice(2); if (a === 'none' ? ctx.atype : a === 'any' ? !ctx.atype : ctx.atype !== a) return 0; continue; }
      if (c === 'one') { if (ctx.shape !== 'one'||ctx.wtypes.length!==1) return 0; continue; }
      if (c === 'two') { if (ctx.shape !== 'two') return 0; continue; }
      if (c.startsWith('u:')) { if (ctx.race !== c.slice(2)) return 0; continue; }
      if(c==='lottery')f*=ctx.strictAuto?0:.25;
      if(c==='x')return 0;
      if(c.startsWith('q:')){f*=activation(c,ctx,conds);if(!f)return 0;}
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
        case 'cast': if(conds.some(x=>ATK_TYPES.includes(x))&&!typeFactor(conds,m))continue; v = Math.min(80-(ctx.castBase||0),-pct) * ({ MAG: 0.6, HEAL: 0.8, SUPPORT: 0.6 }[m] || 0); break;
        case 'sct': v = ctx.spellOnly?0:(pct||flat) * ({ PHYS: 0.6, HYB: 0.6, BREAK: 0.6, SUPPORT: 0.4, HEAL: 0.3 }[m] || 0.1); break;
        case 'hunt': v=ctx.battle?.states.anti?pct:0;break;
        case 'gauge': v = pct * (m === 'ULTI' ? 1 : 0.2); break;
        case 'rev': case 'surv': case 'null': v = m === 'TANK' ? 8 : 4; break;
        case 'recoverMP': v=['MAG','HEAL','SUPPORT'].includes(m)?4:1;break;
        case 'regen': v=3;break;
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
  // Keys are stable unit IDs. WIP profiles remain explicitly labeled in the UI.
  const profiles={
    100251:['SShida','Dark','',1,/Dark Drive|Machine Boost|Sword Boost|Thaumaturgy Ring|Terror Melth/],
    100152:['ULeni','','staff',0,/Staff (High )?Boost|Robe (High )?Boost|No-Attribute (Attack )?Raise|Reinforce/],
    100990:['Yuda','','staff',0,/Staff (High )?Boost|Robe (High )?Boost|Arcane Up|Magic Up/],
    101011:['SArkh','Fire','',1,/Skill 3 |Purple Orb|Break Flurry|Axe (High |Giga )?Boost|Fire Drive/],
    101021:['SLonardo','Ice','sword',0,/Skill 3 |Purple Orb|Favored Sword|Two-Handed Sword|Ice Drive/],
    500260:['Benimaru','Fire','sword',1,/Skill 3 |Purple Orb|Fire Drive|Sword Boost|Machine Boost/],
    500270:['Hinata','Light','sword',0,/Skill 3 |Purple Orb|Favored Sword|Two-Handed Sword|Light Drive/],
    100212:['AMegius','','sword',0,/Skill 3 |Purple Orb|Favored Sword|Two-Handed Sword|No-Attribute Drive/],
    100961:['STele','Dark','',1,/Skill 1 |Stock Skill 1|Purple Orb|Machine Boost|Dark Drive/],
    100481:['SLoug','','',0,/Skill [13] |Stock Skill 1|Purple Orb|Fist Boost|Unclad Power|Light Drive/],
    100862:['ALaby','Thunder','machine',1,/Skill 1 |Stock Skill 1|Purple Orb|Thunder Drive|Machine Boost|Thaumaturgy Ring/],
    200030:['Leena','','staff',1,/MP Up|Arcane Up|Stock Skill 2|Skill Charge 2|Purple Orb/],
    200031:['Leena','','staff',1,/MP Up|Arcane Up|Stock Skill 2|Skill Charge 2|Purple Orb/],
    101250:['Mem','Dark','',1,/Stock Skill 2|Purple Orb|Dark Drive|Machine Boost|Sword Boost/],
    100142:['SMSera','','staff',0,/Healing Boost|MP Up|Arcane Up|Magic Chant|Healing High Boost/],
    'Demon Lord Judecca-Samekh':['wipwip','Thunder','spear',0,/Two-Handed Spear|Thunder Drive|Spear Boost/]
  };
  const batterySpell=/^(Honey Elixir|Winry's Apple Pie|Arcane Amrita)$/;
  const multiWeapon=(name,tags)=>tags.map(([k,c,p,f])=>{
    const ws=c.filter(s=>s.startsWith('w:'));
    if(ws.length<2)return [k,c,p,f];
    const rest=c.filter(s=>!ws.includes(s));
    if(name==='Compass')return [k,c.filter(s=>s!=='x'),p,f];
    if(name==='Wings of Freedom')return [k,['pair'],p,f];
    return [k,rest.concat('either:'+ws.map(s=>s.slice(2)).join('|')),p,f];
  });
  function itemRules(it){
    const [id,n]=it;
    return multiWeapon(n,it[11]).map(([k,c,p,f])=>{
      if(/faint.*break|break.*faint/i.test(it[10])&&['dmg','cap'].includes(k)
        &&!c.some(x=>x.startsWith('e:')||x==='sk'||x==='sp')&&!/Menoria/.test(n)
        || /Neptunus/.test(n)&&(k==='dmg'&&p===100||k==='cap'&&f===10000)){
        c=c.filter(x=>x!=='x').concat('broken');
      }
      if(n==='Crimzonian Edge'&&k==='brk')c=['rear'];
      return [k,c,p,f];
    });
  }
  function arkRules(a){
    return multiWeapon(a[0],a[4]).filter(([k,c,p])=>!(a[0]==='Kichijoji'&&p===-20)).map(([k,c,p,f])=>{
      if(a[0]==='Trails in the Showdown'&&k==='cdmg')c=['x'];
      if(a[0]==='Fellowship without End'&&k==='crit')c=['w:staff','x'];
      if(a[0]==='Lords of Demonium'&&k==='str')c=['adds','x'];
      if(a[0]==='Ancient Fairyland Mamanap')c=c.filter(x=>x!=='x');
      if(a[0]==='Atelier Ryza'&&k==='cap')c=['sk','broken'];
      if(a[0]==='Groundwrither'&&k==='cap')c=['broken','x'];
      if(a[0]==='Royal'&&k==='sct')c=['broken'];
      if(a[0]==='Lougseus, God of Ruin'&&['int','str'].includes(k))c=['boss','broken'];
      if(a[0]==='Doomdozer'&&k==='brk')c=['ph','rear'];
      if(a[0]==='Doomdozer'&&k==='dmg'&&p===15)c=['ph','boss'];
      if(a[0]==='Demonshot Etherdiver'&&c.some(x=>x.startsWith('e:')))c=c.filter(x=>x!=='x').concat('weaponElement');
      return [k,c,p,f];
    });
  }
  function gearPreference(it,c){
    const p=c.profile;if(!p)return 0;
    let score=0;
    if(it[2]==='weapon'){
      if(it[5]===p[1]&&p[1])score+=65;
      if(it[3]===p[2])score+=45;
      if(p[3]&&/Mecha-Cannon Veldis|Covert Gun Trishula/.test(it[1]))score+=32;
      if(p[0]==='SArkh'&&c.breaker&&it[3]==='axe')score+=50;
    }
    if(p[0]==='Leena')score+=it[6][1]*2;
    if(p[0]==='Yuda'&&/Sylvan Maidenstaff|Magic Mirror Pomram|G Bracelet/.test(it[1]))score+=27;
    if(p[0]==='ALaby'&&c.debuff&&/Scornsouls|Santa Top Hat/.test(it[1]))score+=90;
    if(p[0]==='wipwip'&&it[3]==='armor')score+=24;
    if(p[0]==='Mem'&&c.capped>=.65)score+=Math.min(28,it[6][0]/50);
    return score;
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
  function arkValue(a,c){
    const m=c.mode, magic=m==='MAG',phys=['PHYS','HYB','BREAK'].includes(m);
    const tags=a[4].map(([k,cs,p,f])=>{
      let w=1;
      const kinds=cs.filter(v=>ATK_TYPES.includes(v));
      if(kinds.length&&!typeFactor(cs,m)&&['crit','cdmg','brk','cast','sct','idef'].includes(k))w=0;
      if(k==='dmg'||k==='cap'){
        if(phys&&kinds.length&&kinds.every(v=>v==='sp'))w*=.12;
        if(m==='ULTI'&&kinds.includes('sp'))w*=1.35;
        if(magic&&kinds.includes('mg'))w*=1.25;
        if(m==='BREAK')w*=.55;
        if(c.offensive&&!kinds.length)w*=1.2;
      }
      if(k==='brk'&&c.breaker)w*=1.25;
      if(k==='cdmg')w*=1-(c.capped||0);
      if(k==='sct'&&phys)w*=c.long?1.45:1;
      if(k==='tk'&&c.offensive)w*=.3;
      if(k==='cast'&&c.nonstack&&magic)w*=c.long?.45:.15;
      if(k==='mp'&&c.long&&!c.external)w*=1.6;
      if(k==='str'&&m==='ULTI'&&c.dmg==='mag')w=0;
      if(k==='int'&&m==='ULTI'&&c.dmg==='mag')k='str';
      return [k,cs,p*w,f*w];
    });
    let score=tagScore(tags,{...c,castBase:c.arkCast??c.castBase})+(c.arkBonus?.(a,c)||0);
    const desc=a[2]||'';
    if(!c.solo&&m==='SUPPORT'){
      if(/all allies|party members/i.test(desc))score+=16;
      if(/duration of (?:stat )?(?:buff|debuff)|(?:buff|debuff) duration/i.test(desc))score+=c.long?24:10;
    }
    if(m==='HEAL'&&/healing magic|HP recovery from unit/i.test(desc))score+=12;
    if(c.long&&!c.external&&['HEAL','MAG','SUPPORT'].includes(m)&&/gradually recover MP|continuous MP regeneration/i.test(desc))score+=16;
    if(c.farm&&/item drop|chance to get an item/i.test(desc))score+=18;
    return score;
  }
  function roleMerit(skill,c,weight){
    if(weight<=0||weight>=10000)return weight;
    const [n,cost,kind,groups,scope,el,cond,,desc='']=skill;
    const m=c.mode, text=(n+' '+desc).replaceAll('％','%');
    const pct=Math.min(60,Number(/\+(\d+(?:\.\d+)?)%/.exec(text)?.[1]||0));
    let v=weight;
    if(m==='MAG'&&/physical attack|skill [123] |special damage/i.test(text)&&!/magic|INT|MP|damage taken/i.test(text))return 0;
    if(m==='MAG'&&c.spellOnly&&/SCT|Skill Charge|Stock Skill/i.test(text)&&!/(MP|magic damage)/i.test(text))return 0;
    if(m==='MAG'&&/magic(?:al)? (?:attack )?(?:power|damage)|attack magic damage|No-Attribute Attack Raise/i.test(text))v+=Math.min(24,pct)*(1-c.capped);
    if(m==='ULTI'&&/special (?:damage|power)|special boost|special gauge/i.test(text))v+=18;
    if(['PHYS','HYB'].includes(m)&&/physical attack|skill damage|SCT recovery/i.test(text))v+=9;
    if(m==='BREAK'&&/break (?:power|value)|Break \+|^Breaker/i.test(text))v+=20;
    if(m==='HEAL'&&/healing magic|HP recovery|resurrect|revive/i.test(text))v+=15+pct*.4;
    if(m==='SUPPORT'&&!c.solo&&(/all allies|debuff|all enemies/i.test(text)||kind==='M'&&scope>=2))v+=18;
    if(m==='TANK'&&/guard|damage taken -|attention drawn \+|^Defense Up|^HP Up/i.test(text))v+=15;
    if(c.long&&!c.external&&['HEAL','SUPPORT','MAG'].includes(m)&&/^(MP Up|Arcane Up)|restore MP/i.test(text))v+=7;
    if(c.long&&/^Fast /.test(n))v*=.55;
    if(c.speed&&/^Auto /.test(n))v*=.8;
    if(el&&c.els.includes(el)&&c.els.length===1&&!/shield|resist/i.test(n))v*=1.15;
    if(c.procCrit&&/^(Critical Up|Auto Critical|Ardor|Extra Attack Boost)/.test(n))v*=1.25;
    if(c.capped&&/damage cap|breakthrough/i.test(text))v+=20*c.capped;
    if(c.capped&&/^(Attack Up|Magic Up|Aim: Vitals)/.test(n))v*=1-.65*c.capped;
    return v;
  }
  function scoreItem(U, it, ctx) {
    if (it[1]==='Forbidden Coin' && (!ctx.broken || ctx.breaker)) return -100000;
    const m=ctx.mode, attack=ctx.offensive, cap=ctx.capped||0;
    const [hp,mp,str,def,int,mnd]=it[6];
    const flat=m==='ULTI'?(ctx.dmg==='mag'?int:str)/10:itemStats(it,m);
    const utility=['HEAL','SUPPORT','MAG'].includes(m)&&!ctx.external?mp*(ctx.long?.16:.04):0;
    const survival=attack?0:(m==='TANK'?0:hp/240+def/65+mnd/90);
    const covered=new Set(it[11].filter(t=>/^b[sc]:/.test(t[0])&&U.bd.some(n=>n.startsWith('Auto ')&&n.toUpperCase().endsWith(t[0].slice(3)))).map(t=>t[0].slice(3)));
    const tags=it[11].filter(([k])=>!covered.has(k.slice(3))&&!covered.has(({str:'BRAVE',int:'AURA',def:'FORT',mnd:'METIS'})[k])).map(([k,c,p,f])=>{
      let w=1;
      if(k==='dmg'||k==='wk'){
        if(m==='MAG'&&!c.some(t=>ATK_TYPES.includes(t)))w=1/GENERIC.MAG;
        if(attack)w*=1.6;
      }
      if(k==='cast'&&ctx.spellOnly&&ctx.nonstack)w=ctx.long?.45:.15;
      if(k==='tk'&&attack)w=.25;
      if(k==='sct'&&m==='ULTI')w=.25;
      if(k==='dmg'&&/Battle Start: Apply.*buff/i.test(it[10]))w*=ctx.long?.3:.8;
      if(k==='cdmg'&&attack)w*=1-cap;
      if(k==='crit'&&c.some(t=>ATK_TYPES.includes(t))&&!typeFactor(c,m))w=0;
      return [k,c,p*w,f*w];
    });
    let s=gearPreference(it,ctx)*.65+flat*(attack?.46*(1-cap*.6):1)+utility+survival+tagScore(tags,ctx);
    if(m==='MAG'&&!ctx.external)s-=it[11].filter(([k,c])=>k==='mpc'&&c.includes('ma')&&condFactor(c,ctx)).reduce((v,t)=>v+t[2],0)*(ctx.long?1:.15);
    if(ctx.long && !ctx.external && ['MAG','HEAL','SUPPORT'].includes(ctx.mode)){
      if (/MP regeneration|gradually restore MP|restore HP and MP/i.test(it[10])) s+=ctx.auto?32:12;
      if (/occasionally restore .*MP/i.test(it[10])) s+=ctx.auto?15:4;
    }
    if(ctx.breaker) s+=it[11].filter(t=>t[0]==='brk'&&condFactor(t[1],ctx)).reduce((v,t)=>v+t[2]*2,0);
    if(ctx.farm && /steal|item drop/i.test(it[10])) s+=25;
    if (it[2]==='weapon' && ctx.shape==='two' && U.wp===it[3]) s+=15;
    if (it[7] === U.n) s += 4;
    if (it[2] === 'weapon' && U.wp && ctx.shape!=='two') s += it[3] === U.wp ? 12 : 0;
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
    let profile=profiles[U.id]||profiles[U.n];
    if(opts.profilesOff||profile?.[0]==='Leena'&&(!opts.battery||mode!=='HEAL')||profile?.[0]==='SMSera'&&!['HEAL','SUPPORT'].includes(mode)||['Yuda','ULeni'].includes(profile?.[0])&&mode!=='MAG')profile=null;
    const keyP=profile?.[0], battery=keyP==='Leena';
    const md = U.md[mode];
    const dmg = md[2];
    const warn = [];
    // si ya tiene la versión mejorada, la anterior no se usa: se gasta al mejorar
    const availableSkill=n=>!opts.lock?.ban?.includes(n)&&db.arks.some(a=>own.arks.has(a[0])&&a[3].includes(db.skillIdx.get(n)));
    const learnDual=profile?.[3]&&!U.dw&&!opts.noLearnDual&&availableSkill('Dual Wield');
    const consumed = new Set(UPGRADES.filter(([, up]) => db.items.some(it => it[1] === up && own.items.has(it[0]))).map(([base]) => base));
    const ownItems = db.items.filter(it => own.items.has(it[0]) && !consumed.has(it[1]) && canEquip(U, it));
    const neutral = opts.el === 'None' && U.modes.includes('MAG');
    let els = neutral ? ['None'] : opts.el && U.els.includes(opts.el) ? [opts.el] : U.els.slice();
    const scenario=opts.scenario || (opts.focus==='farm'?'FARMING':'BOSS_SHORT');
    const waves=!!opts.waves||['MULTI_WAVE','FARMING','TOWER'].includes(scenario);
    const solo=opts.alive===0||scenario==='SOLO_CHALLENGE';
    const base={strictAuto:!!opts.strictAuto,offensive:(!opts.focus||opts.focus==='dmg')&&['MAG','PHYS','HYB','ULTI'].includes(mode),spellOnly:mode==='MAG'&&(!opts.focus||opts.focus==='dmg'),noAura:!!opts.noAura,mode,dmg,race:U.race,els,wtypes:[],atype:null,shape:'one',scenario,solo,waves,
      farm:scenario==='FARMING' && opts.loot, boss:opts.encounter?opts.encounter!=="mob":!waves || !!opts.finalBoss, adds:opts.encounter?["mob","adds"].includes(opts.encounter):waves||!!opts.adds,
      long:solo||['TOWER','BOSS_LONG_AUTO','BOSS_LONG_MANUAL'].includes(scenario),
      speed:['TIME_ATTACK','FARMING','BOSS_SHORT'].includes(scenario),
      auto:scenario==='BOSS_LONG_AUTO'||scenario==='FARMING',external:!solo && !!opts.external,
      weak:!!opts.weak && !neutral, broken:!!opts.broken, breaker:scenario==='BREAK_SPECIALIST'||mode==='BREAK',
      nonstack:mode==='MAG' && (opts.nonstack ?? (neutral && U.n==='Lenius Unbound'))};

    // ---------- equipo y arca (se eligen juntos; con sustitutos) ----------
    const lock = {...opts.lock};
    Object.assign(base,{battle:battleState(opts,U),guideUnit:String(U.id),skillSet:[...U.bd,...U.bm,...(opts.lock?.skills||[])],profile,otherSpells:Math.max(0,Math.min(10,Number(opts.otherSpells)||0)),rear:!!opts.rear&&!!opts.hasTank&&!solo,debuff:!!opts.debuff});
    // Player observations are estimates; no universal damage formula is assumed.
    const num=(k,max=100)=>Math.max(0,Math.min(max,Number(opts[k])||0));
    const seconds=num('seconds',3600)||(base.long?180:60);
    const len=keyP==='ULeni' && mode==='MAG' && neutral;
    const traits=U.tr.map(t=>t[1]).join(' ');
    const innate=[...U.bd,...(opts.insight?U.ins:[])];
    const canCrit=mode==='MAG' ? (opts.magicCrit==='yes'||(opts.magicCrit!=='no'&&
      (/attack magic (?:to |can )?deal critical|magic attacks? can critical/i.test(traits)||innate.some(n=>/^(All|No-Attribute|Fire|Ice|Earth|Thunder|Dark|Light) Magic Critical/.test(n)&&(n.startsWith('All ')||els.some(e=>n.startsWith(e==='None'?'No-Attribute':e))))))) : ['PHYS','HYB','BREAK'].includes(mode);
    const hit=num('rawHit',1e9), ceiling=num('hitCap',1e9);
    const pressure=({never:0,sometimes:.25,often:.65,always:1})[opts.capState]??(ceiling&&hit>=ceiling?1:0);
    const capped=typeof pressure==='number'?pressure:0;
    Object.assign(base,{capped,canCrit,castBase:keyP==='Yuda'&&!String(opts.castBase??'')?70:num('castBase',80)});
    const initialSkills=[...new Set([...(opts._chosen?[...U.bd,...U.bm]:base.skillSet),...(opts.insight?U.ins:[]),...(opts._chosen||[])])];
    base.inferred=inferPvE(db,U,base,opts,seconds,initialSkills,opts._stats||U.st||[0,0,0,0,0,0]);
    const pursuit=(a,c)=>!a?'':a[0]==='Sandwyrm'&&mode==='MAG'&&c.els.length===1&&c.els[0]==='Earth'?'earth':
      a[0]==='Icy Guardian'&&canCrit&&mode!=='MAG'&&num('iceRes')<100?'ice':
      a[0]==="Heaven's Bow Star-Lord"&&canCrit?'crit':'';
    const synergy=(a,c)=>{
      const p=pursuit(a,c);
      const freq=opts.critBase==null||opts.critBase==='' ? .25:num('critBase')/100;
      const proc=p==='earth'?1:p?freq*(p==='ice'?1-num('iceRes')/100:1):0;
      const extend=a[0]==='Vell=de=Org'&&seconds>90&&(mode==='SUPPORT'||len&&opts.extendOK);
      let bonus=0;
      if(battery)bonus=/Stardust Live|Halloween Night Drive/.test(a[0])?110:/Redemption of the Beast|Altar of the Forbidden Book/.test(a[0])?90:0;
      if(keyP==='SMSera'&&/Lougseus Sealed|Four Imperial Kings/.test(a[0]))bonus=70;
      if(keyP==='Yuda'&&a[0]==='Vell=de=Org')bonus=seconds>90?55:25;
      if(keyP==='Yuda'&&p==='earth')bonus+=45;
      if(profile&&p==='ice'&&['STele','SLoug','AMegius','Mem'].includes(keyP))bonus+=20*(1-num('iceRes')/100);
      if(p==='ice'||p==='crit')bonus+=Math.min(c.equipCrit||0,100-num('critBase'));
      return bonus+proc*(32+60*capped)+(extend?32:0);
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
    base.arkBonus=synergy; const arkScore=arkValue;
    const dualOk = !!learnDual||U.dw&&(!U.one||keyP==='SArkh')&&(!['TANK','HEAL','SUPPORT','BREAK'].includes(mode)||keyP==='SArkh'||battery);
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
      const c = { ...base, gearNames:[w1,w2,armor].filter(Boolean).map(it=>it[1]), weaponEls:[w1,w2].filter(Boolean).map(i=>i[5]), els: els2, wtypes: [w1, w2].filter(Boolean).map(it => it[3]), atype: armor ? armor[3] : null, shape: w2 ? 'two' : 'one' };
      const accR = rank(accsAll, () => c);
      let accs = accR.slice(0, 2).map(x => x[1]);
      // Revalue the next accessory after counting casting speed and continuous buffs.
      const first=lock.acc?.length?byId(lock.acc[0]):accs[0];
      if(first&&accR.length>1){
        const equipped=[w1,w2,armor,first].filter(Boolean).flatMap(i=>i[11]).filter(t=>condFactor(t[1],c));
        const castBase=Math.min(80,(c.castBase||0)+equipped.reduce((s,[k,cs,p])=>s+(k==='cast'&&typeFactor(cs,mode)?Math.max(0,-p):0),0));
        const remaining={...c,castBase};
        const next=rank(accsAll.filter(i=>i!==first),()=>remaining)[0];
        accs=[first,...(next?[next[1]]:[])];
      }
      if (lock.acc) accs = lock.acc.map(byId).filter(Boolean).concat(accs.filter(a => !lock.acc.includes(a[0]))).slice(0, 2);
      const profilePair=(profile?.[3]&&w2?90:0)+
        (['SShida','SArkh','Benimaru','STele'].includes(keyP)&&c.weaponEls.includes(profile[1])?85:0)+
        (keyP==='AMegius'&&c.wtypes.length===1&&c.wtypes[0]==='sword'&&base.broken?60:0)+
        (keyP==='Hinata'&&base.weak&&c.weaponEls.includes('Light')?50:0);
      const equippedTags=[w1,w2,armor,...accs].filter(Boolean).flatMap(it=>it[11]).filter(t=>condFactor(t[1],c));
      c.equipCrit=equippedTags.reduce((v,[k,cs,p])=>v+(k==='crit'?condFactor(cs,c)*p:0),0);
      c.arkCast=Math.min(80,c.castBase+equippedTags.reduce((v,[k,cs,p])=>v+(k==='cast'&&typeFactor(cs,mode)?Math.max(0,-p):0),0));
      c.gearNames.push(...accs.map(i=>i[1]));
      const total = profilePair+[w1, w2, armor, ...accs].filter(Boolean).reduce((t, it) => t + scoreItem(U, it, c), 0);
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
        const score=g.total+(a?arkScore(a,g.ctx):0);
        if(score>best){best=score;G=g;ark=a;}
      }
    }

    const { w1, w2, accs } = G; const armor = G.armor;
    els = G.els;
    const ctx = G.ctx;ctx.procActive=!!pursuit(ark,ctx);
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
    const gearTags = [w1, w2, armorIt, ...accs].filter(Boolean).flatMap(it => it[11]).concat(ark ? ark[4] : []).filter(t=>condFactor(t[1],ctx)).map(([k,c,p,f])=>[k,c,p*condFactor(c,ctx),f*condFactor(c,ctx)]);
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
      const desc=db.skills[i][8]||'';
      if(wt.length && /no weapon is equipped|when unarmed/i.test(desc))return 'equipo';
      if(/from behind|from the rear/i.test(desc)&&(!ctx.rear||mode==='TANK'))return 'posición';
      if(/non-boss enem/i.test(desc)&&!ctx.adds)return 'objetivo';
      if(/Horror-type enemies/i.test(desc)&&!['Creature','Undead','Spirit'].includes(opts.race))return 'raza';
      if(/continual movement/i.test(desc)&&(!opts.moving||ctx.solo))return 'movimiento';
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
    const sumTag=k=>gearTags.reduce((v,t)=>v+(t[0]===k&&!t[1].includes('x')&&(!t[1].some(x=>ATK_TYPES.includes(x))||typeFactor(t[1],mode))?t[2]:0),0);
    ctx.procCrit=procCrit;
    const cast0=Math.min(80,base.castBase+Math.max(0,-sumTag('cast')));
    const types=r?[r,...Object.keys(RACE_GROUP).filter(g=>RACE_GROUP[g].includes(r))]:[];
    const targetNames=types.flatMap(x=>mode==='MAG'?[x+' Geyser']:[x+' Slayer',x+' Buster']);
    const sourceText=[traits,...[w1,w2,armor,...accs].filter(Boolean).map(i=>i[10]),ark?.[2]].join(' ').toLowerCase();
    const human=['Knight','Soldier','Sniper','Sorcerer'], divine=['God','Dragon','Spirit','Undead'], beasts=['Beast','Plant','Insect','Bird','Fish','Creature'];
    const autoType=keyP==='SArkh'&&ctx.boss||keyP==='SLoug'&&r!=='God'||
      ({Yuda:human,SLonardo:beasts,Benimaru:human,Hinata:['Beast','Creature','Undead','Spirit'],AMegius:divine,
      STele:[...human,...divine],wipwip:divine,SShida:['Sorcerer','God','Creature']}[keyP]||[]).includes(r);
    const covered=!!r&&(autoType||!!opts.antiReady||targetNames.some(n=>innate.includes(n)||sourceText.includes(n.toLowerCase()))||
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
    const needDual=!!(learnDual&&w2);
    const mimics=keyP==='SShida'||keyP==='STele';
    if(needDual)pool.add(I('Dual Wield'));
    if(keyP==='Mem'&&ctx.capped>=.65&&!soloDmg)allOf(['HP Up MAX','HP Up III','Auto Protection']).forEach(i=>pool.add(i));
    if(profile)for(const i of teach.keys()){
      const n=db.skills[i][0];
      if(profile[4].test(n)||battery&&batterySpell.test(n)||mimics&&n.startsWith('Mimicry [')||
         keyP==='Mem'&&n==='Backstab'||keyP==='STele'&&n==='Magleon'||keyP==='ALaby'&&/^(Weak|Full Charge)$/.test(n))pool.add(i);
    }
    // Sustain is secondary to the role's main effects.
    function sustainScore(i){
      const [n,c]=db.skills[i];
      if(!teach.has(i)||ban.has(i)||!has(n)||check(i)||c<=0||U.bm.includes(n))return 0;
      if(n==='Proud Force'&&canCrit&&DPS)return 5;
      if(n==='Sorcery Awaken'&&mode==='MAG'||n==='Awaken'&&mode!=='MAG')return 3;
      if(n==='Auto Protection'&&opts.enemyType!=='mg'||n==='Auto Magic Barrier'&&opts.enemyType!=='ph')return 4;
      if(n==='Auto Regeneration'&&ctx.long||n==='Decoy'&&!gRev)return 3;
      if(/^HP Up( |$)/.test(n))return .25*c;
      return 0;
    }
    const reserves=new Map();
    for(const i of teach.keys()){
      const v=sustainScore(i);
      if(v){pool.add(i);reserves.set(i,v);}
    }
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
      if(n==='Dual Wield')return needDual?50000:0;
      if(batterySpell.test(n)&&battery)return 145;
      if(keyP==='SLonardo'&&(/^(Morningtide|Dusk)$/.test(n)||/MP is full|at max MP/i.test(d)||n==='Ice Raid'&&armor?.[1]==='Kingsway Fold, Oldeia'))return 0;
      if(keyP==='Mem'&&!soloDmg&&ctx.capped>=.65&&/^(HP Up|Defense Up|Auto Protection)/.test(n))return 16+c;
      if(keyP==='Yuda'&&n==='Magic Aura'&&!forced.includes(i))return 0;
      if(keyP==='Benimaru'&&/^(Morningtide|Dusk)$/.test(n)&&ark?.[0]==='Susanoo')return 0;
      if(keyP==='Mem'&&n==='Backstab')return opts.rear?48:0;
      if(keyP==='STele'&&n==='Magleon')return opts.s1Only?43:0;
      if(keyP==='ALaby'&&n==='Weak')return opts.debuff?80:0;
      if(keyP==='ALaby'&&n==='Full Charge')return 40;
      if(mimics&&n.startsWith('Mimicry [')){
        if(keyP==='SShida'&&['Sorcerer','God','Creature'].some(x=>n==='Mimicry ['+x+']'))return 0;
        return n==='Mimicry ['+r+']'?96:keyP==='SShida'?12:0;
      }
      if(profile&&profile[4].test(n)&&!otherElement(d)&&!/^(Skill 1 |Skill 3 )/.test(n)&& !/Break Flurry/.test(n))return (battery?32:14)+c*1.6;
      if(profile&&profile[4].test(n)&&/^Skill [13] /.test(n)&&mode!=='MAG')return 28+c;
      if(keyP==='SArkh'&&n==='Break Flurry')return ctx.breaker?80:0;
      if(keyP==='SShida'&&targetNames.includes(n)&&has('Mimicry ['+r+']')&&!ban.has(I('Mimicry ['+r+']')))return 0;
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
    const candidates=[...pool].map(i=>[i,roleMerit(db.skills[i],ctx,merit(i))||reserves.get(i)||0]).filter(x=>x[1]>0)
      .sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    const utilityById=new Map(candidates);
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
      const rank=(x,j)=>Math.floor(x.value/10000)*1000000+(j%stride)*10000+x.value;
      dp.forEach((x,j)=>{if(x&&rank(x,j)>rank(dp[best],best))best=j;});
      const path=[];
      for(let a=dp[best];a.prev;a=a.prev) path.push(a);
      return path.reverse();
    }
    const baseP=[...chosenP], baseS=[...chosenS];
    for(;;){
      const path=solve(candidates), conflicts=new Set();
      let anti=covered, casting=cast0, mimCount=0,restore=false;
      const sharp=path.some(x=>db.skills[x.i][0]==='Sharp Eyes');
      const matchShida=keyP==='SShida'&&path.some(x=>db.skills[x.i][0]==='Mimicry ['+r+']');
      if(matchShida)anti=true;
      const provider=matchShida||path.find(x=>targetNames.includes(db.skills[x.i][0]));
      for (const {i,slot} of path) {
        const name=db.skills[i][0];
        if(keyP==='SShida'&&name.startsWith('Mimicry [')&&name!=='Mimicry ['+r+']'&&++mimCount>(path.some(v=>db.skills[v.i][0]==='Mimicry ['+r+']')?6:7)||keyP==='Benimaru'&&sharp&&/^(Morningtide|Dusk)$/.test(name)){conflicts.add(i);continue;}
        if((battery||keyP==='ALaby')&&(batterySpell.test(name)||/^(Spirit Breath|Full Charge)$/.test(name))){
          if(restore){conflicts.add(i);continue;}restore=true;
        }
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
    if(needDual&&!chosen.includes(I('Dual Wield')))return build(db,unitName,mode,own,{...opts,noLearnDual:true});
    fss.sort((a,b)=>a.max-b.max);
    for(const i of forced) if(!chosen.includes(i)) warn.push('⚠ '+db.skills[i][0]+' ×');

    const cut = { remove: [], left: total }; // la lista ya se arma con su SC
    // cresta
    const finalSkills=[...new Set([...U.bd,...U.bm,...(opts.insight?U.ins:[]),...chosen.map(i=>db.skills[i][0])])];
    ctx.skillSet=finalSkills;
    ctx.inferred=inferPvE(db,U,ctx,opts,seconds,finalSkills,opts._stats||U.st||[0,0,0,0,0,0]);
    const crest = pickCrest(db, U, mode, dmg, els, {...ctx,castBase:Math.min(80,cast0+chosen.reduce((s,i)=>s+castGain(i),0))}, own);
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
    const addPct = (code, conds, pct) => { const mul=condFactor(conds,ctx);if(!mul)return; pct*=mul;const k = SK6.indexOf(code); if (k >= 0 && pct) ((conds.includes('x')||conds.includes('lottery')) ? condS : pctS)[k] += pct; };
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
    for(const [k,c,p,f] of gearTags)if(f&&SK6.includes(k)&&c.some(v=>v.startsWith('q:')))gearFlat[SK6.indexOf(k)]+=f;
    const fin6 = base6.map((b, k) => Math.round((b + gearFlat[k]) * (1 + pctS[k] / 100)));
    const stats = { base: base6, gear: gearFlat.map(Math.round), pct: pctS, cond: condS, wMul, aMul, final: fin6, condSrc: [...new Set(condSrc)].slice(0, 12),
      battle: (buffPct, withCond) => base6.map((b, k) => Math.round((b + gearFlat[k]) * (1 + (pctS[k] + (withCond ? condS[k] : 0) + ([2, 3, 4, 5].includes(k) ? buffPct : 0)) / 100))) };
    // ---------- potencia: un número para comparar builds del mismo rol (no es daño real) ----------
    const refined=inferPvE(db,U,ctx,opts,seconds,finalSkills,fin6);
    if(!opts._chosen&&[...AUTO_KEYS].some(k=>refined.weights[k]!==base.inferred.weights[k])){
      return build(db,unitName,mode,own,{...opts,_chosen:chosen.map(i=>db.skills[i][0]),_stats:fin6});
    }
    ctx.inferred=refined;
    const skillPow=chosen.reduce((v,i)=>v+Math.min(80,utilityById.get(i)||0),0)/3;
    const mainK = { MAG: 4, HEAL: 5, SUPPORT: 5, TANK: 3, HYB: 4 }[mode] || 2;
    const trPow = (U.tr || []).reduce((t, tr) => t + [...String(tr[1]).matchAll(/(?:damage|STR|INT|MND|healing)[^.+]{0,20}\+(\d+)%/gi)].reduce((a, m) => a + Math.min(+m[1], 300), 0), 0);
    const autoGear=G.total+[w1,w2,armorIt,...accs].filter(Boolean).reduce((v,it)=>v+scoreItem(U,it,ctx)-scoreItem(U,it,{...ctx,inferred:base.inferred}),0);
    const power = Math.round((autoGear + (crest.sc||0)*.35 + (ark ? arkScore(ark, ctx) : 0)) * 2 + skillPow * 3 + fin6[mainK] / 20 + trPow * 1.5);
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
    const mpModifier=gearTags.reduce((v,[k,c,p])=>v+(k==='mpc'&&c.includes('ma')?p:0),0);
    const cost=Math.ceil(num('mpCost',9999)*Math.max(.01,([...innate,...selected].includes('Magic Aura')?1.5:1)+mpModifier/100));
    const maxMP=fin6[1], tick=Math.floor(maxMP*num('regenPct')/100+num('regenFlat',9999));
    let mp=maxMP,casts=0,attempts=0,next=10;
    if(cost&&mode==='MAG')for(let sec=0;sec<seconds;sec+=Math.max(1,num('interval',600)||6)){
      while(next<=sec){mp=Math.min(maxMP,mp+tick);next+=10;}
      attempts++;if(mp>=cost){mp-=cost;casts++;}
    }
    const duration=num('buffTime',3600)*(ark?.[0]==='Vell=de=Org'&&opts.extendOK?1.5:1);
    const selectedItems=[w1,w2,armorIt,...accs].filter(Boolean);
    const activeRules=selectedItems.flatMap(it=>it[11]).concat(ark?ark[4]:[]).flatMap(t=>t[1].filter(c=>c.startsWith('q:')).map(c=>[c.split('#')[1],condFactor(t[1],ctx)]));
    const ruleSources={};
    for(const [id] of activeRules){
      const key=db.events.find(e=>e.id===id)?.key;
      if(AUTO_KEYS.has(key))ruleSources[id]=Object.hasOwn(ctx.battle.manual,id)?'manual':refined.modes[key];
    }
    const analysis={ruleSources,activeRules,profile:keyP,needDual, effective:hit&&ceiling?Math.min(hit,ceiling):0,seconds,proc,crit,canCrit,speed,covered,anti:covered||keyP==='SShida'&&selected.includes('Mimicry ['+r+']')||selected.some(n=>targetNames.includes(n)),len,duration,casts,attempts,cost,tick,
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
    const usedArks=new Set(common.excludeArks||[]); for (const sq of squads) {
      const members = sq.filter(m => db.unitBy.get(m.unit));
      const runOnce = (extra,previous=[]) => { const reserved=new Set(usedArks); const party = { S: [], P: [] }; const result=[];
        // Resolve party-wide buffs first while preserving display and lock indices.
        const priority=m=>m.mode==='SUPPORT'?2:m.mode==='HEAL'?1:0;
        members.map((m,k)=>({m,k})).sort((a,b)=>priority(b.m)-priority(a.m)).forEach(({m,k})=>{ const opts = { ...common, ...m.opts, excludeArks:[...reserved,...(m.opts?.excludeArks||[])],hasTank:members.some(v=>v!==m&&v.mode==='TANK'), _friends:members.flatMap((v,index)=>{
          if(index===k)return [];
          const u=db.unitBy.get(v.unit),p=previous[index];
          return [{race:u.race.toLowerCase(),g:u.g,els:u.els,mode:v.mode,skills:[...u.bd,...u.bm,...(p?.chosenIdx||[]).map(i=>db.skills[i][0])],str:p?.stats.final[2]||u.st?.[2]||0,items:p?.accs.map(i=>i[1])||[],weapons:p?.ctx.wtypes||[],ark:p?.ark?.[0]}];
        }), teamTypes:members.map(m=>db.unitBy.get(m.unit).race.toLowerCase()),alive:members.length-1, lock: { ...(m.opts && m.opts.lock || {}), skills: [...((m.opts && m.opts.lock && m.opts.lock.skills) || []), ...((extra[k]) || [])] }, party }; const r = build(db, m.unit, m.mode, own, opts); if(r.ark)reserved.add(r.ark[0]); r.teamOptions=opts; party.S.push(...r.partyOut.S); party.P.push(...r.partyOut.P); result[k]=r; }); return result; };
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
      if (members.length>1||Object.keys(extra).length) res = runOnce(extra,res);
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
      for(const r of res){
        if(r.ark)usedArks.add(r.ark[0]);
        if(r.unit.n==='Eris Greyrat'){
          const target=res.filter(a=>a.unit.g==='male').sort((a,b)=>b.stats.final[4]-a.stats.final[4])[0];
          if(target)notes.push('Eris → '+target.unit.n+' (mayor INT masculina estimada). Escudo del 200% de los PV máximos de Eris al inicio y cada 40 s.');
        }
      }
      const links=[];
      const synergy=synergy10(res.map(r=>member10(r.unit,r.mode,r.stats.final,r.teamOptions.el,!!r.teamOptions.insight)),common,links);
      out.squads.push({ links,synergy,members: res, notes, warn: w, shared: [...new Set(shared)] });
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
    const order=CREST_ORDER[mode]||CREST_ORDER[dmg]||CREST_ORDER.phys;
    const wanted=new Map(),add=(n,v)=>{if(n&&v>0)wanted.set(n,Math.max(wanted.get(n)||0,v));};
    const offensive=['MAG','PHYS','HYB','ULTI','BREAK'].includes(mode),cap=ctx.capped||0;
    const phys=['PHYS','HYB','BREAK'].includes(mode),magic=mode==='MAG';
    if(offensive){
      for(const el of els){
        const key=el==='None'?'No-Attribute':el;
        add(key+' Damage',(1-cap*.8)*(els.length===1?22:10));
        add(key+' LB',6+20*cap);
      }
      if(ctx.battle?.race){add(ctx.battle.race+' Damage',18*(1-.8*cap));add(ctx.battle.race+' Damage LB',6+18*cap);}
      if(ctx.weak&&(phys||magic)){
        const t=magic?'Magic':'Physical';
        add(t+' Weak Point Boost',19*(1-cap*.8));add(t+' Weakpoint LB',6+18*cap);
      }
      if(ctx.canCrit){add('Critical Damage',10*(1-cap));add('Critical LB',5+12*cap);}
      if(mode==='ULTI'){add('Special Damage',24*(1-cap*.75));add('Special Breakthrough',14+20*cap);}
      for(const t of ctx.wtypes){
        const w=WB[t];if(!w||magic&&t!=='staff')continue;
        add(w+' Boost',15*(1-cap*.7));add(w+' Boost LB',7+14*cap);
      }
      if(phys&&ctx.speed)for(const i of [1,2,3])add('Skill Charge '+i,ctx.profile?.[4]?.test('Skill '+i+' Boost')?18:7);
      if(ctx.breaker){add('Breaker',34);add('Break LB',28);}
      add(magic||mode==='ULTI'&&dmg==='mag'?'INT Up':'STR Up',11*(1-cap*.7));
      if(mode==='HYB')add('INT Up',11);
    }
    if(magic&&ctx.castBase<80&&(!ctx.nonstack||ctx.long))add('Boost Attack Magic Casting Speed',17);
    if(mode==='HEAL'||mode==='SUPPORT'){
      add('Boost Healing',mode==='HEAL'?25:14);add('Healing LB',mode==='HEAL'?21:10);
      if(ctx.castBase<80)add('Boost Healing Magic Casting Speed',16);
      add('MND Up',14);
    }
    const batt=ctx.profile?.[0]==='Leena';
    if(magic||mode==='HEAL'||mode==='SUPPORT')add('MP Up',batt?35:ctx.long&&!ctx.external?18:5);
    if(!ctx.offensive||mode==='TANK'){
      const v=mode==='TANK'?21:ctx.solo?14:9;
      const a=ctx.atype?ctx.atype[0].toUpperCase()+ctx.atype.slice(1):'Unclad';
      add(a+' Cut Damage Taken',v+3);
      for(const t of ['Physical','Magic']){add(a+' Cut '+t+' Damage Taken',v);add('Cut '+t+' Damage Taken',v);}
      add('HP Up',v*.8);add('DEF Up',v*.7);add('Cut Special Damage Taken',v*.8);
      if(ctx.battle?.race)add(ctx.battle.race+' Shield',v+2);
    }
    let best=null;
    for(const name of Object.keys(db.crests.stats)){
      if(!own.crests.has(name))continue;
      const allowed=pool(name);
      const choices=[...wanted].filter(([t])=>allowed.has(t)).sort((a,b)=>b[1]-a[1]).slice(0,3);
      const stats=db.crests.stats[name],flat=['HP','MP','STR','DEF','INT','MND'].map(k=>Number((new RegExp('\\b'+k+' ([0-9.]+)').exec(stats)?.[1]||'0').replaceAll('.','')));
      const fixed=itemStats({6:flat},mode==='ULTI'&&dmg==='mag'?'MAG':mode)*.45+flat[1]*(batt?.9:(magic||mode==='HEAL'||mode==='SUPPORT')&&ctx.long&&!ctx.external?.22:0);
      const sc=fixed+choices.reduce((s,t)=>s+t[1],0)+(order.includes(name)?.01*(order.length-order.indexOf(name)):0);
      if(!best||sc>best.sc)best={name,sc,traits:choices.map(t=>t[0]),stats,owned:true};
    }
    return best||{name:'—',traits:[],stats:'',owned:false,none:true};
  }
  // puntaje de cualquier pieza para un personaje (para el buscador de otras armas/equipo)
  function rateItems(db, U, items, ctx) { return items.map(it => [scoreItem(U, it, { ...ctx, wtypes: it[2] === 'weapon' ? [it[3]] : ctx.wtypes, atype: it[2] === 'attire' ? it[3] : ctx.atype }), it]); }
  function rateArks(db, arks, ctx) { return arks.map(a=>[arkValue(a,ctx),a]); }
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


  // Catalog snapshot. Keep full descriptions so conditions can be audited offline.
  const board10={"Brute Saber II":"Physical and Special attack damage +20%/ damage cap +10000 to Brute-type enemies.","Earth WP Breakthrough III":"When hitting an attribute weakness with Earth, damage cap +3000. When equipped with only one weapon, damage cap +6000 instead.","Anti- Type Breakthrough IV":"Anti- type damage cap +5000. When only one weapon is equipped, damage cap +10000 instead.","Giant Purge IV":"Magic attack damage to boss monsters +20%/ damage cap +6000.","Giant Purge":"Magic attack damage to boss monsters +20%.","Giant Purge II":"Magic attack damage to boss monsters +20%/ damage cap +2000.","Giant Purge III":"Magic attack damage to boss monsters +20%/ damage cap +4000.","Giant Purge V":"Magic attack damage to boss monsters +20%/ damage cap +10000.","Special Boost IV":"Special damage +30%/ damage cap +5000.","Thunder Rush III":"During 50+ hit combos, Thunder physical attack damage cap +8000.","Stone Rush III":"During 50+ hit combos, Earth physical attack damage cap +8000.","Divinity Saber II":"Physical and Special attack damage dealt +20%/ damage cap +10000 to divinity types.","Chance Meeting":"At max HP, skill damage cap +3000.","Counter Shield III":"Counter damage taken -30%.","Fire Drive Breakthrough IV":"Fire physical/ Special damage cap +15000. When equipped with only one weapon or no weapon, effect +30000 instead.","Dark Drive Breakthrough III":"Dark physical/ Special damage cap +10000. When equipped with only one weapon or no weapon, effect +20000 instead.","Fire Drive Breakthrough III":"Fire physical/ Special damage cap +10000. When equipped with only one weapon or no weapon, effect +20000 instead.","Light Drive Breakthrough II":"Light physical/ Special damage cap +5000. When equipped with only one weapon or no weapon, effect +10000 instead.","Thunder Drive Breakthrough II":"Thunder physical/ Special damage cap +5000. When equipped with only one weapon or no weapon, effect +10000 instead.","Fire Drive Breakthrough II":"Fire physical/ Special damage cap +5000. When equipped with only one weapon or no weapon, effect +10000 instead.","Special Boost III":"Power of Specials +50%.","Special Boost V":"Special damage +30%/ damage cap +10000.","Dark Giga Drive":"Dark physical attack and Special damage +30%. Dark physical and Special damage cap +5000.","Light Giga Drive":"Light physical attack and Special damage +30%. Light physical and Special damage cap +5000.","Thunder Giga Drive":"Thunder physical attack and Special damage +30%. Thunder physical and Special damage cap +5000.","Earth Giga Drive":"Earth physical attack and Special damage +30%. Earth physical and Special damage cap +5000.","Ice Giga Drive":"Ice physical attack and Special damage +30%. Ice physical and Special damage cap +5000.","Fire Giga Drive":"Fire physical attack and Special damage +30%. Fire physical and Special damage cap +5000.","Long-range Atk Breakthrough":"Boost dmg cap based on distance of physical attacks (max +2000). When equipped with only one weapon, dmg cap +4000 instead.","Anti- Type Breakthrough III":"Anti- type damage cap +3000. When only one weapon is equipped, damage cap +6000 instead.","Twin Wield Boost II":"When equipped with two weapons of the same type, physical attack damage +10%/ damage cap +2000.","Special Breakthrough III":"Special damage cap +8000.","Hammer High Boost":"When a Hammer is equipped, physical attack +25%, and STR +10％.","Advanced Aim: Vitals":"Critical hit power +50%.","No-att. Critical Raise":"No-attribute attack critical rate +5%. \nCritical strength +50%.","Fighting Spirit IV":"STR and HP +10%.","Armor Piercer":"When physically attacking, chance for enemy DEF -30%, and deal damage.","No-att. Attack Raise III":"No-attribute damage +30%, no-attribute damage cap +2000.","Auto High Protection":"Continuous High Protection effect.","Human Buster":"Give physical attacks/ Specials/ Counter an anti-Human (Soldier, Knight, Sniper, Sorcerer) type effect.","Hammer Giga Boost":"Hammer Equipped: Physical attack damage +25%/ damage cap +5000, STR +10%.","Cloak of Majesty II":"Damage taken from non-boss enemies -15%.","Auto Ex Brave":"Continuous Ex Brave effect.","Heroism Up MAX":"STR/ DEF/ HP +15%.","No-attribute Mega Drive":"No-attribute physical attack and Special damage +30%. No-attribute physical and Special damage cap +2000.","Victors and Visions: Twin Knives":"Two Weapons Equipped: Skill damage +20%/ damage cap +5000/ skill damage cap to bosses +5000.","Human Shield III":"Damage from Humans -30%. (Soldiers, Knights, Snipers, Sorcerers.)","Dog Eat Dog III":"Skill damage +30% against non-boss enemies.","Cross Drive II":"Damage +50% to physically attacking enemies.","Demonic Shield III":"Damage taken from Demonic types -30% (Beast/ Creature/ Undead/ Spirit).","\"Physical Hunt\"":"When skill attacking, chance to absorb 1% of damage as HP. Boost skill damage/ damage cap based on number of times restoring unit HP from this effect (HP recovery cap per hit 999. Damage +80%/ damage cap +100000 at max 100 times, resets each wave).","\"Zero Sign\"":"Enemy attention drawn -2. HP/ STR/ DEF +15%. When rear physical attacking, damage +100%. When Revived: Give unit a won't flinch from most attacks buff for 10 sec.","Deep Concentration":"Continuous Haste/ Critical effect. When Hammer Equipped: Critical damage +50%. When attacking an enemy, Guard damage cut rate -50%. Special damage +150%.","Transcend: Hammer Mastery III":"Hammer Equipped: Physical attack damage +30%/ damage cap +10000. When only weapon equipped is one hammer, damage cap +20000 instead.","Transcend: Skill Charge 3":"Battle Start: Restore SCT 15 sec to Skill 3 (bottom left).","Transcend: Dog Eat Dog II":"Skill damage +30% against non-boss enemies.","Transcend: Fighting Spirit":"STR and HP +20%.","Transcend: Damage Taken -20%":"Damage taken -20%.","Transcend: Phys Dmg Taken -25%":"Physical attack damage taken -25%.","Transcend: Dual Wield Mastery II":"Two Weapons Equipped: Physical attack and Special damage +30%/ damage cap +15000.","Attack Up MAX":"STR +15%.","Critical Up":"Critical hit rate +2%.","Proud Force":"Critical hits Recovers HP.","Dual Wield":"Another weapon can be equipped in the place of armor. Two weapons equipped: phys attack hit counts doubled. (Each hit's dmg reduced to 60%.)","Concentration":"Reduces faint time.","Anti- Type Boost":"Anti- type effect damage +50%.","Hammer Boost":"When a Hammer is equipped, physical attack +7%, and STR +5％.","Celestial Mass":"When taking physical damage, use 3 MP to halve the damage taken.","Skill Charge 3":"Battle Start: Restore SCT 20 sec to Skill 3 (bottom left).","Physical Damage Healing III":"When taking physical damage, chance to recover 40% of the damage as HP.","\"Snatch\"":"When using a skill, chance to cut random enemy's MP 80/ SCT 20 sec and restore unit MP 30/ SCT 5 sec. Critical rate +5%.","No-attribute High Drive":"No-attribute physical attack and Special damage +30%.","DEF Down Evasion":"Chance to nullify DEF down debuffs inflicted by active skills.","Theophage: Hanï-La":"Allows equipping of all weapon types. Equipped weapon STR/ INT +200%. When skill/ Special attacking, boost fatal strike rate based on how many types unit has (max +5% at 10 types).","Cross Drive":"Damage +40% to physically attacking enemies.","Transcend: Phys Dmg Taken -20%":"Physical attack damage taken -20%.","Transcend: Clothes Mastery II":"Clothes Equipped: Clothes DEF and MND +50%; damage taken -15%.","Transcend: Anti- Type Boost III":"Anti- type damage +20%/ damage cap +12000.","Transcend: Single Wield Supremacy":"When equipped with only one weapon, physical attack damage cap +60000.","Transcend: Infinity Shield":"Light/ Dark damage taken -20%.","Transcend: Shadow Weapon II":"Dark Weapon Equipped: Dark damage +20%/ damage cap +15000. When equipped with only one weapon, damage cap +30000 instead.","Dark Attack Raise":"Dark attack damage +20%.","Auto Haste":"Continuous Haste effect. Boosts SCT.","Quick Trigger":"Recover a Skill SCT stock by 1 at the start of the battle.","Clothes Boost":"When Clothes are equipped, DEF and MND +5%. Physical attack damage +5%.","Two-Handed Sword":"When only weapon equipped is one sword, phys attack damage +20%, crit rate +10%, and phys attack damage cap +5000.","Sword Mega Boost":"When a sword is equipped, physical attack damage +30%, physical attack damage cap +2000.","Magleon Shield":"When taking ranged physical attacks, damage is reduced proportional to the distance of the attack (max -30%).","Armor HP Plus III":"Armor Equipped: HP +20%.","Empty Brave":"When MP is 20 or less, STR +15%.","Counter Boost III":"Counter damage +75%, Counter damage cap +7500.","Adamantium":"When near death, DEF/ MND +30%, based on how low HP is (max +50%).","Insight":"Counter damage +120%/ damage cap +20000. During Counter, chance to nullify damage taken.","Clothes Giga Boost":"Clothes Equipped: DEF/ MND +10%/ damage taken -10%/ physical attack damage +15%.","Iron Wall Counter II":"When Counter is active, damage taken -50％.","Counter Boost IV":"Counter damage +100%, Counter damage cap +10000.","Counterslash":"Damage to physically attacking/ Countering enemies +50%.","Dark Attack Raise V":"Dark attack damage +30%. Dark damage cap +10000.","All Stat Up":"HP/ MP/ STR/ DEF/ INT/ MND +15%.","Sky Shield III":"When unit is airborne, physical attack damage taken -30%.","Two-Handed Sword Boost V":"When only weapon equipped is one sword, physical attack and Special damage +30%/ damage cap +20000.","Demon Blood":"STR/ DEF/ MND +20%. Boost DEF/ MND based on how little unit HP is left (max +50%). Give physical attacks, Special, and Counters an anti-Demonic type effect (Beast/ Creature/ Undead/ Spirit).","Sacred Treasure Release":"When only weapon equipped is one sword, chance for skills/ Counter to deal a powerful Dark extra attack; Dark damage +30%/ damage cap +100000.","\"Revenge Counter\"":"When taking physical or magic attacks/ Special or Counter, that attack's damage through Hit 5 -50%. Counter damage +50%. Enemy attention drawn +2.","Royal Armor":"Chance to nullify critical attacks taken.","Allure":"Enemy attention drawn +1.","Favored Sword: Form II":"When equipped with only one weapon, physical attack damage +30%/ physical attack damage cap +30000.","Boar Hat Owner":"Continuous Ex Brave/ Ex Fort effect. Battle End: Fully restore all skills' SCT to all allies.","MP Up MAX":"MP +20%.","Critical Up III":"Critical hit rate +8%.","Pose of Honor":"When defeating an enemy, recover 5% MP.","Machine Boost":"Machine equipped: physical attack power +7%, when physically attacking, enemy def -5% and deal damage.","Special Shield II":"Special damage from enemies -30%.","Auto Critical":"Continuous Critical effect.","Ice Critical Raise":"Critical rate of Ice attacks +5%. Critical power +50%.","Arcane Up MAX":"INT and MP +15%.","Thaumaturgy Ring +":"Greatly boost physical attack damage, based on INT.","Ice High Drive":"Ice physical attack and Special damage +30%.","True Dual Wield":"Another weapon can be equipped in the place of armor. Two weapons equipped: double phys attack/ Special hit count. (Each hit's dmg reduced to 60%.)","Moonlight II":"At max HP, INT +30%.","Ice Enhance":"Ice attack damage +10%. Magic damage taken -15%.","Overdrive":"Chance for Special to deal critical damage. Special critical damage cap +10000.","Machine Giga Boost":"Machine Equipped: Physical attack damage +20%/ damage cap +5000; when physically attacking, enemy DEF -10% and then deal damage.","Sorcery Awaken II":"When close to death, very greatly restore HP, INT/ DEF/ MND +65%, boost movement speed (once per wave).","Giant Killing V":"Skill and Special damage to bosses +20% / damage cap +10000.","Soul Sacrifice":"Boss Wave: When MP hits 10% or less, HP becomes 1 but very greatly restore MP (recovery cap 999, once per wave).","Giant Shield III":"Damage from bosses -30%.","Ice Attack Soul":"Ice damage +20%/ damage cap +10000. When hitting an attribute weakness with Ice, damage cap +10000.","Ice Tera Drive":"Ice physical attack and Special damage +30%. Ice physical and Special damage cap +10000.","Unclad Brain II":"When no armor is equipped, INT +30%.","Favored Sword: Form III":"When equipped with only one weapon, physical attack damage +30%/ physical attack damage cap +50000.","Ice WP Breakthrough V":"When hitting an attribute weakness with Ice, damage cap +10000. When equipped with only one weapon, damage cap +20000 instead.","\"Absolute Cancel\"":"When getting a STR/ DEF/ INT down debuff from an active skill, nullify the debuff and get a same-stat +80% buff (excluding some debuffs).","Knowledge-seeking Hunger":"Boost MP the trait \"Infinity\" uses to activate skills 40%, but damage cap +200000.","Genius beyond Man's Knowing":"Continuous Ex Aura effect. Battle Start: Add 100% of STR value to INT. When physical attack or Special activates, boost damage cap based on unit INT (+2000 for every 1000 INT).","\"Perfect Cube\"":"Battle Start and Every 40 Sec: Give a buff for physical attack damage taken -50% to unit and the ally that had the highest STR at battle start (durability 10000).","Transcend: Special LB +100,000":"Special damage cap +100000.","Transcend: Machine Mastery III":"Machine Equipped: Physical attack damage +30%/ damage cap +10000. When only weapon equipped is one machine, damage cap +20000 instead.","Transcend: Giant Killing III":"Skill and Special damage to bosses +30%/ damage cap +10000.","Transcend: Magic Nullification Shield":"Chance to nullify magic damage taken.","Transcend: Boost Lifeguide":"HP/ INT +20%.","Transcend: Ice Weakpoint Breakthrough II":"When hitting an attribute weakness with Ice, damage cap +10000. When equipped with only one weapon or no weapon, damage cap +20000 instead.","Transcend: Weapon Wall II":"Continuous Wall III magic for the attributes of weapons equipped (unit only, excluding no-attribute).","Magleon":"Damage dealt is proportional to the distance of long-range physical attacks (max +50%).","Defense Up III":"DEF +8%.","Counter Boost II":"Counter damage +50%, Counter damage cap +5000.","Transcend: Weapon Wall":"Continuous Wall II magic for the attributes of weapons equipped (unit only, excluding no-attribute).","Earth Critical Raise":"Critical rate of Earth attacks +5%. Critical power +50%.","Weak Point Shield":"When attribute weakness is attacked, damage taken -30%.","Sleeping Lion":"When close to death, very greatly restore HP, increase movement speed, STR +100%, SCT recovery speed +50% (once per wave).","Stone Enhance":"Earth attack damage +10%. Physical damage taken -15%.","Giant Shield II":"Damage from bosses -20%.","Fist Giga Boost":"When no weapons are equipped, physical attack damage +30%/ physical attack damage cap +5000.","Fist Mega Boost":"When no weapons are equipped, physical attack damage +30%/ physical attack damage cap +2000.","Earth Tera Drive":"Earth physical attack and Special damage +30%. Earth physical and Special damage cap +10000.","Dervish Dancing Princess":"When no weapons are equipped, Earth damage +30%/ damage cap +50000. Cut magic attack damage taken based on how much unit MP is left (max -30%).","Vendetta with the Beast":"Physical attack damage cap +130000 to God- and Beast-types. Summons' Yard and Battlegraph: Damage taken -35%.","Transcend: Magic Dmg Taken -20%":"Magic attack damage taken -20%.","Transcend: Special Boost III":"Special damage +50%/ damage cap +50000.","Transcend: Fist Mastery II":"When no weapons are equipped, physical attack/ Special damage +20%/ damage cap +60000.","Transcend: Battle Armor Up":"STR/ DEF +20%.","Transcend: Anti-Type LB":"Anti- type damage cap +10000. When equipped with only one weapon or no weapon, damage cap +20000 instead.","Transcend: Giant Shield":"Damage from bosses -20%.","Critical Up II":"Critical hit rate +5%.","Spirit Breath":"Recover 3 sec of SCT when HP is recovered by an active skill.","Fighting Spirit III":"STR and HP +8%.","Quick Reload":"When using a skill, chance to restore SCT 50% of 1 stock for the skill that was used.","Sand Step":"Boost movement speed. Chance to evade physical attacks.","Purgatory":"When Special activates, use 20% max HP for damage +50%/ damage cap +60000.","Clothes Boost +":"Clothes Equipped: Physical attack damage +10%/ magic attack damage taken -10%.","Sand Fist Stuntplay: Mystic":"Chance for Specials to deal criticals. Every 40 sec from battle start, get a next Special used damage cap +200000 buff.","Quicksand Piercing Fist":"When no weapons are equipped and physical/ Special attacking, enemy DEF -15% and deal damage. Summons' Yard and Battlegraph: Make the above effect DEF -40%.","Empty Handed II":"When no weapons are equipped, physical attack damage +30%/ damage cap +30000.","Earth High Drive":"Earth physical attack and Special damage +30%.","Fist Boost":"When no weapons are equipped, physical attack damage +10%.","Resolve Up II":"DEF and MND +5%.","Light Tera Drive":"Light physical attack and Special damage +30%. Light physical and Special damage cap +10000.","Fire Tera Drive":"Fire physical attack and Special damage +30%. Fire physical and Special damage cap +10000.","Dark Tera Drive":"Dark physical attack and Special damage +30%. Dark physical and Special damage cap +10000.","Theophage: Degrogue":"When skill 3 attacking, chance to give target enemy Rot. When skill attacking, chance to instakill (excludes bosses, arena, and Guild Battle). Gradually boost Light resistance over time (max +50 at 50 sec).","Tempest-intercepting Sword":"Boost movement speed. Chance to nullify physical damage taken. Sword Equipped: Critical damage taken -40%.","Othergodding":"STR/ INT +20%. Get Creature/ God type. Chance for Specials to deal criticals. Special damage +100%/ damage cap +200000.","Unyielding Sword":"When HP hits 0, autorevive and slightly restore HP (once per wave). When Revived: Restore 1 SCT stock to one skill.","Transcend: Holy Weapon II":"Light Weapon Equipped: Light damage +20%/ damage cap +15000. When equipped with only one weapon, damage cap +30000 instead.","Transcend: Stone Weapon II":"Earth Weapon Equipped: Earth damage +20%/ damage cap +15000. When equipped with only one weapon, damage cap +30000 instead.","Transcend: Ice Weapon II":"Ice Weapon Equipped: Ice damage +20%/ damage cap +15000. When equipped with only one weapon, damage cap +30000 instead.","Transcend: Fire Weapon II":"When equipping a Fire weapon, Fire damage +20%/ damage cap +15000. When equipped with only one weapon, damage cap +30000 more.","Transcend: Shadow Weapon":"Dark Weapon Equipped: Dark damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 instead.","Transcend: Thunder Weapon":"Thunder Weapon Equipped: Thunder damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 instead.","Transcend: Stone Weapon":"Earth Weapon Equipped: Earth damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 instead.","Transcend: Ice Weapon":"Ice Weapon Equipped: Ice damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 instead.","Transcend: Holy Weapon":"Light Weapon Equipped: Light damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 instead.","Transcend: Fire Weapon":"When equipping a Fire weapon, Fire damage +20%/ damage cap +7500. When equipped with only one weapon, damage cap +15000 more.","Robe High Boost +":"Robe Equipped: Magic attack damage +20%/ physical attack damage taken -20%.","Robe Boost +":"Robe Equipped: Magic attack damage +10%/ physical attack damage taken -10%.","Hero Armor":"Armor Equipped: Armor DEF +100%/ damage taken -15%/ basic status ailment resistance +1/ sizably cut faint time.","Equipment: Heavy Armor":"Continuous Protection and Vitality effects. No-attribute attack damage cap +2000.","Electomagnetic Armor":"When a Thunder weapon is equipped, Ice/ Thunder damage taken -30%; Battle Start: Add 50% of STR to DEF.","Armor HP Plus II":"Armor Equipped: HP +15%.","Armor HP Plus":"Armor Equipped: HP +10%.","God Armor II":"STR, DEF, INT, and MND +100% when no armor or weapons are equipped.","Shadow Armor II":"Continuous Shadow Wall II effect to unit.","Holy Armor II":"Continuous Holy Wall II effect to unit.","Thunder Armor II":"Continuous Thunder Wall II effect to unit.","Ice Armor II":"Continuous Ice Wall II effect to unit.","Flame Armor II":"Continuous Flame Wall II effect to unit.","Shadow Armor":"Continuous Shadow Wall effect to unit.","Holy Armor":"Continuous Holy Wall effect to unit.","Flame Armor":"Continuous Flame Wall effect to unit.","Stone Armor":"Continuous Stone Wall effect to unit.","God Armor":"STR, DEF, INT, and MND +75% when no armor or weapons are equipped.","Missile Pod":"[Must be set to use skill 3] Skill 3 damage cap +10000/ SCT recovery speed +100%. Skill 1 and skill 2 damage cap -5000/ SCT recovery speed -50%.","Radiator":"[Must be set to use skill 2] Skill 2 damage cap +10000/ SCT recovery speed +100%. Skill 1 and skill 3 damage cap -5000/ SCT recovery speed -50%.","Laser Arm":"[Must be set to use skill 1] Skill 1 damage cap +10000/ SCT recovery speed +100%. Skill 2 and skill 3 damage cap -5000/ SCT recovery speed -50%.","Transcend: Ultimate Life Form":"Won't faint from enemy attacks. Basic status ailment healing speed +300%. When close to death, very greatly recover HP (HP recovery cap +50000, once per wave).","Transcend: Spell Excitement":"Boost damage cap for each repeat of an attack magic (first time +4000, max +20,000).","Transcend: Weak Point Shield":"When attribute weakness is attacked, damage taken -20%.","Transcend: Sniper Mastery":"When unit has Sniper type, give physical\nand magic attacks/ Special/ Counter\nan anti-Sorcerer type effect; damage from\nSorcerers -30%, critical damage +30%.","Transcend: Tier Magic LB +20,000":"Tier magic attack damage cap +20000.","Transcend: Thunder Weakpoint LB II":"When hitting an attribute weakness with Thunder, damage cap +10000. When equipped with only one weapon or no weapon, damage cap +20000 instead.","Transcend: Thunder Weakpoint LB":"When hitting an attribute weakness with Thunder, damage cap +5000. When equipped with only one weapon or no weapon, damage cap +10000 instead.","Transcend: Support Mastery":"Duration of buffs and debuffs from unit's active skills +10%/ HP recovery cap +5000.","Transcend: Spellwise":"INT/ MND +20%.","Transcend: Special Finish Boost II":"Special final hit damage +50%/ damage cap +1000000.","Transcend: Special Finish Boost":"Special final hit damage +50%/ damage cap +500000.","Transcend: Special Boost II":"Special damage +50%/ damage cap +10000.","Transcend: Special Boost":"Special damage +30%/ damage cap +5000.","Transcend: Skill Damage Boost":"Skill damage +15%.","Transcend: SCT Recovery Speed Boost":"SCT recovery speed +10%.","Transcend: Science Magic LB +8000":"Science magic attack damage cap +8000.","Transcend: Same-Type Dual Wield LB II":"When equipped with two weapons of the same type, physical attack damage cap +15000.","Transcend: Recovery LB +5000":"HP recovery cap from unit's active skills +5000.","Transcend: Physical Weak Point Boost":"When hitting an attribute weakness with a physical attack, damage +30%.","Transcend: Physical Nullification Shield":"Chance to nullify physical damage taken.","Transcend: One-Blade Physical LB V":"When equipped with only one weapon, physical attack damage cap +40000.","Transcend: One-Blade Physical LB IV":"When equipped with only one weapon, physical attack damage cap +30000.","Transcend: One-Blade Physical LB III":"When equipped with only one weapon, physical attack damage cap +20000.","Transcend: One-Blade Physical LB II":"When equipped with only one weapon, physical attack damage cap +15000.","Transcend: One-Blade Physical LB":"When equipped with only one weapon, physical attack damage cap +10000.","Transcend: No-attrib. Magic LB +70,000":"No-attribute magic attack damage cap +70000.","Transcend: No-att Damage Up":"No-attribute damage +15%.","Transcend: Mana Magic LB +8000":"Mana magic attack damage cap +8000.","Transcend: Mana Magic LB +10,000":"Mana magic attack damage cap +10000.","Transcend: Magic Weak Point Boost":"When hitting an attribute weakness with a magic attack, damage +30%.","Transcend: Magic LB +6000":"Magic attack damage cap +6000.","Transcend: Magic Damage Up":"Magic attack damage +15%.","Elemental Force":"Fire, Ice, Earth and Thunder attack magic have a chance of dealing critical damage. Chance to recover a little MP when magically attacked by enemies with the attributes above.","Thunder Critical":"Thunder magic attacks have a chance of dealing critical damage.","Light Critical":"Light magic attacks have a chance of dealing critical damage.","Ice Critical":"Ice magic attacks have a chance of dealing critical damage.","Fire Critical":"Fire magic attacks have a chance of dealing critical damage.","Earth Critical":"Earth magic attacks have a chance of dealing critical damage.","Dark Critical":"Dark magic attacks have a chance of dealing critical damage.","Awakened Shrouded Light":"Light and Dark magic attacks have a chance of dealing critical damage, damage +30%.","Transcend: Magic Critical +":"Chance for any attack magic to deal crit damage. Magic attack critical damage cap +50000.","Transcend: Magic Critical":"Chance for any attack magic to deal crit damage.","Transcend: Magic Casting":"Boost attack magic MP cost 50%, but magic damage +50%. When using nonstacking magic, damage cap +40000 more.","Transcend: Long-range Attack LB II":"When physically attacking, boost damage cap based on distance (max +6000). When equipped with only one weapon, damage cap +12000 instead.","Transcend: Long-range Attack LB":"When physically attacking, boost damage cap based on distance (max +3000). When equipped with only one weapon, damage cap +6000 instead.","Transcend: Light Magic LB +6000":"Light magic attack damage cap +6000.","Transcend: Infinity Up":"Light/ Dark damage +25%.","Transcend: Indomitable":"When taking lethal damage, survive, very greatly restore HP, and give unit a physical attack damage taken -80% buff for 10 sec (once per wave).","Transcend: Ice Weakpoint Breakthrough":"When hitting an attribute weakness with Ice, damage cap +5000. When equipped with only one weapon or no weapon, damage cap +10000 instead.","Transcend: Guard Enhance":"Boost Guard damage cut. Guard break is less likely to occur.","Transcend: Great War of Ruin":"Boss Wave Start: Fully restore all skills' SCT; Special gauge +50%.","Transcend: Great Divine Pillar":"Nonbasic status ailment resistance +1. Damage taken from Human and Brute-type enemies -30%. Nullify instakill effects from enemies (excluding some instakill effects).","Transcend: Great Demon Lord":"Nonbasic status ailment resistance +1. Damage taken from Human- and Spirit-type enemies -30%. Nullify STR, DEF, INT, and MND down debuffs from active skills (excluding some debuffs).","Transcend: God of Ruin Slayers (Sword, Machine)":"When skill/ Special damage is cut by enemy attribute resistance, ignore the resistance and deal damage. Sword or Machine Equipped: Equipped weapon STR +100%.","Transcend: Freeze Burst":"Give physical and magic attacks/ Special an anti- type effect against enemies with Freeze. Damage +30% to enemies with status ailments. Damage +80%/ damage cap +60000 to enemies with Freeze.","Transcend: Giant Purge":"Magic attack damage to boss monsters +20%/ damage cap +2000.","Transcend: Fist Mastery":"When no weapons are equipped, physical attack damage +10%/ damage cap +30000.","Transcend: Fire Weakpoint Breakthrough":"When hitting an attribute weakness with Fire, damage cap +5000. When equipped with only one weapon or no weapon, damage cap +10000 instead.","Transcend: Felicitous New Year":"After battle, EXP received +100%. After battle, enemy zell drops +100%. Item drop rate in quests x1.5. (EXP/ zell/ item drop rate boost not stackable.)","Transcend: Faint Resist":"Become less likely to faint. Cut faint time.","Transcend: Eliminator":"Continuously cut HP, but physical attack/ Special damage cap +50000. When equipped with only one weapon or no weapons, effect +100000 instead.","Transcend: Elemental Up":"Fire/ Ice/ Earth/ Thunder damage +30%.","Transcend: Dog Eat Dog":"Skill damage +20% against non-boss enemies.","Transcend: Demonic Slayer":"Give physical and magic attacks/ Special an anti-demonic type effect. Damage +50%/ damage cap +70000 to demonic-type enemies (Beast, Creature, Undead, Spirit).","Transcend: Debuff Duration +20%":"Duration of debuffs from unit's active skills +20%.","Transcend: Debuff Duration +15%":"Duration of debuffs from unit's active skills +15%.","Transcend: Dark Weakpoint LB":"When hitting an attribute weakness with Dark, damage cap +5000. When equipped with only one weapon or no weapon, damage cap +10000 instead.","Transcend: Dark Magic LB +6000":"Dark magic attack damage cap +6000.","Transcend: Cryospheric Decree":"Nullify Freeze. STR +30%. Battle Start: Give all enemies an Ice resistance -20 debuff. Every 40 sec, use 50 MP to regive the debuff.","Transcend: Critical Up II":"Critical hit rate +7%.","Transcend: Critical Up":"Critical hit rate +5%.","Transcend: Counter Boost":"Counter damage +50%, Counter damage cap +50000.","Transcend: Robe Mastery II":"Robe Equipped: Robe INT and MND +50%/ damage taken -15%.","Transcend: Robe Mastery":"Robe Equipped: Robe INT and MND +30%/ damage taken -10%.","Transcend: Clothes Mastery":"Clothes Equipped: Clothes DEF and MND +30%; damage taken -10%.","Transcend: Staff Mastery":"Staff Equipped: Physical and magic attack damage +10%/ damage cap +5000.","Transcend: Machine Mastery II":"Machine Equipped: Physical attack damage +20%/ damage cap +7500. When only weapon equipped is one machine, damage cap +15000 instead.","Transcend: Machine Mastery":"Machine Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one machine, damage cap +10000 instead.","Transcend: Spear Mastery III":"Spear Equipped: Physical attack damage +30%/ damage cap +10000. When only weapon equipped is one spear, damage cap +20000 instead.","Transcend: Spear Mastery II":"Spear Equipped: Physical attack damage +20%/ damage cap +7500. When only weapon equipped is one spear, damage cap +15000 instead.","Transcend: Spear Mastery":"Spear Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one spear, damage cap +10000 instead.","Transcend: Sword Mastery III":"Sword Equipped: Physical attack damage +30%/ damage cap +10000. When only weapon equipped is one sword, damage cap +20000 instead.","Transcend: Sword Mastery II":"Sword Equipped: Physical attack damage +20%/ damage cap +7500. When only weapon equipped is one sword, damage cap +15000 instead.","Transcend: Sword Mastery":"Sword Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one sword, damage cap +10000 instead.","Transcend: Bow Mastery":"Bow Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one bow, damage cap +10000 instead.","Transcend: Axe Mastery":"Axe Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one axe, damage cap +10000 instead.","Transcend: Claw Mastery II":"Claw Equipped: Physical attack damage +20%/ damage cap +7500. When only weapon equipped is one claw, damage cap +15000 instead.","Transcend: Claw Mastery":"Claw Equipped: Physical attack damage +10%/ damage cap +5000. When only weapon equipped is one claw, damage cap +10000 instead.","Transcend: Charge Special II":"Boss Wave Start: Special gauge +50%.","Transcend: Charge Special":"Boss Wave Start: Special gauge +30%.","Transcend: Chaos Armor":"Continuous Holy Wall II and Shadow Wall II effect for unit only. Nullify enemy DEF piercing effects.","Transcend: Casting Speed Boost II":"All magic casting speed +30%.","Transcend: Casting Speed Boost":"All magic casting speed +20%.","Transcend: Break Mastery II":"Damage cap to enemies in Break +40000. When equipped with only one weapon or no weapon, damage cap +80000 instead. When unit puts an enemy into Break, restore 1 SCT stock for all skills.","Transcend: Break Mastery":"Damage cap to enemies in Break +20000. When equipped with only one weapon or no weapon, damage cap +40000 instead. When unit puts an enemy into Break, restore 1 SCT stock for all skills.","Transcend: Buff Duration +20%":"Duration of buffs from unit's active skills +20%.","Transcend: Breaker":"Break +50%. When equipped with only one weapon or no weapon, Break +100% instead.","Transcend: Boost Laceration Cap":"When Laceration activates on target that has unit-given Laceration count, HP cut cap +5000000.","Transcend: Boost Skill Fatal Strike Rate":"Skill attack fatal strike rate +1%","Transcend: Boost Safeguard":"HP/ DEF +20%.","Transcend: Boost Laceration II":"When using a skill, Laceration count given to target enemy +300%.","Transcend: Boost Laceration Cap II":"When Laceration activates on target that has unit-given Laceration count, HP cut cap +10000000.","Transcend: Boost Guard Damage":"Physical damage to guarding enemies +100%.","Transcend: Boost Laceration":"When using a skill, Laceration count given to target enemy +100%.","Transcend: Boost Critical Damage":"Critical damage +30%.","Transcend: Boost Break Recovery Time":"Break time +30% for enemies put into Break by unit.","Transcend: Blessed Speed":"Boost movement speed. When moving, chance to nullify physical/ magic damage taken.","Transcend: Armor Mastery II":"Armor Equipped: Armor DEF +100%/ damage taken -15%.","Transcend: Armor Mastery":"Armor Equipped: Armor DEF +50%/ damage taken -10%.","Transcend: Archprefect of God":"Damage +40%/ damage cap +40000 to non-God type enemies. Nullify anti-God type effects from enemies.","Transcend: All Attribute Damage Boost":"All attribute damage +15%.","Transcend: Abyss Force":"Won't faint from enemy attacks. Max stock for all skills +1. Boss Wave Start: Fully restore Special gauge.","Transcend: Special LB +6000":"Special damage cap +6000.","Transcend: Dark Magic LB +2000":"Dark magic attack damage cap +2000.","Transcend: Light Magic LB +2000":"Light magic attack damage cap +2000.","Transcend: Thunder Magic LB +2000":"Thunder magic attack damage cap +2000.","Transcend: Dark Magic LB +8000":"Dark magic attack damage cap +8000.","Transcend: Light Magic LB +8000":"Light magic attack damage cap +8000.","Transcend: Ice Magic LB +8000":"Ice magic attack damage cap +8000.","Transcend: Fire Magic LB +8000":"Fire magic attack damage cap +8000.","Transcend: Debuff Duration +10%":"Duration of debuffs from unit's active skills +10%.","Transcend: Buff Duration +10%":"Duration of buffs from unit's active skills +10%.","Transcend: Dark Magic LB +10,000":"Dark magic attack damage cap +10000.","Transcend: Dark Magic LB +5000":"Dark magic attack damage cap +5000.","Transcend: Light Magic LB +5000":"Light magic attack damage cap +5000.","Transcend: Thunder Magic LB +3000":"Thunder magic attack damage cap +3000.","Transcend: Earth Magic LB +5000":"Earth magic attack damage cap +5000.","Transcend: Earth Magic LB +3000":"Earth magic attack damage cap +3000.","Transcend: Ice Magic LB +5000":"Ice magic attack damage cap +5000.","Transcend: Ice Magic LB +3000":"Ice magic attack damage cap +3000.","Transcend: Fire Magic LB +5000":"Fire magic attack damage cap +5000.","Transcend: Fire Magic LB +3000":"Fire magic attack damage cap +3000.","Transcend: Special LB +400,000":"Special damage cap +400000.","Transcend: Recovery LB +3000":"HP recovery cap from unit's active skills +3000.","Transcend: Recovery LB +2000":"HP recovery cap from unit's active skills +2000.","Transcend: HP Recovery +30%":"HP recovery from unit's active skills +30%.","Transcend: HP Recovery +20%":"HP recovery from unit's active skills +20%.","Transcend: HP Recovery +15%":"HP recovery from unit's active skills +15%.","Transcend: Special LB +75,000":"Special damage cap +75000.","Transcend: Special LB +50,000":"Special damage cap +50000.","Transcend: Special LB +40,000":"Special damage cap +40000.","Transcend: Special LB +30,000":"Special damage cap +30000.","Transcend: Special LB +25,000":"Special damage cap +25000.","Transcend: Special LB +20,000":"Special damage cap +20000.","Transcend: Special LB +15,000":"Special damage cap +15000.","Transcend: Special LB +12,500":"Special damage cap +12500.","Transcend: Special LB +10,000":"Special damage cap +10000.","Transcend: Special LB +7500":"Special damage cap +7500.","Transcend: Special LB +5000":"Special damage cap +5000.","Transcend: Special LB +4000":"Special damage cap +4000.","Transcend: Special LB +3000":"Special damage cap +3000.","Transcend: Magic LB +5000":"Magic attack damage cap +5000.","Transcend: Magic LB +3000":"Magic attack damage cap +3000.","Transcendental Flesh":"When unit has a debuff or status ailment, damage taken -30%. When close to death, skill damage cap +20000.","Transcend: Skill LB +15000":"Skill damage cap +15000. When only one weapon is equipped, or when no weapons are equipped, damage cap +30000 instead.","Transcend: God Brave II":"Physical attack and Special damage +30%/ damage cap +40000 to God types. When equipped with only one weapon or no weapon, damage cap +80000 instead.","Transcend: Light WP Breakthrough II":"When hitting an attribute weakness with Light, damage cap +10000. When equipped with only one weapon or no weapon, damage cap +20000 instead.","Transcend: Dragon Brave":"Physical attack and Special damage to Dragon-type enemies +30%/ damage cap +20000. When equipped with only one weapon or no weapon, damage cap +40000 instead.","Transcend: Earth WP Breakthrough":"When hitting an attribute weakness with Earth, damage cap +5000. When equipped with only one weapon or no weapon, damage cap +10000 instead.","Transcend: Critical Breakthrough II":"Critical damage cap +7500. When equipped with only one weapon or no weapon, critical damage cap +15000 instead.","Transcend: Critical Breakthrough":"Critical damage cap +5000. When equipped with only one weapon or no weapon, critical damage cap +10000 instead.","Transcend: Skill LB +7500":"Skill damage cap +7500. When only one weapon is equipped, or when no weapons are equipped, damage cap +15000 instead.","Transcend: Skill LB +12,000":"Skill damage cap +12000. When only one weapon is equipped, or when no weapons are equipped, damage cap +24000 instead.","Transcend: Skill LB +10,000":"Skill damage cap +10000. When only one weapon is equipped, or when no weapons are equipped, damage cap +20000 instead.","Transcend: Skill LB +9000":"Skill damage cap +9000. When only one weapon is equipped, or when no weapons are equipped, damage cap +18000 instead.","Transcend: Skill LB +8000":"Skill damage cap +8000. When only one weapon is equipped, or when no weapons are equipped, damage cap +16000 instead.","Transcend: Skill LB +7000":"Skill damage cap +7000. When only one weapon is equipped, or when no weapons are equipped, damage cap +14000 instead.","Transcend: Skill LB +6000":"Skill damage cap +6000. When only one weapon is equipped, or when no weapons are equipped, damage cap +12000 instead.","Transcend: Skill LB +5000":"Skill damage cap +5000. When only one weapon is equipped, or when no weapons are equipped, damage cap +10000 instead.","Transcend: Skill LB +4500":"Skill damage cap +4500. When only one weapon is equipped, or when no weapons are equipped, damage cap +9000 instead.","Transcend: Skill LB +4000":"Skill damage cap +4000. When only one weapon is equipped, or when no weapons are equipped, damage cap +8000 instead.","Transcend: Skill LB +3500":"Skill damage cap +3500. When only one weapon is equipped, or when no weapons are equipped, damage cap +7000 instead.","Transcend: Skill LB +3000":"Skill damage cap +3000. When only one weapon is equipped, or when no weapons are equipped, damage cap +6000 instead.","Transcend: Skill LB +2500":"Skill damage cap +2500. When only one weapon is equipped, or when no weapons are equipped, damage cap +5000 instead.","Transcend: Skill LB +2000":"Skill damage cap +2000. When only one weapon is equipped, or when no weapons are equipped, damage cap +4000 instead.","Transcend: Skill LB +1500":"Skill damage cap +1500. When only one weapon is equipped, or when no weapons are equipped, damage cap +3000 instead.","Goddess Kiss":"Regular attacks have a chance to absorb 2% of damage dealt as MP.","Thaumaturgy Ring Ultra":"Greatly boost physical attack/ Special damage, based on INT.","Transcend: Phys Dmg Taken -30%":"Physical attack damage taken -30%.","Magic Up MAX":"INT +15%.","Illusion":"Chance of evading physical attacks.","Sword High Boost":"When Sword is equipped, physical attack +30%.","Dark Drive":"Dark physical attack and Special damage +10%.","Awaken II":"When close to death, very greatly restore HP, increase movement speed, STR/ DEF/ MND +65% (once per wave).","Orgone Up":"STR/ INT +3%.","Orgone Up MAX":"STR/ INT +15%.","Theophage: Telestío":"When skill 2 attacking, chance to give target enemy Gloom. Clothes Equipped: Damage taken -30%. Nullify STR/ DEF/ INT/ MND cut debuffs from active skills (excluding some debuffs).","Theophage: Maja":"Battle Start: Get a buff that nullifies damage taken equal to 200% of unit's INT. When no enemy is defeated for 30 sec, physical attack damage +30%/ damage cap +80000 (resets when unit is incapacitated or an enemy is defeated).","Theophage: Lily":"When equipped with only one weapon, Dark damage +30%/ damage cap +60000. Physical attack damage taken -60%; chance to cut damage cut effect amount 1% when taking physical damage.","Inframachinations":"Skill 2 damage +30%/ damage cap +80000. Battle Start: Restore 1 SCT stock for skill 2 (top right). When Revived: Restore 1 SCT stock for skill 2 (twice per wave).","Divine Rites +: Sharp Eyes":"Attack skills use 3% of max MP for damage +50%/ damage cap +20000.","World Order":"Damage taken -30%. When HP is 80% or more, STR +50%.","Remote Protection Bomb":"Regular attacks cause an explosion, doubling hit count.","Goddess Advocate":"Chance to nullify critical attacks taken. Skill and Special attacks have a chance to instakill (excludes bosses, arena, and Guild Battle).","Transcend: Thaumaturgy Ring":"Boost physical attack/ Special damage, based on how high INT is.","Thaumaturgy Ring":"Boost physical attack damage, based on INT.","Mystic Favored Sword":"Favored Sword's effect +50%. When only one weapon is equipped and a physical attack critical occurs, chance for damage +150%/ damage cap +15000.","Favored Sword":"When equipped with only one weapon, physical attack damage +30%, physical attack damage cap +10,000.","Magus: Sharp Eyes":"Attack skills use 3% of max MP for damage +50%/ damage cap +5000.","Soul Grudge":"Battle Start: Give all enemies a Thunder resistance -20 debuff. When unit is incapacitated, give Spirit Riot and a Thunder resistance -20 debuff to the enemy that defeats the unit.","Wormbane Hex":"Give Curse and Spirit Riot to the enemy that defeats the unit (once per wave).","Moonlight":"At max HP, INT +20%.","Dark Boost":"Dark magic damage +10%.","Physical Damage Healing II":"When taking physical damage, chance to recover 25% of the damage as HP.","Terror Melth II":"Damage to enemies with a status ailment +30%.","True Godhunter":"Give physical attacks an anti-God type effect, anti-God type damage +50%, damage taken from God types -20%.","Dark Mega Drive":"Dark physical attack and Special damage +30%. Dark physical and Special damage cap +2000.","Orgone Up IV":"STR/ INT +10%.","Transcend: Magic Dmg Taken -15%":"Magic attack damage taken -15%.","Transcend: Magic Dmg Taken -10%":"Magic attack damage taken -10%.","Transcend: Phys Dmg Taken -15%":"Physical attack damage taken -15%.","Transcend: Phys Dmg Taken -10%":"Physical attack damage taken -10%.","Transcend: Anti- Type Boost II":"Anti- type damage +20%/ damage cap +6000.","Transcend: Anti- Type Boost":"Anti- type damage +20%/ damage cap +3000.","Orgone Up V":"STR/ INT +12%.","Orgone Up II":"STR/ INT +5%.","Magic Defense Up IV":"MND +12%.","Two-Handed Machine Boost":"When only weapon equipped is one machine, physical attack and Special damage +10%/ damage cap +3000.","Ether Reload":"Every 10 Sec: Use 30 MP to restore all skills' SCT for 3 sec. Boost skill damage, based on the skill's stock (max +60% at 3 stocks).","Thunder Critical Raise":"Critical rate of Thunder attacks +5%. Critical power +50%.","Anti-Phys Armor":"Chance to negate physical damage.","Thunder Enhance":"Thunder attack damage +10%/ skill damage +15%.","Auto Grand Brave":"Continuous Grand Brave effect.","Dog Eat Dog II":"Skill damage +20% against non-boss enemies.","Fighting Spirit MAX":"STR and HP +15%.","Heroism Up IV":"STR/ DEF/ HP +12%.","Unclad Power":"When no armor is equipped, STR +20%.","Aim: Vitals":"Critical hit power +30%.","Thunder Attack Raise":"Thunder attack damage +20%.","Fury":"When close to death, STR +20%.","Backfire":"When close to death, INT +20%.","Stun Research":"Regular attacks have a chance to inflict Stun.","Pose of Glory":"When defeating an enemy, restore SCT 5 sec.","Fast Critical":"Automatically activate Critical at the start of the battle.","Bow High Boost":"When a bow is equipped, physical attack damage +20%, critical rate +7%.","Thunder Attack Raise II":"Thunder attack damage +30%.","Brute Slayer":"Give physical attacks an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect.","Thunder High Drive":"Thunder physical attack and Special damage +30%.","Transcend: Damage Taken -10%":"Damage taken -10%.","Mule Buster":"When equipping two weapons among Swords, Machines, Bows or Staffs, phys/mag dmg +25% and phys/mag dmg cap +2000.","Spell Linkage":"Magic atk dmg +4% for each repeat of an atk magic (Max +20%).","Extra Weakness Attack":"During anti- type effect and attribute weakness attacks, chance of extra attack (effect does not stack with itself).","Mule Jammer":"10+ MP debuff support magic cost -10%. Duration of debuffs from unit's active skills +20%.","Miracle Ceremony":"Cost of 10+ MP magic buffs on allies -20% .","Hymn of Resolve":"When reviving allies with magic/Specials, target Unit DEF/MND +25%.","Empty Handed":"When no weapons are equipped, physical attack damage +30%/ damage cap +10000.","Cause and Effect":"Anti- type effect when skill/ magic attacking an enemy with weak Fire, Ice, Earth, and/or Thunder resistance at battle start. Anti- type effect and/or attribute weakness damage cap +20000 (when both apply, add effect amounts).","Zero Impact":"When no-attribute magic attacking, boost damage/ damage cap based on enemy Fire/ Ice/ Earth/ Thunder resistance total (damage +1%/ damage cap +1000 for each total 1-resistance boost above 0; max +200%/ +200000 at total 200 or higher).","Transcend: Staff Mastery III":"Staff Equipped: Physical and magic attack damage +30%/ damage cap +10000.","Transcend: Damage Taken -25％":"Damage taken -25%.","Transcend: Nonstacking Magic LB +150,000":"Nonstacking magic damage cap +150000.","Auto Ultra-Advanced Circle":"Continuous Ultra-Advanced Magic Circle effect. (Gradually greatly recover MP).","Beast Repellent":"Enemy attention drawn -1.","Arcane Up V":"INT and MP +12%.","Convergence":"When taking lethal damage from an enemy, spend 2% of the damage as MP and survive with 1 HP. (Take damage if MP is insufficient).","Staff Giga Boost":"Staff Equipped: Physical attack damage +10%, magical attack damage +20%, magic damage cap +5000.","Elemental High Boost":"Fire, Ice, Earth, and Thunder magic attack damage +30%.","Synthesis":"Greatly boost physical attack damage, based on INT. Greatly boost magic attack damage, based on STR. Nonstacking magic and Special damage cap +20000.","No-Attribute Attack Raise V":"No-attribute damage +30%, no-attribute damage cap +10000.","Auto Ex Aura":"Continuous Ex Aura effect.","Esoteric Up MAX":"INT/ MND/ MP +15%.","Auto Grand Haste":"Continuous SCT recovery speed +35% buff effect.","Staff Mega Boost +":"Staff Equipped: Physical attack damage +25%/ damage cap +2000; INT +10%.","Aeonian Pursuit":"Special damage +150%. Gradually boost INT over time (max after 60 sec: INT +80%). When skill/ magic attacking, boost damage cap based on unit INT (+2000 for every 1000 INT).","Eternal Circulation":"Battle Start: Give a Fire/ Ice/ Earth/ Thunder resistance +20 buff to all allies. When defeating an enemy, restore SCT 5 sec and MP 5%. When skill/ magic attacking, enemy MND -20% and deal damage.","Elemental Tera Drive":"Fire, Ice, Earth, and Thunder physical attack and Special damage +30%/ damage cap +10000.","Transcend: Sky Shield":"When unit is airborne, physical attack damage taken -20%.","Ruthful Shield":"When unit is alive, damage taken +30%, but all other allies' damage taken -40%.","Dresser's Mindset":"Clothes Equipped: Physical attack damage taken -10%; DEF +10%.","Spear Giga Boost":"Spear equipped: Physical attack damage +15%. Physical attack damage cap +5000. Physical damage taken -15%.","Clothes Mega Boost":"Clothes Equipped: DEF/ MND +10%/ physical damage taken -10%/ physical attack damage +10%.","Robe Mega Boost":"When a robe is equipped, MND +20%, magical attack damage +10%, and physical damage taken -10%.","Spear Mega Boost":"Spear equipped: Physical attack damage +15%. Physical attack damage cap +2000. Physical damage taken -15%.","Armor Mega Boost":"When armor is equipped, DEF +20%/ physical damage taken -10%/ damage taken from bosses -10%.","Special Shield":"Special damage from enemies -10%.","Knight Zone":"Enemy attention drawn +2. Frontal phys attack damage +10%; frontal phys damage taken -10%.","Gospel of the Ramparts":"Physical damage taken -20%.","Spear High Boost":"When a Spear is equipped, physical attack +15%, physical damage taken -15%.","Spear Boost":"When a Spear is equipped, physical attack +5%, physical damage taken -5%.","Arcane Up III":"INT and MP +8%.","Transcend: Staff Mastery II":"Staff Equipped: Physical and magic attack damage +20%/ damage cap +7500.","Transcend: Dual Wield Mastery":"Two Weapons Equipped: Physical attack and Special damage +30%/ damage cap +8000.","Transcend: Nonstacking Magic LB +8000":"Nonstacking magic damage cap +8000.","Transcend: Nonstacking Magic LB +5000":"Nonstacking magic damage cap +5000.","Transcend: Nonstacking Magic LB +3000":"Nonstacking magic damage cap +3000.","Transcend: Nonstacking Magic LB +20,000":"Nonstacking magic damage cap +20000.","Transcend: Nonstacking Magic LB +100,000":"Nonstacking magic damage cap +100000.","Transcend: Damage Taken -15%":"Damage taken -15%.","Elemental Giga Boost":"Fire/ Ice/ Earth/ Thunder magic attack damage +30%/ damage cap +5000.","Wisdom's Protection II":"Battle Start: Add 10% of INT to DEF and MND.","Wisdom's Protection":"Battle Start: Add 5% of INT to DEF and MND.","Staff Boost +":"Staff Equipped: Physical attack damage +7%; INT +5%.","Godly Body":"When a basic status ailment is healed by an active skill, resistance for the healed ailment +1.","Reinforce":"When Special Gauge is full: INT +30%.","Two-handed Claw Boost IV":"When only weapon equipped is one claw, physical attack and Special damage +30%/ damage cap +12000.","Two-handed Claw Boost III":"When only weapon equipped is one claw, physical attack and Special damage +30%/ damage cap +9000.","Two-handed Claw Boost II":"When only weapon equipped is one claw, physical attack and Special damage +20%/ damage cap +6000.","Two-Handed Sword Boost IV":"When only weapon equipped is one sword, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Sword Boost III":"When only weapon equipped is one sword, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Sword Boost II":"When only weapon equipped is one sword, physical attack and Special damage +20%/ damage cap +6000.","Two-Handed Sword Boost":"When only weapon equipped is one sword, physical attack and Special damage +10%/ damage cap +3000.","Two-Handed Spear Boost IV":"When only weapon equipped is one spear, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Spear Boost III":"When only weapon equipped is one spear, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Machine Boost IV":"When only weapon equipped is one machine, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Machine Boost III":"When only weapon equipped is one machine, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Machine Boost II":"When only weapon equipped is one machine, physical attack and Special damage +20%/ damage cap +6000.","Two-Handed Hammer Boost III":"When only weapon equipped is one hammer, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Hammer Boost II":"When only weapon equipped is one hammer, physical attack and Special damage +20%/ damage cap +6000.","Two-Handed Bow Boost II":"When only weapon equipped is one bow, physical attack and Special damage +20%/ damage cap +6000.","Two-Handed Bow Boost":"When only weapon equipped is one bow, physical attack and Special damage +10%/ damage cap +3000.","Two-Handed Axe Boost IV":"When only weapon equipped is one axe, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Axe Boost III":"When only weapon equipped is one axe, physical attack and Special damage +30%/ damage cap +9000.","Heartbeat Step":"When enemy STR, DEF, INT, or MND is lowered, boost unit's status by the same amount.","Evil Absorption":"When taking physical / magical damage, chance to recover 50% of the damage as HP.","Optical Camouflage":"Enemy attention drawn -1. Chance to avoid magic attacks.","Autodegravity Boots":"Chance to resist flinch from physical attacks.","Reincarnation":"Battle start: If unit is incapacitated, revive to 50% HP (once per quest).","Auto-Slayer Mode":"Battle Start: Autoactivate Slayer Mode.","Shadow Jutsu: Ultimate":"Dark atk dmg +20%. Chance for frontal atks to become rear atks; chance for phys rear atks to instakill (excludes bosses, arena, and Guild Battle).","SCT Theft":"When a physical attack critical occurs, chance to cut enemy SCT 1 sec and restore unit's SCT 1 sec.","Charge Special":"Boss Wave Start: Special gauge +25%.","Dark Lancer":"When a spear is equipped, Dark physical attack damage +20% / physical damage cap +2000, and break value +50%.","Internal MSCPU64-X1":"Super Soul Particle Gun, Smasher Model 1, and Satellite Systems Go damage cap +2000.","Mana Raag":"SCT recovery speed -10% but skill damage +30%.","Physical Weak Point Boost":"When hitting a weak attribute with a physical attack, damage +30%.","HP Plus II":"HP +1000.","Power Circulation":"When using Special, autocast Brave and Fort.","Princess Punch's Resolve":"Claw Equipped: Physical attack damage +30%, physical attack damage cap +2000, critical damage +20%.","Transcend: Resolve Up":"DEF and MND +20%.","Resolve Up V":"DEF and MND +12%.","Resolve Up MAX":"DEF and MND +15%.","Resolve Up IV":"DEF and MND +10%.","Resolve Up III":"DEF and MND +8%.","Resolve Up":"DEF and MND +3%.","Activate Combat Program":"Battle Start: Autocast Brave, Speed and Critical (continues until incapacitation).","Fairy Rampage":"When magically attacking, chance for +50% to +150% damage.","Transcend: Giant Killing II":"Skill and Special damage to bosses +30%/ damage cap +5000.","Transcend: Giant Killing":"Skill and Special damage to bosses +20%/ damage cap +2000.","Giant Killing IV":"Skill and Special damage to bosses +20% / damage cap +6000.","Giant Killing III":"Skill and Special damage to bosses +20% / damage cap +4000.","Giant Killing II":"Skill and Special damage to bosses +20% / damage cap +2000.","Giant Killing":"Skill and Special damage to bosses +20%.","Auto Speed":"Continuous Speed effects.","Godstep Jutsu":"Boosts movement speed.","Shadow Jutsu":"Dark attack damage +10%. When physically rear attacking, enemies more likely to faint, and Break +100%.","Twisted Visage":"During status ailments, STR/ DEF/ INT/ MND +15%.","Magical Damage Healing II":"When taking magic damage, chance to recover 25% of the damage as HP.","Divine Beast of Destruction":"Damage taken from Light and Dark attacks -20%. Fainting from enemy attacks nullified.","Dark High Drive":"Dark physical attack and Special damage +30%.","Light High Drive":"Light physical attack and Special damage +30%.","Fire High Drive":"Fire physical attack and Special damage +30%.","Light Drive":"Light physical attack and Special damage +10%.","Thunder Drive":"Thunder physical attack and Special damage +10%.","Earth Drive":"Earth physical attack and Special damage +10%.","Ice Drive":"Ice physical attack and Special damage +10%.","Fire Drive":"Fire physical attack and Special damage +10%.","Fighting Spirit V":"STR and HP +12%.","Fighting Spirit II":"STR and HP +5%.","Fighting Spirit":"STR and HP +3%.","Auto Recast":"Recast magic effect is always active.","Beast Alliance":"If at least two allies have Beast Alliance equipped, boost STR, DEF, INT, MND. (Two allies: 5％, three: 10%, four: 15％).","Close Combat II":"Physical attack damage +25%/ damage cap +5000 to the closest enemy.","Thunder Tera Boost":"Thunder magic attack damage +30%/ damage cap +10000.","Thunder Giga Boost":"Thunder magic attack damage +30%/ damage cap +5000.","Light Giga Boost":"Light magic attack damage +30%/ damage cap +5000.","Ice Giga Boost":"Ice magic attack damage +30%/ damage cap +5000.","Earth Giga Boost":"Earth magic damage +30%/ damage cap +5000.","Dark Giga Boost":"Dark magic attack damage +30%/ damage cap +5000.","Elemental Drive":"Fire, Ice, Earth, and Thunder physical attack and Special damage +10%.","Elemental Mega Drive":"Fire, Ice, Earth, and Thunder physical attack and Special damage +30%/ damage cap +2000.","Elemental Giga Drive":"Fire, Ice, Earth, and Thunder physical attack and Special damage +30%/ damage cap +5000.","High Level Magic Chant":"Casting speed +20% for all magic.","Carnation Bloom - Heaven":"When defeating an enemy, STR +5% (up to 10 times max, resets when unit is incapacitated).","Carnation Bloom - Earth":"When defeating an enemy, HP recovers by 20% and activates Brave effect.","Two-Handed Claw":"When equipped with a single claw, physical attack damage +20%, critical rate +10%, and physical attack damage cap +5000.","Two-Handed Machine":"When only weapon equipped is one machine, physical attack damage +20%, critical rate +10%, and physical attack damage cap +5000.","Two-Handed Bow":"When only weapon equipped is one bow, physical attack damage +20%, critical rate +10%, and physical attack damage cap +5000.","Two-Handed Spear":"When equipped with a single spear, physical attack damage +20%, critical rate +10%, and physical damage cap +5000.","Two-Handed Axe":"When only weapon equipped is one axe, phys attack damage +20%, crit rate +10%, and phys attack damage cap +5000.","Special Boost II":"Power of Specials +30%.","Special Boost":"Power of Specials +20%.","Dark Mega Boost":"Dark magic damage +30%/ damage cap +2000.","Light Mega Boost":"Light magic damage +30%/ damage cap +2000.","Thunder Mega Boost":"Thunder magic damage +30%/ damage cap +2000.","Earth Mega Boost":"Earth magic damage +30%/ damage cap +2000.","Ice Mega Boost":"Ice magic damage +30%/ damage cap +2000.","Fire Mega Boost":"Fire magic damage +30%/ damage cap +2000.","Gospel of Devotion":"Recovery magic/skill power +20%; continuous Regeneration effect.","Gospel of Vitality":"At battle start, give unit an auto-revive buff.","Lovely Step":"Battle start: All enemies' STR, DEF, INT, or MND -35%.","Faint Resist":"Become less likely to faint.","Paranoia":"When giving a new status ailment to an enemy, restore SCT 5 sec.","Swordman's Mindset III":"Sword and Clothes Equipped: Sword STR +150%/ clothes DEF and MND +65%.","Swordman's Mindset II":"Sword and Clothes Equipped: Sword STR +100%/ clothes DEF and MND +50%.","Spearman's Mindset III":"Spear and Clothes Equipped: Spear STR +150%/ clothes DEF and MND +65%.","Sorcerer's Mindset II":"Staff and Robe Equipped: Staff INT and robe MND +100%.","Sorcerer's Mindset":"Staff and Robe Equipped: Staff INT and robe MND +50%.","Knight's Mindset: Sword":"Sword and Armor Equipped: Sword STR and armor DEF +50%.","Knight's Mindset: Spear":"Spear and Armor Equipped: Spear STR and armor DEF +50%.","Knight's Mindset III: Sword":"Sword and Armor Equipped: Sword STR +150%/ Armor DEF +130%.","Knight's Mindset II: Sword":"Sword and Armor Equipped: Sword STR and armor DEF +100%.","Hunter's Mindset":"Bow and Clothes Equipped: Bow STR +50%/ clothes DEF and MND +30%.","Gunner's Mindset II":"Machine and Clothes Equipped: Machine STR +100%/ clothes DEF and MND +50%.","Fighter's Mindset II":"Claw and Clothes Equipped: Claw STR +100%/ clothes DEF and MND +50%.","Fighter's Mindset":"Claw and Clothes Equipped: Claw STR +50%/ clothes DEF and MND +30%.","Thunder WP Breakthrough II":"When hitting an attribute weakness with Thunder, damage cap +2000. When equipped with only one weapon, damage cap +4000 instead.","Light WP Breakthrough II":"When hitting an attribute weakness with Light, damage cap +2000. When equipped with only one weapon, damage cap +4000 instead.","Ice WP Breakthrough IV":"When hitting an attribute weakness with Ice, damage cap +5000. When equipped with only one weapon, damage cap +10000 instead.","Ice WP Breakthrough II":"When hitting an attribute weakness with Ice, damage cap +2000. When equipped with only one weapon, damage cap +4000 instead.","Fire WP Breakthrough II":"When hitting an attribute weakness with Fire, damage cap +2000. When equipped with only one weapon, damage cap +4000 instead.","Earth WP Breakthrough IV":"When hitting an attribute weakness with Earth, damage cap +5000. When equipped with only one weapon, damage cap +10000 instead.","Earth WP Breakthrough":"When hitting an attribute weakness with Earth, damage cap +1000. When equipped with only one weapon, damage cap +2000 instead.","Dark WP Breakthrough II":"When hitting an attribute weakness with Dark, damage cap +2000. When equipped with only one weapon, damage cap +4000 instead.","Dark WP Breakthrough":"When hitting an attribute weakness with Dark, damage cap +1000. When equipped with only one weapon, damage cap +2000 instead.","Special Breakthrough II":"Special damage cap +5000.","Anti- Type Breakthrough V":"Anti- type damage cap +7500. When only one weapon is equipped, damage cap +15000 instead.","Anti- Type Breakthrough II":"Anti- type damage cap +2000. When only one weapon is equipped, damage cap +4000 instead.","Anti- Type Breakthrough":"Anti- type damage cap +1000. When only one weapon is equipped, damage cap +2000 instead.","Phase Change":"Boost regular attack damage, based on INT.","Arcane Up IV":"INT and MP +10%.","Arcane Up II":"INT and MP +5%.","Arcane Up":"INT and MP +3%.","Auto Advanced Circle":"Continuous Advanced Magic Circles effects (gradually recover MP).","Auto Metis":"Metis magic effect is always active.","Auto Grand Metis":"Continuous MND +35% buff.","Auto Grand Fort":"Continuous Grand Fort effect.","Auto Fort":"Continuous Fort effect.","Auto Ex Fort":"Continuous DEF +50% buff.","Life Brave":"The lower your remaining HP, the higher your STR will be. (MAX +50%)","Fast Brave":"Automatically activates Brave at the start of the battle.","Brave Soul":"Damage to bosses +20%. Damage taken from bosses -20%.","Auto Brave":"Continuous Brave effect. Attack increases.","Revenge Heart":"When unit is incapacitated, living allies recover medium HP and receive a DEF and MND +35% buff.","Revenge Brave":"Chance to increase STR upon taking\ndamage.","Magus: Magic Aura":"Attack magic MP cost +50%, but damage +75%/ damage cap +5000.","Holy Aura":"Boosts equipped weapon attack.","Fast Aura":"Automatically activates Aura at the start of the battle.","Demon Lord's Aura":"Dark physical attack and Special damage +30%.","Auto Grand Aura":"Continuous Grand Aura effect.","Auto Aura":"Continuous Aura effect. Magic increases.","Undead Slayer":"Give physical attacks an anti-Undead type effect.","Steelbrute Slayer":"Give physical attacks an anti-Soldier/ Knight/ Beast/ Machine type effect.","Stone Slayer":"Give physical attacks an anti-Stone type effect.","Spirit Slayer":"Give physical attacks an anti-Spirit type effect.","Sorcerer Slayer":"Give physical attacks an anti-Sorcerer type effect.","Soldier Slayer":"Give physical attacks an anti-Soldier type effect.","Ocean Slayer":"Give physical attacks an anti-Soldier/ Fish/ Dragon/ Stone type effect.","Machine Slayer":"Give physical attacks an anti-Machine type effect.","God Slayer":"Give physical attacks an anti-God type effect.","Fish Slayer":"Give physical attacks an anti-Fish type effect.","Dragon Slayer":"Give physical attacks an anti-Dragon type effect.","Bird Slayer":"Give physical attacks an anti-Bird type effect.","Beast Slayer":"Give physical attacks an anti-Beast type effect.","Divinity Slayer":"Give physical attacks an anti-divinity (God, Dragon, Spirit, and Undead) type effect.","Transcend: Terror Melth":"Damage to enemies with status ailments +30%. Damage cap to enemies with status ailments +10000.","Terror Melth V":"Damage to enemies with status ailments +30%. Damage cap to enemies with status ailments +10000.","Terror Melth IV":"Damage to enemies with status ailments +30%. Damage cap to enemies with status ailments +5000.","Terror Melth III":"Damage to enemies with status ailments +30%. Damage cap to enemies with status ailments +2000.","Terror Melth":"Damage to enemies with a status ailment +20%.","Weapon Break":"When attacking with a skill, chance to inflict a physical damage -20% debuff to enemy.","Transcend: Human Shield":"Damage from Humans -30%. (Soldiers, Knights, Snipers, Sorcerers.)","Transcend: Giant Shield II":"Damage from bosses -30%.","Transcend: Elemental Shield":"Fire/ Ice/ Earth/ Thunder damage taken -20%.","Transcend: Divinity Shield":"Damage from divinity type enemies -30% (God, Dragon, Spirit, and Undead).","Soldier Shield II":"Damage from Soldier types -20%.","Shield of Resent":"Damage taken -35%. Damage taken from Human types -30% (Soldier, Knight, Sniper, Sorcerer).","No-Attribute Shield II":"Damage from enemies' no-attribute attacks -20%.","Infinity Shield":"Light/ Dark damage taken -10%.","Human Shield II":"Damage from Humans -20%. (Soldiers, Knights, Snipers, Sorcerers.)","Giant Shield":"Damage from bosses -10%.","Father's Shield":"Chance to automatically guard. Increases damage reduction rate when guarding.","Elemental Shield":"Fire/ Ice/ Earth/ Thunder damage taken -10%.","Divinity Shield III":"Damage from divinity type enemies -30% (God, Dragon, Spirit, and Undead).","Divinity Shield II":"Damage from divinity type enemies -20% (God, Dragon, Spirit, and Undead).","Brute Shield III":"Damage from monster type enemies -30% (Beast, Fish, Plant, Insect, Bird and Creature).","Brute Shield II":"Damage from monster type enemies -20% (Beast, Fish, Plant, Insect, Bird and Creature).","Brute Shield":"Damage from monster type enemies -10% (Beast, Fish, Plant, Insect, Bird and Creature).","Blade and Shield Sigil":"Continuous Grand Brave and High Protection effect. STR/ DEF +15%.","Anti- Type Shield II":"Anti- type effect attack damage taken -20%.","Anti- Type Shield":"Anti- type effect attack damage taken -10%.","Beastly Feast":"At the end of battle, recover 1 SCT stock for all skills.","Wolf Fang [Strike]":"Critical rate +15% against enemies in break.","Wolf Fang [Crush]":"Critical attack Break +75%.","Mercury Veil":"Activate a barrier once every 30 seconds that nullifies status ailments.","God Blade":"Physical damage +30% against Undead, Spirits and Gods.","Diamond Blade":"Physical damage to stone, machine, and dragon types +30%.","Break Boost":"Physical damage to enemies in Break +30%.","Human Slayer":"Give physical attacks an anti-human (Soldier, Knight, Sniper, Sorcerer) type effect.","Head Bash":"Makes enemies faint easier.","Breaker":"Break +50%.","Destroyer":"Break +75%.","Regular Attack Boost":"Regular attack strength +20%.","Netherworld Nature":"When revived, +30% STR and INT,\n+15% critical rate.","Sky High IV":"Damage to airborne enemies +30%/ damage cap +5000.","Sky High III":"Damage to airborne enemies +30%/ damage cap +2000.","Sky High II":"Damage to airborne enemies +30%.","Sky High":"Damage to enemies in midair +20%.","Reverse Cross":"Rear physical attack critical rate +5%/ critical damage +50%.","Trick Wrist":"Gain an item at random when physically attacking an enemy from behind. (1 item per enemy)","Last Song":"90 seconds into surviving each wave, user gives all allies permanent Brave, Aura, Metis, and Fort effects.","Shrouded Light":"Light and Dark magic attacks +30％.","Auto Heal":"Upon coming close to death, automatically use 30 MP to greatly recover HP.","MP Up IV":"MP +15%.","MP Up III":"MP +12%.","MP Up II":"MP +8%.","HP Up MAX":"HP +20%.","HP Up IV":"HP +15%.","HP Up III":"HP +12%.","HP Up II":"HP +8%.","HP Up":"HP +5%.","Magic Up IV":"INT +12%.","Magic Up III":"INT +8%.","Magic Up II":"INT +5%.","Magic Defense Up MAX":"MND +15%.","Magic Defense Up III":"MND +8%.","Magic Defense Up II":"MND +5%.","Magic Defense Up":"MND +2%.","Defense Up MAX":"DEF +15%.","Defense Up IV":"DEF +12%.","Defense Up II":"DEF +5%.","Defense Up":"DEF +2%.","Attack Up IV":"STR +12%.","Attack Up III":"STR +8%.","Attack Up II":"STR +5%.","Attack Up":"STR +2%.","Dark Critical Raise":"Critical rate of Dark attacks +5%. Critical power +50%.","Light Critical Raise":"Critical rate of Light attacks +5%. Critical power +50%.","Fire Critical Raise":"Critical rate of Fire attacks +5%. Critical power +50%.","Guard Impact":"When Guard is equipped, a chance to make nearby enemies flinch when guarding.","Combo Master III":"Boost damage power by 30%/ damage cap +2000 during 50+ hit combos.","Combo Master":"Boost damage power by 20% during 50+ hit combos.","Combo Master II":"Boost damage power by 30% during 50+ hit combos.","Shadow Sword":"When a Sword is equipped, dark physical attack damage +40%.","Household of Ruin":"Add God type to user. Dark attacks from enemies -20%.","Robe Giga Boost":"Robe Equipped: MND +20%/ magic attack damage +15%/ damage taken -10%.","Robe High Boost":"When a Robe is equipped, +20％ MND and +10％ magical attack damage.","Robe Boost":"When a Robe is equipped, +7％ MND and +5％ magical attack damage.","Clothes High Boost":"When Clothes are equipped, DEF and MND +10%. Physical attack damage +10%.","Armor Giga Boost":"Armor Equipped: DEF +20%/ damage taken -10%/ damage taken from bosses -15%.","Armor High Boost":"When Armor is equipped, DEF +20%. \nDamage taken from Bosses -10%.","Armor Boost":"When Armor is equipped, DEF +7%.\nDamage taken from Bosses -5%.","Illumination":"Every 10 seconds, generate a random magic wall. (Fire, Ice, Earth, Thunder, Light, or Dark) Effect will repeat 3 times.","Thunder Attack Raise V":"Thunder attack damage +30%. Thunder damage cap +10000.","Thunder Attack Raise IV":"Thunder attack damage +30%. Thunder damage cap +5000.","Thunder Attack Raise III":"Thunder attack damage +30%. Thunder damage cap +2000.","No-att. Attack Raise IV":"No-attribute damage +30%, no-attribute damage cap +5000.","Light Attack Raise V":"Light attack damage +30%. Light damage cap +10000.","Light Attack Raise IV":"Light attack damage +30%. Light damage cap +5000.","Light Attack Raise III":"Light attack damage +30%. Light damage cap +2000.","Ice Attack Raise V":"Ice attack damage +30%. Ice damage cap +10000.","Ice Attack Raise IV":"Ice attack damage +30%. Ice damage cap +5000.","Ice Attack Raise III":"Ice attack damage +30%. Ice damage cap +2000.","Fire Attack Raise V":"Fire attack damage +30%. Fire damage cap +10000.","Fire Attack Raise IV":"Fire attack damage +30%. Fire damage cap +5000.","Fire Attack Raise III":"Fire attack damage +30%. Fire damage cap +2000.","Earth Attack Raise V":"Earth attack damage +30%. Earth damage cap +10000.","Earth Attack Raise IV":"Earth attack damage +30%. Earth damage cap +5000.","Earth Attack Raise III":"Earth attack damage +30%. Earth damage cap +2000.","Dark Attack Raise IV":"Dark attack damage +30%. Dark damage cap +5000.","Dark Attack Raise III":"Dark attack damage +30%. Dark damage cap +2000.","No-Attribute Attack Raise II":"No-attributes attack damage +30%.","No-Attribute Attack Raise":"No-attributes attack damage +20%.","Light Attack Raise II":"Light attack damage +30%.","Light Attack Raise":"Light attack damage +20%.","Ice Attack Raise II":"Ice attack damage +30%.","Ice Attack Raise":"Ice attack damage +20%.","Fire Attack Raise II":"Fire attack damage +30%.","Fire Attack Raise":"Fire attack damage +20%.","Earth Attack Raise II":"Earth attack damage +30%.","Earth Attack Raise":"Earth attack damage +20%.","Dark Attack Raise II":"Dark attack damage +30%.","Transcend: Skill 1 Boost":"Skill 1 damage +30%/ damage cap +5000 (upper left).","Skill 1 Boost":"SCT recovery speed -10% and damage +20%/ damage cap +2000 for Skill 1 (upper left skill).","Summoning Soul":"Skill 1 and skill 3 damage +50%. Damage dealt by summon +50%.","Yggdrasil's Haven":"Add High Protection and High Magic Barrier effects to the Summoning Stone Yggdrasil.","Ardor":"Critical rate +10% at max HP.","Sorcerer Shield":"Damage from Sorcerer types -10%.","Soldier Shield":"Damage from Soldier types -10%.","Staff Mega Boost":"Staff Equipped: Physical attack damage +10%; magic attack damage +20%; magic damage cap +2000.","Staff High Boost":"When a Staff is equipped, physical attack power +10% and magic attack power +20%.","Claw Giga Boost":"Claw Equipped: Physical attack damage +20%, physical attack damage cap +5000, critical damage +20%.","Claw Mega Boost":"Claw Equipped: Physical attack damage +20%, physical attack damage cap +2000, critical damage +20%.","Claw High Boost":"When a Claw is equipped, physical attack power +20％. Critical hit power +20％.","Machine Mega Boost":"Machine Equipped: Physical attack damage +20%/ damage cap +2000; when physically attacking, enemy DEF -10% and then deal damage.","Machine High Boost":"Machine equipped: physical attack power +20%, when physically attacking, enemy def -10% and deal damage.","Bow Mega Boost":"Bow Equipped: Physical attack damage +20%, physical attack damage cap +2000, critical rate +7%.","Bow Boost":"When a bow is equipped, physical attack damage +7%, critical rate +3%.","Hammer Mega Boost":"Hammer Equipped: Physical attack damage +25%/ damage cap +2000, STR +10%.","Axe Giga Boost":"Axe Equipped: Physical attack damage +25%/ damage cap +5000; Break +20%.","Axe Mega Boost":"Axe Equipped: Physical attack damage +25%/ damage cap +2000; Break +20%.","Axe High Boost":"Axe Equipped: Physical attack damage +25%/ Break +20%.","Sword Giga Boost":"When a sword is equipped, physical attack damage +30%, physical attack damage cap +5000.","Staff Boost":"When a Staff is equipped, attack magic power +10%.","Claw Boost":"When a Claw is equipped, physical attack power +10%.","Axe Boost":"When an Axe is equipped, physical attack damage +10%.","Sword Boost":"When Sword is equipped, physical attack +10%.","Mimicry [Sorcerer]":"Add Sorcerer type to user.","Mimicry [Soldier]":"Add Soldier type to user.","Fast Holy Wall":"Automatically activates Holy Wall at the start of the battle.","Heroism Up III":"STR/ DEF/ HP +10%.","Heroism Up II":"STR/ DEF/ HP +8%.","Heroism Up":"STR/ DEF/ HP +5%.","Transcend: Skill Charge 2":"Battle Start: Restore SCT 15 sec to skill 2 (top right).","Transcend: Skill Charge 1":"Battle Start: Restore SCT 15 sec to Skill 1 (top left).","Skill Charge 2":"Battle Start: Restore SCT 20 sec to Skill 2 (top right).","Skill Charge 1":"Battle Start: Restore SCT 20 sec to Skill 1 (top left).","Corrosion Fang":"A chance to debuff enemies during normal attacks so physical attacks do +20% damage.","Fast Vacation":"Automatically activate Brave, Aura, Protection, and Magic Barrier at the start of battle.","Guard Charge":"When Guard is equipped, restore SCT 1 sec when guarding.","Heal Guard":"When Guard is equipped, HP recovers slightly when guarding.","Magic Aura":"Attack magic MP cost +50%, but damage +75%.","Awaken":"When close to death, very greatly restore HP, boost movement speed, and STR/ DEF/ MND +50% (once per wave).","Triple Impact":"Regular attacks deal extra damage\nx2.","Ambition":"When physically attacking enemies with more HP than unit, physical attack damage +20%.","Soldier Mastery":"When unit has Soldier type, give physical and magic attacks/ Special/ Counter an anti-Sniper type effect; damage from Snipers -10%, STR +10%.","Undead Buster":"Give physical attacks/ Special/ Counter an anti-Undead type effect.","Hit":"Boost STR/ DEF/ INT/ MND. Boost effect based on how high ★ enhancement level is (max +10%).","Attack Pow":"Boost physical attack damage cap and STR. Boost effect based on how high ★ enhancement level is (max damage cap +3000/ STR +20%).","Defend":"Boost HP/ DEF. Boost effect based on how high ★ enhancement level is (max HP +30%, DEF +20%).","Cure Condition":"When another ally unit gets a basic status ailment, chance to heal it.","Guts":"When taking lethal damage, survive and recover 50% HP (once per wave). When surviving lethal damage, give unit a DEF +35% buff.","Triple Distress":"When physically attacking, chance to nullify enemy evade effects/ break enemy Guard/ cut enemy chance to Counter. (Separate chances to activate.)","Grand Guard":"Guard break is less likely to occur.","Decoy":"When HP hits 0, autorevive and slightly recover HP (once per wave).","Rapid Recovery":"Cut basic status ailment recovery time.","Ex Guard":"When Guard is equipped, damage taken during guard -15%. When HP drops to 50% or lower, guard rate up.","Guard Bash":"Guard Equipped: When Guard activates, chance to deal damage to nearby enemies and make most enemies flinch.","Physical Weak Point Shield":"When taking physical attacks to a weak attribute, damage taken -20%.","Cloak of Majesty III":"Damage taken from non-boss enemies -20%.","Blade of Divine Retribution":"When equipped with only one weapon, Earth damage +60%/ damage cap +100000. When attacking enemies with an Extirpation debuff, Earth damage +200%/ damage cap +200000/ critical rate +15%.","Governor of Divine Intent":"Battle Start/ When Revived: Autocast Scales of Malice. Continuous Ex Fort effect. Nullify STR/ DEF cut debuffs from active skills (excluding some debuffs).","Observer of Divine Scales":"Continuous Stone Wall III effect to unit only. Battle Start: Give a Thunder/ Light resistance +20 buff to all allies. When an ally is incapacitated, give unit a STR +100% buff.","Divine Mandate Fulfilled":"Special damage +50%. Won't faint from enemy attacks. When close to death, very greatly restore HP (HP recovery cap +90000, up to 1 time per wave).","Knight Zone III":"Enemy attention drawn +2. Frontal phys attack damage +20%/ damage cap +3000; frontal phys damage taken -20%.","Guard":"Chance for unit to guard automatically.","Brute Geyser":"Give magic attacks an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect.","Fire Enhance":"Fire attack damage +15%. Special damage +50%.","Weakness Attack II":"Anti- type and/or attribute weakness damage cap +10000 (when both apply, add effect amounts).","The Master's Grand Magic":"When magic attacking, enemy MND -20% and deal damage. Boost attack magic MP cost 50%, but nonstacking magic damage cap +80000 and magic Cumulonimbus damage +40%/ damage cap +100000 more.","The Man-God's Advice":"During battle, occasionally recover HP, recover MP, and/ or get a damage dealt +50% buff for 20 sec (random).","O Angel of Miracles":"When close to death, very greatly restore HP (HP recovery cap +20000, up to twice per wave).","A Sword in Your Heart":"When party has at least two units and all are alive, unit damage +50%/ damage taken -50%. Battle Start: Activate Fire/ Ice/ Stone/ Thunder Wall III.","INT Down Evasion":"Chance to nullify INT down debuffs inflicted by active skills.","Memories of a Past Life":"INT +30%. MP +15%. Special damage +150%/ damage cap +200000. When Revived: INT +50%, restore MP 3%; during boss waves, restore 20% MP more. (INT boost effect once per wave).","Auto Heal II":"Upon coming close to death, automatically use 30 MP to very greatly restore HP (HP recovery cap +5000).","Magic Resonance":"MP/ INT+20%. During nonstacking magic activated by allies, Ice damage +30%/ damage cap +50000.","Extraordinary Mage":"Continuous Ex Aura and Ultra-Advanced Circle effect. Special damage +100%/ damage cap +200000.","Mind Pierce":"When magically attacking, chance to halve enemy MND and deal damage.","Ice Critical Neo":"Ice magic attacks have a chance of dealing critical damage. Ice magic attack damage cap +2000.","Dungeon Conquest":"After battle, EXP received +100%. After battle, enemy zell drops +100%. (EXP/ zell boosts not stackable.)","Shortened Incantation":"Staff Equipped: Magic attack damage cap +30000. Ice Staff Equipped: Attack magic casting speed +50%.","Guard: Vitals":"Critical damage taken -10%.","Backstab":"Increases physical damage dealt to enemies from behind by 30%.","Sharp Eyes":"When using an attack skill, use 3% of max MP for damage +50%.","Gold Rush II":"After battle, enemy zell drops +35%. (Not stackable.)","Gold Rush":"After battle, enemy zell drops +20%. (Not stackable.)","Death God":"Physical attacks have a chance to instakill (excludes bosses, arena, and Guild Battle).","Creature Buster":"Give physical attacks/ Specials/ Counter an anti-Creature type effect.","Rudeus Is Amazing!":"Battle Start: Give one random ally male Sorcerer unit a magic attack damage +50% buff. (Effect lasts until unit is incapacitated.)","Sword God Style":"When only weapon equipped is one sword, no-attribute damage +30%/ damage cap +100000. Skills can't be interrupted by most attacks.","Pretty Please, Meow☆":"Battle Start: Chance to give all enemies Stun.","Dead End Headband":"Equipped accessory HP/ STR/ DEF +100%. When HP hits 0, autorevive and fully restore HP (once per wave).","Strength to Protect":"When party has at least two units and all are alive, unit damage +50%/ damage taken -50%. Enraged Buff Active: Damage taken -50%.","Counterattack":"STR +50%. Damage to physical or magic attacking/ Countering enemies +50%. Skill/ Counter damage taken -35%.","Chance Drive":"Damage to enemies fainted or in break +20%.","Determination":"Survive once and recover some HP first time lethal damage is taken.","Shockwave":"Physical attacks have a chance to nullify\nenemy guard.","Double Impact":"Regular attacks deal extra damage.","Impact":"Regular attacks have a chance to deal\nextra damage.","Piercing":"Physical attacks have a chance to greatly reduce enemy defenses.","Blessed Speed":"Boosts movement speed.","Strong Remedy":"Regenerate MP and boost skill recovery while afflicted with a status ailment.","Physical Damage Healing":"When taking physical damage, chance to recover 10% of the damage as HP.","Immovable Object":"Spellcaster will not be interrupted by most attacks.","Pirate's Feast":"Recovers all SCT at end of battle.","Archangel's Blessing":"Battle end: recovers MP +30%.","Ale of Honor":"Battle end: recovers MP +10%.","Ale of Glory":"Battle End: Restore SCT 10 sec.","Ale of Victory":"Battle end: recovers HP +20%.","Pose of Victory":"When defeating an enemy, recover 10% HP.","Blood Force":"Regular attacks have a chance to absorb 20% of damage dealt as HP.","Illness Research":"Regular attacks have a chance to inflict Illness.","Curse Research":"Regular attacks have a chance to inflict Curse.","Silence Research":"Regular attacks have a chance to inflict Silence.","Blind Research":"Regular attacks have a chance to inflict Blind.","Poison Research":"Regular attacks have a chance to inflict Poison.","Healing High Boost":"HP recovery from unit's healing magic +30%.","Healing Boost":"HP recovery from unit's healing magic +10%.","Dark High Boost":"Dark magic damage +30%.","Light High Boost":"Light magic damage +30%.","Light Boost":"Light magic damage +10%.","Thunder High Boost":"Thunder magic damage +30%.","Thunder Boost":"Thunder magic damage +10%.","Earth High Boost":"Earth magic damage +30%.","Earth Boost":"Earth magic damage +10%.","Ice High Boost":"Ice magic damage +30%.","Ice Boost":"Ice magic damage +10%.","Fire High Boost":"Fire magic damage +30%.","Fire Boost":"Fire magic damage +10%.","Surprise Attack":"Damage when attacking enemies from behind +50%.","Flying Shadow":"Increases movement speed at max HP.","Pride":"At max HP, STR +20%.","Accelerate":"Increases movement speed close to death.","Tranquility":"When close to death, MND +20%.","Patience II":"When close to death, DEF +30%.","Patience":"When close to death, DEF +20%.","Fury II":"When close to death, STR +30%.","Auto Regeneration":"Continuous regeneration effect. Gradual HP recovery.","Auto Magic Barrier":"Continuous Magic Barrier effect.","Auto Protection":"Continuous Protection effect. Physical damage reduction.","Fast Protection":"Automatically activates Protection at the start of the battle.","Fast Magic Barrier":"Battle Start: Autocast Magic Barrier.","Stun Resist":"Reduces chance of being Stunned. Removes Stun weakness.","Curse Nil":"Nullifies Curse. Changes Curse weakness to Curse resistance.","Silence Resist":"Reduces chance of being Silenced. Removes Silence weakness.","Silence Nil":"Nullifies Silence. Changes Silence weakness to Silence resistance.","Robe Equip":"Allows equipping of Robes.","Sorcerer Killer":"Give regular attacks an anti-Sorcerer type effect.","Sniper Killer":"Give regular attacks an anti-Sniper type effect.","Knight Killer":"Give regular attacks an anti-Knight type effect.","Soldier Killer":"Give regular attacks an anti-Soldier type effect.","God Killer":"Give regular attacks an anti-God type effect.","Dragon Killer":"Give regular attacks an anti-Dragon type effect.","Spirit Killer":"Give regular attacks an anti-Spirit type effect.","Fish Killer":"Give regular attacks an anti-Fish type effect.","Stone Killer":"Give regular attacks an anti-Stone type effect.","Undead Killer":"Give regular attacks an anti-Undead type effect.","Creature Killer":"Give regular attacks an anti-Creature type effect.","Insect Killer":"Give regular attacks an anti-Insect type effect.","Plant Killer":"Give regular attacks an anti-Plant type effect.","Beast Killer":"Give regular attacks an anti-Beast type effect.","Counter Boost":"Counter damage +50%.","Counter":"When physically attacked, chance to activate a powerful Counter.","Spell Guard":"When Guard is equipped, chance to guard against magic attacks.","Vigilance":"When Guard is equipped, Guard chance slightly increased.","Steel Guard":"When Guard is equipped, damage while guarding reduced.","Phalanx":"Armor Equipped: Anti- type effect damage taken -20% and critical damage taken -20%.","Indomitable Spirit":"When taking lethal damage, survive and recover 50% HP (once per wave). When surviving lethal damage, get a skill damage +30% buff.","Hide Behind Me":"Physical damage taken -15% for ally with the Defended buff. (Only while unit is alive.)","Love Reboot":"When unit or ally with Defended buff is revived, reapply HP/ DEF buff from the Protection de L'amour trait.","Gold Soul":"When close to death, very greatly recover HP, boost DEF +100%, give an enemy attention drawn +2 buff (once per wave).","Medicine de L'amour":"When an ally with the Defended buff has 50% HP or less, use 50 MP to very greatly recover that ally's HP. (Only while unit is alive.)","Meteor Force":"Regular attacks get a powerful Light extra attack. Extra attack damage +50%.","Instant Strike":"When equipped with a single weapon, phys attack crits have a chance for damage +150%/ damage cap +15000.","Hero's Wings":"Break time +50% for enemies put into Break by unit.","Decapitation":"When only one weapon is equipped, physical attack damage cap +12000. If unit's STR is highest of STR/ DEF/ INT/ MND,  chance to break Guard when physically attacking.","Bodily Anguish":"Physical attack damage +30% to enemies with Imprison debuff.","Schadenfreude":"When defeating an enemy with a debuff, recover HP 25% and SCT 5 sec.","Dog Eat Dog":"Skill damage +10% against non-boss enemies.","Thrall of God":"Battle Start: When only one other ally is God-type, STR/ DEF/ INT/ MND +10%.","Mental Anguish":"When physically attacking an enemy with the Imprison debuff, chance to give a STR, DEF, INT, or MND debuff that enemy does not have. (Effect -20%.)","Ohma Medic System":"When afflicted with a basic status ailment, chance to recover HP 20% and heal the status ailment.","Pride II":"At max HP, STR +30%.","Dash Boost":"When using a regular attack or skill, boost movement speed if far enough away from an enemy.","Esoteric Up III":"INT/ MND/ MP +10%.","Terror Jail II":"Damage taken from enemies with status ailments -20%.","Merciful Demon Lord":"Dark damage +30%/ damage cap +30000. Healing magic casting speed +30%. For unit's active skills, HP recovery +30%/ HP recovery cap +5000.","Lifethreads' Flux":"When an ally is incapacitated, very greatly restore unit HP/ restore MP 3%/ restore one skill's SCT 10 sec.","Factor Concealed":"INT/ MND +20%. Healing magic casting speed +50%. Skill/ Special damage +30%.","Dark Inward Torrent":"Damage taken from enemies with status ailments -50%. Damage cap +40000 to enemies with status ailments. Skill/ Special damage cap +80000 to enemies with Bound.","Ecology Research":"A chance to randomly inflict a basic status ailment on the enemy during a normal attack.","Brute Buster":"Give physical attacks/ Special/ Counter an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect.","Phantasma":"Enemy attention drawn -1. Chance to evade physical attacks.","Creature Mastery":"When unit has Creature type, give phys and mag atks/ Special/ Counter an anti-Spirit type effect; dmg from Spirits -10%; chance to recov 50% of dmg as HP when taking magic dmg.","Gale Force":"At max HP, SCT recovery speed +10%.","Cloak of Majesty":"Damage taken from non-boss enemies -10%.","Predator":"When defeating an enemy with a STR/ DEF/ INT/ MND buff, get a buff for +25% to the same stat. (Excludes some buffs.)","Thought Acceleration":"Every 5 sec, use 10 MP to restore 1 sec SCT for all skills.","Enhanced Resistance":"All status ailment recovery speed +100%. When a basic status ailment is healed by an active skill, resistance for the healed ailment +1.","Graphel Claw Technique":"When equipped with a single claw, STR +40%, physical attack damage cap +12000.","Sacred Ki Charge":"Continuous Holy Wall II effect to unit. Nullify all attribute resistance cut debuffs from enemy active skills (excludes some debuffs).","Focused Will":"Duration of STR/ DEF/ INT/ MND debuffs taken -50% (excluding some debuffs).","Chronos' Blessing":"Continuous SCT recovery speed +35% buff effect.","Entrusted Hopes":"When ally is incapacitated, give unit a damage +50%/ damage cap +30000 buff for next Special used; Special gauge +25% (no time limit on effect, once per wave).","Essence of the Graphel Martial Arts":"When only weapon equipped is one claw, skill and Special damage cap +10000. Continuous Grand Brave/ High Protection effect.","One-Blade Breaker III":"When only one weapon is equipped, physical attack Break +200%.","Joyous Prelude":"Battle Start: Boost all allies' HP cap 10000 and restore HP.","Tragic Requiem":"Battle Start: Give all enemies an STR/ DEF/ INT/ MND -50% debuff for 12 sec.","Wall of Sound":"Damage taken from enemy -30%. When close to death, get a buff that nullifies damage taken equal to 300% of unit's max HP (once per wave).","Sacred Guardian":"Recovery magic power +20%, recovery magic cast speed +50%.","Tuning Up":"Physical attack damage -25%, but when physical attacking enemy Counters won't activate.","Shadow Enhance":"Dark attack damage +10%. Magic attack damage +15%.","Counter Charge":"When Counter activates, restore 1 sec SCT.","Fair and Square":"Physical attack damage +20%/ damage cap +2000 to enemies without status ailments.","Summer Hype":"Continuous Haste effect. When HP is at least 50%, STR +30%. When HP is less than 50%, DEF +30%.","Seaside Step":"Chance to evade physical/ magic attacks. When evading a physical attack, restore 1 sec of SCT to one skill.","Powerful Wave":"When skill attacking, boost damage cap based on how unit high max HP is (+3000 for every 2000 max HP). When Special activates, boost damage cap by living allies' total STR/ DEF/ INT/ MND.","Summer Chance":"When only weapon equipped is one machine, Fire/ Ice damage +60% and damage cap +80000. When using a skill or Special, chance to boost that attack's damage 80%/ damage cap 100000.","Fever and Cooldown":"Make skills and Special attribute Ice. Chance to give skill 2 an extra effect (upper right). Nullify criticals taken.","Ultimate Casting: Cryosphere":"When using Ice nonstackable magic, damage +300%/ damage cap +80000; enemy MND -25%, deal damage. Nonstackable magic uses MP +150% and casting speed boosts are halved, casting speed cap 40%.","Magical Damage Healing III":"When taking magical damage, chance to recover 40% of the damage as HP.","Light Mega Drive":"Light physical attack and Special damage +30%. Light physical and Special damage cap +2000.","Esoteric Up II":"INT/ MND/ MP +8%.","Celestial Rainments":"Healing magic casting speed +50%. Chance for healing magic to deal criticals.","Healing Giga Boost":"HP recovery from unit's healing magic +30%/ HP recovery cap +5000.","I'm Stronger Than I Look!":"Enemy attention drawn -1. Damage taken -25%. Battle Start: Restore 1 SCT stock for skill 3 (lower left).","Miracle Resist":"Battle Start and Every 40 Sec: Give all allies a Fire, Ice, Earth, and Thunder resistance +10 buff.","Memories with the Summoner":"Basic status ailment resistance +2. Sealed/ Rage resistance +1. Nullify STR/ DEF/ INT/ MND cut debuffs from active skills (excluding some debuffs).","I Can Protect Everyone!":"Battle Start: \nGive all allies a critical damage taken -30% buff. Healing/ support magic casting speed +50%.","MND Down Evasion":"Chance to nullify MND down debuffs inflicted by active skills.","Diabolos":"Skill attacks have a chance to greatly reduce DEF / attribute resistances and then deal damage.","Divinity Buster":"Give physical attacks/ Special/ Counter an anti- God/ Dragon/ Spirit/ Undead type effect.","Pain Connector":"Laceration count given to target enemy +600%. Whenever using a skill on same target enemy, boost skill damage cap (At max 5+ uses, +100000; resets each wave, when incapacitated, or when targeting another enemy and using a skill).","Ruler of Inchoacy":"Special damage +120%. Damage +35%/ damage cap +40000 to enemies near death. Gradually boost STR over time (max after 60 sec: STR +100%).","Mad Domain":"Battle Start: Give all enemies a STR/ DEF -50% debuff for 12 sec. When physically attacking, boost damage and damage cap, based on closeness of the enemy (max damage +30%, damage cap +20000).","Welklight Canopy":"Battle Start: Autocast Shadow Wall II. Physical attack damage taken -70%; chance to cut damage cut effect amount 1% when taking physical damage.","Synchronized Blaze":"When the summoning stone Igneed is set, Fire damage +30%/ Fire damage cap +3000.","Sunflame":"Enemy attention drawn -2. Chance to evade physical/magical attacks.","Fire Critical Neo":"Fire magic attacks have a chance of dealing critical damage. Fire magic attack damage cap +2000.","Staff Master":"Staff Equipped: Magic damage cap +2000. When using nonstacking magic, damage cap +7000 instead.","Iron Wall Counter":"When Counter is active, damage taken -35％.","BB Boost":"Boss Wave Start/ When Revived on Boss Wave: Special gauge +50%. On boss waves, whenever a skill is used 10 times, give unit the Overdrive buff.","Brave Assembly":"When equipped with only one weapon, skill and Special damage +10%/ damage cap +30000; damage taken -10%. When equipping the unit-only weapon Dandelga (any enhancement level), triple the effect.","God Felling Formation":"Give physical attacks/ Special an anti-God type effect. Battle Start: When there is a God-type enemy, activate an effect to restore 1 SCT stock to one random skill 2 times.","Crimson Stance":"Continuous Haste/ Critical/ Speed effects. When only weapon equipped is one Fire sword, Fire damage +30%/ damage cap +40000.","Knight Loved by the Gods":"When taking physical/ magic attacks, chance to recover 50% of damage as HP. Critical attack damage +30%/ damage cap +50000.","A Future Together":"HP/ STR/ DEF +20%. Continuous High Protection and High Magic Barrier effects. Sizably cut faint time.","Holy Blade of Salvation":"Light damage +20%/ damage cap +40000. When skill/ Special attacking, boost damage cap based on how few enemies there are (max damage cap +50000).","Unclad Power II":"When no armor is equipped, STR +30%.","Special Step Boost":"Special damage +100%. Whenever Special is used, boost Special damage cap (Max damage cap +150% at 5+ uses, resets each wave).","Scavenge":"Battle Start: Chance to get an item from all enemies with items. (Up to 1 per enemy.)","Clock Chamber":"Continuous Haste/ Critical effect. Battle Start: Restore SCT 10 sec to all allies.","Cool Trigger":"When not far enough from enemy, unit skill damage -20%; but when far enough, skill damage +40%/ damage cap +80000.","Outlaw Duel":"Earth Weapon Equipped: Critical damage +30%/ damage cap +50000. When attacking enemies with a cut movement speed debuff, Earth damage +30% (excluding some debuffs).","Quickshade Commotion":"When far enough from enemy, physical/ magic attack damage taken -30%, and chance to nullify damage taken.","So as Edge, So as Engine":"Sword or Machine Equipped: Skill and Special damage +30%/ damage cap +30000. Sword and Machine Equipped: Sword and machine STR +200%; skill attack fatal strike damage cap +30000.","Potion: Unyielding Vermilion":"When surviving lethal damage with the trait Ninpo: Utsusemi Projection, give physical and magic attack damage taken -50% buff to unit. Chance to nullify physical and magic attack damage taken.","Potion: Oni Vermilion":"On boss waves, STR +50%. Physical attack and Special damage cap +20000. When physical/ Special attacking, enemy DEF -15% and deal damage.","Ninpo: Haze and Mist":"During skill 3, damage taken -80%. Skill 3 damage +40%/ damage cap +50000 (lower left).","Subterrane Lord's Ultroffensive":"Each wave, first skill used damage +50%/ damage cap +30000. (When defeating an enemy, reset count.) When defeating an enemy via a skill, recover 1 SCT stock for that skill.","Close Combat III":"Physical attack damage +30%/ damage cap +10000 to the closest enemy.","Thundercryo Steadfast":"Won't flinch from Ice and Thunder magic attacks, and have a chance to recover 30% of damage taken.","Godentombing Demon Spear":"STR +100%. When only weapon equipped is one spear, physical attack and Special damage +40%/ damage cap +80000. Physical attack and Special damage to God-type enemies +60%.","Saifa":"Damage to guarding enemies +100%. When skill attacking, boost chance to make enemies faint. If enemy STR is equal to or less than unit, skill damage +30%.","Ethos of the Strong":"Continuous Ex Brave effect. If enemy STR is equal to or less than unit, damage taken -35%. Special damage +100%.","Despotic Storm":"Damage taken during skill attacks +25%, but skill damage +80%. When using a skill, boost movement speed.","Thunder Terra Drive":"Thunder physical attack and Special damage +30%. Thunder physical and Special damage cap +10000.","Close Combat":"Physical attack damage +20%/ damage cap +2000 to the closest enemy.","Voltage Discharge":"Every 6 sec, deal Thunder damage to the closest enemy. (Only when unit is alive and not fainted.)","Divine Garden":"Battle Start: Cut damage taken based on the number of living God-type allies (max -40% at 4 allies). If allies only have God type, then give all allies a physical/ magic attack damage +50% buff at battle start.","Spellsurge":"Whenever using Fire/ Earth/ Light magic, boost magic attack damage cap (max 6 times, +30000).","Prefectoral Commandment":"Nonstacking magic MP cost +50%, but Fire/ Earth/ Light magic attack damage +90% and damage cap +40000 (excluding Science, Mana, and other special type magic). When hitting an attribute weakness with a magic attack, damage cap +20000.","Heavenly Mark of Extirpation":"Chance for Special to deal criticals. Special critical rate +50% and damage +300%/ damage cap +250000.","Anathema":"Battle Start: Give all enemies an all attribute resistance -20 debuff. When a magic attack has an anti- type effect, or when hitting an attribute weakness, chance to instakill (excludes bosses, arena, and Guild Battle).","Combat Heal":"When MP left is at least 40%, damage taken -50%. When HP nears death, use MP 30 to very greatly autorestore HP. When taking lethal damage from an enemy, spend 2% of the damage as MP and survive with 1 HP. (Take damage if MP is insufficient).","Limit Breaker II":"Break +50%. Whenever unit puts an enemy into break, boost physical attack damage cap (max +15000 at 3 times).","Freeze Frost":"When equipped with only one weapon, boost Ice damage cap against enemies weak to Ice (damage cap +1000 for each 1-resistance cut below 0; max +50000 at resistance -50 or lower).","Extra Weakness Attack: Ice":"When skill attacking an enemy weak to Ice, chance to deal a powerful Ice extra attack. When hitting an attribute weakness, enemy DEF/ MND -10% and deal damage.","Ice Emperor Style: One-Blade":"When equipped with only one weapon, skill and Special damage +30%/ damage cap +30000. Equipped sword STR +200%.","Sword of Symmetry":"When only weapon equipped is one sword and using an attack skill, give unit a damage taken +10% debuff for 3 sec, but skill/ Special damage +50%/ damage cap +40000.","Soul Offering":"When using an attack skill, use 5% of max HP but restore medium HP to all other allies.","Fire Attack Soul":"Fire damage +20%/ damage cap +10000. When hitting an attribute weakness with Fire, damage cap +10000.","Long Draco-imperial Bond":"Continuous Ex Brave and Ex Fort effects. Battle Start: Restore 1 SCT stock for one skill; Boss Wave Start: Fully restore SCT for all skills.","Undying Drakehusk":"When close to death, very greatly restore HP (HP recovery cap +20000, 3 times per wave). Nullify STR/ DEF/ MND cut debuffs from active skills (excluding some debuffs). Damage taken -35%. HP +20%.","Pyral Maw":"When unit puts an enemy into Break, Special gauge +100%. Special damage cap +100000.","Devastator":"Physical attack Break +100%. When equipped with only one weapon or no weapon, Break +200% instead.","Dragonic Roar":"Dragon Type Only: STR/ INT +30%; damage to God/ Spirit/ Undead types +50%; damage taken from God/ Spirit/ Undead types -30%.","The Next Blow Will Decide It":"Chance for Light attack magic and Special to deal criticals. Special damage cap +1000%.","Long-range Atk Breakthrough II":"Boost dmg cap based on distance of physical attacks (max +3000). When equipped with only one weapon, dmg cap +6000 instead.","Sniper Mastery":"When unit has Sniper type, give physical\nand magic attacks/ Special/ Counter\nan anti-Sorcerer type effect; damage from\nSorcerers -10%, critical damage +10%.","Independence":"If unit is the only one in battle, skill and Special damage dealt +20%/ damage cap+3000/ damage taken -10%.","Sorcerer Mastery":"When unit has Sorcerer type, give physical and magic attacks/ Special/ Counter an anti-Knight type effect; damage from Knights -10%, INT +10%.","Machine Mastery":"When unit has Machine type, give physical and magic attacks/ Special/ Counter an anti-Stone type effect; damage from Stones -10%, skill damage +10%.","Dragon Mastery":"When unit has Dragon type, give physical and magic attacks/ Special/ Counter an anti-God type effect; damage from Gods -10%, Special damage +20%.","Surprise Present":"Battle Start: Give the ally with highest STR (excluding unit) an anti- type effect damage cap +5000 buff.","Thunder Mega Drive":"Thunder physical attack and Special damage +30%. Thunder physical and Special damage cap +2000.","Earth Mega Drive":"Earth physical attack and Special damage +30%. Earth physical and Special damage cap +2000.","Ice Mega Drive":"Ice physical attack and Special damage +30%. Ice physical and Special damage cap +2000.","Fire Mega Drive":"Fire physical attack and Special damage +30%. Fire physical and Special damage cap +2000.","Knight Mastery":"When unit has Knight type, give physical and magic attacks/ Special/ Counter an anti-Soldier type effect; damage from Soldiers -10%, DEF +10%.","Obscure Devices":"Machine Equipped: Rear attack damage +50%. Dark Weapon Equipped: Critical damage +30%/ critical damage cap +50000.","Quick Step":"Battle Start: Restore SCT 10 sec to all allies. When unit puts an enemy into faint, restore 1 SCT stock for all skills.","Final Hour":"When Revived: Give all enemies a boost chance to faint debuff. Damage +200% to enemies in faint. Special damage +100%.","Tempest":"Battle Start: Boost STR/ DEF and restore all skills' SCT, based on number of types allies have (max STR/ DEF +48%, SCT recovery 32 sec).","Hazy Style":"Sword Equipped: Physical attack and Special damage +40%/ damage cap +30000. Equipped weapon STR +200%. When physically attacking, chance to break enemy guard.","Shuna's Safeguard":"Continuous High Protection and High Magic Barrier effect. Armor Equipped: Damage taken -35%. Nullify DEF/ MND cut debuffs from active skills (excluding some debuffs).","Shion's Cover":"When using a skill or Special, chance for damage +100%/ damage cap +50000 for the attack.","Looks Like You Had My Back":"At battle start or when another ally is incapacitated, give unit a buff for damage of next skill used +60%. Whenever defeating an enemy, boost STR/ DEF\n(+100% at max 5 times).","Godspeed Swordplay":"Continuous Haste/ Speed effect. Skill damage +20%/ damage cap +40000. Skill 3 finishing attack damage +50%/ damage cap +100000.","Power of the Elementals":"Magic Disintegration damage +200%/ damage cap +60000. Special damage +100%/ damage cap +1500000.","Mathematician":"Attack magic casting speed +30%. HP +20%. When physically attacking, enemy DEF -20% and deal damage. When magic attacking, enemy MND -20% and deal damage.","Luminism's Teachings":"Battle Start: When there is a demonic-type enemy, STR/ INT +50%. Damage taken from demonic types -50% (Beast, Creature, Undead, Spirit).","Runt":"When attacked, small chance for STR +50%.","Magic Sense":"Sometimes recover 30 MP.","Counterfactoral Control Protocol":"Dark damage +30%/ damage cap +20000 to enemies with same type as unit. Damage taken -35% from enemies with same type as unit.","Theosomatic Adaptation":"Gradually boost Dark damage cap over time (at max 40 sec, damage cap +30000). Nullify STR/ DEF/ INT/ MND cut debuffs from active skills (excluding some debuffs).","Anti Fort":"When attacking an enemy, that enemy's Guard damage cut rate -50%. Damage +50% to enemies using a skill. Special damage +30%/ damage cap +40000.","Synapse Xeno":"Won't use skill 2 or skill 3 on Auto, but skill 1 hit count +5 (if Prioritize Skill 2 or Prioritize Skill 3 is set in arena strategy, that skill will be used).","Phaseout":"HP -10%, but INT +50% and enemy attention drawn -1.","Human Geyser":"Give magic attacks an anti-human (Soldier, Knight, Sniper, Sorcerer) type effect.","Scornchains":"Laceration count given to target enemy +400%. When Laceration activates on target that has unit-given Laceration count, HP cut cap +10000000. Thunder damage +30%/ damage cap +20000.","Forcursing":"INT/ MP +20%. Duration of debuffs from unit's active skills +15%. Special damage +100%.","Godsrending Awe":"Damage +50%/ damage cap +100000 to God-type enemies. Damage taken from God types -50%.","Adversity":"When inflicted with a status ailment, physical attack/ Special damage +20%.","Jolt Counter":"Counter Break +1000%. During Counter: Unit DEF -15%, but STR +70% and deal damage.","Magiseal Barrier":"Continuous High Magic Barrier effect. Damage to enemies physical or magic attacking/ Countering +50%. Damage taken -40%.","Yggdrasil's Blessing":"When taking a physical/ magic/ Counter/ Special attack, damage -50% for the \nattack's first 5 hits.","Soulsiphon Blade":"STR +70%. Sword Equipped: When using a skill, chance to absorb 1% of damage dealt as HP (HP recovery cap per hit 999).","Archbeing Stance":"When using a skill, can't be interrupted by most attacks.","Steelbrute Buster":"Give physical attacks/ Special/ Counter an anti-Soldier/ Knight/ Beast/ Machine type effect.","Crushing Fist":"When Special activates, boost damage cap based on unit STR (+2000 for every 1000 STR). When Special damage is cut by enemy attribute resistance, ignore the resistance and deal damage.","Apotheosis of the Claw":"Claw Equipped: Physical attack and Special damage +20%/ damage cap +20000/ critical rate +5%.","Gaian Breath":"Every 8 sec, slightly restore HP to the lowest HP ally. Battle Start: Autocast Stone Wall II. When using a skill, chance to give Stone Wall II.","Desperation":"When no enemy is defeated for 10 sec, physical attack and Special damage +30%/ damage cap +30000 (resets when unit is incapacitated or an enemy is defeated).","True Ultimate Casting":"Nonstacking magic atk dmg +250%/ dmg cap +100000/ enemy MND -25%, deal dmg. Nonstacking magic uses MP +100% and casting speed boosts are halved, casting speed cap 40%.","Narukami Ablaze":"Boss Wave Start: Fill Special gauge +100%. Give the trait Guardian Divinity Rei's extra attacks damage +30%/ damage cap +40,000.","Blue Flame Stance":"Sword Equipped: Fire/ Thunder damage +20%/ damage cap +25000. Sword STR +150%.","Get Back Up!":"When HP hits 0, autorevive and fully restore HP. When Revived: Revive all incapacitated allies with 100% HP (once per wave).","So as Body, So as Blade":"When skill/ Special attacking, boost damage cap based on unit max HP and STR (+700 for every 2000 max HP, +1000 for every 1000 STR).","Yuledemon Prayer":"Nonstacking magic MP cost +50%, but damage +150%/ damage cap +30000. Staff INT +100%. Ice attack magic MP cost +25%, but magic Al Huma hit count +5.","White Bell of the Iceflower":"Allows equipping of all weapon types. Attack damage +50% to same attribute as the equipped weapon. (Including no-attribute. Damage boost effect doesn't stack when equipping two weapons of the same attribute.)","Silvery-white Miracle":"Boss Wave: When HP hits 0, autorevive and restore HP 100% (twice per wave). Whenever incapacitated, boost INT (+100% at max 5 times).","What Lies on the Other Side":"Continuous casting speed +30% buff effect. INT +30%. When hitting an attribute weakness with Ice, damage cap +20000.","Don't Belittle A Spirit User":"When magically attacking, chance to halve enemy MND and deal damage.","Never-ending Yule":"When Revived: Give unit the Melody on the Breeze buff (three times per wave). Battle Start: Give unit an autorevive buff (no time limit on effect).","Holiday Dress":"Continuous Grand Brave effect. Clothes Equipped: Damage taken -20%; if the attack is Ice or Dark, damage taken -20% more.","As Always, Ram is Lovely and Lively":"Yule El Fura magic damage +70%/ damage cap +70000. When casting magic, damage taken -50%.","An Excessive Bit of Power":"Hammer Equipped: Physical attack damage +20%/ damage cap +50000. Whenever using a skill, boost STR (+30% at max 10 times).","Make the Joy Last a Little Longer":"Yule Demonization Buff Active: Gradually lose HP, but HP +200%/ STR and DEF +100%.","Gift from a Holidemon":"Battle Start: Give highest INT ally (excluding unit) a buff to nullify damage taken equal to 100% of unit's STR.","Maid of the Holy Bell":"Continuous High Protection and High Magic Barrier effect. Cut faint time.","Alchemy":"When a skill's stock is 0, consume MP to use the skill. (Consumed MP differs based on the skill's SCT)","Swiftening Earthgear":"When equipped with only one weapon, Earth damage +30%/ damage cap +50000. Earth Weapon Equipped: Damage taken -20%. Equipped weapon STR +100%.","Photosynthesis":"Get Plant type. Fire damage taken +15%, but when taking a physical/ magic Light attack, chance to recover 75% of damage as HP.","Rid Wormwort":"Give physical attacks and Special an anti-Insect and anti-Plant type effect. When equipped with only one weapon, damage +30%/ damage cap +60000 to Plant and Insect types. Damage taken from Plant and Insect types -30%.","Viridian Graft":"When using a skill, chance to use 15% of max HP to give target Plant type for 15 sec.","Special Flute":"Whenever boosting Tactics Level, restore unit MP 10%. Ice Special attribute weakness damage +150%/ damage cap +200000. Chance for Special to deal criticals.","Peace of Mind":"Clothes Equipped: Damage taken -35%. When physically attacking, boost damage and damage cap based on distance (max +50%/ +10000). When equipped with only one weapon, damage cap +40,000 instead.","Dedication":"HP recovery from unit's healing magic +30%/ healing magic casting speed +50%. When restoring ally HP with magic, randomly heal one basic status ailment on the target.","Action Order":"When another ally uses a skill, chance to restore unit skill SCT 3 sec.","Yggdrasil's Oracle":"When the summoning stone Yggdrasil is set, Battle Start: STR/ DEF/ MND +20%. When using the summoning stone Yggdrasil, give unit a skill damage +30%/ damage cap +40000 buff","Extra Order":"When an enemy is put into Break, give all allies an SCT recovery speed +250% buff for 15 sec.","Positive Stance":"When equipped with only one weapon, Break +200%/ Light damage +20%/ Light damage cap +25000. Spear Equipped: STR +35%.","Break Boost V":"Physical attack damage +30%/ damage cap +30000 to enemies in Break.","Holy Chance III":"Light attack damage +30%/ damage cap +5000 to enemies in faint or Break.","Quick Action":"Battle Start and Every 20 Sec: Restore 1 SCT stock for one skill.","God's Judgment: Ultimatum":"Make the God's Judgment trait unleash only once per activation.\nMake God's Judgment powerful (damage/ damage cap +200%, change the \"boost damage taken cap from God types\" debuff effect to +8000).","Bare Knuckles":"When no armor or weapons are equipped, physical attack damage +30%/ critical rate +10%/ physical attack damage cap +8000.","Law of Extirpation":"Damage +40% and damage cap +30000 to Human types/ damage taken from Human types -30%.","Destroyer God II":"Continuous STR/ INT +50% and physical/ magic attack damage taken -35% buff effect.","Mortal Tearer":"When equipped with only one weapon, physical attack damage +30%/ damage cap +15000 to enemies close to death.","Demongun":"Give physical attacks and Special an anti-God and anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect; damage cap +30000 to those types.","Reserve Code":"Continuous Grand Regeneration/ Advanced Magic Circles effect to unit. Boss Wave Start: Fill Special gauge +100%.","Penetrator":"When skill attacking, nullify enemy evasion. Chance for Special to deal critical damage. Special damage +50%.","Commander's Mark":"Battle Start: Add 30% of INT to STR. When close to death, very greatly restore HP and give unit a STR/ DEF +100% buff (HP recovery cap +20000, once per wave).","Infinity Gigadrive":"Light/ Dark physical and Special damage +30%/ damage cap +5000.","Break Boost III":"Physical attack damage +30%/ damage cap +10000 to enemies in Break.","Holy Enhance":"Light attack damage +20%. Recovery magic power +30%.","Deflective Scar":"Damage taken from enemies with Exsanguinate debuff -30%. When using a skill, give unit a Shield buff (durability 1250) that is lost after 5 sec.","Painbringer":"When using a skill and target has the Exsanguinate debuff, give target enemy Laceration count. When Laceration count is high enough, activate Laceration and cut HP 15% of max HP (HP cut cap 30,000,000).","Protective Position":"When no armor is equipped, DEF/ MND +20%.","Baptismal Bloodbath":"Battle Start: Give the Exsanguinate debuff to all enemies for 30 sec (lose HP when using skills). When defeating an enemy with the Exsanguinate debuff, restore 1 SCT stock for one skill.","Foreboding Tone":"When phys attacking, chance to give Curse and/or Stun (random). Whenever giving an enemy a status ailment, boost phys attack/ Special dmg cap (+30000 at max 10 times).","Entrancing Tone":"When phys attacking, chance to give Blind and/or Illness (random). Whenever giving an enemy a status ailment, boost phys attack/ Special dmg (+40% at max 10 times).","Nightmare Trio":"Whenever giving an enemy a status ailment, boost attribute weakness attack/ critical attack/ anti- type damage (damage +36% at max 6 times).","Technical":"Damage to enemies with Loss debuff +30%, damage to enemies with status ailments +30%.","[Soul Enchant] Steel":"[Soul] Vaughn Set: Phys dmg cap to enemies weak to Fire +7000. [Soul] Seilios Set: Phys dmg cap to enemies weak to Ice +7000. (When only one [Soul] is set, double effect.)","No-attribute Drive":"No-attribute physical attack and Special damage +10%.","Art of the Sundering Fang":"Give physical attacks and Special an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect, DEF -20% and deal damage.","So as Essence, So as Edge":"Gradually boost physical and Special damage/ damage cap over time (at max 60 sec, damage +30%/ damage cap +30000). When only weapon equipped is one sword, equipped weapon STR +200%.","A Fair Lass Beside Me":"Battle Start: When there is a Female-gender ally, unit STR +30%/ SCT recovery speed +10%.","Silver Lining":"At max HP, skill damage +20%.","Quartz: Deathblow 2":"Battle Start: Give unit a Jet-black buff for 10 sec. When skill/ Special attacking, chance to instakill (excludes bosses, arena, and Guild Battle). Fatal strike damage +100%.","Quartz: Attack 3/ Strike":"STR +30%/ DEF -10%. Critical rate +5%.","Quartz: Cloak":"Enemy attention drawn -2. Chance to evade physical/ magic attacks.","Class: Rune Knight":"Rune Knight Class: Duration of extra damage type buffs from unit's active skills +300%. When unit has an extra damage type buff, damage taken -20%/ skill damage +20%/ damage cap +40000.","Class: Aegis":"Aegis Class: Won't flinch from Ice and Dark physical/ magic attacks. Ice and Dark damage taken -50%. Chance to Autoguard. When guarding, cut damage -40%.","Class: Berserker":"Berserker Class: Physical/ magic attack damage taken +20%, but damage +40%/ damage cap +100000. When attacking with a physical attack or Special, enemy DEF -20% and deal damage.","Beastly Force":"When using an attack skill or Special, use 5% of max MP for damage +20%/ damage cap +10000.","Elemental Break":"When Special activates, give an INT +50% buff to all allies. Give a magic attack damage +30%/ damage cap +10000 buff more to unit.","Crystalize":"Boost unit soul drop rate in quests by 2 times. (Not stackable).","Supporter of the King":"Special damage +300%/ damage cap +5000000. When unit MP is less than 30% and Special activates, that Special damage +400%/ damage cap +10000000 (once per wave).","Your Disguise is Fooling No One":"Magic attack and Special damage taken -30%. Battle Start: Give a random type to unit (continues until incapacitation). Enemy attention drawn -1.","Scepter and Mirror Sigil":"Continuous Grand Aura and Recast effects. INT/ MND +15%.","Class: Masquer":"Masquer Class: Blaze Wall hit count +5. Fire magic attack damage +60%/ damage cap +30000. When Special damage is cut by attribute resistance, ignore the attribute resistance and deal damage. Special damage cap +5000000.","Class: Grand Diviner":"Grand Diviner Class: Boost Spike Freeze hit count +5. Ice magic attack damage +60%/ damage cap +40000. Attack magic casting speed +30%.","Class: Archmage":"Archmage Class: Glitter Dust hit count +5. Light magic attack damage +60%/ damage cap +10000. When hitting an attribute weakness with a Light magic attack, damage cap +50000.","Energy Wing":"Boost unit movement speed every 10 sec (max effect at 100 sec). Boost physical attack damage cap based on combo hit count (max damage cap +10000 at 100+ hits).","Burst, Britannian!":"When dealing criticals with skill 3, damage +30%/ damage cap +20000. When defeating an enemy via skill 3, restore 1 SCT stock to skill 3 (lower left).","Ace of the Black Knights":"Ace Buff Active: Fire attack damage cap +30000/ damage taken -40%.","Ostensible Sickly Maiden":"Battle Start: Give unit a basic status ailment resistance -1 debuff for 20 sec. Fire damage +30%. Boss Wave: Fire damage cap +20000.","Obey Me, World!":"Battle Start: Give all enemies an STR/ DEF/ INT/ MND -50% debuff for 12 sec.","Absolute Defense System":"When taking a physical/ magic attack, cut damage based on distance (max -30%). Battle Start and When Revived: Give unit a buff that nullifies 50% of unit max HP damage taken.","Adept Stratagem":"Support magic uses MP -15%. Duration of debuffs from unit's active skills +20%.","Zero's Frame":"When attacking an enemy with the Geass debuff, damage +50%/ damage cap +20000. When equipped with only one weapon, physical attack and Special damage +30%/ damage cap +30000.","Important Things":"Continuous Grand Brave/ Speed effects. Battle Start: Damage taken -60% until a skill is used. When Revived: Get a buff to nullify damage taken equal to 2x unit's STR.","Daemon Arm":"Special damage cap +40000. Chance for Special to deal critical damage. Critical damage cap +5000; when a claw is equipped, damage cap +8000 instead.","Laphicet's Support":"Continuous High Protection effect. Heal one random basic status ailment every 20 sec. HP recovery from allies' active skills +30%.","Constant Combatant":"Each Sword or Claw Equipped: Critical rate +3% and physical attack damage +10%/ damage cap +2000.","I'm Just Living the Way I See Fit":"Therionized Buff Active: When defeating an enemy with a physical attack, restore HP 30%/ skill 1 SCT 8 sec.","Flaming Edge Burst":"When equipped with only one Fire sword and using an attack skill, use 10% of max HP to boost damage +40%/ damage cap +50000.","Strengthened OL":"When unit gets the OL buff, restore 1 SCT stock for one skill. OL Buff Active: Special damage +80%/ damage cap +80000.","Shionne's Astral Arte":"When finishing a skill, if near death, use 10% of max MP to very greatly restore HP (HP recovery cap +3000).","Blazing Blow":"When equipped with only one weapon, Fire damage +20%/ damage cap +6000.\nWhen a Fire weapon or a sword, damage cap +6000 more (+12000 if a Fire sword).","Unrelenting Blaze":"Boss Wave Start: Special Gauge +30%.\nOn Boss waves, give Skill 3 +1 max stock.","Iron Mask":"Continuous Grand Fort/ High Protection effect. Equipped accessory STR/ DEF/ MND +50%.","Junior Bracer Emblem":"Chance for Special to deal criticals. Battle Start: Restore 1 SCT stock to one skill.","Aidios Be with You!":"Battle Start: Give Revive effect to unit (no time limit on effect). When Revived: Give unit a damage taken -50% buff for 20 sec.","Quartz: HP3/ Defense 3":"HP +20%. Physical attack/ Special/ Counter damage taken -30%.","Quartz: Qilin":"When using a skill, chance to give target enemy a STR and/or DEF -50% debuff for 15 sec. When equipped with only one weapon, physical attack and Special damage cap +25000.","Quartz: Septium Vein":"Battle Start: Chance to get an item from all enemies with items. When defeating an enemy, chance to get an item. (Up to 1 per enemy.)","Knuckle Guard":"Chance to autoguard. Guard break is less likely to occur.","Wall Crush":"When physically attacking, chance to break enemy Guard. Damage +100%/ damage cap +20000 to Stone-type enemies.","Treasure Hunter":"Continuous Speed effect. When defeating an enemy, chance to get an item (one item per enemy). Special damage +60%/ damage cap +30000.","Infighter":"Physical attack damage +20%/ damage cap +8000 to the closest enemy. When close enough to enemy, physical attack damage taken -30%.","Godspeed":"Boost movement speed. When a skill is used far enough away, chance to boost movement speed.","Master of the Blade":"Sword Equipped: Skill/ Special damage cap +10000. Equipped sword STR +200%.","Poker Face":"Critical rate +5%. Chance to evade physical/ magic attacks.","Technology":"Continuous Grand Brave effect. STR +50%.","Dauntless Courage":"Boost physical attack damage based on number of enemies (max +30%). Battle Start: When an enemy's HP is higher than unit's HP, STR+25%.","Arngrim's Dragon Slayer":"Give physical attacks and Special an anti-Dragon type effect. Physical attack and Special damage +50%/ damage cap +100000 to Dragon types. Damage taken from Dragon types -30%.","Heavy Knight":"When only weapon equipped is one sword, Special damage +30%/ damage cap +60000.","Charge":"Skill SCT recovery speed -10%, but when only weapon equipped is one sword, skill attack damage cap +60000.","Preparations":"Boss Wave Start/ When Revived On Boss Wave: Special gauge +20%. Boss Waves: Special damage +200%/ damage cap +50000 (once per wave).","Maximize Magic":"Tier magic MP cost +75%, but damage +100%/ damage cap +30000.","Boosted Magic":"Whenever hitting an attribute weakness with a skill/ magic attack, boost physical/ magic attack and Special damage and damage cap (max damage +50%/ damage cap +20000).","Guardian's Duty":"Critical damage taken -20%. Anti-type damage taken -20%.","Ginnungagap":"When only weapon equipped is one axe, physical attack damage +20%/ damage cap +10000.\nGive physical attacks an anti-Machine and anti-Stone type effect.","Love's Inspiration":"Continuous Grand Brave effect. When near death, STR +200%/ physical attack damage +80%.","Guardian's Shield":"Enemy attention drawn +2. Nullify DEF piercing effects from enemy attacks. When HP hits 5% or less, get a DEF +100% buff (once per wave).","Enchanting Beauty":"Battle Start: Chance for temp effect making all enemy units target unit. When an ally is incapacitated, give unit Rage and restore 1 stock for one skill.","Time Reverse":"When close to death, very greatly restore HP (HP recovery cap +10000, three times per wave).","Pipette Lance":"When only weapon equipped is one spear and skill attacking, chance to absorb 1% of damage as HP (recovery cap per hit 999).","Blood Frenzy":"Whenever using a skill, boost STR and cut MND (max STR +90%/ MND -30%).","Summon Household":"When skill attacking, chance to deal an extra attack.","Phase Gun":"Skill/ Special damage +30%/ damage cap +25000 each wave until skills/ Special are used 3 times. Regular attack damage cap +8000.","We Have a Full Score with This!":"Battle End: Restore 1 SCT stock for all skills and restore HP 20%.","Mental Training":"When physically attacking, chance to boost unit's STR 100% and deal damage.","Spirit Force":"When physically attacked, chance to boost unit's DEF 100% and take damage.","Come On!":"Continuous Speed effect. Physical damage from Soldier and Sniper types -20% (Armor Equipped: Boost effect to -40% instead).","Heal Spell Proficiency":"Symbol magic HP recovery +20%/ HP recovery cap +2000.","Oh Shield of Light!":"Battle Start/ When Revived: Give all allies a critical damage taken -10% buff.","Supporter's Mindset":"Support/ healing magic casting speed +20%. Support/ healing magic with effects on all allies uses MP -10%.","Plug-in Chip: Counter":"Based on number of Plug-in Chip skills set, boost Counter damage (1: 120%, 2: 80%, 3: 40%) and cut damage taken during Counter (1: -50%, 2: -20%, 3: -10%).","Plug-in Chip: Melee Attack Up":"Based on number of Plug-in Chip skills set, boost physical attack damage (1: 30%, 2: 20%, 3: 10%)/ damage cap (1: 10,000, 2: 4000, 3: 2000).","Plug-in Chip: Melee Defense":"Based on number of Plug-in Chip skills set, cut physical attack damage taken (1: -50%, 2: -20%, 3: -10%).","E-Drug":"Battle Start: Give unit a basic status ailment resistance -1 debuff. Skill and Special damage cap +15000. Continuous Speed effect.","Weapon Stories":"Equipped weapon STR +50%. Attack damage +20% to same attribute as the equipped weapon. (Including no-attribute. Damage boost effect doesn't stack when equipping two weapons of the same attribute.)","Scanning: Analysis":"When hitting an attribute weakness with a physical attack, damage cap +3000.\nNon-attribute weakness physical attack damage +30%.","Plug-in Chip: Special Attack Up":"Based on number of Plug-in Chip skills set, boost Special damage (1: 120%, 2: 80%, 3: 40%)/ damage cap (1: 50,000, 2: 20,000, 3: 10,000).","Plug-in Chip: Ranged Defense":"When taking physical/ magic attacks, cut dmg based on distance and number of Plug-in Chip skills set (1: -40%, 2: -15%, 3: -10% max).","Plug-in Chip: Reset":"When at least one ally is alive, autorevive and restore HP 50% a set time after incapacitation, based on number of Plug-in Chip skills set (1: 10 sec, 2: 30 sec, 3: 40 sec).","Support Up: Scatter":"Boost the Flight Unit Ho229 trait's support attack hit count 1 to 5 hits (random).","Support Up: Output":"Flight Unit Ho229 trait's support attack damage +100%/ damage cap +10000.","Denjin Charge":"At battle start and every ten seconds after, give unit Denjin buff. When using skill 1 or skill 3, use Denjin buff to boost skill hit count; more likely to cause faint; Break +100%. (Skill 1: +2 hits, skill 3: +6 hits.)","Stoic":"MND +20%. Nullify MND cut debuffs from active skills (excluding some debuffs).","I Must Find a Worthy Opponent":"Battle End: Restore 1 SCT stock for all skills, fully restore HP, and restore MP 15%.","OD (Overdrive)":"When using a skill, use 3% of max MP and unit can't be interrupted by most attacks. Damage taken during skill attacks -15%.","Corner":"When enemy is near left or right edge of field, skill damage +30%/ damage cap +5000.","Round 2":"Battle Start: Give Revive effect to unit (no time limit on effect).","Hakkei":"STR +40%. Chance for criticals to break enemy Guard.","A Fair Fight":"Frontal attack critical rate +5%/ critical damage cap +10000. Rear attack critical rate -5%.","Kicking Butt":"Skill kick attack damage cap +10000.","No Need for Talk":"When Counter activates, slightly restore HP. When Counter is active, damage taken -10%. When defeating an enemy with Counter, restore SCT 5 sec.","The Battlefield Knows No Rules":"Critical damage cap +3000. When equipped with only one weapon, skill damage +30%/ damage cap +25000.","Too Easy":"When equipped with only one weapon, Counter damage +75%/ damage cap +15000.","Hold On a Sec":"Won't move on Auto and won't auto attack based on Battle Settings. When standing still, change appearance. When standing still, damage taken -50%.","New ODM Gear":"Battle Start: Apply 8 Gas buffs to unit. When a skill is used far enough away, use 1 Gas buff to greatly boost movement speed, and boost damage 30%. When Gas buff is applied, SCT recovery speed +10%.","Marleyan Military Technology":"Battle Start: +3 more Gas buffs from the skill New ODM Gear. When Gas buff is applied, skill damage +30%/ damage cap +15000; damage taken -10%.","I'm Strong!":"Critical damage to Human types +50%/ Critical damage cap +5000 (Soldier/ Knight/ Sniper/ Sorcerer). Chance to nullify damage taken from Human types.","Inherited Brand":"HP +20%. Continuous Grand Brave/ Grand Fort effect.","Some Lives Are More Valuable":"When physically attacking an enemy close to death, damage +30%/ damage cap +3000.","I Swore to Him":"Skill damage +30%/ damage cap +10000 each wave until skills are used 3 times. Boss Wave: Boost to 6 times. When Revived: Give unit 1 Gas buffs.","My Goal Is to Kill Zeke":"Give phys attacks and Special an anti-Beast type effect. When defeating a Beast-type enemy, restore SCT 10 sec. When skill attacking an enemy with the Vengeance debuff, chance to absorb 3% of dmg as HP.","The Survey Corps' Goal":"Whenever another ally is incapacitated, physical attack damage +10%/ damage cap +2000. (Max damage +50%/ damage cap +10000. Resets each wave.)","Superfast Slash":"When Gas buff is applied, won't flinch from physical attacks. When physically attacking, cut enemy chance to Counter; chance to break enemy Guard.","Ring Charge":"When using a skill, give unit Ring buff. (Can stock up to five Ring buffs.) When unit has two or more Ring buffs and takes an attack, chance to cut one Ring buff. Lose Ring buff after 20 sec.","Ring Recovery":"When at least one Ring buff is stocked and taking lethal damage, use all Ring buffs to survive with 1 HP and restore 50% HP (twice per wave).","Air Trick":"Physical attack damage +30% to airborne enemies/ critical rate +10% to airborne enemies.","Boost!":"Continuous Grand Brave/ Speed effect. Special damage +30%/ damage cap +20000.","Spin Attack":"During 50+ hit combos, skill damage +30%/ damage cap +5000.","Mechanical Tinkering":"Continuous Wall magic for the attributes of weapons equipped (unit only, excluding no-attribute).","Emergency Rescue":"When an ally takes lethal damage, restore that ally's HP 50% and give them a DEF/ MND +35% buff (once per wave).","Aerial Radar":"Battle Start: Give all enemies an attribute weakness damage taken +20% debuff.","Recall":"When HP hits 0, autorevive and fully restore HP. (Once per wave.)","I'm Going to Change":"Whenever an ally is incapacitated, physical attack damage cap +1000. (Max +5000, resets each wave.)","Burst Artes":"OL Buff Active: Special damage +100%/ damage cap +1000%.","Fatal Strike":"Chance for phys atks to instakill. In arena and Guild Battle, or against bosses and other no-instakill enemies: phys atk dmg +20%/ when phys attacking, give DEF -10% and deal dmg.","Assassin":"Physical attack damage +30%/ damage cap +2000 against Human types (Soldier, Knight, Sniper, Sorcerer).","Over Extension":"Boost OL buff duration 20%. OL Buff Active: Physical attack damage cap +2000.","Witch Time":"When physically attacked, chance to give unit Witch Time buff. Witch Time Buff Active: Won't flinch from physical attacks. (Buff ends after 5 sec. Can't be regiven before end.)","You Want to Touch Me?":"Dark damage +20%/ damage cap +2000. When attacking male units, chance for Dark damage cap +10000 more.","You've Been Naughty!":"Two Machines Equipped: Physical attack damage +20%. Enemies are more likely to faint, Break +25%. +50% more Break to male enemies.","That All You've Got?":"Battle Start: Autocast Grand Brave/ Fort. (Effect lasts until unit is incapacitated.)","Let's Dance, Boys!":"Give physical attacks an anti-Knight/ God/ Spirit/ Stone type effect.","You're Worthless!":"Witch Time Buff Active: When taking lethal damage from a physical/ magic attack, survive with 1 HP until that attack ends. (2 times per wave.)","Begone!":"Boost physical attack damage/ damage cap, based on number of debuffs on target (for each, damage +10%/ damage cap +1000; max +50%/ +5000).","Is That All?":"When unit has a debuff, damage dealt +20%. When unit has a status ailment, damage taken -20%.","I Stake My Honor as an Umbra!":"Damage taken from Knight/ God/ Spirit/ Stone-type enemies -10％.","Al's Protection":"Battle Start: Give all allies High Protection.","Hide Inside":"When taking lethal damage, survive with 1 HP until that attack ends (max once).","Furious":"When unit has a debuff, physical attack damage +20%. When taking an attack, chance to give unit Rage. When unit has Rage, physical attack damage cap +5000/ boost movement speed.","Uroboros Mark":"20 sec after incapacitation, use 20% of max MP to autorevive. *Only when at least one ally is alive.","Superhuman Physiology":"Each Sword Equipped: STR +25%/ physical attack damage cap +3000. Two Swords Equipped: When physical attacking, enemy DEF -15% and deal damage.","Cruel and Callous":"When physically attacking an enemy near death, damage +30％/ low chance to instakill (excludes bosses, arena, and Guild Battle).","Infiltration Operation":"Battle Start: Give all enemies a STR/ INT -20% debuff.","Strategic Warfare: Attack":"When hitting an attribute weakness with Dark, damage +30%/ damage cap +3000.","Strategic Warfare: Defend":"When close to death, very greatly restore HP; DEF +100%; give an enemy attention drawn -1 buff (once per wave).","Immortal Witch":"Battle Start: Apply Revive effect to unit (no time limit on effect). When revived, give unit a physical damage taken -35% buff.","Blaze Luminous":"If remaining MP equals at least 10, cut dmg taken based on phys atk distance (max -50%). When cutting dmg, chance to use 10 MP. (Cutting effect only activates when at least 10 MP remains.)","Knight of Euphemia":"Special damage +30%. Anti- type physical attack damage cap +5000/ non anti- type physical attack damage cap -1000.","Honorary Britannian":"Continuous Regeneration effect. Anti- type effect attack damage taken and critical damage taken -10％.","Devicer":"Sword or Machine Equipped: phys atk/ Special dmg cap +4000. Two Swords Equipped: Special dmg cap +10000. Two Machines Equipped: When phys attacking, cut enemy DEF -20% and deal dmg.","Tactics":"Boost MP/ INT/ MND. Boost effect based on how high ★ enhancement level is (max MP +10%, INT/ MND +20%).","Magic Pow":"Boost magic attack damage/ damage cap. Boost effect based on how high ★ enhancement level is (max damage +20%, damage cap +3000).","Arrogance from Godliness":"Damage +20%/ damage cap +2000 to non-God type enemies. Damage -10% to God-type enemies.","Adept Illusion":"Enemy attention drawn -1. Chance to nullify physical attack damage taken.","Scanning: Interference":"When using skill 3, use 3% of max MP to inflict a physical attack damage -20% debuff on target enemy.","Scanning: Jamming":"When using skill 1, chance to use 2% of max MP to inflict one random STR/ DEF/ INT/ MND -25% debuff on target enemy.","Glory to Mankind":"When at least one Human type ally is alive, unit STR/ DEF/ INT/ MND +10%.","Taunt":"When physically attacking an enemy close to death, physical damage +30%. When defeating an enemy, recover SCT 5 sec.","Lone Survivor":"When unit is alive and all allies incapacitated, very greatly restore unit HP. (Once per wave.) Boost dmg +20% times number of incapacitated allies.","OS Chip":"The core operating system for an android. Unequipping this Chip results in instant death. STR/ DEF/ INT/ MND +5%.","Plug-in Chip: Attack":"STR +30%. SCT recovery speed +20%. MND -15%. All attribute resistances -5.","Plug-in Chip: Defense":"DEF +30%. MND +30%. STR -15%. INT -15%.","Plug-in Chip: Intellect":"INT +30%. Critical rate +10%. DEF -15%. HP -15%.","Plug-in Chip: Special Defense":"HP +30%. All attribute resistances +10. SCT recovery speed -10%. Critical rate -5%.","Wound":"Attack skills use 5% of max HP for damage +10%. Berserker Class: +25% instead, and skill damage cap +2000.","Attack Saber":"Extra attack damage +20%. Duelist Class: When an extra damage buff is applied to unit, physical damage cap +1000. Berserker Class:  +2000 instead.","Guard Saber":"When an extra damage buff is applied to unit, apply damage taken -10% buff to unit.","Wound Magic":"When casting attack magic, use 5% of max HP for damage +20%/ damage cap +2000. Spellbinder Class: Damage effect +50%/ damage cap +5000.","Enigma":"Enemy attention drawn -1.","Limit Break":"No-attribute magic attacks have a chance of dealing critical dmg, magic attack dmg cap +2000. Magus Class: +5000 instead. Spellbinder Class: +8000 instead.","Oracle":"When using a summoning stone, give all allies a STR/ DEF/ INT/ MND +20% buff. Starlancer Class: +25% instead. Meteorite Class: +35% instead.","Defense Boost All":"When unit is alive, all allies' physical dmg taken -5%. Starlancer Class: -7% instead. Meteorite Class: -10% instead.","MGC DEF Boost All":"When unit is alive, all allies' magical dmg taken -5%. Starlancer Class: -7% instead. Meteorite Class: -10% instead.","Auto-HP Heal All":"When unit is alive, restore all allies' HP by 2 every two secs. Meteorite Class: 40 HP instead.","Snap Blade":"Battle Start: Apply the buff Snap Blade to the unit (physical attack damage +40%/ damage cap +12000). When physically attacking, chance to lose this buff.","Change Blades":"When the Snap Blade buff is lost, reapply the buff to the unit after 10 sec (6 times per wave).","Scout Regiment":"Boost physical damage to bosses based on number of allies with the skill Scout Regiment set (1 ally: 6%, 2 allies: 12%, 3 allies: 18%, 4 allies: 24%).","ODM Gear":"Battle Start: Apply 7 Gas buffs to unit. When a skill is used far enough away, use 1 Gas buff to greatly boost movement speed and damage +40%.","A Rare Bloodline":"When close to death, apply a physical damage +30%/ SCT recovery speed +50% buff to unit (once per wave).","104th Cadet Corps Valedictorian":"Battle Start: Autocast Brave, Speed, and Critical. (Effect lasts until unit is incapacitated.)","Neatnik":"When not at max HP, STR/ DEF +20%.","Erwin’s Plan":"Battle Start: Apply a physical attack damage +25% buff and inflict a physical attack damage taken +10% debuff on all allies.","Chance Encounter":"Battle Start: Chance to restore unit's SCT stocks by 1 .","You're Mine":"Duration of Loss debuffs given by unit +50%, Break recovery time +50% for enemies put into Break by unit.","Give Up...":"When physically attacking bosses, give Treacherous Intent debuff if Break gauge is at 10% or less (once per wave).","Ravage Them":"When physically attacking non-boss enemies with Treacherous Intent debuff, change the debuff to a Loss debuff. Damage to enemies with Loss debuff +50%.","Snap Out of It!":"When another ally unit gets a basic status ailment, chance to heal it.","Endure":"When taking lethal damage, survive with 1 HP until that attack ends (max once).","Wind Amp":"Earth attack damage +30%. Earth damage cap +5000.","Too Late for Regrets!":"When physically attacking bosses, give Treacherous Intent debuff if Break gauge is at 10% or less (once per wave).","My Turn Now!":"When critically attacking non-boss enemies with Treacherous Intent debuff, change the debuff to a Loss debuff. Damage to enemies with Loss debuff  +50%.","It'll Be a Massacre!":"Physical attack damage +30%/ damage cap +3000 to enemies with Treacherous Intent debuff.","Feel the Rush":"Unit's STR/ SCT recovery speed +20%. While unit is alive, other allies' STR/ SCT recovery speed -5%.","It's Game Over":"When physically attacking, criticals don't occur, but damage +40%/ damage cap +5000.","No Time for Mercy":"HP recovery from active skills -50%,\nno-attribute damage cap +3000.","Dazzle Us":"During 30+ hit physical attacks to \nnon-boss enemies with Treacherous Intent debuff, change the debuff to a Loss debuff. Damage to enemies with Loss debuff +50%.","Bless Amp":"Light attack damage +30%. Light damage cap +5000.","A Perfect Ten":"Counter damage +50%. During Counter, enemy defense -25% and deal damage.","Our Grand Finale":"When using a skill, chance to nullify physical attack damage taken.","So... Who Will Die First?":"Until unit defeats an enemy, physical attack damage +20%.","What an Unworthy Opponent":"Damage to nonboss enemies +20%/ damage cap +6000, damage from nonboss enemies -20%.","Yamato":"Battle Start: Give unit a STR +25% buff (continues until incapacitation). SDT Buff Active: When only weapon equipped is one sword, physical attack damage +30%/ damage cap +10000.","Beowulf":"When physically attacking, enemy DEF -20% and deal damage. SDT Buff Active: When only weapon equipped is one claw, skill damage +50%/ damage cap +20000.","Deicide":"Give physical attacks/ Special an anti-God type effect. Anti- type effect damage cap +2000.","Side Roll":"Boost movement speed. When taking long-range physical attacks, chance to nullify damage taken.","Kyrie's Deliverance":"Critical damage taken -15%/ anti- type attack damage taken -15%.","Device: Attack":"Boost Fire damage/ damage cap, based on SD Lv. (Max +50%/ +10000 at SD Lv 6.)","Device: Exceed":"Whenever boosting SD Lv, restore 1 SCT stock for one skill.","Device: Heavy":"When physically attacking, boost Break, based on SD Lv. (Max +150% at SD Lv 6.)","Hot-blooded Man":"Battle Start: Autocast Brave and Fort. (Effect lasts until unit is incapacitated.)","Fire Spell":"When only weapon equipped is one sword and hitting an attribute weakness with a Fire physical attack, damage cap +20000.","Carmine Chamber":"Skill damage +10%/ damage cap +2000. (When other Chamber skills are not set, skill damage +30%/ damage cap +8000 instead.)","Cobalt Chamber":"Critical rate +3%/ damage +15%. (When other Chamber skills are not set, critical rate +10%/ damage +50% instead.)","Grass Chamber":"SCT recovery speed +10%. Boost movement speed. (When other Chamber skills are not set, SCT recovery speed +35% instead.)","Weapon Tampering":"Battle start: Inflict STR -20% and crit rate -20% debuff on all enemies.","Sleight of Hand":"When physically attacking, chance to flip enemy STR/ DEF/ INT/ MND buffs to debuffs.","A Curiosity for Science":"Battle Start: Recover SCT 10 sec. When Science magic / skills are used, gradually increase damage. (Max +80%. Resets each wave.)","Scientific Discovery":"During battle, occasionally restore SCT 5 sec.","A Vital Jab":"When a spear or staff is equipped, physical damage +40%, critical rate +5%.","Last-ditch Idea":"When close to death, greatly restore HP and slightly restore MP, STR/ INT +50% (up to twice per wave).","Science Level Up IV":"INT +12%.","State Alchemist":"MP consumed by Alchemy -20%.","You're Outclassed!":"Damage +20%/ damage cap +2000 to boss monsters.","One is All. One is Me!":"While all allies are alive, gradually boost STR. (Max +30%. Resets each wave or when an ally is incapacitated.)","Winry's Maintenance":"When HP hits 0, autorevive and recover HP 100% and MP 20%. (Once per wave.)","The Portal of Truth":"Continuous Haste and Advanced Magic Circles effect.","Melee Master":"Battle Start: Recover 10 sec SCT. When physically attacked, chance to activate a powerful Counter. Counter damage +50%.","May's Alkahestry":"Break value +50%. Damage taken from bosses -10%.","All is One. All is the World!":"When unit is alive, gradually increase DEF of all allies, excluding unit. (Max +18%. Resets each wave or when unit is incapacitated.)","Blood Seal":"When taking physical damage, consume 1 MP to lower damage -25%.","Flames of Revenge":"When attacking an enemy's Fire weakness, damage +20%. If an ally is incapacitated, Fire damage +30%.","Don't Give Up on Living!":"When an ally takes lethal damage, heal that ally for HP 50% and apply a STR/ INT +25% buff. (Once per wave.)","Hawkeye's Cover":"Skills/Special have a low chance to deal a very powerful Fire extra attack/ ultra low chance to instakill enemies (excludes bosses, arena, and Guild Battle).","Platoon Commander":"Battle Start: Apply STR/ INT +25% buff to all allies.","Enhancement: Perfect Evade":"When evading a physical attack, recover 2 sec SCT for a skill and get a skill damage +50% buff for the next skill used.","Reliquary System":"When revived, apply a STR/ DEF/ INT/ MND +30% buff to unit.","Earth's Bounty":"Earth/ Thunder attack damage +20%, damage cap +3000.","Science Level Up MAX":"INT +15%.","Ultraspeed Regeneration":"Continuous regeneration effect. (Not stackable with other HP regeneration effects.)","My True Power":"All attribute attacks' power +40％. Skill/ Special damage cap +3000.","Pesky Demon Lord":"Physical attack and Special damage +20%/ damage cap +5000.","Intimidation":"Battle start: small chance of making an enemy faint. (Excludes Bosses.)","I Faked Being Controlled":"When recovering from a status ailment, get a physical damage +30% buff.","I'll Play With You Some More":"Whenever using Special, boost Special damage/ damage cap (max damage +75%/ damage cap +15000 when used 3 times or more; resets each wave).","You Look Entertaining":"When attacking an enemy with more HP than the unit, physical attack/ Special damage +20%.","That Won't Work":"Chance to nullify long-range physical attack damage taken.","Crushing Statues":"Give physical attacks an anti-Stone type effect. Anti- type effect damage +20%.","Spiritual Attack Resistance":"Continuous Metis effect. Nullify MND down debuffs from active skills (excluding some debuffs).","Sacred Texts":"Equipped accessory STR/ DEF/ MND +50%.","Veldora-Style Killing Arts":"When no armor or weapons are equipped, STR/ DEF +100%; MND +50%; when unit has the Magicule buff, skill damage +100%/ damage cap +40000 more.","I Am Fully Revived!":"Battle Start: Give unit Revive effect (no time limit on effect). When revived, give unit a STR +50% buff (lasts 20 sec).","Power of Life and Death":"Boost Special dmg, based on MND. When Special attacking, if enemy has the Fear debuff, dmg +100%/ dmg cap +30000/ chance to instakill (excludes bosses, arena, and Guild Battle).","Unwavering Loyalty":"Battle Start: When only one ally other than the unit has Creature type, STR/ DEF/ INT/ MND +20%.","Purification":"When getting a basic status ailment, chance to cure status ailment.","Mind Crush":"When skill attacking an enemy with the Fear debuff, chance for damage +60%/ damage cap +25000.","Threatening Aura":"The more distance, the less ranged physical attack damage you take (max -30%).","Explosion Resistance":"Fire and Light damage from enemies -30%.","Hyoga's Cover":"Break +50%. Physical attack damage against enemies in Break +20%.","Critical Impact":"When a physical attack crits, chance to deal extra damage. Physical attack Specials have a chance to crit.","Like a King":"Physical attack damage +35%/ damage cap +3000. Continuous Brave effect. Nullify STR reduction from active skills. STR +10%.","Gas Mask":"Battle Start: activate a barrier that nullifies basic status ailments once. (Permanent)","Not Going Easy On You":"Ice magic attacks have a chance to deal critical damage. Magic attack crit power +30%.","Emilia's Soothing":"When magically restoring ally HP, ally HP cap +1000.","Spiritual Art Principles":"INT/ MP +10%. Magic attack damage +50%/ damage cap +8000.","Morning Star Boost":"Hammer Equipped: Physical attack/ Special damage +25%, physical attack damage cap +2000, Special damage cap +4000.","Morning Star High Boost":"Hammer Equipped: Physical attack/ Special damage +50%, physical attack damage cap +4000, Special damage cap +7000.","Twin Maids":"When physically attacking, chance for extra damage.","Don't You Dare Touch Him!":"When an ally is near death, chance to activate Horn of the Demon (once per wave).","Trigger Heart":"Attack Specials have a chance to cause critical damage. Special damage +50%.","Devil Hunter":"Give physical attacks an anti-Beast/ Creature/ Spirit/ Undead type effect.","Charge Shot":"When physically attacking, chance to greatly lower enemy def, deal dmg. When using attack skill, chance to use 2% of max MP for damage +30%.","DB: Overture":"Physical damage +30%. When Active Devil Breaker: chance for skill attacks to deal extra Thunder damage and Stun.","DB: Helter Skelter":"Critical damage +30%. When Active Devil Breaker: chance for physical attacks to greatly lower defense and deal damage, critical rate +10%.","DB: Tomboy":"Physical/ Special damage cap +4000. When Active Devil Breaker: Skill damage +40%, Break +50%.","DB: Buster Arm":"Attack Specials have a chance to crit. Special damage +80%. When Active Devil Breaker: HP cap +5000, STR/ DEF +50%.","Air Hike":"Damage +30% and critical rate +10% against airborne enemies.","Quickplay":"Movement speed up. Battle Start: recover 5 seconds of all skills' SCT.","Shadow's Protection":"Chance to reduce physical damage taken to 0.","A Drink of Cola":"Occasionally recover HP and MP.","False Report":"When ally is incapacitated, inflict STR -35% and MND -35% debuff to boss monster. *Only while unit is alive.","Fake Blood Pack Guard":"Chance to reduce received damage to 0.","Outstanding Dominion":"Allows equipping of all weapon types. Equipped weapon STR +100%. When physically attacking, chance to instakill (excludes bosses, arena, and Guild Battle).","Undying Prayer":"Sizably cut faint time. Cut HP -30% but when taking lethal damage, use MP 4% to survive with 1 HP. (Take damage as normal if MP is insufficient).","Theophotic Effulgence":"When equipped with only one weapon, Skill 3 damage cap +30000. Battle Start: Restore 1 SCT stock to Skill 3 (bottom left). The first time Skill 3 is used each wave, damage +100%/ damage cap +50000.","Eschatology's Flower":"Battle Start: Change 50% of INT to STR. When skill attacking, boost damage cap based on unit STR (+1000 for every 1000 STR).","Magicyclic Rhythm":"Continuous Recast and Haste effects. INT +50%. Each time another ally is incapacitated, skill and magic damage +5%/ damage cap +2000 (max damage +30%/ damage cap +12000, resets each wave).","Ouroboros":"Special damage +50%. When using a skill with the trait Enchanting Transmutation, damage +50%/ damage cap +20000. When defeating an enemy with a skill, restore MP 10%.","Volt Lancer":"Spear Equipped: Thunder damage +20%/ damage cap +8000/ when physically attacking, chance for enemy DEF -35% and deal damage. Thunder Spear Equipped: Spear STR +200%.","Power Rush":"During 50+ hit combos, unit STR +20% and deal damage.","Instabolt":"Boost movement speed. Continuous Haste effect. When hitting an attribute weakness with Thunder, damage cap +10000.","Vertiginate Blade":"When critical attacking, boost chance to make enemies faint. When physically attacking enemies in faint or Break, chance for a fatal strike. Fatal strike damage +100%.","Bolt Pierce Ultrastrike":"Chance for Special to deal criticals. When skill attacking, if damage is cut by enemy Thunder resistance, Thunder resistance -20 and deal damage.","Ruthless Blade":"When equipped with only one weapon, physical attack damage +100%/ damage cap +40000. Boost damage based on how low HP is (max damage +100% when HP is 50% or less).","Triphalanx":"Armor Equipped: Anti- type attack damage taken -20%/ critical damage taken -20%/ attribute weakness damage taken -20%.","Abnegator Stance":"Continuous Grand Fort effect. When the skill Ruthful Shield is not set, physical attack damage +200%/ damage cap +50000.","Superior Guard":"Chance to Guard from magic and Autoguard. Guard break is less likely to occur. When entering Guard, Special Gauge +5%.","Draining Touch":"When the trait Forest Fairy Domain's Counter activates, cut SCT 7 sec for all of target's skills, and restore 1 stock for one unit skill.","Earthsource":"Continuous Grand Brave/ High Protection effect. When only weapon equipped is one axe, skill and Counter damage +40%/ damage cap +40000.","Whole Universe":"Make Counter attribute Earth. Counter damage +75%/ damage cap +20000. When Counter is active, damage taken -50%.","Rageful Reverb":"Damage taken from enemies with status ailments -20%; when attack is Fire or Dark, damage taken -20% more. Chance to give Silence, Curse, and/or Stun to the enemy that defeats the unit.","Azure Wall Cacophony":"Battle Start/ When Revived: Give unit a buff that nullifies 50% of unit INT damage taken. Nullify anti-God type effects from enemies. Enemy attention drawn -1.","Same-Type Dual Wield Att. Pierce":"When equipped with two weapons of the same type and enemy attribute resistance cuts skill/ Special damage, cut attribute resistance -50% and deal damage.","Spark of Science":"During battle, occasionally restore SCT 5 sec.","Senku's Kitchen (Ramen)":"Battle Start: Chance to give all allies a physical attack damage +20% effect.","Senku's Kitchen (Cola)":"Battle Start: Chance to give all allies a magic attack damage +20% effect.","Taiju's Protection":"During battle, a certain amount of damage is always cut. (The more MAX HP, the more is cut.)","Yuzuriha's Healing":"Battle start: Recover HP and occasionally MP.","Ginro's Support":"When physically attacking, chance to greatly reduce enemy defense and do damage. Physical / Special damage +25%.","Suika's Encouragement":"When physically attacking, chance to restore all SCT 2 sec.","Kinro's Pursuit":"When physically attacking, chance to deal extra damage. Physical attack/ Special damage cap +3000.","Energetic Girl":"When physically attacking at 50% HP or more, Break +50%. Physical attack damage to enemies in Break +20%.","Light Movements":"Continuous Speed and Haste effect.","Retribution":"When equipped with only one weapon, boost Dark damage cap against enemies weak to Dark. (Max +50000 at -50 resistance; +1000 for each 1-resistance cut below 0.)","Demoniphany":"When equipped with only one weapon, critical damage cap +20000. Recover a Skill SCT stock by 1 at the start of the battle.","Optical Bit":"When physically attacking, boost damage cap and critical rate based on distance (max damage cap +10000/ critical rate +5%).","Thunder-cloaked Bladesteel":"Chance for Special to deal criticals. Each Sword or Machine Equipped: Anti-type damage cap +3000.","Full Burst":"Change Special from an all-enemy attack to a one-enemy attack. Special damage +40%/ damage cap +150000.","Magicule Amplification":"Battle Start: Add 10% of MND to STR. Each wave, gradually boost STR over time (max +30%).","Demonian Battlefront":"Nullify cut STR/ INT debuffs from active skills (excluding some debuffs). Chance to nullify critical attacks to unit.","Twin Wield Boost IV":"When equipped with two weapons of the same type, physical attack damage +20%/ damage cap +5000.","Evil Chant":"Dark damage +30%/ damage cap +30000. Boost Dark attack magic MP cost 20%, but attack magic casting speed +30%.","Demon Lord's Majesty":"Give physical/ magic attacks and Special an anti-Human type effect. Continuous Grand Brave, Grand Aura, and Grand Fort effects.","Abyss Zone":"Chance for Dark magic attacks and Special to deal criticals. Critical damage +40%/ damage cap +20000.","Instant Strike II":"When equipped with a single weapon, phys attack crits have a chance for damage +150%/ damage cap +100000.","Harvest Time!":"When physically attacking, chance to instakill (excludes bosses, arena, and Guild Battle). Battle Start: When there is a Dragon-type enemy, recover 2 SCT stock for one skill.","Rebel Banner Pose":"When taking lethal damage, survive and very greatly recover HP. When surviving lethal damage, give unit a damage taken -80% buff for 8 sec (once per wave).","Godsrending Funerattack":"When physically attacking enemies with the Order to Charge debuff, damage cap +10000/ DEF -30% and deal damage.","Divine Shadowcladding":"Greatly boost physical attack damage based on unit DEF. Fire damage taken +30%, but Earth/ Light damage taken -40%.","Aetherdromic Godsblade":"Give anti-Stone/ Machine/ Dragon type effect to physical attacks. When physically attacking Stone/ Machine/ Dragon types, damage cap +40000. When equipped with only one weapon, damage cap +80000 instead.","Order to Charge: Demonian":"When this skill is set, the autogiven Order to Charge debuff's target changes from the highest-STR enemy to the highest-INT enemy.","Diamond Blade II":"Physical attack damage +30% and damage cap +5000 to Stone/ Machine/ Dragon types.","Rhythm of Fate":"Special damage +80%/ damage cap +40000. Battle Start: When Soldier, Sorcerer, Beast, and Spirit-type units are all in the party, Special damage +100%/ damage cap +60000 more.","Mafutsu no Kagami":"Enemy attention drawn -1. Damage taken -30%. Special damage to God-types +150%/ damage cap +160000.","Amaterasu's Authority":"Nullify anti-Sorcerer type effects. Continuous Recast effect. Duration of buffs and debuffs from unit's active skills +10%.","Kagura Formation":"Continuous MND +35% buff and Advanced Magic Circles effect. At least 10 MP cost healing/ support magic uses MP -10%.","Successive Soul":"When equipped with only one weapon, Light skill/ Special damage cap +60000. When unit is equipped with only one weapon, close to death, and uses a skill, skill damage +30%/ damage cap +20000.","Saintly Blaze Formation":"When another ally has Fire or Light skills, unit HP/ STR/ DEF +10%.","Imperium Wave":"Give physical attacks and Special an anti-Plant/ -Creature/ -Spirit effect. When equipped with only one weapon, physical attack and Special damage cap to Plant/ Creature/ Spirit types +80000.","Overdrive II":"Chance for Special to deal critical damage. Special critical damage cap +30000.","Fair and Square II":"Physical attack damage +20%/ damage cap +5000 to enemies without status ailments.","Unclad Brain":"When no armor is equipped, INT +20%.","Lavish Banquet":"When using Special, give a buff to boost all allies' HP cap 10000 and restore HP.","Haregi":"Continuous Grand Brave and Grand Fort effects. Nullify DEF piercing effects from enemy attacks. Clothes Equipped: Fire/ Light damage taken -20%.","Kumade Rake of Fortune":"When taking a physical attack, chance for unit DEF +200% and take damage. When equipped with only one weapon, physical attack criticals have a chance for damage +100%/ damage cap +30000.","New Year Prayer":"When using a skill, can't be interrupted by most attacks. Damage taken from enemies that have a targeting debuff -60%.","Laugh Attack Kozuchi":"When equipped with only one weapon, Special damage +150%/ damage cap +30000. When physical attacking, chance to break enemy Guard.","Sage of Thunder":"Continuous Recast and Grand Aura effect. Chance for Thunder attack magic and Special to deal criticals.","Lightning Pierce":"Thunder attack damage +100%/ damage cap +130000 to enemies in faint or break.","Defibrillating Protection":"Battle Start: Give unit an autorevive effect (no time limit). Physical attack/ Counter damage taken -30%.","That's Impossible!":"When the magic Mia's Christmas Cooking gives Poison, give unit Rage and a buff for next skill used damage +150%/ damage cap +100,000.","Twinkling Tannenbaum":"Give the trait Evergreen Growth's Christmas tree attack damage +50%/ damage cap +20,000 and deal damage +250% more to guarding enemies.","Yuletide Miracle":"When HP hits 0, autorevive and fully restore HP. When Revived: Revive all incapacitated allies with 100% HP (once per wave).","Saintly Spear":"Earth damage +20%/ damage cap +10000. When equipped with only one weapon, damage cap +40000 instead. Spear Equipped: Enemy DEF -20% and deal damage.","Christmas Embrace":"HP +3000. Continuous High Magic Barrier/ Metis effect. When taking magic attacks, chance to recover 50% of damage as HP.","Soul Steal":"Battle Start and After a Set Time: Cut all living allies' HP, and restore unit HP.","Biofreeze":"Battle Start: Give all enemies an Ice resistance -20 debuff. When equipped with only one weapon and hitting an attribute weakness with Ice, damage cap +20000.","Solidification":"Continuous Ice Wall II effect to unit only. Continuous High Protection effect.","Entertain Me!":"HP +5000. When revived, give unit one Frost buff. When defeating an enemy, give unit one Frost buff. (Max Frost buff stock is five.)","Ice Fang":"When equipped with only one weapon, chance for critical damage and/ or Ice physical attack damage +100%.","Water Spirit Ward: Melza":"Won't faint from enemy attacks. When close to death, DEF/ MND +30%.","Water Spirit Ward: Sevia":"Continuous Critical effect. Critical damage +50%. Special damage +50%.","Water Spirit Ward: Phal":"Continuous Haste effect. Boost damage and damage cap based on skill attack distance (max +30%/ +10000).","Water Spirit Ward: Maddine":"Continuous High Magic Barrier effect. Battle Start: Restore all allies' SCT 10 sec.","Water Spirit Ward: Lilah":"Chance for Special to deal critical damage. All attribute damage +30%.","Water Spirit Ward: Tinkili":"Continuous Grand Aura effect. Battle End: Restore MP 15%.","Prince's Blessing":"When HP hits 0, autorevive and restore HP 100%; restore 1 SCT stock for one skill. (Both effects up to once per wave.) HP recovery from unit's active skills +20%.","Thief's Protection":"Critical rate +5%. Critical damage +25%. When defeating an enemy, chance to get an item (one item per enemy).","Seaside Wind":"When physically attacking, add 20% of living allies' total STR (excluding unit) to unit's STR and deal damage. When Special activates, boost damage cap by living allies' total STR x2.","Jadestorm Dance":"When unit is airborne, physical attack damage +30%/ damage cap +10000.","Conjury Barrier":"Damage taken from enemies with Magic Theory debuff -40%. Continuous Metis/ High Protection effect.","Surplus Energy Magidiffusion":"Battle Start: Autocast Fire, Ice, Earth, and Thunder Wall II. When using a skill, chance to give Fire, Ice, Earth, and/ or Thunder Wall II.","Countergiant Technotheory Type III":"Fire/ Ice/ Earth/ Thunder physical attack damage +20% and damage cap +5000. Boss Wave: Damage cap +10000 more. Special damage +70%/ damage cap +60000.","Force of Nature":"Continuous Speed/ High Protection effect. When skill attacking, boost damage cap based on unit STR (+2000 for every 1000 STR). Chance for Special to deal critical damage.","Thoughts of Sera":"Boss Wave: When HP hits 0, autorevive and restore HP 50% (twice per wave). When Revived: Give unit a STR +50%/ skill damage cap +5000 buff.","Amaterasu's Flare":"When enemy Fire resist is at least 50, Fire dmg +100%. When enemy Light resist is at least 50, Light dmg +100%. Dmg cap to enemies with a Fire or Light attrib weakness +15000 (when both are attrib weaknesses, dmg cap +30000).","Cessation Strike":"Special final hit damage +50%/ damage cap +2000000. When all other allies are incapacitated, critical rate +100%/ damage +100%/ damage cap +6000000 more.","Flames of Justice II":"Fire and Light damage +30%/ damage cap +20000.","Glacial Majesty":"Continuous Grand Brave and Speed effects. Nullify Freeze. Battle Start: Get a buff to nullify damage equal to 50% of unit’s max HP.","Unsurpassable":"When all other allies are incapacitated or unit is the only unit in battle, skill and Special damage +50%/ damage taken -30%.","Kneel before Me":"Battle Start: Restore 1 SCT stock for skill 2 (upper right skill). Skill 2 damage +30%/ damage cap +15000.","Soul Servant":"When HP hits 0, autorevive and restore HP 100%/ MP 30% (once per wave).","Kairos' Blessing":"Continuous Haste/ High Protection effect.","Royal Fineries":"Allows equipping of all weapon types. Equipped weapon STR +50%. Physical attack damage +20%.","Supreme Ruler":"Damage taken from an attack with an anti-Knight type effect -40%. Nullify DEF cut debuffs from active skills (excluding some debuffs).","Divine Stratum":"All attribute damage +100%/ damage cap +15000. Attack magic uses 100% more MP. The Ether Farm trait consumes 100% more MP to activate skills.","Godhead Ring":"Boost physical attack damage, based on INT. Boost magic attack damage, based on STR. Special damage cap +10000.","Standard of Light":"Magic/ Counter damage taken -50%. Won't faint from enemy attacks.","Way of the Samurai":"Sword and Clothes Equipped: Sword STR +100%/ Clothes DEF and MND +50%/ skill damage cap +15000.","Sidestep":"Continuous Fort/ Metis effect. Chance to evade Counters.","Chained Skill 2":"When using skill 1 or 3 followed by skill 2, damage +20%/ damage cap +5000. When equipped with only one weapon, damage cap +10000 instead. (Resets when using skill 2.)","Chained Skill 3":"When using skill 1 or 2 followed by skill 3, damage +20%/ damage cap +5000. When equipped with only one weapon, damage cap +10000 instead. (Resets when using skill 3.)","Auto High Magic Barrier":"Continuous High Magic Barrier effect.","Draconic Pride":"Continuous Grand Brave/ Critical effect. Boss Wave: STR +50% more.","Apex Origin":"Give physical attacks/ Special an anti-brute type effect. When defeating a brute-type enemy, Special gauge +10%. Special damage +30%/ damage cap +50000.","Dragon Arm":"HP +25%. Skill 3 damage cap +8000. Draconic Factor Buff Active: Damage cap +24000 instead.","Deadly Brawler":"Attack evasion effects won't activate, but when physically attacking, enemy DEF -20% and deal damage; chance to break enemy Guard.","Thunder Chance III":"Thunder attack damage +30%/ damage cap +5000 to enemies in faint or Break.","Dance of Divine Grace":"Healing magic casting speed +30%. Healing/ support magic costs MP -10%.","Devil's Barrier":"Battle Start/ When Revived: Get a buff to nullify damage equal to x3 unit’s max MP.","Thester Raiments":"Won't flinch from Light and Dark magic attacks. Chance to recover 20% of damage taken from those attacks.","Infinity Megadrive":"Light/ Dark physical and Special damage +30%/ damage cap +2000.","Mortal Flash":"When skill or Special attacking enemies with Exsanguinate debuff, critical rate +5%/ enemy DEF -15% and deal damage.","Blood-soaked Makeover":"Skill attacks on enemies with Exsanguinate have a chance to absorb 7% of damage as HP.","Pale Flame":"Damage +30%/ damage cap +5000 to divinity types; damage taken from divinity (God, Dragon, Spirit, and Undead) types -20%.","Blade of Justice":"When equipped with only one weapon, equipped weapon STR +50%. When a Fire weapon or a sword, boost weapon's STR +50% more (+100% if a Fire sword).","Unyielding Heart":"When all other allies are incapacitated, damage +50%/ damage taken -50%.","Herculean Surge":"When skill/ Special attacking, boost damage cap based on unit's max HP (damage cap +700 per 2000 HP). Physical damage to guarding enemies +100%.","Augur's Wings":"HP recovery from unit's active skills +30%. When restoring allies' HP with active skills, also restore unit's HP.","Golden Lion's Roar":"Enemies are more likely to faint. Break +50%. Boss Wave Start: Give unit a Break +250% buff for 15 sec.","Gilded Body":"HP +30%. Ice/ Thunder damage taken -35%. Continuous Critical and Haste effects.","Wonder Chocolatl":"MND +15%. When the skill Miracle Brownie is not set, SCT recovery speed +10%/ skill damage -20%.","Activate Assault Program: Beta Ver.":"Battle Start: Autocast Grand Brave, Grand Fort, Speed, and Critical (continues until incapacitation).","Explosive Blast":"Sizably shorten Faint time. When recovering from Faint, restore HP 50% and give a STR +65% buff. (HP recovery cap +20000.)","Fulminator":"When close to death, very greatly restore HP and give unit Fulminator buff. (Once per wave. Lose buff after 12 sec or when given status ailment.) Fulminator Buff Active: Max HP -95%, enemy attention drawn +2, phys/ magic/ Counter attack dmg taken -99%.","Guildmaster":"[When Defending in Guild Battle Only] Battle Start: Boost all allies' HP 5000 and restore HP. (Permanent until incapacitated.)","Power Smash":"Boost Special damage/ damage cap based on number of attacks taken. For Thunder attacks, count 1 hit as 3 hits. (Max damage +200%/ damage cap +200% at 300 hits. Resets when using Special/ each wave).","Archentification":"Anti- type damage taken from non-God type enemies -35%. Anti- type damage to non-God type enemies +30%/ damage cap +3000.","Sancrosinister Flood":"Make skill and Special attributes Dark.","Luciferian Star":"Chance for Special to deal critical damage. Damage to enemies weak to Light +20%/ damage cap +4000. Damage to enemies weak to Dark +20%/ damage cap +4000.","Bloody Slasher":"When taking physical attacks from an enemy, low chance to give that enemy Exsanguinate debuff. Damage taken from enemies with Exsanguinate debuff -30%.","Holy Restoration":"Chance for recovery magic to deal criticals. When restoring ally's HP with magic, boost target's HP cap 2000 and restore HP.","Frostfray Stance":"When an Ice weapon is equipped and hitting an attribute weakness, damage +30%/ damage cap +5000.","Fist of Festivity":"When skill/ Special attacking, use 5% of max MP to boost damage and damage cap. (Boost effect based on amount of MP used; max damage +50%/ damage cap +10000\nat 30+ MP).","Christmas Blessing":"Continuous Ice Wall II effect to unit. HP recovery +20%/ HP recovery cap +2000 from unit's active skills.","Heroine's Strike":"When equipped with only one weapon, chance to boost skill damage to boss monsters +120%/ damage cap +100000. When dealing a critical, damage cap +150000 more.","Might and Main":"When skill attacking, boost damage cap, based on unit's STR (+2000 for every 1000 STR). Chance for Special to deal critical damage.","Flame Burst":"Continuous High Magic Barrier effect. Earth/ Dark magic damage taken -30%.","Sweet and Bitter":"Two Weapons Equipped: Skill and Special damage +30%/ damage cap +10000. When physically attacking, enemy DEF -20% and deal damage.","Roasted Blade":"When physically attacking, chance to break enemy Guard; when hitting an attribute weakness, damage +30%. Counter damage taken -20%.","Miracle Brownie":"STR +15%. When the skill Wonder Chocolatl is not set, SCT recovery speed -10%/ skill damage cap +8000.","Ice Chance II":"Ice attack damage +20%/ damage cap +3000 to enemies in faint or Break.","Ice Chance III":"Ice attack damage +30%/ damage cap +5000 to enemies in faint or Break.","Decay Manipulator":"When defeating an enemy with the Decay debuff, restore SCT 10 sec. Physical attack damage taken from enemies with the Decay debuff -20%.","Soul Sever":"Critical damage to enemies with debuffs +30%/ damage cap +3000.","Twin Blades, One Strike":"Two Weapons Equipped: Special damage +50%. Critical rate +5% for the second hit of Dual Wield-type skills.","Morningtide":"At max MP, STR +30%.","Azure Sky Alchemy":"Azure Sky Charisma Active: When unit casts ice magic, activate the damage/ damage cap boost effects of Azure Sky Charisma and the trait Ice Emperor's effects 1 and 2. (Excluding Science, Mana, and other special type magic.)","Cryodom Barrier":"When unit or allies are casting Ice nonstackable magic, physical attack damage taken -15%.","Ice Irruption":"Boost nonstackable magic damage cap to enemies weak to Ice (damage cap +300 for each resistance point below 0; max +30000 at resistance -100 or lower.)","Ether Resonance":"When another ally casts nonstackable magic, use unit's MP equal to the amount that ally used, and boost the magic damage 20%/ damage cap 30000. (Effect only activates when enough MP remains).","Sigil of Protection":"Continuous Wall magic for the attributes of weapons equipped (unit only, excluding no-attribute).","Unclad Toughness":"When no armor is equipped, DEF +20%.","Invictus":"Battle Start: Give unit a DEF/ MND +50% buff for 15 sec.","Final Bind":"When unit HP hits 0 from the attack of an enemy far enough away, deal Fire dmg to that enemy 5 times. (Boost dmg amount based on unit's max HP.)","Goddess' Blessing":"Non-attribute weakness damage taken -20% (excluding no-attribute). When hitting an attribute weakness with a Fire physical attack, damage +50%/ damage cap +15000.","Heroic Spirit Ward: Lukiel":"Continuous Advanced Magic Circles effect (gradually restore MP). When getting a basic status ailment, chance to use 4% MP to cure status ailment.","Heroic Spirit Ward: Lilah":"Continuous Critical effect. Battle End: Restore MP 10%.","Heroic Spirit Ward: Phal":"Continuous Speed effect. Boost damage and damage cap based on skill attack distance (max +50%/ +3000).","Heroic Spirit Ward: Dyne":"Battle Start: Autocast Grand Aura. (Effect lasts until unit is incapacitated.) When revived, use 10 MP to autocast Grand Aura.","Heroic Spirit Ward: Goroth":"Special damage +100%. Chance for Specials to deal critical damage. When physically attacking, chance to break enemy Guard.","Esoteric Up IV":"INT/ MND/ MP +12%.","Summon Emperor's Vision":"When only one weapon is equipped and using an attack skill, use 3% of max MP to deal damage +50%/ damage cap +13000.","Twin Wield Boost III":"When equipped with two weapons of the same type, physical attack damage +15%/ damage cap +3000.","Weak Shot":"When only weapon equipped is one bow and hitting an attribute weakness with Earth, damage cap +2000; boss monster damage cap +6000 more.","Wing Reaper":"Chance to boost damage 120%/ damage cap 100000 more for boosted skill hits from the trait Let's Go, Lumiere!","Ultra Electromagnetic Field":"Nullify STR down debuffs from active skills (excluding some debuffs). When far enough from enemy, phys and magic atk dmg taken -20%; won't faint from enemy attacks (excluding some attacks).","Ultimate Casting: Enhancement":"Boost the damage cap boost effect from the skill Ultimate Casting by 20000.","Heavenly Veil":"Continuous Recast/ Regenerate effects.","Peak Sadism":"When defeating an enemy, give next skill used damage +75%/ damage cap +30000.","Divine Occluding Darkness":"Continuously cut HP, but skill damage +30%/ damage cap +20000.","You're in My Sights!":"Skill and Special damage +30%/ damage cap +10000. When critically skill attacking, chance for damage +30% and damage cap +10000/ enemies more likely to faint.","Diving":"Enemy attention drawn -1. When physically attacking, chance to cut DEF -20% and deal damage.","Midsummer Blessing":"Cost of 10+ MP healing/ support magic -15%.","You Won't Escape!":"Special damage +50%/ damage cap +15000. Change target of the Water World trait's Foam Deluge debuff to only one enemy, but give the debuff 100% chance to activate.","Heated-up Break Time":"When enemy Break gauge is less than 30%, Break +100%.","Guided Operation":"For every living ally other than unit, Break +25% (max +75%).","Blindfold Autofocus":"When equipped with only one weapon, physical attack damage cap +15000. When unit has Blind, STR +50%.","Stamp Splash":"Hammer Equipped: Ice attack damage cap +7000; when hitting an attribute weakness with Ice, damage cap +5000 more.","Hydraulic Propeldriver":"Continuous Speed effect. Battle Start: Give an SCT recovery speed +35% buff.","Affection":"HP recovery from active skills +30%/ HP recovery cap +4000 for ally with the lowest remaining health (including unit).","Mercy and Compassion":"When only one weapon is equipped, physical attack damage cap +10000/ HP recovery cap from active skills +3000.","Three Emperors":"Damage from attribute weakness/ anti- type attacks -30%. Nullify instakill effects from enemies. (Excludes some instakill effects.)","Knight Zone II":"Enemy attention drawn +2. Frontal phys attack damage +15%/ damage cap +2000; frontal phys damage taken -15%.","Fisticuffs":"When no armor or weapons are equipped, physical attack damage +100%/ damage cap +90000.","Nioh":"When no armor or weapons are equipped, STR/ DEF/ INT/ MND +50% and HP +5000.","Violent Force":"Battle Start: Autocast High Vitality and Grand Brave. (Effect lasts until unit is incapacitated.)","Heroic Spirit Ward: Maddine":"When near death, use 5% of MP to give unit a nullify physical damage taken effect. (Total damage taken cap 4000.)","Heroic Spirit Ward: Leena":"When using healing magic on one ally, if that magic does not restore the target's HP to max, use 10 MP to restore more HP.","Heroic Spirit Ward: Yashamaru":"Continuous Haste effect. Enemy attention drawn -1.","Limit Breaker":"Break +50%. Whenever unit puts an enemy into break, boost physical attack damage cap (max +9000 at 3 times).","Mystic Surprise Attack":"When phys rear attacking, boost chance for enemies to faint/ Break +100%/ dmg cap +30000/ instakill. (Separate chances to activate. Instakill excludes bosses, arena, and Guild Battle.)","Solitary Knight":"When unit does not have another unit's Charisma buff, physical damage cap +5000, STR/ DEF/ INT/ MND +25%, and boost movement speed.","Stealth":"Enemy attention drawn -2. Physical attack damage +20%. When taking an attack with an anti-Soldier type effect, damage -30%.","Crimson Edge Combo":"Two Weapons Equipped: Boost physical attack and Special damage/ damage cap based on combo hit count (max damage +30%/ damage cap +3500 at 100+ hits).","Prefect of God":"Anti- type damage cap +3000 to non-God type enemies. When taking attacks with an anti-God type effect, damage -40%.","Nimbus Blade":"When only weapon equipped is one sword, Light damage +30%/ damage cap +5000.","Piercing Light":"Physical damage to guarding enemies +75%. Special damage +30%.","Galdurblock":"Continuous Magic Barrier/ Metis effect.","[Soul] Vaughn":"Fire Damage +30%/ damage cap +6000. (When only one [Soul] is set, triple effect.)","[Soul] Seilios":"Ice Damage +30%/ damage cap +6000. (When only one [Soul] is set, triple effect.)","[Soul Enchant] Skill":"[Soul] Vaughn Set: Break +50%/ damage cap to enemies in Break +5000. [Soul] Seilios Set: Critical damage +20%/ damage cap +2000. (When only one [Soul] is set, double effect.)","[Soul Enchant] Shield":"[Soul] Vaughn Set: Earth damage taken -20%. [Soul] Seilios Set: Fire damage taken -20%. (When only one [Soul] is set, double effect.)","[Soul Blade]":"When no-attribute regular attack hits enemy, [Soul] Vaughn Set: Make attribute Fire. [Soul] Seilios Set: Make attribute Ice. (Won't change when both are set.) No-attribute regular attack dmg +50%.","Wicked Toxification":"When unit is Poisoned, physical attack damage +15%/ damage cap +1000. When unit is Deadly Poisoned, physical attack damage +25%/ damage cap +3000.","Debilitating Poison":"When giving Poison/ Deadly Poison/ Illness, chance to give Debilitating Poison debuff. (Dmg dealt -20%. Regularly take Dark magic dmg with gradually boosted power. Remove debuff if Poison/ Deadly Poison/ Illness is healed.)","One-Blade Breaker II":"When only one weapon is equipped, physical attack Break +150%.","Extra Attack Boost II":"Extra attack damage +20%.","Pandora's Box: Fury":"Cut time to regive trait 2's Present buff. Present Box Buff: All attribute damage caps +4000. Pandora's Box Debuff: All attribute damage taken damage caps +4000.","Pandora's Box: War":"Cut time to regive trait 2's Present buff. Present Box Buff: Damage taken -20%. Pandora's Box Debuff: Damage dealt -20%.","Bloodstained Suit":"Damage taken from enemies with Exsanguinate debuff -30%.","You'll Be! My! Toy!♪":"Axe Equipped: Physical attack damage +30%/ damage cap +6000. When defeating an enemy, if unit does not have Present buff, give Present buff.","Infinity Drive":"Light/ Dark physical attack/ Special damage +10%.","Tantivy":"Battle Start: Autocast Fist of Magic.","Neigong":"Continuous MP regeneration effect. (Gradually restore MP).","Self-healing":"Continuous HP regeneration effect. (Gradually restore HP). Heal one random basic status ailment every 20 sec.","Essence of the Graphel Arts":"When skill attacking, chance to instakill (excludes bosses, arena, and Guild Battle). When the skill Graphel Claw Technique is set and only weapon equipped is one claw, STR +20%/ phys attack dmg cap +6000.","Fairy Speak":"When using summon beasts, give unit a damage +30%/ damage cap +3000 buff for the same attribute as the summon beast (continues until incapacitation).","Apocalypse Meteor":"Give the magic Apocalypse a hit count of 7 to 13 hits (random, change each hit's damage cap boost to +90,000).","Sorcery Awaken":"When close to death, very greatly restore HP, INT/ DEF/ MND +50%, boost movement speed (once per wave).","Magic Snipe":"Attack magic anti- type effect damage +20%.","Parry":"Sword Equipped: Chance for critical damage taken -40%.","Unbreakable Spirit":"While unit is alive and all other allies are incapacitated, when taking lethal damage, survive with 1 HP and get a 7-second nullify damage taken buff (durability is max HP x3, once per wave).","Holy Enchant":"Change skill/ Special attributes to Light.","Flames of Justice":"Fire and Light damage +30%/ damage cap +10000.","Phagocytosis":"Chance for skill attacks to give Creature type.","Cellular Fusion":"Each time defeating a Creature-type enemy, STR +200 (max +1000, resets each wave).","Accelerated Fits":"Continuously cut HP. Add HP cut by this effect to the trait Disintegration Fits' total amount of HP cut. (Gradually boost the amount of HP cut over time.)","Destructive Claw":"When only weapon equipped is one claw, phys atk/ Special dmg cap +10000; when phys attacking, enemy DEF -15% and deal dmg.","Wrath Incurred":"When taking an attack, low chance to give unit a STR +30% buff.","Sovereign Vestiture":"Weapon and Armor Equipped: Skill damage cap +5000, Special damage cap +10000, SCT recovery speed +10%.","Sandstorm Gale":"Sand Weapon Buff Active: Enemy attention drawn -1. Sand Wall Buff Active: Enemy attention drawn +1.","Quicksand Explosion":"Sand Weapon Buff Active: When physically attacking, damage to guarding enemies +100%/ enemy DEF -20% and deal damage.","Quicksand Surge":"Sand Wall Buff Active: Chance to resist flinch from physical attacks, and when unit is airborne, physical/ Special damage taken -40%.","Sand Puppet":"When HP hits 0, autorevive and restore half HP (once per wave). When revived, give unit Protection effect.","Stinger":"Critical damage cap +3000 against enemies with Poison/ Deadly Poison. Chance for skill attacks to enemies with Poison/ Deadly Poison to instakill (excludes bosses, arena, and Guild Battle).","Wrath":"When an ally is incapacitated, give unit Rage.","Twin Graphel Claw Technique":"Each Claw Equipped: STR +20%/ physical attack damage cap +2000/ enemy DEF -5% and deal damage.","Glassy":"When giving Wave or Big Wave buff, heal a random basic status ailment on unit.","Beach Break":"During skill attacks, boost Break 50% to 150% (random). (During Big Wave buff, +100% to +300% instead.)","Aerial":"When unit is airborne, physical/ magic damage taken -15%.","Great Vacation":"Battle Start: Autocast Brave, Aura, Protection, Magic Barrier (continues until incapacitation).","Wings of Ruin":"Ice/ Thunder damage taken -20%. When taking Thunder attacks, chance for next skill's damage +20%/ damage cap +2000.","God Divide":"STR +10%/ physical attack damage cap +1500 per living God-type ally other than unit.","I'm the Toughest Around":"Battle Start: If unit's STR is highest in party, physical attack damage cap +3000.","Blitz Stance":"Enemy attention drawn +2. STR +50%/ DEF -25%.","STR Down Evasion":"Chance to nullify STR down debuffs inflicted by active skills.","Extra Attack Boost":"Extra attack damage +10%.","Terror Jail":"Damage taken from enemies with status ailments -10%.","Wing Barrier Reboot":"When unit is revived, fully restore the trait Ether Wing's cut physical damage taken effect.","Rare Metal Body":"Enemy attention drawn +2. Become less likely to faint. Boost movement speed.","Powerful Motor":"SCT recovery speed -10%. Skill damage +30%/ damage cap +5000. Break +125%.","Mineral Extraction":"Item drop rate in quests x1.35 (not stackable).","Heal Counter":"When Counter activates, slightly restore HP.","Guard Breaker":"When only one weapon is equipped, chance to nullify guard.","White Vestments":"Cloth Equipped: MND +50%, cut faint time.","Serenity":"Boost physical attack damage, based on MND. When physically attacking, enemy DEF -15% and deal damage.","Superior Spirit Summon":"When magically attacking, spend 1 random skill stock to boost damage and damage cap (based on the length of the stock's SCT; max damage +36%/ damage cap +5400).","Zerodom":"When magically attacking, boost damage proportional to closeness of the enemy (max +50%).","Magic Weak Point Boost":"When hitting an attribute weakness with a magic attack, damage +30%.","Back to the Wall":"Frontal attack damage +30%. Rear attack damage -10%.","Bolt God's Blade":"Sword Equipped: Thunder damage +30%/ damage cap +3000.","Plasma Pierce":"Physical damage +100% to guarding enemies.","Roll of Thunder":"When the trait Guided Bolt's thunderbolt activates, use 2% of max MP to boost thunderbolt damage.","Overboost":"When using Special, use all skill stocks to boost damage and damage cap (when at least 9 stocks are used, max damage +135%/ damage cap +13500).","Booster":"Boost movement speed.","Blade Reconstruction":"Duration of STR debuffs on unit -50%. (Excludes some debuffs.) When recovering from STR debuff, give STR +35% buff to unit.","Archbeing's Blessing":"When taking lethal damage, use 50 MP to survive and greatly recover HP (2 times per wave).","Royal Feast":"Battle End: Fully restore all skills' SCT and greatly recover HP.","Extra Attack Shield":"Damage taken from extra attacks and the second hit of Dual Wield-type skills -30%.","Heroic Lord's Majesty":"Light attack damage +30%. Light damage cap +3000.","God Buster":"Give physical attacks/ Special/ Counter an anti-God type effect.","Machine Buster":"Give physical attacks/ Special/ Counter an anti-Machine type effect.","Soldier Buster":"Give physical attacks/ Special/ Counter an anti-Soldier type effect.","Life Fort":"Boost DEF based on how little HP is left (max +50%).","Advanced Guard: Vitals":"Critical damage taken -20%.","Disgrace Eraser":"When revived, get a STR +40％ buff and a DEF -20% debuff.","Imperial Rifle Corps":"Physical attack/ Special damage +8％ per living ally other than unit (max 24％).","Fierce Instructor":"EXP received after battle +100%. (Not stackable.)","Crusade":"Continuous Critical and Haste effects.","Gash":"Skill attacks on enemies with Exsanguinate have a chance to give Illness.","Fatal Flash":"When physically attacking/ using Special on enemies with Exsanguinate, cut enemy DEF -15% and deal damage.","Bloody Makeover":"Skill attacks on enemies with Exsanguinate have a chance to absorb 5% of damage as HP.","Dazzling Wings":"Chance to nullify physical attack damage taken. If damage is nullified, chance to give enemy Blind.","Yule Feast":"Battle End: Fully restore all skills' SCT and 20% HP.","Heavenly Chakra":"Continuous Grand Regeneration/ Advanced Magic Circles effect to unit.","Daybreak":"HP recovery +10%/ duration of buffs +10% from unit's active skills.","Yata no Kagami":"Enemy attention drawn -1. Physical damage taken -20%. When attacking with Special, apply a STR/ DEF/ INT -35% debuff to God type enemies.","Clouded Heavens":"Special becomes able to deal damage, and Special damage cap +30000. Greatly boost Special damage to God types.","Esoteric Up":"INT/ MND/ MP +5%.","Dragon Geyser":"Give magic attacks an anti-Dragon type effect.","Snowblossom":"When buffing with unit's active skills, unit's next skill deals damage +20%.","Sniper Shot":"Machine Equipped: Critical damage +10%. Bow Equipped: Critical damage cap +2000.","Double Guns":"Two Weapons Equipped: Ice damage +20%, Ice damage cap +3000. Regular attacks have chance to deal Ice extra damage.","Imaginary Weapon":"Allows equipping of all weapon types. Equipped weapon STR/ INT +50%.","Divinity Geyser":"Give magic attacks an anti-divinity (God, Dragon, Spirit, and Undead) type effect.","Ultimate Casting":"Nonstacking magic atk dmg +200%/ dmg cap +40000/ enemy MND -25%, deal dmg. Nonstacking magic uses MP +150% and casting speed boosts are halved, casting speed cap 40%.","Treasure Combo":"With each enemy drop, restore HP 30%, SCT 5 sec.","Shockwave II":"Physical attacks have a chance to nullify enemy guard.","Strategic Point":"Physical attack and Special damage cap +5000 to enemies in Break.","Thunder Critical Neo":"Thunder magic attacks have a chance of dealing critical damage. Thunder magic attack damage cap +2000.","Light Critical Neo":"Light magic attacks have a chance of dealing critical damage. Light magic attack damage cap +2000.","Dark Critical Neo":"Dark magic attacks have a chance of dealing critical damage. Dark magic attack damage cap +2000.","Activate Raid Program":"Continuous Haste, Protection, and Critical effects.","Ether Blade Output Boost":"Skill 1 and 2 damage +20%, damage cap +1000.","Blaster Output Boost":"Skill 3 and Special damage +30%, damage cap +2000.","Orgone Ring":"Boost magical attack damage, based on STR.","Ki Alignment":"Status down effect recover time -25%. (Excludes some status down effects.)","Verdant Stance":"Critical rate / damage cap of physical attacks and Special increase based on combo hit count. (Max critical rate +10%/ damage cap +3000 at 100 hits or more.)","Savage Strike":"Accuracy is slightly reduced, but physical attack damage +50%.","Hearty Eater":"Physical damage cap +2000, physical damage to guarding enemies +120%.","Ingest Penalty":"Against enemies with 50% HP or less, phys/ Special damage +35% and phys/ Special damage cap +2000.","Slice, Dice, Julienne!":"Axe Equipped: Boost skill damage/ skill damage cap based on hit count. (Max damage +40% / damage cap +2000 at 50 hits or more.)","Meat Dinner":"At battle start/when defeating an enemy, get a buff to sometimes very greatly restore HP. (Buff ends if total HP restored exceeds max unit HP.)","Destroyer God":"Continual STR +35% / Physical damage -35% buff to unit.","Divine Winds":"Battle Start: -20 attribute resistance debuff on all enemies; Thunder dmg taken -35% buff on all allies.","Durability":"Cut movement speed, but take physical damage -10%.","Cooking":"Wave 1 Start: Special gauge +50%, Special dmg cap +3000. Add tasty type (Beast, Fish, Bird) to enemy hit by Special.","Ether Shield":"Nullify fainting from enemy attacks. When close to death, reduce physical damage taken to 0 for 7 seconds (once per wave).","Gunbreaker":"Machine Equipped: Physical attack damage +5% to +15% (random)/ physical attack damage cap +2000.","Gunbreaker II":"Machine Equipped: Physical attack damage +10% to +30% (random)/ physical attack damage cap +3500.","Tattered Sea Chart":"Battle Start: Recover 50% HP/ if HP was not full at previous wave end, boost unit's phys atk dmg. (More effective when less HP is left. Max +30%.)","Water Bullet":"Machine equipped: Physical attacks / Special have a chance to deal extra Ice damage and inflict a movement speed down debuff.","Blade Breach":"When physically attacking enemies who have a status ailment, chance to deal an extra attack.","Vampiric Drain":"Upon defeating an enemy, apply a STR +35% buff to the unit.","Deadlands":"When physically attacking an enemy close to death, physical damage +30% / low chance to instakill (excludes bosses, arena, and Guild Battle).","Zero Theorem":"Battle Start: Autocast Ruination. No-attribute damage cap +1000.","Eidel's Guidance":"Spear equipped: Physical attack damage +30%. Physical attack damage cap +2000. Physical damage taken -15%.","Elemental Out":"When phys/mag attribute attacking an enemy with 0 resistance, -5 enemy resistance.","Overclock":"SCT speed +25%, however skills and Special lose \"Not Overlocked\" effects.","Scylla System":"When magically attacked, unit takes -35% damage from the magic's attribute. (Once per wave per attribute. Excludes non-attribute.)","Soul Damage Conversion":"Increase damage and Break of Super Soul Particle Gun as damage is taken. (Max Break +200% at 100+ hits. Accumulation resets once Super Soul Particle Gun is used.)","Legion":"Chance for Dark magic atks to deal crit dmg. Chance to nullify crit atks taken. (Each wave, gradually boost chance. Max 50%.) Gradually boost Light resist (max +50)."};
  const insight10={"Insight: Earth LB":"Earth damage cap +2000.","Insight: Rear Attack Limit Break":"When rear physical attacking, damage cap +2000.","No-attribute Giga Drive":"No-attribute physical attack and Special damage +30%. No-attribute physical and Special damage cap +5000.","Anti- Type Breakthrough IV":"Anti- type damage cap +5000. When only one weapon is equipped, damage cap +10000 instead.","Giant Purge II":"Magic attack damage to boss monsters +20%/ damage cap +2000.","Special Boost IV":"Special damage +30%/ damage cap +5000.","Human Saber II":"Physical and Special attack damage dealt +20%/ damage cap +10000 to human types.","Divinity Saber II":"Physical and Special attack damage dealt +20%/ damage cap +10000 to divinity types.","Dark Drive Breakthrough III":"Dark physical/ Special damage cap +10000. When equipped with only one weapon or no weapon, effect +20000 instead.","Light Drive Breakthrough II":"Light physical/ Special damage cap +5000. When equipped with only one weapon or no weapon, effect +10000 instead.","Special Breakthrough IV":"Special damage cap +15000.","Special Boost III":"Power of Specials +50%.","Special Boost V":"Special damage +30%/ damage cap +10000.","Dark Giga Drive":"Dark physical attack and Special damage +30%. Dark physical and Special damage cap +5000.","Thunder Giga Drive":"Thunder physical attack and Special damage +30%. Thunder physical and Special damage cap +5000.","Earth Giga Drive":"Earth physical attack and Special damage +30%. Earth physical and Special damage cap +5000.","Ice Giga Drive":"Ice physical attack and Special damage +30%. Ice physical and Special damage cap +5000.","Fire Giga Drive":"Fire physical attack and Special damage +30%. Fire physical and Special damage cap +5000.","Anti- Type Breakthrough III":"Anti- type damage cap +3000. When only one weapon is equipped, damage cap +6000 instead.","Advanced Aim: Vitals":"Critical hit power +50%.","Armor Piercer":"When physically attacking, chance for enemy DEF -30%, and deal damage.","Auto High Protection":"Continuous High Protection effect.","Human Buster":"Give physical attacks/ Specials/ Counter an anti-Human (Soldier, Knight, Sniper, Sorcerer) type effect.","Cloak of Majesty II":"Damage taken from non-boss enemies -15%.","Auto Ex Brave":"Continuous Ex Brave effect.","Heroism Up MAX":"STR/ DEF/ HP +15%.","Attack Up MAX":"STR +15%.","Dual Wield":"Another weapon can be equipped in the place of armor. Two weapons equipped: phys attack hit counts doubled. (Each hit's dmg reduced to 60%.)","Anti- Type Boost":"Anti- type effect damage +50%.","Insight: Consume MP to Use Skill":"When a skill's stock is 0, consume MP to use the skill. (Consumed MP differs based on the skill's SCT)","Auto Haste":"Continuous Haste effect. Boosts SCT.","Quick Trigger":"Recover a Skill SCT stock by 1 at the start of the battle.","Two-Handed Sword":"When only weapon equipped is one sword, phys attack damage +20%, crit rate +10%, and phys attack damage cap +5000.","Sword Mega Boost":"When a sword is equipped, physical attack damage +30%, physical attack damage cap +2000.","Magleon Shield":"When taking ranged physical attacks, damage is reduced proportional to the distance of the attack (max -30%).","Armor HP Plus III":"Armor Equipped: HP +20%.","Adamantium":"When near death, DEF/ MND +30%, based on how low HP is (max +50%).","Clothes Giga Boost":"Clothes Equipped: DEF/ MND +10%/ damage taken -10%/ physical attack damage +15%.","Favored Sword: Form II":"When equipped with only one weapon, physical attack damage +30%/ physical attack damage cap +30000.","Critical Up III":"Critical hit rate +8%.","Special Shield II":"Special damage from enemies -30%.","Auto Critical":"Continuous Critical effect.","Arcane Up MAX":"INT and MP +15%.","Thaumaturgy Ring +":"Greatly boost physical attack damage, based on INT.","True Dual Wield":"Another weapon can be equipped in the place of armor. Two weapons equipped: double phys attack/ Special hit count. (Each hit's dmg reduced to 60%.)","Moonlight II":"At max HP, INT +30%.","Overdrive":"Chance for Special to deal critical damage. Special critical damage cap +10000.","Giant Killing V":"Skill and Special damage to bosses +20% / damage cap +10000.","Giant Shield III":"Damage from bosses -30%.","Magleon":"Damage dealt is proportional to the distance of long-range physical attacks (max +50%).","Stone Enhance":"Earth attack damage +10%. Physical damage taken -15%.","Giant Shield II":"Damage from bosses -20%.","Quick Reload":"When using a skill, chance to restore SCT 50% of 1 stock for the skill that was used.","Purgatory":"When Special activates, use 20% max HP for damage +50%/ damage cap +60000.","Tempest-intercepting Sword":"Boost movement speed. Chance to nullify physical damage taken. Sword Equipped: Critical damage taken -40%.","Holy Armor II":"Continuous Holy Wall II effect to unit.","Thunder Armor II":"Continuous Thunder Wall II effect to unit.","Ice Armor II":"Continuous Ice Wall II effect to unit.","Transcend: Restore SCT to All Allies":"Battle Start: Restore SCT 5 sec to all allies.","Transcend: Magic Guard":"When Guard is equipped, MP recovers slightly when guarding.","Insight: Battle Start Nullify Damage Taken":"Battle Start: Get a buff to nullify damage equal to 50% of unit's max HP.","Insight: Incapacit Nullify All Dmg Taken":"When incapacitated,\ngive all allies a buff to nullify damage taken equal to 100% of unit's INT (once per wave).","Insight: Revive Attack Boost":"When HP hits 0, autorevive and restore HP 50% (twice per wave). Whenever revived, boost STR/ INT (+80% at max 2 times).","Insight: Boost Research Effects":"+1% chance of research skills activating.","Insight: True Marrow of Fire":"Continuous Critical effect. Fire magic attack critical rate +7%. When critically magic attacking, chance to restore SCT 1 sec for one skill.","Insight: Imperarmor's Protection":"Battle Start: Chance to give Rage to all enemies. Physical attack/ Special damage taken from enemies in Rage -80%. When taking lethal damage, survive and restore medium HP (three times each wave).","Insight: Skill 3 LB":"Skill 3 damage cap +10000 (lower left).","Insight: Strengthened OL":"OL Buff Active: Skill damage +10%/ damage cap +2000.","Insight: Boost Skill Damage (Chance)":"When using a skill, chance for damage +20%/ damage cap +20000 for the attack.","Insight: Gradual Physical LB":"Gradually boost physical attack damage cap over time (at max 60 sec, damage cap +10000; when equipped with only one weapon, damage cap +20000 instead).","Insight: Gradual Magic LB":"Gradually boost magic attack damage cap over time (at max 60 sec, damage cap +10000).","Insight: Gradual Phys/ Magic Dmg Boost":"Gradually boost physical/ magic attack damage over time (at max 60 sec, damage +40%).","Insight: Charge Special II":"Boss Wave Start: Special gauge +75%.","Insight: Charge 3":"Battle Start: Restore 1 SCT stock for skill 3 (lower left).","Insight: Charge 1":"Battle Start: Restore 1 SCT stock for skill 1 (upper left).","Insight: Resist Magic Flinch II (Chance)":"coming soon","Insight: Resist Phys Flinch (Chance)":"Chance to resist flinch from physical attacks.","Insight: Dark Flinch Resist":"Won't flinch from Dark physical/ magic attacks.","Insight: Light Flinch Resist":"Won't flinch from Light physical/ magic attacks.","Insight: Resist Thunder Flinch":"Won't flinch from Thunder physical/ magic attacks.","Insight: Resist Ice Flinch":"Won't flinch from Ice physical/ magic attacks.","Insight: Cut All Phys/ Magic Dmg Taken":"While unit is alive, physical/ magic attack damage taken -5% for all allies.","Insight: Magleon Shield":"When taking ranged physical attacks, damage is reduced proportional to the distance of the attack (max -10%).","Insight: Terror Jail":"Damage taken from enemies with status ailments -5%.","Insight: Terror Melth":"Damage +30% to enemies with status ailments. Damage cap +10000 to enemies with status ailments. Boost damage cap, based on the number of status ailments on enemy (at max 6, +24000).","Insight: Max HP Skill LB":"When skill attacking, boost damage cap based on how unit high max HP is (+800 for every 2000 max HP).","Insight: Edge Skill Damage Boost":"When enemy is near edge of field, skill damage +100%.","Insight: Regularly Cut Blind Resist":"Battle Start and Every 40 Sec: Give a cut Blind resistance debuff to all enemies.","Insight: Devil Hunter LB":"Damage cap to Beast/ Creature/ Undead/ Spirit types +30000.","Insight: Critical SCT Recovery":"When critically skill attacking, chance to restore SCT 1 sec for the skill used.","Insight: Boost Magic Damage (Clothes)":"Clothes Equipped: Magic attack damage +40%.","Insight: Cut Dmg Taken Near Death":"When close to death, damage taken -30%.","Insight: Boost STR Near Death":"When close to death, STR +50%.","Insight: Incapacit Boost All STR/ INT":"When incapacitated, give all allies a STR/ INT +50% buff.","Insight: Special Boost All Skill Damage":"When Special activates, give all allies a skill damage +50% buff.","Insight: Guard Special Charge":"When entering guard, Special gauge +6%.","Insight: Guard Determination":"When guarding and taking lethal damage, survive with 1 HP.","Insight: Max Guard":"At max HP, guard rate +100%.","Insight: MND Protection":"Continuously cut a set amount of damage taken. (Boost damage cut, based on MND).","Insight: Cut All Boss Damage Taken":"While unit is alive, give all allies damage from bosses -35%.","Insight: Heal Shield":"When ally HP is restored by magic/ skills, give target a Shield buff (durability 2000).","Insight: Close to Death SCT Recovery":"When the trait Curse of Geass activates, restore 1 SCT stock for all skills (once per wave).","Insight: Break SCT Recovery":"When an enemy is in Break, restore 1 SCT stock for all skills.","Insight: Boost Steal Rate":"Slightly boost chance to activate effects that get items from enemies.","Insight: Rear Attack Chance":"Chance to make frontal attacks into rear attacks.","Insight: Special Critical":"Chance for Special to deal critical damage.","Insight: Nullify DEF/ Attrib Pierce":"Nullify DEF piercing effects. Nullify attribute ignore/ cut effects.","Insight: Boost Poison Resist":"Reduces chance of being Poisoned. Removes Poison weakness.","Insight: Boost Silence Resist":"Reduces chance of being Silenced. Removes Silence weakness.","Insight: Boost Blind Resist":"Reduces chance of being Blinded. Removes Blind weakness.","Insight: Boost Stun Resist":"Reduces chance of being Stunned. Removes Stun weakness.","Insight: Boost Curse Resist":"Reduces chance of being Cursed. Removes Curse weakness.","Insight: Boost Illness Resist":"Reduces chance of being Ill. Removes Illness weakness.","Insight: Boost Dark Resist":"Dark resistance +5.","Insight: Boost Light Resist":"Light resistance +5.","Insight: Boost Thunder Resist":"Thunder resistance +5.","Insight: Boost Earth Resist":"Earth resistance +5.","Insight: Boost Ice Resist":"Ice resistance +5.","Insight: Boost Fire Resist":"Fire resistance +5.","Insight: Draw Less Attention":"Enemy attention drawn -1.","Insight: Skill 3 Stock":"Increase the maximum stock of the third skill by 1. (lower left skill)","Insight: Skill 2 Stock":"Increase the maximum stock of the second skill by 1. (upper right skill)","Insight: Skill 1 Stock":"Increase the maximum stock of the first Skill by 1. (upper left Skill)","Insight: HP Recovery LB":"HP recovery cap from unit's active skills +1000.","Insight: Cut Support Magic MP Cost":"At least 10 MP cost support magic uses MP -5%.","Insight: Casting Speed Up":"All magic casting speed +5％.","Insight: SCT Recovery Speed Boost":"SCT recovery speed +10%.","Insight: Boost Skill 1 SCT Recov Speed":"Skill 1 SCT recovery speed +10%.","Insight: Boost Movement Speed":"Boosts movement speed.","Insight: Evade Physical Attacks":"Chance to evade physical attacks.","Insight: Cut Dark Damage Taken":"Damage from enemies' Dark attacks -10%.","Insight: Cut Light Damage Taken":"Damage from enemies' Light attacks -5%.","Insight: Cut Ice Damage Taken":"Damage from enemies' Ice attacks -5%.","Insight: Cut Magic Damage Taken":"Magic attack damage taken -5%.","Insight: Cut Phys Damage Taken":"Physical attack damage taken -5%.","Insight: Cut Damage Taken":"Damage taken -5%.","Insight: Boost Break Recovery Time":"Break time +10% for enemies put into Break by unit.","Insight: One-Blade Breaker":"When only one weapon is equipped, physical attack Break +30%.","Insight: Break LB":"Damage cap to enemies in Break +3000. When equipped with only one weapon or no weapon, damage cap +6000 instead.","Insight: Thunder Weakpoint Breakthrough":"When hitting an attribute weakness with Thunder, damage cap +2000. When equipped with only one weapon or no weapon, damage cap +4000 instead.","Insight: Fire Weakpoint Breakthrough":"When hitting an attribute weakness with Fire, damage cap +2000. When equipped with only one weapon or no weapon, damage cap +4000 instead.","Insight: Skill LB":"Skill damage cap +1000. When only one weapon is equipped, or when no weapons are equipped, damage cap +2000 instead.","Insight: Critical LB":"Critical damage cap +2000. When equipped with only one weapon or no weapon, critical damage cap +4000 instead.","Insight: Nonstacking Magic LB":"Nonstacking magic damage cap +4000.","Insight: Mana Magic LB":"Mana magic attack damage cap +3000.","Insight: Light Magic LB":"Light magic attack damage cap +2000.","Insight: Single-Wield Phys LB":"When equipped with only one weapon, physical attack damage cap +3000.","Insight: Special LB":"Special damage cap +1000.","Insight: Regular Special Damage Boost":"Every 30 seconds after battle start, give unit a buff for damage of next Special used +60%.","Insight: Boost Special Damage":"Special damage +10%.","Insight: Magic Damage Up":"Magic attack damage +20%.","Insight: Boost Skill Damage":"Skill damage +10%.","Insight: Dark LB":"Dark damage cap +1000.","Insight: Light LB":"Light damage cap +1000.","Insight: Ice LB":"Ice damage cap +2000.","Goddess Kiss":"Regular attacks have a chance to absorb 2% of damage dealt as MP.","Awaken II":"When close to death, very greatly restore HP, increase movement speed, STR/ DEF/ MND +65% (once per wave).","Insight: Fire LB":"Fire damage cap +10000.","Insight: No-attrib. Damage LB":"No-attribute damage cap +1000.","Insight: Boost Dark Damage":"Dark damage +10%.","Insight: Thunder Damage Up":"Thunder damage +10%.","Insight: Ice Damage Up":"Ice damage +10%.","Insight: Fire Damage Up":"Fire damage +20%.","Insight: Boost No-attrib. Damage":"No-attribute damage +10%","Favored Sword":"When equipped with only one weapon, physical attack damage +30%, physical attack damage cap +10,000.","Magus: Sharp Eyes":"Attack skills use 3% of max MP for damage +50%/ damage cap +5000.","Dark Mega Drive":"Dark physical attack and Special damage +30%. Dark physical and Special damage cap +2000.","Orgone Up V":"STR/ INT +12%.","Thunder Critical Raise":"Critical rate of Thunder attacks +5%. Critical power +50%.","Anti-Phys Armor":"Chance to negate physical damage.","Thunder Enhance":"Thunder attack damage +10%/ skill damage +15%.","Auto Grand Brave":"Continuous Grand Brave effect.","Dog Eat Dog II":"Skill damage +20% against non-boss enemies.","Insight: Thunder LB":"Thunder damage cap +4000.","Insight: Anti- Type Breakthrough":"Anti- type damage cap +7000. When only one weapon is equipped, damage cap +14000 instead.","Insight: Rayslinger":"Boost movement speed. Continuous Critical effect. Battle Start/ When Revived: Give unit a buff to evade 15 hits of enemy physical attacks. (Activation when revived only once per wave.)","Fighting Spirit MAX":"STR and HP +15%.","Heroism Up IV":"STR/ DEF/ HP +12%.","Unclad Power":"When no armor is equipped, STR +20%.","Bow High Boost +":"Bow Equipped: Physical attack damage +15%/ boost physical attack damage based on distance (max +20%).","Extra Weakness Attack":"During anti- type effect and attribute weakness attacks, chance of extra attack (effect does not stack with itself).","Auto Ultra-Advanced Circle":"Continuous Ultra-Advanced Magic Circle effect. (Gradually greatly recover MP).","Arcane Up V":"INT and MP +12%.","Staff Giga Boost":"Staff Equipped: Physical attack damage +10%, magical attack damage +20%, magic damage cap +5000.","Elemental High Boost":"Fire, Ice, Earth, and Thunder magic attack damage +30%.","Synthesis":"Greatly boost physical attack damage, based on INT. Greatly boost magic attack damage, based on STR. Nonstacking magic and Special damage cap +20000.","Auto Ex Aura":"Continuous Ex Aura effect.","Esoteric Up MAX":"INT/ MND/ MP +15%.","Sky Shield II":"When unit is airborne, physical attack damage taken -20%.","Spear Giga Boost":"Spear equipped: Physical attack damage +15%. Physical attack damage cap +5000. Physical damage taken -15%.","Clothes Mega Boost":"Clothes Equipped: DEF/ MND +10%/ physical damage taken -10%/ physical attack damage +10%.","Armor Mega Boost":"When armor is equipped, DEF +20%/ physical damage taken -10%/ damage taken from bosses -10%.","Insight: At the Hero's Back":"Boss Wave: Won't flinch from physical/ magic attacks. When unit is incapacitated, restore HP to all living allies, and revive incapacitated allies (once per quest).","Staff High Boost +":"Staff Equipped: Physical attack damage +25%; INT +10%.","Insight: Magic Accelerator":"During ally-activated nonstacking magic, skill damage +20%/ damage cap +20000.","Staff Boost +":"Staff Equipped: Physical attack damage +7%; INT +5%.","Insight: Attract More Attention":"Enemy attention drawn +1.","Insight: All Physical Damage LB":"While unit is alive, all allies' physical attack damage cap +1000.","Insight: All Attribute LB":"All attribute damage cap +3000.","Insight:  All Attribute Damage Boost":"All attribute damage +20%.","Two-Handed Sword Boost IV":"When only weapon equipped is one sword, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Sword Boost III":"When only weapon equipped is one sword, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Spear Boost IV":"When only weapon equipped is one spear, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Machine Boost III":"When only weapon equipped is one machine, physical attack and Special damage +30%/ damage cap +9000.","Two-Handed Hammer Boost IV":"When only weapon equipped is one hammer, physical attack and Special damage +30%/ damage cap +12000.","Two-Handed Axe Boost III":"When only weapon equipped is one axe, physical attack and Special damage +30%/ damage cap +9000.","Evil Absorption":"When taking physical / magical damage, chance to recover 50% of the damage as HP.","Physical Weak Point Boost":"When hitting a weak attribute with a physical attack, damage +30%.","Resolve Up V":"DEF and MND +12%.","Resolve Up MAX":"DEF and MND +15%.","Giant Killing IV":"Skill and Special damage to bosses +20% / damage cap +6000.","Giant Killing III":"Skill and Special damage to bosses +20% / damage cap +4000.","Fighting Spirit V":"STR and HP +12%.","Auto Recast":"Recast magic effect is always active.","Light Giga Boost":"Light magic attack damage +30%/ damage cap +5000.","Ice Giga Boost":"Ice magic attack damage +30%/ damage cap +5000.","Elemental High Drive":"Fire/ Ice/ Earth/ Thunder physical attack and Special damage +30%.","High Level Magic Chant":"Casting speed +20% for all magic.","Two-Handed Spear":"When equipped with a single spear, physical attack damage +20%, critical rate +10%, and physical damage cap +5000.","Ice Mega Boost":"Ice magic damage +30%/ damage cap +2000.","Knight's Mindset III: Sword":"Sword and Armor Equipped: Sword STR +150%/ Armor DEF +130%.","Knight's Mindset III: Spear":"Spear and Armor Equipped: Spear STR +150%/ Armor DEF +130%.","Knight's Mindset II: Sword":"Sword and Armor Equipped: Sword STR and armor DEF +100%.","Auto Advanced Circle":"Continuous Advanced Magic Circles effects (gradually recover MP).","Auto Grand Metis":"Continuous MND +35% buff.","Auto Grand Fort":"Continuous Grand Fort effect.","Auto Ex Fort":"Continuous DEF +50% buff.","Brave Soul":"Damage to bosses +20%. Damage taken from bosses -20%.","Auto Grand Aura":"Continuous Grand Aura effect.","Insight: Giant Shield":"Damage from bosses -10%.","Human Shield II":"Damage from Humans -20%. (Soldiers, Knights, Snipers, Sorcerers.)","Giant Shield":"Damage from bosses -10%.","Divinity Shield II":"Damage from divinity type enemies -20% (God, Dragon, Spirit, and Undead).","Brute Shield II":"Damage from monster type enemies -20% (Beast, Fish, Plant, Insect, Bird and Creature).","Destroyer":"Break +75%.","Insight: Sky High":"Damage to airborne enemies +30%/ damage cap +10000.","Sky High III":"Damage to airborne enemies +30%/ damage cap +2000.","Auto Heal":"Upon coming close to death, automatically use 30 MP to greatly recover HP.","Dark Critical Raise":"Critical rate of Dark attacks +5%. Critical power +50%.","Guard Impact":"When Guard is equipped, a chance to make nearby enemies flinch when guarding.","Insight: Combo Master":"Boost damage power by 10%/ damage cap +10000 during 50+ hit combos.","Combo Master III":"Boost damage power by 30%/ damage cap +2000 during 50+ hit combos.","Combo Master II":"Boost damage power by 30% during 50+ hit combos.","Robe Giga Boost":"Robe Equipped: MND +20%/ magic attack damage +15%/ damage taken -10%.","Armor Giga Boost":"Armor Equipped: DEF +20%/ damage taken -10%/ damage taken from bosses -15%.","Thunder Attack Raise IV":"Thunder attack damage +30%. Thunder damage cap +5000.","No-att. Attack Raise IV":"No-attribute damage +30%, no-attribute damage cap +5000.","Light Attack Raise IV":"Light attack damage +30%. Light damage cap +5000.","Ice Attack Raise IV":"Ice attack damage +30%. Ice damage cap +5000.","Fire Attack Raise V":"Fire attack damage +30%. Fire damage cap +10000.","Earth Attack Raise IV":"Earth attack damage +30%. Earth damage cap +5000.","Dark Attack Raise IV":"Dark attack damage +30%. Dark damage cap +5000.","Dark Attack Raise III":"Dark attack damage +30%. Dark damage cap +2000.","Insight: Skill 3 Boost":"Skill 3 damage +10%/ damage cap +10000 (lower left).","Insight: Skill 1 Boost":"Skill 1 damage +10%/ damage cap +10000 (upper left).","Staff Mega Boost":"Staff Equipped: Physical attack damage +10%; magic attack damage +20%; magic damage cap +2000.","Claw Giga Boost":"Claw Equipped: Physical attack damage +20%, physical attack damage cap +5000, critical damage +20%.","Bow Mega Boost":"Bow Equipped: Physical attack damage +20%, physical attack damage cap +2000, critical rate +7%.","Bow Boost":"When a bow is equipped, physical attack damage +7%, critical rate +3%.","Hammer Mega Boost":"Hammer Equipped: Physical attack damage +25%/ damage cap +2000, STR +10%.","Sword Giga Boost":"When a sword is equipped, physical attack damage +30%, physical attack damage cap +5000.","Heroism Up III":"STR/ DEF/ HP +10%.","Triple Impact":"Regular attacks deal extra damage\nx2.","Soldier Mastery":"When unit has Soldier type, give physical and magic attacks/ Special/ Counter an anti-Sniper type effect; damage from Snipers -10%, STR +10%.","Decoy":"When HP hits 0, autorevive and slightly recover HP (once per wave).","Ex Guard":"When Guard is equipped, damage taken during guard -15%. When HP drops to 50% or lower, guard rate up.","Guard Bash":"Guard Equipped: When Guard activates, chance to deal damage to nearby enemies and make most enemies flinch.","Brute Geyser":"Give magic attacks an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect.","Fire Enhance":"Fire attack damage +15%. Special damage +50%.","Mind Pierce":"When magically attacking, chance to halve enemy MND and deal damage.","Ice Critical Neo":"Ice magic attacks have a chance of dealing critical damage. Ice magic attack damage cap +2000.","Gold Rush IV":"After battle, enemy zell drops +75%. (Not stackable.)","Gold Rush III":"After battle, enemy zell drops +50%. (Not stackable.)","Blessed Speed":"Boosts movement speed.","Immovable Object":"Spellcaster will not be interrupted by most attacks.","Pirate's Feast":"Recovers all SCT at end of battle.","Phalanx":"Armor Equipped: Anti- type effect damage taken -20% and critical damage taken -20%.","Indomitable Spirit":"When taking lethal damage, survive and recover 50% HP (once per wave). When surviving lethal damage, get a skill damage +30% buff.","Instant Strike":"When equipped with a single weapon, phys attack crits have a chance for damage +150%/ damage cap +15000.","Pride II":"At max HP, STR +30%.","Esoteric Up III":"INT/ MND/ MP +10%.","Terror Jail II":"Damage taken from enemies with status ailments -20%.","Ecology Research":"A chance to randomly inflict a basic status ailment on the enemy during a normal attack.","Brute Buster":"Give physical attacks/ Special/ Counter an anti-brute (Beast, Plant, Insect, Bird, Fish, and Creature) type effect.","Phantasma":"Enemy attention drawn -1. Chance to evade physical attacks.","One-Blade Breaker III":"When only one weapon is equipped, physical attack Break +200%.","Sacred Guardian":"Recovery magic power +20%, recovery magic cast speed +50%.","Shadow Enhance":"Dark attack damage +10%. Magic attack damage +15%.","Ultimate Casting: Cryosphere":"When using Ice nonstackable magic, damage +300%/ damage cap +80000; enemy MND -25%, deal damage. Nonstackable magic uses MP +150% and casting speed boosts are halved, casting speed cap 40%.","Healing Mega Boost":"HP recovery from unit's healing magic +30%/ HP recovery cap +2000.","Esoteric Up II":"INT/ MND/ MP +8%.","Healing Giga Boost":"HP recovery from unit's healing magic +30%/ HP recovery cap +5000.","Divinity Buster":"Give physical attacks/ Special/ Counter an anti- God/ Dragon/ Spirit/ Undead type effect.","Fire Critical Neo":"Fire magic attacks have a chance of dealing critical damage. Fire magic attack damage cap +2000.","Staff Master":"Staff Equipped: Magic damage cap +2000. When using nonstacking magic, damage cap +7000 instead.","Close Combat":"Physical attack damage +20%/ damage cap +2000 to the closest enemy.","Sorcerer Mastery":"When unit has Sorcerer type, give physical and magic attacks/ Special/ Counter an anti-Knight type effect; damage from Knights -10%, INT +10%.","Ice Mega Drive":"Ice physical attack and Special damage +30%. Ice physical and Special damage cap +2000.","Purple Orb":"Max skill stock +1.","Extra Attack Boost III":"Extra attack damage +30%.","Triphalanx":"Armor Equipped: Anti- type attack damage taken -20%/ critical damage taken -20%/ attribute weakness damage taken -20%.","Twin Wield Boost IV":"When equipped with two weapons of the same type, physical attack damage +20%/ damage cap +5000.","Fair and Square II":"Physical attack damage +20%/ damage cap +5000 to enemies without status ailments.","Way of the Samurai":"Sword and Clothes Equipped: Sword STR +100%/ Clothes DEF and MND +50%/ skill damage cap +15000.","Auto High Magic Barrier":"Continuous High Magic Barrier effect.","Deadly Brawler":"Attack evasion effects won't activate, but when physically attacking, enemy DEF -20% and deal damage; chance to break enemy Guard.","Twin Blades, One Strike":"Two Weapons Equipped: Special damage +50%. Critical rate +5% for the second hit of Dual Wield-type skills.","Unclad Toughness":"When no armor is equipped, DEF +20%.","Esoteric Up IV":"INT/ MND/ MP +12%.","Twin Wield Boost III":"When equipped with two weapons of the same type, physical attack damage +15%/ damage cap +3000.","Ultimate Casting: Enhancement":"Boost the damage cap boost effect from the skill Ultimate Casting by 20000.","Knight Zone II":"Enemy attention drawn +2. Frontal phys attack damage +15%/ damage cap +2000; frontal phys damage taken -15%.","Crimson Edge Combo":"Two Weapons Equipped: Boost physical attack and Special damage/ damage cap based on combo hit count (max damage +30%/ damage cap +3500 at 100+ hits).","One-Blade Breaker II":"When only one weapon is equipped, physical attack Break +150%.","Extra Attack Boost II":"Extra attack damage +20%.","Serenity":"Boost physical attack damage, based on MND. When physically attacking, enemy DEF -15% and deal damage.","Ultimate Casting":"Nonstacking magic atk dmg +200%/ dmg cap +40000/ enemy MND -25%, deal dmg. Nonstacking magic uses MP +150% and casting speed boosts are halved, casting speed cap 40%.","Shockwave II":"Physical attacks have a chance to nullify enemy guard.","Earth Critical Neo":"Earth magic attacks have a chance of dealing critical damage. Earth magic attack damage cap +2000.","Thunder Critical Neo":"Thunder magic attacks have a chance of dealing critical damage. Thunder magic attack damage cap +2000.","Dark Critical Neo":"Dark magic attacks have a chance of dealing critical damage. Dark magic attack damage cap +2000.","Ether Shield":"Nullify fainting from enemy attacks. When close to death, reduce physical damage taken to 0 for 7 seconds (once per wave).","Elemental Out":"When phys/mag attribute attacking an enemy with 0 resistance, -5 enemy resistance."};
  const links10=new WeakMap(),advanced10=new WeakMap();
  const partyRx=/\b(allies|ally|party|teammate|other units?|all enem(?:y|ies)|enemy units?|enemies|boss monster|enemy.{0,40}debuff)\b/i;
  function rules10(u,advanced=false){
    if(advanced===true){if(!advanced10.has(u))advanced10.set(u,rules10({...u,bd:[...new Set([...u.bd,...u.ins.filter(n=>insight10[n])])]}));return advanced10.get(u);}
    if(links10.has(u))return links10.get(u);
    const rules=[];
    for(const [name,desc] of [...u.tr,...u.bd.map(n=>[n,board10[n]||insight10[n]||''])]){
      for(const raw of desc.replaceAll('％','%').split(/\.\s+(?=[A-Z([])|;\s+(?=When|Battle|Give|Every)/)){
        if(!partyRx.test(raw)||/Guild Battle Only|arena only/i.test(raw))continue;
        const d=raw.toLowerCase().replace(/\bdmg\b/g,'damage');
        const enemy=/debuff|resistance -|damage taken \+/.test(d)&&/enem|boss/.test(d);
        if(!/\b(?:allies|ally|party|teammates?|other units?)\b/.test(d)&&!(enemy&&/give|inflict|apply|autocast|to all enemies/.test(d)))continue;
        const group=/all (?:other |living )?allies|other allies'|allies in|to allies|living allies recover|heal the party/.test(d);
        const one=/highest (?:str|int)|lowest (?:max )?hp|random ally|one male ally|ally with the defended/.test(d);
        const kind=/damage taken -|nullify|barrier|shield|protection|damage dealt -|damage -|def\/ mnd|def \+|resistance \+|defended/.test(d)?'guard':
          /restore .*hp|recover .*hp|heal |regenerat|reviv|hp cap|hp recovery/.test(d)?'heal':
          /damage|damage cap|resistance -|str|int|brave|aura|debuff/.test(d)?'power':
          /sct|haste|speed|break|stock|mp/.test(d)?'tempo':'utility';
        const el=d.match(/\b(fire|ice|earth|thunder|light|dark)\b/g)||[];
        const type=d.match(/\b(human|god|spirit|machine|beast|creature|sorcerer|soldier|grotesque)s?\b/)?.[1];
        const rate=Math.min(70,Number(d.match(/[-+](\d+)%/)?.[1]||0));
        const cap=Number(d.match(/cap \+([\d,]+)/)?.[1].replaceAll(',','')||0);
        const channel=/physical|phys |skill damage/.test(d)&&!/magic| mag /.test(d)?'phys':/magic attack damage|magic damage|mag attack/.test(d)&&!/phys/.test(d)?'magic':'any';
        rules.push({name,raw,d,enemy,group,one,kind,el,type,channel,
          value:3+rate*.17+Math.min(7,cap/4000),death:/when .*incapacitated|when .*revived|when .*hits 0|upon death|when you die|lethal damage|near death|close to death/.test(d),
          chance:/chance|randomly/.test(d),boss:/boss wave|against bosses|to bosses|boss monster/.test(d),
          key:enemy?'debuff:'+el.join()+':'+kind:one?name:group?kind+channel+el.join()+(d.match(/damage cap|damage taken|sct|shield|barrier|str|int|hp cap|revive|resistance|damage/)||[name])[0]:name});
      }
    }
    links10.set(u,rules);return rules;
  }
  function member10(u,mode,st=u.st,el,advanced=false){
    return {u,mode,st,els:el?[el]:u.els,magic:['MAG','HYB'].includes(mode),phys:['PHYS','HYB','BREAK','ULTI'].includes(mode),rules:rules10(u,advanced)};
  }
  function synergy10(team,o={},notes){
    const long=/LONG|TOWER/.test(o.scenario)||+o.seconds>=90;
    const boss=o.encounter?o.encounter!=='mob':!['MULTI_WAVE','FARMING'].includes(o.scenario)||o.finalBoss;
    const waves=o.waves||/MULTI_WAVE|FARMING|TOWER/.test(o.scenario);
    const defensive=o.goal==='survive'||o.focus==='tank';
    let score=0;
    const effects=new Map();
    for(const a of team){
      const friends=team.filter(b=>b!==a);
      if(!friends.length)continue;
      for(const r of a.rules){
        const {d,name,el,type}=r;
        if(r.enemy&&type&&/type enemies|type enemy/.test(d)&&o.race?.toLowerCase()!==type)continue;
        if(/only while unit is alive|defended buff/.test(d)&&/defended buff/.test(d)&&!a.rules.some(x=>/apply the defended/.test(x.d)))continue;
        if(name==='I Will Protect You'&&!friends.some(b=>b.u.g==='male'))continue;
        if(name==='What Are You Doing?!'&&!friends.some(b=>b.u.g==='male'))continue;
        if(/non-boss/.test(d)&&!(o.adds||waves||o.encounter==='adds'||o.encounter==='mob'))continue;
        if(r.boss&&!boss||/battle end|wave end/.test(d)&&!waves||/90 seconds/.test(d)&&(!long||+o.seconds>0&&+o.seconds<90))continue;
        if(/all (other )?allies (are )?incapacitated|incapacitated party members/.test(d))continue;
        if(/nonstack/.test(d)&&(o.nonstack===false||!friends.some(b=>b.magic&&(!el.length||el.some(x=>b.els.some(y=>y.toLowerCase()===x))))))continue;
        if(/in(to)? break/.test(d)&&!o.broken&&!team.some(b=>b.mode==='BREAK'))continue;
        if(/female-gender/.test(d)&&!friends.some(b=>b.u.g==='female'))continue;
        if(/beast alliance|scout regiment/.test(d)&&!friends.some(b=>b.u.bd.includes(name)))continue;
        if(name==='Rhythm of Fate'&&!['soldier','sorcerer','beast','spirit'].every(t=>team.some(b=>b.u.race.toLowerCase()===t)))continue;
        const race=b=>{const x=b.u.race.toLowerCase();return type==='human'?['soldier','knight','sniper','sorcerer'].includes(x):type==='grotesque'?['undead','creature','beast','insect','stone'].includes(x):x===type};
        let count=friends.length;
        if(type&&!r.enemy&&!r.one&&/(?:type|god|spirit|beast|sorcerer|human|machine).*(?:allies|ally|party)|ally.*(?:type|god)/.test(d)){
          count=friends.filter(race).length;
          if(!count||/only one/.test(d)&&count!==1)continue;
        }
        if(/another ally has .*skills/.test(d)&&!friends.some(b=>Object.values(b.u.atk).some(s=>el.includes(String(s[1]).toLowerCase()))))continue;
        if(/magic attack damage taken|magical damage taken|enemy casts/.test(d)&&o.enemyType==='ph'||/physical (attack )?damage taken/.test(d)&&o.enemyType==='mg')continue;
        if(/resistance \+/.test(d)&&el.length&&o.enemyEl&&!el.includes(o.enemyEl.toLowerCase()))continue;
        let targets=r.enemy||r.group?friends:[a];
        if(r.one){
          targets=friends.filter(b=>(!/\bmale\b/.test(d)||b.u.g==='male')&&(!/male sorcerer/.test(d)||race(b)));
          const ix=/highest int/.test(d)?4:/highest str/.test(d)?2:/lowest (max )?hp/.test(d)?0:-1;
          if(ix>=0)targets=targets.sort((x,y)=>(ix===0?1:-1)*(x.st[ix]-y.st[ix])).slice(0,1);
        }
        if(!targets.length)continue;
        const random=name==='Rudeus Is Amazing!'||/random ally/.test(d);
        let v=r.value*(r.death?(defensive?.35:.08):1)*(r.chance?.4:1);
        if(/when special|when using special|when restoring|when healing|when .*reviv|when .*faint|near death|inside the domain|field area|when .*critical/.test(d))v*=.45;
        if(/every \d+ sec|regularly|gradually/.test(d))v*=long?1.25:.65;
        if(/number of|per living|for every living|for each other living/.test(d))v*=count/3;
        if(r.kind==='guard'||r.kind==='heal')v*=defensive?1.65:long?.85:.35;
        if(r.kind==='tempo'&&o.goal==='BREAK'&&/break/.test(d))v*=2;
        if(r.enemy&&o.goal==='DEBUFF')v*=1.5;
        if(random)v/=targets.length;
        for(const b of targets){
          if(r.group&&/str \+/.test(d)&&!/int|def|mnd|sct/.test(d)&&!b.phys)continue;
          if(r.group&&/int \+/.test(d)&&!/str|def|mnd/.test(d)&&!b.magic)continue;
          if(name==='Rudeus Is Amazing!'&&!b.magic)continue;
          if(r.kind==='power'&&(r.channel==='magic'&&!b.magic||r.channel==='phys'&&!b.phys))continue;
          if((r.enemy||r.group)&&r.kind==='power'&&el.length&&!b.els.some(x=>el.includes(x.toLowerCase())))continue;
          if(/sct/.test(d)&&b.mode==='MAG'&&r.kind==='tempo')continue;
          const key=b.u.n+'|'+r.key,old=effects.get(key);
          if(old&&old.v>=v)continue;
          score+=v-(old?.v||0);
          effects.set(key,{v,a,b,r,random,n:targets.length});
        }
      }
    }
    if(notes){
      const grouped=new Map();
      for(const x of effects.values()){
        const {a,b,r,random,n}=x;
        const title=a.u.n+' · '+r.name+(r.name==='Rudeus Is Amazing!'?' · daño mágico +50%':'')+(random?' (1 de '+n+' al azar)':'');
        if(!grouped.has(title))grouped.set(title,new Set());
        grouped.get(title).add(b.u.n);
      }
      for(const [title,targets] of grouped)notes.push(title+' → '+[...targets].join(', '));
    }
    return score;
  }

  function plan10(pool,n,inventory,o){
    const goal=o.goal,def=goal==='survive'||o.focus==='tank',target=goal==='DEBUFF'?'SUPPORT':goal;
    const total=new Set(pool.map(u=>u.c||u.n)).size;
    const candidates=[];
    for(const u of pool){
      const [hp,mp,str,armor,int,mnd]=u.st;
      const modes=availableModes(u);
      const text=u.tr.map(t=>t[1]).concat(u.bd.map(k=>board10[k])).join(' ');
      const debuff=/give all enemies.*debuff|inflict .*debuff|resistance -\d+/i.test(text);
      const roleOptions=new Set([modes[0]||u.modes[0]]);
      for(const m of modes)if(m===target||def&&['HEAL','TANK','SUPPORT'].includes(m)||m==='MAG'&&goal==='MAG'||m==='BREAK'&&o.scenario==='BREAK_SPECIALIST')roleOptions.add(m);
      for(const mode of roleOptions){
        let base=({MAG:int+mp,PHYS:str*1.3,HYB:(str+int)*.87,TANK:hp/12+armor+mnd,HEAL:mnd+mp,SUPPORT:mnd+mp,ULTI:Math.max(int,str)*1.2,BREAK:str+armor*.4}[mode]||str)/100;
        if(def)base+=(hp/10+armor+mnd)/180;
        if(def&&['TANK','HEAL','SUPPORT'].includes(mode))base+=9;
        if(target===mode)base+=17;
        if(goal==='DEBUFF'&&debuff)base+=24;
        if(o.scenario==='BREAK_SPECIALIST'&&mode==='BREAK')base+=18;
        if(o.race&&text.toLowerCase().includes('anti-'+o.race.toLowerCase()))base+=7;
        if(o.encounter!=='mob'&&/damage (?:dealt )?to boss/i.test(text))base+=6;
        if((o.waves||o.encounter==='adds'||/FARMING|MULTI_WAVE/.test(o.scenario))&&/when defeating|wave end/i.test(text))base+=8;
        if(o.weak&&/weakness|weak point/i.test(text))base+=5;
        if(o.enemyType==='mg'&&/magic(?:al)? (?:attack )?damage taken -/i.test(text)||o.enemyType==='ph'&&/physical (?:attack )?damage taken -/i.test(text))base+=4;
        if(o.enemyEl&&u.res&&Number.isFinite(u.res[o.enemyEl.toLowerCase()]))base+=u.res[o.enemyEl.toLowerCase()]/10;
        if(/LONG/.test(o.scenario)&&/restore .*mp|regeneration/i.test(text))base+=4;
        if(/SHORT|TIME_ATTACK/.test(o.scenario)&&/battle start:.*sct/i.test(text))base+=6;
        candidates.push({...member10(u,mode,u.st,null,o.advanced?.includes(u.n)),base:base+(inventory[u.n]?.sc||100)/10,id:candidates.length,key:u.c||u.n});
      }
    }
    const score=t=>{
      const attackers=t.filter(x=>x.magic||x.phys).length;
      const survival=t.filter(x=>['HEAL','TANK','SUPPORT'].includes(x.mode)).length;
      return t.reduce((s,b)=>s+b.base,0)+synergy10(t,o)*.57+
        (attackers?0:def?-5:-22)+(def&&survival?12:0);
    };
    const used=new Set(),teams=[];
    for(let j=0;j<n;j++){
      const size=Math.min(4,Math.floor(total/n)+(j<total%n?1:0));
      const free=candidates.filter(x=>!used.has(x.key));
      let beam=[{t:[]}];
      for(let k=0;k<size;k++){
        const seen=new Set(),next=[];
        for(const {t} of beam)for(const b of free){
          if(t.some(x=>x.key===b.key))continue;
          const group=t.concat(b),id=group.map(x=>x.id).sort((a,b)=>a-b).join(',');
          if(seen.has(id))continue;
          seen.add(id);next.push({t:group,v:score(group)});
        }
        next.sort((a,b)=>b.v-a.v);
        beam=next.slice(0,k===0?free.length:32);
      }
      const best=beam[0].t;
      best.forEach(x=>used.add(x.key));teams.push(best);
    }
    // Reconsider allocation across squads, including units outside the initial shortlist.
    for(let pass=0;pass<3;pass++){
      let gain=.001,change;
      const values=teams.map(score);
      teams.forEach((t,i)=>t.forEach((a,k)=>{
        for(const b of candidates){
          if(used.has(b.key)&&b.key!==a.key)continue;
          const alt=t.slice();alt[k]=b;
          const g=score(alt)-values[i];
          if(g>gain){gain=g;change=()=>{used.delete(a.key);used.add(b.key);teams[i]=alt;};}
        }
        for(let j=i+1;j<n;j++)teams[j].forEach((b,l)=>{
          const left=t.slice(),right=teams[j].slice();left[k]=b;right[l]=a;
          const g=score(left)+score(right)-values[i]-values[j];
          if(g>gain){gain=g;change=()=>{teams[i]=left;teams[j]=right;};}
        });
      }));
      if(!change)break;
      change();
    }
    return teams.map(t=>t.map(x=>({unit:x.u.n,mode:x.mode})));
  }
  const api = {insight10,plan10,synergy10,member10,rules10,board10, roleMerit,pickCrest,AUTO_KEYS,inferPvE,FLAG_KEYS,battleState,activation,condFactor, augment, versions, rateItems, rateArks, buildTeam, RACES, RACE_GROUP, ROLE, ALL_MODES, availableModes, ES, ELES, makeDB, build, canEquip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LCE = api;
})(typeof window !== 'undefined' ? window : globalThis);
