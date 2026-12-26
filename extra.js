/* Pestañas Jefes, Comunidad y Herramientas, perfil, tutorial y novedades. Usa window.APP (app.js). */
(function () {
  const VERSION = 10;
  const CHANGES = [
    [10,'2026-12-26',{es:'Equipos por sinergias y escenario. Se comparan combinaciones e intercambios entre escuadrones según objetivos, raza, duración, oleadas, roles y pasivas. Insight por personaje, destinatarios estimados y catálogo consultable. Eris distingue el bono mágico aleatorio del escudo por INT.',en:'Scenario-based team search, party effects, squad swaps, optional Insight and a searchable passive catalog. Separate Eris shield and random magic bonus.',pt:'Busca de equipes por cenário e sinergia, trocas entre grupos, Insight opcional e catálogo de passivas. Escudo e bônus mágico de Eris separados.'}],
    [9,'2026-12-26',{es:'Equipos manuales o automáticos con tu colección, objetivo de combate, oleadas, ajustes de jefe y arcas únicas. Revisión de condiciones de habilidades, SC y roles de Labyreth y Lelouch. Análisis plegable.',en:'Automatic teams, unique arks, encounter settings, skill conditions, roles and collapsible analysis.',pt:'Equipes automáticas, arcas únicas, ajustes de combate, condições de habilidades, funções e análise recolhível.'}],
    [8, '2026-12-26', {
      es: 'Arcas, crestas y habilidades por rol. El buscador de arcas y la build automática usan la misma puntuación. Las crestas se comparan por estadísticas fijas y hasta tres rasgos posibles según elemento, armas, debilidad y límite de daño. Las habilidades se priorizan según el objetivo del combate dentro de tus SC y FSS.',
      en: 'Arks, crests and skills by role. Ark search and automatic builds share a scoring system. Crest rankings use fixed stats and up to three possible traits based on element, weapons, weakness and damage cap. Skill priorities follow the battle goal within SC and FSS limits.',
      pt: 'Arcas, cristas e habilidades por função. A busca de arcas e a build automática usam a mesma pontuação. As cristas são comparadas por atributos fixos e até três características possíveis conforme elemento, armas, fraqueza e limite de dano. As habilidades respeitam o objetivo da batalha e os limites de SC e FSS.'
    }],
    [7, '2026-12-26', {
      es: 'Equipo por rol y escenario. El generador compara armas, accesorios y prendas según el tipo de daño, la velocidad de lanzamiento, el consumo de MP y la supervivencia. En builds de daño mágico puro, el SCT deja de penalizar accesorios. Los buffs aleatorios se ponderan por separado. También se incorporaron los perfiles PvE, nueve escenarios y el análisis automático de condiciones con ajustes opcionales.',
      en: 'Gear scoring now considers role, damage type, casting speed, MP costs and survival. Pure spell damage builds ignore SCT penalties. Random buffs receive separate weights. This release also includes PvE profiles, nine scenarios and automatic condition checks with optional overrides.',
      pt: 'O equipamento agora considera função, tipo de dano, velocidade de conjuração, custo de MP e sobrevivência. Builds de dano mágico puro ignoram penalidades de SCT. Bônus aleatórios têm pesos próprios. Inclui perfis PvE, nove cenários e análise automática com ajustes opcionais.'
    }],
    [6, '2026-12-18', { es: 'Stats más reales: suman las pasivas del tablero, los rasgos (y los que multiplican solo el arma) y una fila En combate con buffs y efectos con condición.', en: 'More realistic stats: board passives and traits (including weapon-only multipliers) are counted, plus an In battle row with buffs and conditional effects.', pt: 'Stats mais reais: somam as passivas do tabuleiro, os traços (e os que multiplicam só a arma) e uma linha Em combate com buffs e efeitos com condição.' }],
    [5, '2026-12-17', { es: 'En cada pieza: "Buscar otra…" para elegir cualquier arma, armadura, accesorio o arca, incluso de otro tipo o que no tengas.', en: 'On every piece: "Search another…" to pick any weapon, armor, accessory or ark, even another type or one you don\'t own.', pt: 'Em cada peça: "Buscar outra…" para escolher qualquer arma, armadura, acessório ou arca, até de outro tipo ou que você não tem.' }],
    [4, '2026-12-17', { es: 'Insight solo en los personajes que lo tienen; botón de tema claro u oscuro; mantener apretado Modo experto explica la diferencia; instrucciones en portugués; stats finales siempre visibles.', en: 'Insight only for units that have it; light or dark theme button; long-press Expert mode to see the difference; instructions in Portuguese; final stats always shown.', pt: 'Insight só nos personagens que têm; botão de tema claro ou escuro; segure Modo experiente para ver a diferença; instruções em português; stats finais sempre visíveis.' }],
    [3, '2026-12-17', { es: 'Stats finales, cómo jugarla, potencia y variantes; farmeo; no usar piezas de otra build; favoritos, etiquetas, notas y versiones; jefes, galería, encuestas y herramientas; portugués; tutorial; modo principiante; letra grande y contraste; respaldo en archivo; compartir equipos; comparar con un amigo; perfil; cafecito.', en: 'Final stats, how to play, power and variants; farming; avoid pieces of another build; favorites, tags, notes and versions; bosses, gallery, polls and tools; Portuguese; tutorial; beginner mode; big text and contrast; file backup; team sharing; compare with a friend; profile; donations.', pt: 'Stats finais, como jogar, potência e variantes; farm; não usar peças de outra build; favoritos, etiquetas, notas e versões; chefes, galeria, enquetes e ferramentas; português; tutorial; modo iniciante; letra grande e contraste; backup em arquivo; compartilhar equipes; comparar com um amigo; perfil; doações.' }],
    [2, '2026-12-17', { es: 'Sustitutos y por qué, fijar y editar, guardar, comparar, equipos y escuadrones, respaldo corto con QR, link e imagen, inglés y pruebas automáticas.', en: 'Substitutes and reasons, locking and editing, saving, comparing, teams and squads, short backup with QR, link and image, English and automatic tests.', pt: 'Substitutos e motivos, fixar e editar, salvar, comparar, equipes e esquadrões, backup curto com QR, link e imagem, inglês e testes automáticos.' }],
    [1, '2026-12-17', { es: 'Primera versión: colección, armado de builds, enfoque y enemigo, 7 elementos.', en: 'First version: collection, build maker, focus and enemy, 7 elements.', pt: 'Primeira versão: coleção, montagem de builds, foco e inimigo, 7 elementos.' }]
  ];
  const X = {
    es: {
      bossHint: 'Guardá los jefes que peleás (jefe común, Forbidden, Torre o gremio) con su raza, elemento y tipo de daño. Con un toque armás el equipo contra cada uno.',
      bName: 'Nombre del jefe', bCat: 'Dónde', cats: { boss: 'Jefe', forbidden: 'Forbidden', tower: 'Torre', guild: 'Gremio' }, bRoom: 'Sala, piso o día', bNotes: 'Estrategia y notas', bAdd: 'Guardar jefe', bTeam: 'Armar equipo contra este jefe', bDel: 'Borrar', bNone: 'Todavía no guardaste jefes.',
      galH: 'Galería de builds', galP: 'Builds que publicó la gente. Votá en GitHub con 👍 si te funcionó y 👎 si no (necesitás una cuenta de GitHub, es gratis). Para publicar la tuya, armala y tocá "Publicar en la galería".', galLoad: 'Cargando la galería…', galFail: 'No se pudo cargar la galería (GitHub limita las consultas: probá en un rato).', galEmpty: 'Todavía no hay builds publicadas. ¡Publicá la primera!', galOpen: 'Abrir', galVote: 'Votar en GitHub', galFilter: 'Filtrar por personaje…',
      usedH: 'Lo más usado en la galería', usedArks: 'Arcas', usedItems: 'Equipo', usedSkills: 'Habilidades',
      pollH: 'Encuestas: dudas del juego', pollP: 'Si lo probaste en el juego, votá con 👍 (sí) o 👎 (no) en GitHub.', pollEmpty: 'No hay encuestas abiertas.',
      helpH: 'Cómo ayudar', helpP: 'Probá las dudas del juego y votá, reportá builds que están mal con "Reportar un error", publicá tus builds en la galería, ayudá a traducir o invitá un cafecito.', thanks: 'Gracias a quienes publicaron builds',
      rankH: 'A quién subir', rankP: 'Tus personajes ordenados por potencia en su mejor rol, con tu colección. "Con 130 SC" dice cuántas habilidades suma si le subís el SC.', rankGo: 'Calcular', rankMore: n => `+${n} habilidades con 130 SC`,
      calcH: 'Calculadora de tiradas', rate: 'Probabilidad por tirada (%)', pulls: 'Tiradas', cost: 'Costo por tirada (gemas)', calcOut: (p, c) => `Probabilidad de sacarlo al menos una vez: ${p}% · Costo: ${c} gemas.`, calcNeed: (a, b, c) => `Para tener 50%: ${a} tiradas · 90%: ${b} · 99%: ${c}.`,
      gloH: 'Glosario', friendH: 'Comparar con un amigo', profH: 'Tu perfil', profP: 'Un link para mostrar tu colección y tus builds guardadas.', profView: 'Perfil compartido', profCmp: 'Comparar con mi colección',
      tut: ['Primero marcá lo que tenés: personajes, arcas, equipo y crestas. Se guarda en este navegador.', 'En "Armar build" escribí el personaje (alcanza con una parte del nombre) y elegí el rol.', 'La página arma arca, equipo, cresta y habilidades; podés cambiar cualquier pieza por un sustituto.', 'En "Equipo" armás grupos completos, y en "Respaldo" guardás tu colección para no perderla.'],
      next: 'Siguiente', skip: 'Saltar', done: 'Listo', newsH: 'Novedades', ver: n => `Versión ${n}`
    },
    en: {
      bossHint: 'Save the bosses you fight (regular, Forbidden, Tower or guild) with their type, element and damage type. One tap builds the team against each.',
      bName: 'Boss name', bCat: 'Where', cats: { boss: 'Boss', forbidden: 'Forbidden', tower: 'Tower', guild: 'Guild' }, bRoom: 'Room, floor or day', bNotes: 'Strategy and notes', bAdd: 'Save boss', bTeam: 'Build a team against this boss', bDel: 'Delete', bNone: 'No bosses saved yet.',
      galH: 'Build gallery', galP: 'Builds posted by players. Vote on GitHub with 👍 if it worked and 👎 if not (needs a free GitHub account). To post yours, build it and tap "Publish to gallery".', galLoad: 'Loading the gallery…', galFail: "Couldn't load the gallery (GitHub limits requests: try again later).", galEmpty: 'No builds posted yet. Post the first one!', galOpen: 'Open', galVote: 'Vote on GitHub', galFilter: 'Filter by unit…',
      usedH: 'Most used in the gallery', usedArks: 'Arks', usedItems: 'Gear', usedSkills: 'Skills',
      pollH: 'Polls: game questions', pollP: 'If you tested it in game, vote 👍 (yes) or 👎 (no) on GitHub.', pollEmpty: 'No open polls.',
      helpH: 'How to help', helpP: 'Test the open questions and vote, report wrong builds with "Report a mistake", post your builds, help translate or buy a coffee.', thanks: 'Thanks to everyone who posted builds',
      rankH: 'Who to level up', rankP: 'Your units ranked by power in their best role, with your collection. "With 130 SC" says how many skills it gains if you raise its SC.', rankGo: 'Calculate', rankMore: n => `+${n} skills with 130 SC`,
      calcH: 'Pull calculator', rate: 'Chance per pull (%)', pulls: 'Pulls', cost: 'Cost per pull (gems)', calcOut: (p, c) => `Chance to get it at least once: ${p}% · Cost: ${c} gems.`, calcNeed: (a, b, c) => `For 50%: ${a} pulls · 90%: ${b} · 99%: ${c}.`,
      gloH: 'Glossary', friendH: 'Compare with a friend', profH: 'Your profile', profP: 'A link that shows your collection and saved builds.', profView: 'Shared profile', profCmp: 'Compare with my collection',
      tut: ['First mark what you own: units, arks, gear and crests. It is saved in this browser.', 'In "Make a build" type the unit (part of the name is enough) and pick the role.', 'The page picks ark, gear, crest and skills; you can swap any piece for a substitute.', 'In "Team" you build full squads, and in "Backup" you keep your collection safe.'],
      next: 'Next', skip: 'Skip', done: 'Done', newsH: "What's new", ver: n => `Version ${n}`
    },
    pt: {
      bossHint: 'Salve os chefes que você enfrenta (comum, Forbidden, Torre ou guilda) com raça, elemento e tipo de dano. Com um toque monta a equipe contra cada um.',
      bName: 'Nome do chefe', bCat: 'Onde', cats: { boss: 'Chefe', forbidden: 'Forbidden', tower: 'Torre', guild: 'Guilda' }, bRoom: 'Sala, andar ou dia', bNotes: 'Estratégia e notas', bAdd: 'Salvar chefe', bTeam: 'Montar equipe contra este chefe', bDel: 'Apagar', bNone: 'Você ainda não salvou chefes.',
      galH: 'Galeria de builds', galP: 'Builds publicadas pelos jogadores. Vote no GitHub com 👍 se funcionou e 👎 se não (precisa de conta grátis no GitHub). Para publicar a sua, monte e toque em "Publicar na galeria".', galLoad: 'Carregando a galeria…', galFail: 'Não foi possível carregar a galeria (o GitHub limita as consultas).', galEmpty: 'Ainda não há builds publicadas.', galOpen: 'Abrir', galVote: 'Votar no GitHub', galFilter: 'Filtrar por personagem…',
      usedH: 'Mais usados na galeria', usedArks: 'Arcas', usedItems: 'Equipamento', usedSkills: 'Habilidades',
      pollH: 'Enquetes: dúvidas do jogo', pollP: 'Se você testou no jogo, vote 👍 (sim) ou 👎 (não) no GitHub.', pollEmpty: 'Não há enquetes abertas.',
      helpH: 'Como ajudar', helpP: 'Teste as dúvidas e vote, reporte builds erradas, publique suas builds, ajude a traduzir ou pague um café.', thanks: 'Obrigado a quem publicou builds',
      rankH: 'Quem evoluir', rankP: 'Seus personagens ordenados por potência na melhor função. "Com 130 SC" diz quantas habilidades ganha se subir o SC.', rankGo: 'Calcular', rankMore: n => `+${n} habilidades com 130 SC`,
      calcH: 'Calculadora de tiragens', rate: 'Chance por tiragem (%)', pulls: 'Tiragens', cost: 'Custo por tiragem (gemas)', calcOut: (p, c) => `Chance de tirar pelo menos uma vez: ${p}% · Custo: ${c} gemas.`, calcNeed: (a, b, c) => `Para 50%: ${a} tiragens · 90%: ${b} · 99%: ${c}.`,
      gloH: 'Glossário', friendH: 'Comparar com um amigo', profH: 'Seu perfil', profP: 'Um link que mostra sua coleção e builds salvas.', profView: 'Perfil compartilhado', profCmp: 'Comparar com a minha coleção',
      tut: ['Primeiro marque o que você tem: personagens, arcas, equipamento e brasões.', 'Em "Montar build" digite o personagem e escolha a função.', 'A página escolhe arca, equipamento, brasão e habilidades; você pode trocar qualquer peça.', 'Em "Equipe" você monta grupos, e em "Backup" guarda a coleção.'],
      next: 'Próximo', skip: 'Pular', done: 'Pronto', newsH: 'Novidades', ver: n => `Versão ${n}`
    }
  };
  const GLO = {
    es: [['Break', 'Romper la guardia del jefe: queda aturdido y recibe mucho más daño un rato.'], ['SC', 'Puntos para equipar habilidades de arca. Cada personaje tiene un máximo (70 a 130).'], ['SCT', 'Tiempo de recarga de las técnicas. "Recarga de técnicas" la acelera.'], ['Tope de daño (cap)', 'El máximo de daño por golpe. Si llegás al tope, sumar más daño no sirve: hace falta subir el tope (Breakthrough).'], ['Phaser', 'Magias que suben stats a todo el grupo (Brave Phaser = STR, Aura Phaser = INT).'], ['Killer / Slayer / Geyser / Buster', 'Habilidades anti-raza: más daño contra una raza de enemigo.'], ['No acumulable (重)', 'Magia que no se suma con otras iguales: solo cuenta una.'], ['Insight', 'Mejora del personaje que da habilidades extra al desbloquearla.'], ['Decoy / revivir', 'Efectos que te salvan de caer una vez.'], ['Guard', 'Bloqueo que reduce mucho el daño de un golpe.'], ['Dual Wield', 'Permite llevar dos armas en lugar de armadura.']],
    en: [['Break', "Breaking the boss's guard: it is stunned and takes much more damage for a while."], ['SC', 'Points to equip ark skills. Each unit has a maximum (70 to 130).'], ['SCT', 'Skill cooldown. "Skill recharge" speeds it up.'], ['Damage cap', 'Maximum damage per hit. At the cap, more damage does nothing: raise the cap (Breakthrough).'], ['Phaser', 'Spells that raise stats for the whole party (Brave Phaser = STR, Aura Phaser = INT).'], ['Killer / Slayer / Geyser / Buster', 'Anti-type skills: more damage against one enemy type.'], ['Non-stacking (重)', "Magic that doesn't stack with the same kind: only one counts."], ['Insight', 'Unit upgrade that grants extra skills when unlocked.'], ['Decoy / revive', 'Effects that save you from falling once.'], ['Guard', 'Block that greatly reduces one hit.'], ['Dual Wield', 'Lets the unit use two weapons instead of armor.']]
  };
  GLO.pt = GLO.es;
  let A;
  const x = k => (X[I18N.lang] || X.es)[k];
  const $ = id => document.getElementById(id);
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${A.esc(b)}</option>`).join('')}</select>`;

  // ---------- jefes ----------
  function renderBoss() {
    const S = A.S, e = A.esc, t = A.t;
    S.bosses = S.bosses || [];
    const ELX = ['Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark', 'None'];
    $('bossUI').innerHTML = `<div class="pick">
      <label>${e(x('bName'))}<input id="bN"></label>
      <label>${e(x('bCat'))}${sel('bC', Object.entries(x('cats')), 'boss')}</label>
      <label>${e(x('bRoom'))}<input id="bR"></label>
      <label>${e(t('enemyRace'))}${sel('bRa', [['', t('dunno')], ...LCE.RACES.map(r => [r, I18N.race(r)])], '')}</label>
      <label>${e(t('enemyEl'))}${sel('bE', [['', t('dunno')], ...ELX.map(z => [z, I18N.el(z, LCE)])], '')}</label>
      <label>${e(t('hitsWith'))}${sel('bT', [['', t('dunno')], ['ph', t('phys')], ['mg', t('magic')], ['both', t('both')]], '')}</label>
      <label style="grid-column:1/-1">${e(x('bNotes'))}<textarea id="bNo" rows="2" style="border:2px solid var(--line);border-radius:10px;background:var(--bg);padding:8px"></textarea></label>
      <button class="main" id="bAdd">${e(x('bAdd'))}</button></div>
      <div id="bList" style="margin-top:14px">${S.bosses.length ? '' : `<p class="count">${e(x('bNone'))}</p>`}${Object.keys(x('cats')).map(c => { const l = S.bosses.map((b, k) => [b, k]).filter(([b]) => b.cat === c); return l.length ? `<h3 style="margin-top:12px">${e(x('cats')[c])}</h3>` + l.map(([b, k]) => `<div class="card"><b>${e(b.name)}</b>${b.room ? ' · ' + e(b.room) : ''}<p class="count">${[b.race && I18N.race(b.race), b.el && I18N.el(b.el, LCE), b.type && t(b.type === 'ph' ? 'phys' : b.type === 'mg' ? 'magic' : 'both')].filter(Boolean).map(e).join(' · ')}</p>${b.notes ? `<p>${e(b.notes)}</p>` : ''}<div class="bar"><button class="sm main" data-bt="${k}">${e(x('bTeam'))}</button><button class="sm" data-bd="${k}">${e(x('bDel'))}</button></div></div>`).join('') : ''; }).join('')}</div>`;
    $('bAdd').onclick = () => { const n = $('bN').value.trim(); if (!n) return; S.bosses.push({ name: n, cat: $('bC').value, room: $('bR').value.trim(), race: $('bRa').value, el: $('bE').value, type: $('bT').value, notes: $('bNo').value.trim() }); A.save(); renderBoss(); };
    $('bList').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.bd) { S.bosses.splice(+b.dataset.bd, 1); A.save(); renderBoss(); return; }
      const bo = S.bosses[+b.dataset.bt]; if (!bo) return;
      $('trace').value = bo.race || ''; $('teel').value = bo.el || ''; $('tetype').value = bo.type || '';
      location.hash = '#equipo'; setTimeout(() => $('tgo').click(), 50);
    };
  }

  // ---------- comunidad (GitHub Issues del repo) ----------
  const API = 'https://api.github.com/repos/Edan1603/-Last-Cloudia-Build-Maker/issues?state=open&per_page=100';
  async function getIssues() {
    try { const c = JSON.parse(sessionStorage.getItem('lc-iss') || 'null'); if (c && Date.now() - c.t < 5 * 60e3) return c.d; } catch (e) {}
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw new Error('gh');
    const d = (await r.json()).map(i => ({ title: i.title, body: i.body || '', url: i.html_url, user: i.user && i.user.login, up: (i.reactions || {})['+1'] || 0, down: (i.reactions || {})['-1'] || 0, labels: (i.labels || []).map(l => l.name) }));
    try { sessionStorage.setItem('lc-iss', JSON.stringify({ t: Date.now(), d })); } catch (e) {}
    return d;
  }
  async function renderComm() {
    const e = A.esc;
    $('commUI').innerHTML = `<div class="card"><h3>${e(x('galH'))}</h3><p class="count">${e(x('galP'))}</p><input type="search" id="gF" placeholder="${e(x('galFilter'))}" style="width:100%;min-height:40px;border:2px solid var(--line);border-radius:10px;background:var(--bg);padding:0 10px;margin-bottom:10px"><div id="gal" class="gal"><p class="count">${e(x('galLoad'))}</p></div></div>
      <div class="card"><h3>${e(x('usedH'))}</h3><div id="used" class="cols"></div></div>
      <div class="card"><h3>${e(x('pollH'))}</h3><p class="count">${e(x('pollP'))}</p><div id="polls"></div></div>
      <div class="card"><h3>${e(x('helpH'))}</h3><p>${e(x('helpP'))}</p><p><a href="https://github.com/Edan1603/-Last-Cloudia-Build-Maker/issues" target="_blank" rel="noopener">GitHub Issues</a> · <a href="https://cafecito.app/panel-interfaz12" target="_blank" rel="noopener">Cafecito</a></p><p class="count" id="thanks"></p></div>`;
    let iss;
    try { iss = await getIssues(); } catch (er) { $('gal').innerHTML = `<p class="count">${e(x('galFail'))}</p>`; return; }
    const builds = [];
    for (const i of iss.filter(i => /^\[Build\]/i.test(i.title))) { const m = i.body.match(/lcb:([A-Za-z0-9_-]+)/); let p = null; if (m) { try { p = await A.unpack(m[1]); } catch (er) {} } builds.push({ ...i, code: m && m[1], p }); }
    builds.sort((a, b) => (b.up - b.down) - (a.up - a.down));
    const draw = () => {
      const f = A.norm($('gF').value);
      const l = builds.filter(b => !f || A.norm(b.title).includes(f));
      $('gal').innerHTML = l.length ? l.map(b => `<div class="card" style="margin:0"><b>${e(b.title.replace(/^\[Build\]\s*/i, ''))}</b><p class="count">👍 ${b.up} · 👎 ${b.down}${b.user ? ' · @' + e(b.user) : ''}</p>${b.p ? `<small>${e(b.p.ark || '')} · ${e(b.p.w1 || '')}</small>` : ''}<div class="bar" style="margin-top:6px">${b.code ? `<a class="sm" href="#b=${e(b.code)}">${e(x('galOpen'))}</a>` : ''}<a class="sm" href="${e(b.url)}" target="_blank" rel="noopener">${e(x('galVote'))}</a></div></div>`).join('') : `<p class="count">${e(x('galEmpty'))}</p>`;
    };
    $('gF').oninput = draw; draw();
    const cnt = { a: {}, i: {}, s: {} };
    for (const b of builds) if (b.p) { const w = 1 + Math.max(0, b.up - b.down); if (b.p.ark) cnt.a[b.p.ark] = (cnt.a[b.p.ark] || 0) + w; for (const it of [b.p.w1, b.p.w2, b.p.ar, ...(b.p.acc || [])].filter(Boolean)) cnt.i[it] = (cnt.i[it] || 0) + w; for (const [n] of b.p.sk || []) cnt.s[n] = (cnt.s[n] || 0) + w; }
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `<li>${e(n)} <small class="count">(${c})</small></li>`).join('') || '<li>—</li>';
    $('used').innerHTML = `<div><b>${e(x('usedArks'))}</b><ol>${top(cnt.a)}</ol></div><div><b>${e(x('usedItems'))}</b><ol>${top(cnt.i)}</ol></div><div><b>${e(x('usedSkills'))}</b><ol>${top(cnt.s)}</ol></div>`;
    const polls = iss.filter(i => /^\[Encuesta\]/i.test(i.title));
    $('polls').innerHTML = polls.length ? polls.map(p => `<div class="bar"><span>${e(p.title.replace(/^\[Encuesta\]\s*/i, ''))} <small class="count">👍 ${p.up} · 👎 ${p.down}</small></span><a class="sm" href="${e(p.url)}" target="_blank" rel="noopener">${e(x('galVote'))}</a></div>`).join('') : `<p class="count">${e(x('pollEmpty'))}</p>`;
    const users = [...new Set(builds.map(b => b.user).filter(Boolean))];
    $('thanks').textContent = users.length ? x('thanks') + ': ' + users.map(u => '@' + u).join(', ') : '';
  }

  // ---------- herramientas ----------
  function renderTools() {
    const e = A.esc, t = A.t;
    const glo = GLO[I18N.lang] || GLO.es;
    $('toolsUI').innerHTML = `<div class="card"><h3>${e(x('rankH'))}</h3><p class="count">${e(x('rankP'))}</p><button class="main sm" id="rkGo">${e(x('rankGo'))}</button><div id="rk" class="scroll"></div></div>
      <div class="card"><h3>${e(x('calcH'))}</h3><div class="pick"><label>${e(x('rate'))}<input id="cR" type="number" step="0.01" value="1"></label><label>${e(x('pulls'))}<input id="cP" type="number" value="100"></label><label>${e(x('cost'))}<input id="cC" type="number" value="300"></label></div><p id="cO"></p><p id="cN" class="count"></p></div>
      <div class="card"><h3>${e(x('friendH'))}</h3><textarea id="frC" rows="3" placeholder="${e(t('friendPh'))}" style="width:100%;border:2px solid var(--line);border-radius:10px;background:var(--bg);padding:8px"></textarea><button class="sm" id="frGo" style="margin-top:6px">${e(t('friendGo'))}</button><div id="frO" class="cols"></div></div>
      <div class="card"><h3>${e(x('profH'))}</h3><p class="count">${e(x('profP'))}</p><button class="sm" id="pfGo">${e(t('profileLink'))}</button> <span id="pfM" class="count"></span></div>
      <div class="card"><h3>${e(x('gloH'))}</h3><dl>${glo.map(([a, b]) => `<dt><b>${e(a)}</b></dt><dd style="margin:0 0 8px">${e(b)}</dd>`).join('')}</dl></div>`;
    const calc = () => { const p = Math.max(0, Math.min(100, +$('cR').value)) / 100, n = Math.max(0, +$('cP').value | 0), c = +$('cC').value || 0;
      const pr = (1 - Math.pow(1 - p, n)) * 100; $('cO').textContent = x('calcOut')(pr.toFixed(1), (n * c).toLocaleString());
      const need = q => p > 0 ? Math.ceil(Math.log(1 - q) / Math.log(1 - p)) : '∞'; $('cN').textContent = x('calcNeed')(need(.5), need(.9), need(.99)); };
    ['cR', 'cP', 'cC'].forEach(id => $(id).oninput = calc); calc();
    $('rkGo').onclick = () => {
      const S = A.S, DB = A.DB, own = A.own();
      const rows = Object.keys(S.u).map(n => DB.unitBy.get(n)).filter(Boolean).map(U => {
        const sc = (S.u[U.n] && S.u[U.n].sc) || 100;
        const best = U.modes.slice(0, 2).map(m => [m, LCE.build(DB, U.n, m, own, { sc })]).sort((a, b) => b[1].power - a[1].power)[0];
        const r = best[1], cut = 0;
        return [U, best[0], r.power, cut, sc];
      }).sort((a, b) => b[2] - a[2]);
      $('rk').innerHTML = `<table><thead><tr><th>#</th><th>${e(t('unit'))}</th><th>${e(t('role'))}</th><th class="num">${e(t('power'))}</th><th>SC</th></tr></thead><tbody>${rows.map(([U, m, p, c, sc], k) => `<tr><td>${k + 1}</td><td>${U.els.map(A.elDot).join('')}${e(U.n)}</td><td>${e(I18N.role(m, LCE))}</td><td class="num">${p}</td><td>${sc}${c ? ' · <small>' + e(x('rankMore')(c)) + '</small>' : ''}</td></tr>`).join('')}</tbody></table>`;
    };
    $('frGo').onclick = async () => {
      let f; try { f = await A.importAny($('frC').value); } catch (er) { $('frO').textContent = t('codeBad'); return; }
      const S = A.S, DB = A.DB;
      const nameI = id => (DB.itemBy.get(id) || [0, id])[1];
      const diff = (a, b) => a.filter(z => !b.includes(z));
      const mineU = Object.keys(S.u), theirU = Object.keys(f.u);
      const box = (h, u, a, i) => `<div><b>${e(h)}</b><p><small>${e(t('units'))} (${u.length}): ${e(u.join(', ') || '—')}</small></p><p><small>${e(t('arks'))} (${a.length}): ${e(a.join(', ') || '—')}</small></p><p><small>${e(t('gear'))} (${i.length}): ${e(i.map(nameI).join(', ') || '—')}</small></p></div>`;
      $('frO').innerHTML = box(t('friendHas'), diff(theirU, mineU), diff(f.a, S.a), diff(f.i, S.i)) + box(t('youHave'), diff(mineU, theirU), diff(S.a, f.a), diff(S.i, f.i));
    };
    $('pfGo').onclick = async () => {
      const S = A.S;
      const prof = { c: await A.collCode(), fav: Object.keys(S.fav || {}), b: S.saved.slice(0, 12).map(s => [s.name, s.res ? s.res.text : '']) };
      const link = location.href.split('#')[0] + '#p=' + (await A.pack(prof));
      try { await navigator.clipboard.writeText(link); $('pfM').textContent = A.t('shareOk'); } catch (er) { prompt('', link); }
    };
  }
  async function showProfile(code) {
    const e = A.esc, t = A.t;
    let p; try { p = await A.unpack(code); } catch (er) { return; }
    const col = await A.importAny(p.c);
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div><h3>${e(x('profView'))}</h3><p class="count">${e(t('totals', Object.keys(col.u).length, col.a.length, col.i.length, col.c.length))}</p>${p.fav.length ? `<p>★ ${e(p.fav.join(', '))}</p>` : ''}${p.b.map(([n, txt]) => `<details class="box"><summary>${e(n)}</summary><pre style="white-space:pre-wrap">${e(txt)}</pre></details>`).join('')}<div class="bar" style="margin-top:10px"><button class="sm" id="pfCmp">${e(x('profCmp'))}</button><button class="sm" id="pfCl">${e(t('close'))}</button></div></div>`;
    document.body.appendChild(m);
    m.onclick = ev => { if (ev.target === m || ev.target.id === 'pfCl') m.remove(); if (ev.target.id === 'pfCmp') { m.remove(); location.hash = '#herramientas'; setTimeout(() => { $('frC').value = p.c; $('frGo').click(); }, 100); } };
  }

  // ---------- tutorial y novedades ----------
  function tutorial(step) {
    const S = A.S, steps = x('tut'), views = ['#coleccion', '#armar', '#armar', '#equipo'];
    let el = $('tutBox'); if (el) el.remove();
    if (step >= steps.length) { S.tutDone = 1; A.save(); return; }
    location.hash = views[step];
    el = document.createElement('div'); el.id = 'tutBox'; el.className = 'tut';
    el.innerHTML = `<p><b>${step + 1}/${steps.length}</b> ${A.esc(steps[step])}</p><div class="bar"><button class="main sm" id="tutN">${A.esc(step === steps.length - 1 ? x('done') : x('next'))}</button><button class="sm" id="tutS">${A.esc(x('skip'))}</button></div>`;
    document.body.appendChild(el);
    $('tutN').onclick = () => tutorial(step + 1);
    $('tutS').onclick = () => { el.remove(); S.tutDone = 1; A.save(); };
  }
  function news() {
    const lang = I18N.lang, S = A.S;
    let card = $('newsCard'); if (card) card.remove();
    card = document.createElement('div'); card.id = 'newsCard'; card.className = 'card';
    card.innerHTML = `<h3>${A.esc(x('newsH'))}</h3>` + CHANGES.map(([v, d, txt]) => `<p><b>${A.esc(x('ver')(v))}</b> <small class="count">${d}</small><br>${A.esc(txt[lang] || txt.es)}</p>`).join('');
    $('v-info').prepend(card);
    const a = document.querySelector('#nav a[data-v=info]');
    if (a && (S.seenVer || 0) < VERSION && !a.querySelector('.badge')) a.insertAdjacentHTML('beforeend', '<span class="badge">new</span>');
    if (location.hash === '#info') { S.seenVer = VERSION; A.save(); const b = a && a.querySelector('.badge'); if (b) b.remove(); }
  }

  function renderAll() { renderBoss(); renderTools(); news(); if (location.hash === '#comunidad') renderComm(); }
  window.addEventListener('lc-ready', () => {
    A = window.APP;
    renderAll();
    if (!A.S.tutDone && !Object.keys(A.S.u).length) setTimeout(() => tutorial(0), 600);
    if (location.hash.startsWith('#p=')) { const c = location.hash.slice(3); history.replaceState(null, '', location.pathname + '#coleccion'); A.route(); showProfile(c); }
  });
  window.addEventListener('lc-lang', () => { if (A) renderAll(); });
  window.addEventListener('hashchange', () => {
    if (!A) return;
    if (location.hash === '#comunidad') renderComm();
    if (location.hash === '#info') news();
    if (location.hash.startsWith('#p=')) { const c = location.hash.slice(3); history.replaceState(null, '', location.pathname + '#coleccion'); A.route(); showProfile(c); }
  });
})();
