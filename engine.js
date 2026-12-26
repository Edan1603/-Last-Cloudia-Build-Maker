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
        if(res.length>1)for(const [trait,desc] of r.unit.tr||[]){
          if(/give all allies|all allies'|give other allies|give all enemies/i.test(desc))notes.push(r.unit.n+' · '+trait+' — '+desc);
        }
        if(r.unit.n==='Emperor Lelouch'&&res.some(x=>x!==r&&x.els.includes('Light')))notes.push('Lelouch reduce la resistencia a Luz para el equipo.');
      }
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

  const api = { roleMerit,pickCrest,AUTO_KEYS,inferPvE,FLAG_KEYS,battleState,activation,condFactor, augment, versions, rateItems, rateArks, buildTeam, RACES, RACE_GROUP, ROLE, ALL_MODES, availableModes, ES, ELES, makeDB, build, canEquip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LCE = api;
})(typeof window !== 'undefined' ? window : globalThis);
