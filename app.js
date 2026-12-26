/* Armador de builds · Last Cloudia — interfaz. Usa LCE (engine.js) e I18N (i18n.js). */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const T = I18N, t = (k, ...a) => T.t(k, ...a);
  const ELX = ['Fire', 'Ice', 'Earth', 'Thunder', 'Light', 'Dark', 'None'];
  const MODES = LCE.ALL_MODES;
  const modesFor = u => LCE.availableModes ? LCE.availableModes(u) : (u.modes || []);
  const KEY = 'lcbm1';
  let DB = null, KEYS = null, S = { u: {}, a: [], i: [], c: [], saved: [], team: null, lastBk: 0 };
  let kind = 'u', shown = 150, cur = [], role = null, curUnit = null, lock = {}, last = null, pinned = null, ver = 0, verKey = '';
  const scenarios=['BOSS_SHORT','BOSS_LONG_MANUAL','BOSS_LONG_AUTO','MULTI_WAVE','TOWER','FARMING','BREAK_SPECIALIST','TIME_ATTACK','SOLO_CHALLENGE'];
  const fields=['broken','weak','nonstack','external','adds','finalBoss','loot','noAura'];
  const labels={
    en:'Combat scenario|Short boss battle|Long boss · Manual|Long boss · Auto|Multiple waves|Tower of Trials|Farming|Break specialist|Time attack|Solo challenge|Combat settings|Target in Break or Faint|Elemental weakness confirmed|Nonstacking magic|External MP recovery|Additional enemies|Final boss|Prioritize loot|Disable Magic Aura|Optimized Build|Your collection|Mixed collection|Full database|PvE only. Recommendations depend on the encounter, gear and team. Scores are estimates.|Base MP cost per cast|Casts before recovery|Estimated MP|No confirmed passive MP recovery|Passive MP recovery|Manual attacks|Between waves|Staff + robe|Active|Inactive|Check automatic spell selection and stance.|Available SC|MP from external support|MP from kills|Break requires a suitable role.|Base cost before Magic Aura. Excludes other modifiers and regeneration.|Missing from your collection',
    es:'Escenario de combate|Jefe corto|Jefe largo · Manual|Jefe largo · Automático|Muchas oleadas|Torre de las Pruebas|Farmeo|Especialista en Break|Contrarreloj|Desafío en solitario|Ajustes del combate|Enemigo en Break o Faint|Debilidad elemental confirmada|Magia no acumulable|Recuperación externa de MP|Enemigos adicionales|Jefe final|Priorizar objetos|Desactivar Magic Aura|Build optimizada|Tu colección|Colección mixta|Catálogo completo|Solo PvE. Las recomendaciones dependen del combate, el equipo y los aliados. Las puntuaciones son estimaciones.|Coste base de MP por lanzamiento|Lanzamientos antes de recuperar MP|MP estimado|Sin regeneración pasiva de MP confirmada|Regeneración pasiva de MP|Ataques normales manuales|Entre oleadas|Bastón + túnica|Activo|Inactivo|Verificá la postura y la magia que usa la IA.|SC libres|MP por apoyo externo|MP por bajas|Break requiere un rol compatible.|Coste previo a Magic Aura. Excluye otros modificadores y regeneración.|Fuera de tu colección',
    pt:'Cenário de combate|Chefe curto|Chefe longo · Manual|Chefe longo · Automático|Múltiplas ondas|Torre das Provações|Farm|Especialista em Break|Contra o relógio|Desafio solo|Opções de combate|Inimigo em Break ou Faint|Fraqueza elemental confirmada|Magia não acumulável|Recuperação externa de MP|Inimigos adicionais|Chefe final|Priorizar itens|Desativar Magic Aura|Build otimizada|Sua coleção|Coleção mista|Banco de dados completo|Apenas PvE. As recomendações dependem da batalha, equipamentos e aliados. Pontuações estimadas.|Custo base de MP por magia|Magias antes de recuperar MP|MP estimado|Sem regeneração passiva de MP confirmada|Regeneração passiva de MP|Ataques normais manuais|Entre ondas|Cajado + túnica|Ativo|Inativo|Confira a postura e a magia usadas pela IA.|SC livres|MP por suporte externo|MP por abates|Break requer uma função compatível.|Custo antes de Magic Aura. Exclui outros modificadores e regeneração.|Fora da sua coleção'
  };
  const pv=i=>(labels[T.lang]||labels.en).split('|')[i];
  const sceneName=o=>pv(1+Math.max(0,scenarios.indexOf(o?.scenario)));
  const lab=(es,en,pt)=>({es,en,pt}[T.lang]||en);
  const metrics={
    otherSpells:['Fysolophr · magias ofensivas de otros entre lanzamientos','Fysolophr · other attack spells between casts','Fysolophr · magias de outros entre ataques',10],
    hasTank:['Otro aliado atrae al enemigo (en equipos se detecta el tanque)','Ally tank','Aliado tanque',true],
    moving:['Movimiento continuo durante el combate','Continuous movement','Movimento contínuo',true],
    strictAuto:['Solo efectos comprobables y ajustes manuales','Verified conditions and manual overrides only','Somente condições verificáveis e ajustes manuais',true],
    fishHeld:['Peces en inventario · Game Master','Fish held · Game Master','Peixes · Game Master',9000],
    foodEnemy:['Enemigo · comida','Enemy food type','Tipo de alimento',['','Auto','Auto','Auto'],['tasty','Comestible','Tasty','Comestível'],['inedible','No comestible','Inedible','Não comestível']],
    battery:['Leena · batería SCT en curación','Leena · SCT battery in healing mode','Leena · bateria SCT em cura',true],
    rear:['Ataques por detrás','Rear attacks','Ataques por trás',true],
    s1Only:['Telestío · solo S1','Telestío · S1 only','Telestío · apenas S1',true],
    debuff:['Labyreth · priorizar debilitación','Labyreth · prioritize debuffs','Labyreth · priorizar debuffs',true],
    profilesOff:['Desactivar perfiles de la guía','Disable guide profiles','Desativar perfis do guia',true],
    rawHit:['Daño estimado antes del límite / golpe','Uncapped estimate per hit','Dano estimado antes do limite por golpe',1000000000],
    hitCap:['Límite de daño por golpe','Damage cap per hit','Limite de dano por golpe',1000000000],
    capState:['Frecuencia al límite de daño','Damage cap frequency','Frequência no limite de dano',['auto','Auto','Auto','Auto'],['never','Nunca','Never','Nunca'],['sometimes','A veces','Sometimes','Às vezes'],['often','Frecuente','Often','Frequente'],['always','Siempre','Always','Sempre']],
    seconds:['Duración (s)','Fight length (s)','Duração (s)',3600],
    magicCrit:['¿La magia puede hacer críticos?','Can spells crit?','A magia pode causar críticos?',['auto','Auto','Auto','Auto'],['yes','Sí','Yes','Sim'],['no','No','No','Não']],
    critBase:['Crítico previo (%)','Initial crit (%)','Crítico inicial (%)',100],
    castBase:['Velocidad de lanzamiento previa (%)','Initial casting speed (%)','Velocidade de conjuração inicial (%)',80],
    procPct:['Daño Pursuit por activación (%)','Pursuit per trigger (%)','Pursuit por ativação (%)',1000],
    iceRes:['Resistencia al hielo (%)','Ice resistance (%)','Resistência ao gelo (%)',100],
    interval:['Intervalo entre hechizos (s)','Cast interval (s)','Intervalo entre magias (s)',600],
    regenPct:['MP recuperado cada 10 s (%)','MP recovery per 10 s (%)','MP recuperado a cada 10 s (%)',100],
    regenFlat:['MP fijo cada 10 s','Flat MP per 10 s','MP fixo a cada 10 s',9999],
    buffTime:['Duración base de Lost Element (s)','Base Lost Element duration (s)','Duração base de Lost Element (s)',3600],
    extendOK:['Confirmé que Vell prolonga este buff','I verified Vell extends this buff','Confirmei que Vell prolonga este buff',true],
    antiReady:['Anti-Type ya activo contra esta raza','Anti-Type already active for this race','Anti-Type já ativo contra essa raça',true],
    elemWeak:['Lenius Unbound · debilidad base a fuego, hielo, tierra o rayo','Lenius Unbound · base weakness to fire, ice, earth or thunder','Lenius Unbound · fraqueza base a fogo, gelo, terra ou raio',true]
  };
  const observedKeys=["random","Atrophy","castTime","Demonplate","OrderToCharge","Fear","DT","Chocolat","OL","FoamDeluge","Decay","Wall","SandWeapon","SandWall","chance","Explode","evade","WitchTime","LockOn","critChance","consecutive","FixedTarget","Slayer","hits","Infinity","Recharge","StarsLull","CrossingSouls","slow","Exsanguinate","bruteChance","Ace","undeadAllies","Therion","kick","Alchemy","allyRevive","chest","maleHeal","Geass","counterChance","tasty","GoldenDango","leftMate","rightMate","lowestRes","strongest","earthHit","lightHit","thunderHit","fireHit","iceHit","darkHit","inedible","resistDeath","surviveChance","SoulSpark","guardChance","sins","staffCrit","mysticalDemon","demonGod","topStr","topDef","topInt","topMnd","skillKill","cooking","mysterial","spiritKO","ramp","spendStock","swordArmorTime","neutralWeak","intDown","shield","hitStacks","speedProc","changedClose","captain","intHigher","mndHigher","blackKnights","nonhumanAllies","swordAllies","poisoned","reverence","HydroShell","thunderStacks","knights","sameArk","liveParty","scout","manaStacks","deaths4","humanTypes","plainHit","copies","diffGender","fishStock","femaleAllies","femaleSupport","machineRamp","sharedType","costume","tastyKill","FromZero","fireUnits","iceUnits","cleansed","size","deadUndead","AstralRay","emptyMP","soldiers","mixedGender","startStacks","magicSurvive","Grudge","dragonPresent","fauna","femaleKO","mpChance"];
  const parameters=[["hpNow","HP %","100"],["mpNow","MP %","100"],["enemyHP","HP enemigo / Target HP %","100"],["specialNow","Special %","100"],["combo","Combo","9999"],["kills","Bajas / Kills","999"],["elapsed","Tiempo / Time (s)","3600"],["unitLevel","Nivel / Level","120"],["enemies","Enemigos / Enemies","999"],["alive","Otros aliados vivos / Living allies","3"],["fallen","Aliados caídos / Fallen","3"],["goodCount","Buffs","99"],["badCount","Debuffs del objetivo / Target","99"],["ownBad","Debuffs propios / Self","99"],["ailCount","Alteraciones / Ailments","6"],["waveN","Oleada / Wave","99"],["breakCount","Breaks","99"],["heals","Curaciones / Heals","99"],["lowHeals","Curaciones ≤80% / Heals","99"],["ailProcs","Alteraciones aplicadas / Inflicted","99"],["specialsUsed","Specials","99"],["moving","Movimiento / Movement (s)","999"],["stock","Stock","99"],["styleRank","Style rank","7"],["defNow","DEF","99999"],["intNow","INT","99999"],["mndNow","MND","99999"]];
  const flagNames=["Enemigo con alteración","Veneno","Enfermedad","Maldición","Ceguera","Aturdimiento","Enemigo en el aire","Tipo compartido con el objetivo","Unidad con alteración","Unidad envenenada","Unidad congelada","Unidad cegada","Unidad en tierra","Unidad en el aire","Enemigo en guardia","Usando S3","Enemigo cerca de morir","Unidad cerca de morir","HP ≤15 % en oleada de jefe","Aliado incapacitado","En guardia","Contraataque","Golpe crítico","Conjurando","Usando técnica","Unidad revivida","Esquiva activada","Recibió daño","Golpe letal","Curando","Alteración aplicada","Debuff aplicado","Sin alteraciones","Golpe frontal","Débil a luz","Débil a trueno","Enemigo con más HP","Enemigo con HP igual o menor","Objetivo más cercano","Retroceso por golpe","Fuera del foco enemigo","Aliado usa magia no acumulable","Sin moverse","Técnicas al máximo","Primera técnica","Primera magia","Unidad en Faint","Recibe ataque extra","Sello de Lougseus activo","Unidad muerta","Recibe un Special","Special enemigo activado","Sin debilidad","Ataque adicional"];
  const battleKeys=[...parameters.map(v=>v[0]),'spacing','targetSex','field','partyRaces','eventRates','statuses'];
  let eventRates={};
  function drawBattle(o){
    let root=$('rulePanel');
    if(!root){root=document.createElement('details');root.id='rulePanel';$('pvDetails').append(root);}
    eventRates={...(o.eventRates||{})};
    const states=new Set(String(o.statuses||'').split(','));
    root.innerHTML='<summary>'+lab('Condiciones de combate y equipo','Battle and gear conditions','Condições de combate e equipamento')+'</summary><p>'+lab('El motor estima los efectos compatibles con tu build y escenario. Los datos de combate permiten ajustar el cálculo.','The engine estimates compatible effects using your build and scenario. Enter observations to refine them.','O cálculo usa a build e o cenário. Informe dados de combate para ajustar as estimativas.')+'</p><div class="rgrid" id="ruleInputs"></div><details><summary>'+lab('Estados y acciones','States and actions','Estados e ações')+'</summary><div class="rgrid" id="ruleFlags"></div></details><details id="eventEditor"><summary>'+lab('Ajustes opcionales · cálculo automático','Optional overrides · automatic scoring','Ajustes opcionais · cálculo automático')+'</summary><p>'+lab('Dejá el campo vacío para usar el cálculo automático. Un valor entre 0 y 100 reemplaza el peso estimado. El 0 desactiva el efecto. Se respetan las restricciones de equipo.','Blank uses automatic scoring. Enter 0–100 to override the weight. Zero disables the effect.','Em branco usa o cálculo automático. Informe 0–100 para ajustar o peso. Zero desativa o efeito.')+'</p><input type="search" id="eventFind" placeholder="Nombre / Name / Nome"><button type="button" class="sm" id="evClear">'+lab('Borrar porcentajes','Clear percentages','Limpar percentuais')+'</button><div id="evRows"></div></details>';
    function input(key,title,max,options){
      const el=document.createElement(options?'select':'input'),l=document.createElement('label');el.id='obs_'+key;
      if(options){for(const v of options)el.add(new Option(v||'—',v));}
      else{el.type='number';el.min=0;el.max=max;el.step='1';el.placeholder='—';}
      el.value=o[key]??'';l.append(title,el);$('ruleInputs').append(l);
    }
    for(const a of parameters)input(...a);
    const l=document.createElement('label'),roster=document.createElement('input');roster.id='obs_partyRaces';roster.type='text';roster.placeholder='God, Knight, Spirit';roster.value=o.partyRaces||'';l.append(lab('Tipos de los otros aliados','Other ally types','Tipos dos outros aliados'),roster);$('ruleInputs').append(l);
    input('spacing',lab('Distancia','Distance','Distância'),0,['','close','far']);
    input('targetSex',lab('Género enemigo','Target gender','Gênero inimigo'),0,['','male','female','other']);
    input('field',lab('Entorno','Environment','Ambiente'),0,['','mountain','town','water','forest','night','heat','desert','foreign']);
    LCE.FLAG_KEYS.forEach((k,i)=>{
      const el=document.createElement('input'),l=document.createElement('label');el.type='checkbox';el.value=k;el.checked=states.has(k);
      l.append(el,' ',T.lang==='es'?flagNames[i]:k.replace(/([A-Z])/g,' $1'));$('ruleFlags').append(l);
    });
    const pairs=[['ground','selfAir'],['clean','afflicted','selfPoison','selfFreeze','selfBlind'],['moreHP','lowerHP']];
    $('ruleFlags').onchange=e=>{if(e.target.checked)for(const g of pairs)if(g.includes(e.target.value))for(const v of $('ruleFlags').querySelectorAll('input'))if(v!==e.target&&g.includes(v.value)&&(v.value===g[0]||e.target.value===g[0]))v.checked=false;};
    function renderEvents(){
      const root=$('evRows'),query=$('eventFind').value.toLowerCase().trim();root.replaceChildren();
      const list=(DB?.events||[]).filter(x=>observedKeys.includes(x.key)&&[x.name,x.desc,x.key].join(' ').toLowerCase().includes(query));
      list.sort((a,b)=>Number(b.id in eventRates)-Number(a.id in eventRates)||a.name.localeCompare(b.name));
      for(const x of list){
        const row=document.createElement('label'),el=document.createElement('input'),span=document.createElement('span');
        span.textContent=x.name+' · '+x.key+' · '+x.k+' '+(x.p?x.p+'%':x.f||'')+' — '+x.desc;
        el.type='number';el.min=0;el.max=100;el.placeholder='Auto';el.value=eventRates[x.id]??'';
        el.oninput=()=>{if(el.value==='')delete eventRates[x.id];else eventRates[x.id]=Math.min(100,Math.max(0,Number(el.value)||0));};
        row.append(span,el);root.append(row);
      }
      if(!list.length)root.textContent=lab('Sin coincidencias','No results','Sem resultados');
    }
    $('eventEditor').ontoggle=e=>{if(e.currentTarget.isConnected&&e.currentTarget.open)renderEvents();};
    $('eventFind').oninput=renderEvents;$('eventFind').onchange=e=>e.stopPropagation();
    $('evClear').onclick=()=>{eventRates={};renderEvents();if(curUnit)go();};
  }
  function readBattle(){
    if(!$('rulePanel'))return {};
    const o={eventRates:{...eventRates},statuses:[...$('ruleFlags').querySelectorAll('input:checked')].map(el=>el.value).join(',')};
    for(const k of battleKeys)if($('obs_'+k))o[k]=$('obs_'+k).value;
    return o;
  }
  function showRules(r){
    const root=document.querySelector('#res .combatReport');if(root&&root.firstElementChild?.tagName==='H3'){
      const d=document.createElement('details'),title=document.createElement('summary');
      d.open=true;title.textContent=root.firstElementChild.textContent;root.firstElementChild.remove();
      d.append(title,...root.childNodes);root.append(d);
    }
    if(!root||!r.analysis?.activeRules?.length)return;
    const d=document.createElement('details'),s=document.createElement('summary');
    s.textContent=lab('Comprobar condiciones','Check conditions','Verificar condições')+' · '+r.analysis.activeRules.length;
    d.append(s);
    for(const [id,f] of r.analysis.activeRules){
      const a=DB.events.find(x=>x.id===id);if(!a)continue;
      const p=document.createElement('p');
      const src=r.analysis.ruleSources?.[id];
      const label={manual:'Manual',auto:'Auto',estimate:lab('Estimado','Estimate','Estimativa'),off:lab('Estimación excluida','Estimate excluded','Estimativa excluída'),unknown:lab('Falta un dato externo','Unknown input','Dado ausente')};
      p.textContent=(src?label[src]+' · ':'')+Math.round(100*f)+'%'+' · '+a.name+' · '+a.k+' · '+a.key+' · '+a.desc;
      d.append(p);
    }
    const sources=Object.values(r.analysis.ruleSources||{});
    if(sources.length){
      const note=document.createElement('p');
      note.textContent=lab('Pesos de selección según la build y el combate. Las estimaciones no son probabilidades del juego.','Selection weights based on build and battle. Estimates are not in-game probabilities.','Pesos de seleção por build e combate. Estimativas não são probabilidades do jogo.');
      d.prepend(note);d.prepend(s);
    }
    (root.querySelector('details')||root).append(d);
  }
  function drawMetrics(o){
    const root=$('combatMetrics');
    root.innerHTML='';
    for(const [key,v] of Object.entries(metrics)){
      const l=document.createElement('label'),pick=Array.isArray(v[3]);
      const el=document.createElement(pick?'select':'input');
      el.id='cm_'+key;
      if(pick)for(const [val,...names] of v.slice(3))el.add(new Option(lab(...names),val));
      else if(v[3]===true){el.type='checkbox';el.checked=!!o[key];}
      else {el.type='number';el.min=0;el.max=v[3];el.step='any';el.placeholder=key==='seconds'?(['BOSS_LONG_AUTO','BOSS_LONG_MANUAL','TOWER','SOLO_CHALLENGE'].includes(o.scenario)?180:60):key==='interval'?6:'—';}
      if(v[3]!==true)el.value=o[key]??(pick?'auto':'');
      l.append(lab(...v),el);root.append(l);
    }
    $('metricHint').textContent=lab('Opcional. Ingresá valores previos al equipo y las habilidades elegidas. Usá el coste base de MP y sumá la recuperación del equipo de apoyo solo si está disponible.','Optional. Enter rates before selected gear and skills, base MP cost and available recovery including allies.','Opcional. Use valores anteriores ao equipamento e habilidades, custo base de MP e recuperação disponível incluindo aliados.');
  }
  function analysisLines(r,o){
    const a=r.analysis;if(!a)return [];
    const lines=[lab('Análisis estimado','Estimated build analysis','Análise estimada')+' · '+a.seconds+' s · '+r.total+'/'+r.limit+' SC'];
    const add=(...args)=>lines.push(lab(...args));
    if(a.effective)lines.push(lab('Daño efectivo de referencia por golpe','Reference damage per hit','Dano efetivo de referência por golpe')+' · '+a.effective);
    if(r.ctx.capped) add('Al alcanzar el límite, se priorizan aumentos de límite y golpes extra.','At cap, prioritize higher limits and extra hits.','No limite, priorize limites maiores e golpes extras.');
    else if(!a.effective&&(!o.capState||o.capState==='auto'))add('Límite desconocido. Indicá con qué frecuencia lo alcanzás para ajustar la build.','Cap unknown. Set how often you reach it to tune the build.','Limite desconhecido. Informe a frequência para ajustar a build.');
    if(o.race)lines.push('Anti-Type · '+o.race+' · '+(a.covered?lab('ya cubierto','already covered','já coberto'):a.anti?lab('seleccionado','selected','selecionado'):lab('sin confirmar','unconfirmed','não confirmado')));
    if(a.canCrit)lines.push(lab('Crítico estimado','Estimated crit','Crítico estimado')+' ≈ '+a.crit+'% · '+lab('solo valor inicial y bonos directos detectados','input and detected direct bonuses only','apenas valor inicial e bônus diretos detectados'));
    if(a.proc){
      lines.push('Pursuit · '+r.ark[0]+' · '+(a.proc==='earth'?lab('magia de tierra','Earth magic','magia de terra'):lab('por crítico','on critical hit','por crítico'))+(a.extra==null?'':' · ≈ +'+a.extra+'% '+lab('por golpe elegible','per eligible hit','por golpe elegível')));
      if(a.proc!=='earth')add('Para activar Pursuit importa la frecuencia de críticos, no su daño.','Crit chance drives Pursuit triggers, not crit damage.','A frequência de críticos ativa Pursuit, não o dano crítico.');
    }
    if(r.mode==='MAG'||r.mode==='SUPPORT'||r.mode==='HEAL'){
      lines.push(lab('Lanzamiento estimado','Estimated cast speed','Conjuração estimada')+' · '+a.speed+'/80%');
      if(a.attempts)lines.push('MP · '+a.cost+' × '+a.casts+'/'+a.attempts+' '+lab('lanzamientos','casts','conjurações')+' · +'+a.tick+' MP / 10 s');
      if(a.casts<a.attempts)add('Falta MP. Probá desactivar Magic Aura o aumentar la recuperación.','MP shortage. Try disabling Magic Aura or increasing recovery.','MP insuficiente. Tente desativar Magic Aura ou aumentar a recuperação.');
      if(r.mode==='MAG'&&!a.cost)add('Ingresá el coste de MP para simular la rotación.','Enter MP cost to simulate casts.','Informe o custo de MP para simular conjurações.');
    }
        if(a.profile){
      const tips={
        SShida:['Igualá el tipo del jefe. Hasta siete Mimicry adicionales, además de Sorcerer, God y Creature.','Match the boss type. Up to seven extra Mimicries beyond Sorcerer, God and Creature.','Iguale o tipo do chefe. Até sete Mimicry além de Sorcerer, God e Creature.'],
        ULeni:['Compará dos bastones con bastón y túnica. Una segunda arma desactiva el bono de túnica.','Compare two staves with staff and robe. A second weapon disables robe bonuses.','Compare dois cajados com cajado e túnica. A segunda arma desativa o bônus da túnica.'],
        Yuda:['Priorizá debilidad elemental. A −50 de resistencia o menos hay otro aumento del límite. Probá Tierra con Sandwyrm.','Target weakness. Resistance at −50 or less grants another cap increase. Try Earth with Sandwyrm.','Priorize fraqueza. Resistência de −50 ou menos eleva mais o limite. Teste Terra com Sandwyrm.'],
        SArkh:['Dos armas para el dragón rojo, una para el azul. En jefe ya tiene Anti-Boss. Buscá un arma de fuego.','Two weapons for Red Dragon, one for Blue. Innate Anti-Boss. Look for a fire weapon.','Duas armas para o dragão vermelho, uma para o azul. Anti-Boss inato. Procure uma arma de fogo.'],
        SLonardo:['Reducí resistencia al hielo. El consumo continuo de MP afecta a los bonos de MP lleno. Ice Raid no acumula con Oldeia.','Lower ice resistance. MP drain disrupts full-MP bonuses. Ice Raid does not stack with Oldeia.','Reduza resistência a gelo. O consumo de MP afeta bônus de MP cheio. Ice Raid não acumula com Oldeia.'],
        Benimaru:['Buscá un compañero Creature y variedad de tipos. Evitá Dusk y Morningtide con Sharp Eyes o Susanoo.','Aim for one Creature ally and diverse types. Avoid Dusk and Morningtide with Sharp Eyes or Susanoo.','Busque um aliado Creature e tipos diversos. Evite Dusk e Morningtide com Sharp Eyes ou Susanoo.'],
        Hinata:['S3 → magia → S2 → S1. Esperá a que termine la magia que detiene el tiempo. Buscá debilidad a luz y tipo Demon.','S3 → magic → S2 → S1. Wait for time-stop spells to end. Target light-weak Demons.','S3 → magia → S2 → S1. Aguarde o fim da magia que para o tempo. Procure Demons fracos a luz.'],
        AMegius:['Una espada potencia el daño y límite durante Break. Vigilá el coste de HP de las técnicas.','One sword raises damage and cap during Break. Watch skill HP costs.','Uma espada aumenta dano e limite durante Break. Observe o custo de HP.'],
        STele:['Priorizá S1 a distancia. Reservá Magleon para rotaciones exclusivas de S1.','Prioritize ranged S1. Reserve Magleon for S1-only rotations.','Priorize S1 à distância. Reserve Magleon para rotações só de S1.'],
        SLoug:['Sin armas ni armadura. Solo necesita Slayer adicional contra God. Usá S1 y S3.','No weapons or armor. Only God needs an extra Slayer. Use S1 and S3.','Sem armas nem armadura. Slayer adicional apenas contra God. Use S1 e S3.'],
        ALaby:['Alterná S1 con Scornblood Blasphemark al activar Laceration. Elegí una fuente principal de SCT.','Cycle S1 and Scornblood Blasphemark when Laceration triggers. Choose one main SCT source.','Alterne S1 e Scornblood Blasphemark ao ativar Laceration. Escolha uma fonte principal de SCT.'],
        Leena:['Batería SCT · objetivo orientativo de 1650 MP contando el arca. Desactivá hechizos automáticos que interrumpan el ciclo.','SCT battery · aim for 1650 MP including the ark. Disable spells that interrupt the cycle.','Bateria SCT · meta de 1650 MP contando a arca. Desative magias que interrompem o ciclo.'],
        wipwip:['Ficha probable · lanza única de trueno y armadura. La S3 consume HP.','Probable match · single thunder spear and armor. S3 consumes HP.','Ficha provável · lança única de trovão e armadura. S3 consome HP.'],
        Mem:['Borrador · atacá por detrás para aprovechar los críticos. Al llegar al límite, reforzá HP y mitigación.','Draft · attack from behind for crits. At cap, improve HP and mitigation.','Rascunho · ataque por trás para aproveitar críticos. No limite, reforce HP e mitigação.'],
        SMSera:['Borrador · priorizá mitigación de grupo. Los efectos que dependen de seguir con vida requieren proteger a Sera.','Draft · prioritize team mitigation. Keep Sera alive to sustain defensive effects.','Rascunho · priorize mitigação do grupo. Mantenha Sera viva para sustentar os efeitos.']
      };
      lines.push(r.unit.n+' · '+lab(...tips[a.profile]));
      if(a.needDual)lines.push('Dual Wield · SC / FSS');
    }
    for(const it of r.accs){
      if(!['Anthropos Coin','Forbidden Coin'].includes(it[1]))continue;
      const anth=it[1]==='Anthropos Coin';
      lines.push(it[1]+' · Break '+(anth?'+30%':'−50%')+' · Faint / Break '+(r.ctx.broken?(anth?'+30% / +20 000':'+15% / +5 000'):lab('inactivo','inactive','inativo')));
    }
    if(r.ark?.[0]==='Ancient Fairyland Mamanap')lines.push('Mamanap · INT / MND '+(r.ctx.wtypes.includes('staff')&&r.ctx.atype==='robe'?'+15%':'—')+' · '+lab('Magia no acumulable','Nonstacking magic','Magia não acumulável')+' '+(r.mode==='MAG'&&r.ctx.nonstack?'+25% / +1 500':'—'));
    if(!r.crest.none)lines.push(r.crest.name+' · '+lab('Rasgos sugeridos, no confirmados','Suggested traits, not verified rolls','Traços sugeridos, sem confirmação')+' · '+r.crest.traits.join(' / '));
    if(a.len&&!o.profilesOff){
      lines.push('Switch Chant: Omni → Lost Element → Stargazer'+(a.duration?' · '+a.duration+' s':''));
      if(!a.duration||a.seconds>a.duration)add('Al terminar Lost Element, alterná Stargazer con dos hechizos acumulables. Evitá fuego, hielo, tierra y rayo mientras dure el buff.','After Lost Element, cycle Stargazer with two stackable spells. Avoid fire, ice, earth and thunder during the buff.','Após Lost Element, alterne Stargazer com duas magias acumuláveis. Evite fogo, gelo, terra e raio durante o efeito.');
    }
    return lines;
  }
  function readScene(){
    const o={...readBattle(),scenario:$('scene').value||scenarios[0],mpCost:Math.max(0,Number($('mpCost').value)||0)};
    for(const key of Object.keys(metrics)){
      const e=$('cm_'+key);if(e)o[key]=e.type==='checkbox'?e.checked:e.value;
    }
    for(const f of fields) o[f]=$('pv_'+f).checked;
    o.nonstack=$('pv_nonstack').value==='auto'?undefined:$('pv_nonstack').value==='yes';
    return o;
  }
  function redraw(o=readScene()){
    drawMetrics(o);drawBattle(o);
    $('scene').innerHTML=scenarios.map((s,i)=>'<option value="'+s+'">'+pv(i+1)+'</option>').join('');
    $('scene').value=scenarios.includes(o.scenario)?o.scenario:scenarios[0];
    $('sceneTitle').textContent=pv(0);
    $('pvNote').textContent=pv(23);
    $('pvSummary').textContent=pv(10);
    $('pvCost').textContent=pv(24);
    $('mpCost').value=Number(o.mpCost)||'';
    $('pvCostHelp').textContent=pv(39);
    const s=$('scene').value;
    fields.forEach((f,i)=>{
      const el=$('pv_'+f);
      $('pvText_'+f).textContent=pv(11+i);
      if(f==='nonstack'){
        el.options[1].text=pv(32);el.options[2].text=pv(33);
        el.value=o[f]==null?'auto':o[f]?'yes':'no';
      }else el.checked=!!o[f];
      el.closest('label').hidden=(f==='external'&&s==='SOLO_CHALLENGE')||(f==='loot'&&s!=='FARMING')||(f==='finalBoss'&&!['TOWER','FARMING','MULTI_WAVE'].includes(s));
    });
  }
  function summary(r,o){
    const c=r.ctx, names=r.rows.concat(r.fss).map(x=>x.n), out=[];
    const items=[r.w1,r.w2,r.armor,...r.accs].filter(Boolean);
    const missing=items.filter(x=>!S.i.includes(x[0])).map(x=>x[1]);
    if(r.ark&&!S.a.includes(r.ark[0]))missing.push(r.ark[0]);
    if(!r.crest.none&&!S.c.includes(r.crest.name))missing.push(r.crest.name);
    const full=o.ver===9||!(S.a.length+S.i.length+S.c.length);
    const source=pv(full?22:missing.length||(!S.a.length&&names.length)?21:20);
    out.push([pv(19),sceneName(o),source,r.total+'/'+r.limit+' SC'].join(' · '));
    if(missing.length&&!full)out.push(pv(40)+' · '+missing.join(', '));
    if(r.limit>r.total)out.push(pv(35)+' · '+(r.limit-r.total));
    if(r.ark?.[0]==='Ancient Fairyland Mamanap')out.push(pv(31)+' · '+pv(c.wtypes.includes('staff')&&c.atype==='robe'?32:33)+' / '+pv(13)+' · '+pv(c.nonstack?32:33));
    if(items.some(x=>x[1]==='Forbidden Coin'))out.push('Forbidden Coin · Break −50%');
    if(c.breaker && r.mode!=='BREAK')out.push(pv(38));
    if(['MAG','HEAL','SUPPORT'].includes(r.mode)){
      const mp=r.stats.final[1], info=[pv(26)+' '+mp];
      const aura=names.includes('Magic Aura')||r.unit.bd.includes('Magic Aura');
      if(aura)info.push('Magic Aura · MP +50%');
      if(o.mpCost>0 && r.mode==='MAG')info.push(pv(25)+' ≈ '+Math.floor(mp/Math.ceil(o.mpCost*(aura?1.5:1))));
      info.push(pv(items.some(it=>/MP regeneration|gradually restore MP|restore HP and MP/i.test(it[10]))?28:27));
      if(c.external) info.push(pv(36));
      if(names.includes('Goddess Kiss'))info.push(pv(29)+' · Goddess Kiss');
      if(c.waves&&names.some(n=>/Blessing|Ale of Honor/.test(n)))info.push(pv(30));
      if(c.adds&&names.concat(r.unit.bd).includes('Pose of Honor'))info.push(pv(37));
      if(c.auto)info.push(pv(34));
      out.push(info.join(' · '));
    }
    return out;
  }
  $('scene').addEventListener('change',()=>{redraw();if(curUnit)go();});
  $('pvDetails').addEventListener('change',()=>{if(curUnit)go();});

  // ---------- guardado local ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} totals(); }
  function loadState() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && v.u) S = Object.assign(S, v, { saved: v.saved || [], a: v.a || [], i: v.i || [], c: v.c || [] }); } catch (e) {} }
  const own = () => ({ arks: new Set(S.a), items: new Set(S.i), crests: new Set(S.c) });
  const elDot = e => e ? `<span class="dot" style="background:var(--${e})" title="${esc(T.el(e, LCE))}"></span>` : '';
  const rarB = r => r ? `<span class="rar" style="background:var(--${typeof r === 'number' ? (r >= 7 ? 'UR' : r >= 6 ? 'LR' : 'SSR') : r})">${esc(typeof r === 'number' ? r + '★' : r)}</span>` : '';

  // ---------- carga ----------
  async function getJSON(path, onBytes) {
    const r = await fetch(path); if (!r.ok) throw new Error(path);
    const rd = r.body.getReader(); const parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
    const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    return JSON.parse(new TextDecoder().decode(buf));
  }
  async function boot() {
    loadState(); applyLang();
    let got = 0; const tick = b => { got += b; $('prog').textContent = Math.round(got / 1024) + ' KB'; };
    try {
      const names = ['skills', 'arks', 'items', 'units', 'crests', 'meta'];
      const data = await Promise.all(names.map(n => getJSON('data/' + n + '.json?v=18', tick)).concat([getJSON('data/keys.json?v=18', tick)]));
      const d = {}; names.forEach((n, i) => d[n] = data[i]); KEYS = data[6];
      DB = LCE.makeDB(d); DB.crestNames = Object.keys(DB.crests.stats);
    } catch (e) { $('load').textContent = t('loadFail'); return; }
    $('load').remove();
    $('dataDate').textContent = t('dataDate', new Date(DB.meta.exported).toLocaleDateString(T.lang === 'en' ? 'en' : 'es'));
    $('allUnits').innerHTML = DB.units.map(u => `<option value="${esc(u.n)}"></option>`).join('');
    fillSelects(); newDataBanner(); setupFilters(); renderList(); totals(); renderTeamSlots(); renderSaved(); remind();
    $('stickyGo').hidden = false;
    window.dispatchEvent(new Event('lc-ready'));
    await handleHash(); route();
  }

  // ---------- idioma ----------
  function applyLang() {
    redraw();
    document.documentElement.lang = T.lang;
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    $('langSel').value = T.lang;
    $('expertBtn').textContent = S.expert ? t('beginner') : t('expert');
    document.body.classList.toggle('beginner', !S.expert);
    document.documentElement.classList.toggle('big', !!S.big); document.documentElement.classList.toggle('hc', !!S.hc);
    $('q').placeholder = t('search'); $('unit').placeholder = t('unitPh'); $('bk').placeholder = t('pasteCode');
    $('all').textContent = t('markAll'); $('none').textContent = t('unmarkAll');
    document.querySelectorAll('.info .card[lang]').forEach(c => c.classList.toggle('on', c.lang === T.lang));
    const th = S.theme || ''; if (th) document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
    $('themeBtn').textContent = th === 'light' ? '☀' : th === 'dark' ? '🌙' : '◑'; $('themeBtn').title = t(th === 'light' ? 'themeLight' : th === 'dark' ? 'themeDark' : 'themeAuto'); $('themeBtn').setAttribute('aria-label', $('themeBtn').title);
    $('expertBtn').title = t('expertHelp');
    if (DB) { fillSelects(); setupFilters(); renderList(); totals(); renderTeamSlots(); renderSaved(); remind(); newDataBanner(); if (curUnit) { showRoles(); if (last) go(); } }
  }
  $('langSel').addEventListener('change', () => { T.set($('langSel').value); applyLang(); window.dispatchEvent(new Event('lc-lang')); });
  // tocar = cambiar de modo; mantener apretado = ver qué cambia entre los modos
  let lpT = null, lpDone = false;
  $('expertBtn').addEventListener('pointerdown', () => { lpDone = false; lpT = setTimeout(() => { lpDone = true; expertHelp(); }, 550); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('expertBtn').addEventListener(ev, () => clearTimeout(lpT)));
  $('expertBtn').addEventListener('contextmenu', e => e.preventDefault());
  $('expertBtn').addEventListener('click', () => { if (lpDone) { lpDone = false; return; } S.expert = !S.expert; save(); applyLang(); });
  function expertHelp() {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div><h3>${esc(t('expertHelpH'))}</h3><p>${esc(t('expertHelp'))}</p><button class="sm" id="ehC">${esc(t('close'))}</button></div>`;
    document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.id === 'ehC') m.remove(); });
  }
  $('themeBtn').addEventListener('click', () => { S.theme = !S.theme ? 'light' : S.theme === 'light' ? 'dark' : ''; save(); applyLang(); });
  $('fontBtn').addEventListener('click', () => { S.big = !S.big; save(); applyLang(); });
  $('contrastBtn').addEventListener('click', () => { S.hc = !S.hc; save(); applyLang(); });
  function fillSelects() {
    const elOpts = `<option value="">${esc(t('dunno'))}</option>` + ELX.map(e => `<option value="${e}">${esc(T.el(e, LCE))}</option>`).join('');
    const raceOpts = `<option value="">${esc(t('dunno'))}</option>` + LCE.RACES.map(r => [r, T.race(r)]).sort((a, b) => a[1].localeCompare(b[1])).map(([r, l]) => `<option value="${r}">${esc(l)}${T.lang === 'es' ? ' (' + r + ')' : ''}</option>`).join('');
    for (const id of ['eel', 'teel']) { const v = $(id).value; $(id).innerHTML = elOpts; $(id).value = v; }
    for (const id of ['erace', 'trace']) { const v = $(id).value; $(id).innerHTML = raceOpts; $(id).value = v; }
    if (!$('el').options.length) $('el').innerHTML = `<option value="">${esc(t('allMine'))}</option>`;
    const ev = $('excl').value; $('excl').innerHTML = `<option value="">${esc(t('excludeNone'))}</option>` + S.saved.map((b, k) => `<option value="${k}">${esc(b.name)}</option>`).join(''); $('excl').value = ev;
  }

  // ---------- colección ----------
  const F = {};
  function setupFilters() {
    const sel = (id, opts) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
    const els = [['', t('allEls')], ...ELX.map(e => [e, T.el(e, LCE)])];
    let h = '';
    if (kind === 'u') h = sel('f1', [['', t('allRoles')], ...MODES.filter(m => DB.units.some(u => modesFor(u).includes(m))).map(m => [m, T.role(m, LCE)])]) + sel('f2', els);
    if (kind === 'a') h = sel('f1', [['', t('allRar')], ['UR', 'UR'], ['LR', 'LR'], ['SSR', 'SSR'], ['SR', 'SR'], ['R', 'R']]);
    if (kind === 'i') h = sel('f1', [['', t('allGear')], ['weapon', t('weapons')], ['attire', t('attire')], ['accessory', t('accessories')], ...['sword', 'axe', 'spear', 'hammer', 'bow', 'machine', 'claw', 'staff', 'armor', 'cloth', 'robe'].map(x => ['t:' + x, T.type(x, LCE)])])
      + sel('f2', [['', t('allRar')], ...[8, 7, 6, 5, 4, 3].map(n => [String(n), n + '★'])]) + sel('f3', els);
    $('filters').innerHTML = h;
    $('filters').querySelectorAll('select').forEach(s => s.addEventListener('input', () => { shown = 150; renderList(); }));
  }
  const fv = id => ($(id) || {}).value || '';
  function items() {
    const q = norm($('q').value), mine = $('mine').checked, f1 = fv('f1'), f2 = fv('f2'), f3 = fv('f3');
    const hit = s => !q || q.split(' ').every(w => norm(s).includes(w));
    const nw = $('newOnly') && $('newOnly').checked, isNew = (list, k) => NEWK[list] && NEWK[list].has(k);
    if (kind === 'u') return DB.units.filter(u => hit(u.n + ' ' + (u.c || '')) && (!f1 || modesFor(u).includes(f1)) && (!f2 || u.els.includes(f2)) && (!mine || S.u[u.n]) && (!nw || isNew('u', u.n))).sort((a, b) => (!!(S.fav || {})[b.n] - !!(S.fav || {})[a.n]));
    if (nw && kind === 'a') return DB.arks.filter(a => isNew('a', a[0]) && hit(a[0]));
    if (nw && kind === 'i') return DB.items.filter(it => isNew('i', it[0]) && hit(it[1]));
    if (kind === 'a') return DB.arks.filter(a => hit(a[0]) && (!f1 || a[1] === f1) && (!mine || S.a.includes(a[0])));
    if (kind === 'i') return DB.items.filter(it => it[2] !== 'crest' && hit(it[1]) && (!f1 || (f1.startsWith('t:') ? it[3] === f1.slice(2) : it[2] === f1)) && (!f2 || String(it[4]) === f2) && (!f3 || it[5] === f3) && (!mine || S.i.includes(it[0])));
    return DB.crestNames.filter(c => hit(c) && (!mine || S.c.includes(c)));
  }
  const isOwn = x => kind === 'u' ? !!S.u[x.n] : kind === 'a' ? S.a.includes(x[0]) : kind === 'i' ? S.i.includes(x[0]) : S.c.includes(x);
  function rowHTML(x, k) {
    const o = isOwn(x), cb = `<input type="checkbox" data-k="${k}" ${o ? 'checked' : ''} aria-label="${esc(t('iHave'))}">`;
    if (kind === 'u') {
      const sc = (S.u[x.n] && S.u[x.n].sc) || 100;
      return `<div class="row${o ? ' own' : ''}">${cb}<span><b><button class="fav" data-fav="${k}" title="${esc(t('favTitle'))}" aria-label="${esc(t('favTitle'))}">${(S.fav || {})[x.n] ? '★' : '☆'}</button>${x.els.map(elDot).join('')}${esc(x.n)}${NEWK.u && NEWK.u.has(x.n) ? '<span class="badge">new</span>' : ''}</b><small>${esc(x.modes.slice(0, 3).map(m => T.role(m, LCE)).join(' · '))}</small></span><select data-sc="${k}" aria-label="SC">${[70, 80, 90, 100, 110, 120, 130].map(v => `<option ${v === sc ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`;
    }
    if (kind === 'a') return `<div class="row${o ? ' own' : ''}">${cb}<span><b>${esc(x[0])}</b><small>${esc(T.desc(x[2]).slice(0, 140))}</small></span>${rarB(x[1])}</div>`;
    if (kind === 'i') return `<div class="row${o ? ' own' : ''}">${cb}<span><b>${elDot(x[5])}${esc(x[1])}</b><small>${esc(T.type(x[3], LCE) + (x[7] ? ' · ' + (T.lang === 'en' ? 'exclusive to ' : 'exclusivo de ') + x[7] : '') + ' · ' + T.desc(x[10]).slice(0, 120))}</small></span>${rarB(x[4])}</div>`;
    return `<div class="row${o ? ' own' : ''}">${cb}<span><b>${esc(x)}</b><small>${esc(DB.crests.stats[x] || '')}</small></span><span></span></div>`;
  }
  function renderList() {
    cur = items();
    $('cnt').textContent = cur.length + ' ' + t('results');
    $('list').innerHTML = cur.slice(0, shown).map((x, k) => rowHTML(x, k)).join('');
    $('more').style.display = cur.length > shown ? '' : 'none';
    $('all').textContent = `${t('markAll')} (${cur.length})`; $('none').textContent = `${t('unmarkAll')} (${cur.length})`;
  }
  function toggle(x, on) {
    if (kind === 'u') { if (on) S.u[x.n] = S.u[x.n] || { sc: 100 }; else delete S.u[x.n]; return; }
    const key = kind === 'c' ? x : x[0]; const arr = S[kind === 'a' ? 'a' : kind === 'i' ? 'i' : 'c'];
    const p = arr.indexOf(key); if (on && p < 0) arr.push(key); if (!on && p >= 0) arr.splice(p, 1);
  }
  $('list').addEventListener('change', e => {
    const tg = e.target;
    if (tg.dataset.k !== undefined) { toggle(cur[+tg.dataset.k], tg.checked); tg.closest('.row').classList.toggle('own', tg.checked); save(); }
    if (tg.dataset.sc !== undefined) { const x = cur[+tg.dataset.sc]; S.u[x.n] = S.u[x.n] || { sc: 100 }; S.u[x.n].sc = +tg.value; tg.closest('.row').classList.add('own'); tg.closest('.row').querySelector('input').checked = true; save(); }
  });
  $('list').addEventListener('click', e => { const b = e.target.closest('button.fav'); if (!b) return; e.preventDefault(); const n = cur[+b.dataset.fav].n; S.fav = S.fav || {}; if (S.fav[n]) delete S.fav[n]; else S.fav[n] = 1; save(); renderList(); });
  $('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; shown = 150; [...$('seg').children].forEach(x => x.classList.toggle('on', x === b)); $('q').value = ''; setupFilters(); renderList(); });
  ['q', 'mine'].forEach(id => $(id).addEventListener('input', () => { shown = 150; renderList(); }));
  $('more').addEventListener('click', () => { shown += 150; renderList(); });
  $('all').addEventListener('click', () => { cur.forEach(x => toggle(x, true)); save(); renderList(); });
  $('none').addEventListener('click', () => { cur.forEach(x => toggle(x, false)); save(); renderList(); });
  function totals() {
    if (!DB) return;
    const pc = (a, b) => b ? Math.round(a / b * 100) : 0;
    const nI = DB.items.filter(i => i[2] !== 'crest').length;
    $('tot').innerHTML = esc(t('totals', Object.keys(S.u).length, S.a.length, S.i.length, S.c.length)) + ` <span class="exp">· ${esc(t('completed'))}: ${esc(t('units'))} ${pc(Object.keys(S.u).length, DB.units.length)}% · ${esc(t('arks'))} ${pc(S.a.length, DB.arks.length)}% · ${esc(t('gear'))} ${pc(S.i.length, nI)}%</span>`;
  }
  // novedades de datos: lo que apareció desde la última visita (según el orden fijo de keys.json)
  let NEWK = {};
  function newDataBanner() {
    if (!KEYS) return;
    const seen = S.seenKeys || null;
    if (!seen) { S.seenKeys = { u: KEYS.u.length, a: KEYS.a.length, i: KEYS.i.length }; save(); return; }
    NEWK = { u: new Set(KEYS.u.slice(seen.u)), a: new Set(KEYS.a.slice(seen.a)), i: new Set(KEYS.i.slice(seen.i)) };
    const n = NEWK.u.size + NEWK.a.size + NEWK.i.size;
    const el = document.getElementById('newBanner'); if (el) el.remove();
    if (n) { const d = document.createElement('div'); d.id = 'newBanner'; d.className = 'banner'; d.innerHTML = `<span>${esc(t('newData', n))}</span><label><input type="checkbox" id="newOnly"> ${esc(t('newOnly'))}</label><button class="sm" id="newDone">OK</button>`; $('remind').after(d);
      $('newOnly').addEventListener('change', () => { location.hash = '#coleccion'; renderList(); });
      $('newDone').addEventListener('click', () => { S.seenKeys = { u: KEYS.u.length, a: KEYS.a.length, i: KEYS.i.length }; save(); NEWK = {}; d.remove(); renderList(); }); }
  }

  // ---------- buscador de personajes ----------
  function matches(v) {
    const words = norm(v).split(' ').filter(Boolean); if (!words.length) return [];
    return DB.units.filter(u => { const tx = norm(u.n + ' ' + (u.c || '')); return words.every(w => tx.includes(w)); }).sort((a, b) => (!!S.u[b.n] - !!S.u[a.n]) || a.n.localeCompare(b.n));
  }
  function findUnit(v) { const q = norm(v); if (!q) return null; const ex = DB.units.find(u => norm(u.n) === q); if (ex) return ex; const m = matches(v); return m.length === 1 ? m[0] : null; }
  let sugList = [], sugHi = -1;
  function fillSug() {
    const v = $('unit').value, box = $('sug');
    sugList = matches(v).slice(0, 40); sugHi = -1;
    const show = sugList.length && !(sugList.length === 1 && norm(sugList[0].n) === norm(v));
    box.hidden = !show; $('unit').setAttribute('aria-expanded', show ? 'true' : 'false');
    box.innerHTML = sugList.map((u, k) => `<button type="button" role="option" data-i="${k}"><span>${u.els.map(elDot).join('')}${esc(u.n)}</span><small>${S.u[u.n] ? '✓' : ''}</small></button>`).join('');
  }
  function pickUnit(u) { $('unit').value = u.n; $('sug').hidden = true; role = null; lock = {}; showRoles(); go(); }
  $('sug').addEventListener('mousedown', e => e.preventDefault());
  $('sug').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pickUnit(sugList[+b.dataset.i]); });
  $('unit').addEventListener('keydown', e => {
    if ($('sug').hidden) { if (e.key === 'Enter') go(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugHi = (sugHi + (e.key === 'ArrowDown' ? 1 : -1) + sugList.length) % sugList.length; [...$('sug').children].forEach((b, k) => b.classList.toggle('hi', k === sugHi)); $('sug').children[sugHi].scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter') { e.preventDefault(); const u = sugHi >= 0 ? sugList[sugHi] : (sugList.length === 1 ? sugList[0] : findUnit($('unit').value)); if (u) pickUnit(u); }
    if (e.key === 'Escape') $('sug').hidden = true;
  });
  $('unit').addEventListener('focus', fillSug);
  $('unit').addEventListener('blur', () => setTimeout(() => { $('sug').hidden = true; }, 150));
  $('unit').addEventListener('input', () => { role = null; fillSug(); showRoles(); });

  // ---------- armar build ----------
  function showRoles() {
    const U = findUnit($('unit').value); if (U && U !== curUnit) lock = {};
    curUnit = U || null;
    if (!U) { $('roles').innerHTML = ''; return; }
    if (S.u[U.n]) { const savedSC = Number(S.u[U.n].sc); $('sc').value = String([70, 80, 90, 100, 110, 120, 130].includes(savedSC) ? savedSC : 100); }
    $('insWrap').hidden = !U.ins.length; if (!U.ins.length) $('ins').checked = false;
    if (!role || !modesFor(U).includes(role)) role = modesFor(U)[0] || U.modes[0];
    const pe = $('el').value;
    const elLabel = $('el').closest('label');
    const elList = U.modes.includes('MAG') ? U.els.concat('None') : U.els;
    elLabel.hidden = elList.length < 2;
    $('el').innerHTML = `<option value="">${esc(t('allMine'))}</option>` + elList.map(e => `<option value="${e}" ${e === pe ? 'selected' : ''}>${esc(t('only') + ' ' + T.el(e, LCE))}</option>`).join('');
    if (pe && !elList.includes(pe)) $('el').value = '';
    const order = modesFor(U);
    $('roles').innerHTML = order.map(m => `<button data-m="${m}" class="${m === role ? 'on ' : ''}${U.modes.slice(0, 2).includes(m) ? 'star' : ''}">${m==="SUPPORT"&&U.n==="Archbeing Labyreth"?"Debuffer / Soporte":esc(T.role(m, LCE))}</button>`).join('');
  }
  $('roles').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; role = b.dataset.m; lock = {}; showRoles(); go(); });
  $('go').addEventListener('click', () => go());
  $('stickyGo').addEventListener('click', () => go());
  ['el', 'focus', 'etype', 'eel', 'erace', 'ins', 'excl'].forEach(id => $(id).addEventListener('change', () => { if (curUnit) go(); }));
  $('sc').addEventListener('change', () => { if (curUnit) { if (S.u[curUnit.n]) { S.u[curUnit.n].sc = +$('sc').value; save(); } go(); } });
  function optsNow() { return { ...readScene(), ...(curUnit?.n==='Archbeing Labyreth'&&role==='SUPPORT'?{debuff:true}:{}), sc: +$('sc').value, el: $('el').value || undefined, focus: $('focus').value, enemyType: $('etype').value || undefined, enemyEl: $('eel').value || undefined, race: $('erace').value || undefined, insight: $('ins').checked && !!(curUnit && curUnit.ins.length), lock: JSON.parse(JSON.stringify(lock)), ...exclOf($('excl').value) }; }
  function exclOf(k) {
    const b = S.saved[+k]; if (k === '' || !b || !b.res) return {};
    return { excludeItems: b.res.items || [], excludeArks: b.res.ark ? [b.res.ark] : [], exclName: b.name };
  }

  function go() {
    const U = findUnit($('unit').value);
    if (!U) { const m = matches($('unit').value); $('res').innerHTML = `<div class="card warn"><ul><li>${esc(m.length ? t('many', m.length) : t('pickUnit'))}</li></ul></div>`; if (m.length) fillSug(); return; }
    $('unit').value = U.n; curUnit = U; if (!role || !modesFor(U).includes(role)) role = modesFor(U)[0] || U.modes[0]; showRoles();
    const o = optsNow();
    const key = U.n + '|' + role; if (key !== verKey) { ver = 0; verKey = key; }
    const h = LCE.augment(DB, U.n, role, own(), o);
    const vs = LCE.versions(DB, U.n, role, h.own, h.opts); if (ver !== 9 && !vs[ver]) ver = 0;
    const all = { arks: new Set(DB.arks.map(a => a[0])), items: new Set(DB.items.map(it => it[0])), crests: new Set(Object.keys(DB.crests.stats)) };
    const r = ver === 9 ? LCE.build(DB, U.n, role, all, { ...o, lock: {}, excludeArks: [], excludeItems: [], wishlist: false }) : vs[ver];
    o.ver = ver;
    last = { r, o, unit: U.n, mode: role };
    render(r, o);showRules(r);
    $('res').insertAdjacentHTML('afterbegin', `<div class="bar" style="margin-bottom:10px">${vs.map((v, k) => `<button class="sm ${k === ver ? 'on' : ''}" data-ver="${k}" style="${k === ver ? 'border:3px solid var(--gold)' : ''}">${k === ver ? '✓ ' : ''}Versión ${k + 1}<br><small>${esc(v.ark ? v.ark[0] : '-')}</small></button>`).join('')}<button class="sm" data-ver="9" style="${ver === 9 ? 'border:3px solid var(--gold)' : ''}">${ver === 9 ? '✓ ' : ''}★ ${esc(t('best'))}</button></div>`);
    ownPanel(r);
    renderCompare();
  }
  // qué piezas de la build tiene y cuáles son teóricas
  function ownPanel(r) {
    const P = [];
    const add = (list, key, name) => { if (!P.some(p => p.list === list && p.key === key)) P.push({ list, key, name, has: S[list].includes(key) }); };
    if (r.ark) add('a', r.ark[0], r.ark[0]);
    [r.w1, r.w2, r.armor, ...r.accs].filter(Boolean).forEach(it => add('i', it[0], it[1]));
    if (r.crest && !r.crest.none) add('c', r.crest.name, r.crest.name);
    // arcas que hacen falta para habilidades que no enseña ninguna arca suya
    r.rows.concat(r.fss).forEach(x => {
      const teach = DB.arks.filter(a => a[3].some(i => DB.skills[i][0] === x.n));
      if (teach.length && !teach.some(a => S.a.includes(a[0]))) add('a', teach[0][0], teach[0][0]);
    });
    const miss = P.filter(p => !p.has).length;
    const kind = !miss ? 'kInv' : miss === P.length ? 'kTheory' : 'kHybrid';
    $('res').insertAdjacentHTML('afterbegin', `<div class="card"><h3>${esc(t(kind))}</h3><details ${miss ? 'open' : ''}><summary>${esc(t('toGet'))}: ${miss}</summary>${P.sort((a, b) => a.has - b.has).map(p => `<p style="margin:8px 0"><b>${esc(p.name)}</b><br><button class="sm" data-has="1" data-list="${p.list}" data-key="${esc(p.key)}" ${p.has ? 'style="border:3px solid var(--gold)"' : ''}>${p.has ? '✓ ' : ''}${esc(t('haveIt'))}</button> <button class="sm" data-has="0" data-list="${p.list}" data-key="${esc(p.key)}" ${p.has ? '' : 'style="border:3px solid var(--gold)"'}>${p.has ? '' : '✓ '}${esc(t('dontHave'))}</button></p>`).join('')}</details></div>`);
  }
  function gearCell(it, slot, subs, why, extraOpts) {
    const locked = slot === 'acc0' || slot === 'acc1' ? lock.acc && lock.acc[+slot.slice(3)] : lock[slot];
    const name = it ? (Array.isArray(it) ? it : null) : null;
    const main = slot === 'ark'
      ? (it ? `<b>${esc(it[0])}</b> ${rarB(it[1])}<small class="desc">${esc(T.desc(it[2]).slice(0, 200))}</small>` : `<small>${esc(t('noArks'))}</small>`)
      : (name ? `<b>${elDot(it[5])}${esc(it[1])}</b> ${rarB(it[4])}<small class="desc">${esc(T.type(it[3], LCE) + ' · ' + T.desc(it[10]).slice(0, 160))}</small>` : `<small>${esc(t('noneOwned'))}</small>`);
    const whyTxt = why ? `<span class="why">${esc(t('why'))}: ${esc(T.why(why))}</span>` : '';
    const opts = (subs || []).map(s => `<option value="${esc(s.id)}">${esc(s.name)} · ${s.pct}%${s.why ? ' · ' + esc(T.why(s.why)) : ''}</option>`).join('') + (extraOpts || '');
    const sel = `<select class="swap" data-slot="${slot}" aria-label="${esc(t('change'))}"><option value="">${esc(t('change'))}…</option>${locked ? `<option value="__auto">${esc(t('auto'))}</option>` : ''}${opts ? `<optgroup label="${esc(t('recom'))}">${opts}</optgroup>` : ''}<option value="__search">${esc(t('searchOther'))}</option></select>`;
    return main + whyTxt + (locked ? ` <span class="lock">🔒 ${esc(t('locked'))}</span>` : '') + sel;
  }
  function render(r, o) {
    const U = r.unit;
    const warn = r.warn.slice();
    if (!S.u[U.n]) warn.unshift(t('notMine'));
    if (!S.a.length) warn.unshift(t('noArks'));
    const rows = [[t('ark'), gearCell(r.ark, 'ark', r.subs.ark, r.why.ark)], [t('weapon'), gearCell(r.w1, 'w1', r.subs.w1, r.why.w1)]];
    if (r.w2) rows.push([t('weapon2'), gearCell(r.w2, 'w2', r.subs.w2, r.why.w2, `<option value="none">${esc(t('useArmor'))}</option>`)]);
    else rows.push([t('armor'), gearCell(r.armor, 'armor', r.subs.armor, r.why.armor)]);
    [0, 1].forEach(k => rows.push([t('acc') + ' ' + (k + 1), gearCell(r.accs[k], 'acc' + k, r.subs.acc, r.why.acc[k])]));
    const c = r.crest;
    rows.push([t('crest'), `<b>${esc(c.name)}</b>${c.none ? ' <small>' + esc(t('noneOwned')) + '</small>' : ''}<small>${c.none ? '' : esc(t('crestTraits', c.traits.join(', '), c.stats))}</small>`]);
    if (U.ins.length) rows.push([t('ins'), `<small>${esc(t('insGives'))}: ${esc(U.ins.slice(0, 8).join(', '))}${U.ins.length > 8 ? '…' : ''}.${r.insight.length && !o.insight ? ' ' + esc(t('insRemove')) + ': ' + esc(r.insight.join(', ')) + '.' : ''}</small>`]);
    const elTxt = r.els.map(e => T.el(e, LCE)).join(', ') || t('weaponEl');
    const dTxt = r.dmg === 'mag' ? t('dMag') : r.dmg === 'hyb' ? t('dHyb') : t('dPhys');
    const skRows = r.rows.map((x, k) => `<tr data-n="${esc(x.n)}"><td class="num">${k + 1}</td><td>${esc(x.n)}${(lock.skills || []).includes(x.n) ? ' <span class="lock">🔒</span>' : ''}<small class="desc">${esc(T.desc(x.d).slice(0, 140))}</small></td><td class="num">${x.sc}</td><td class="num">${x.acc}</td><td><small>${esc(x.arks.join('; '))}</small></td><td><button class="x" data-ban="${esc(x.n)}" aria-label="${esc(t('remove'))} ${esc(x.n)}">✕</button></td></tr>`).join('');
    const fssTxt = r.fss.length ? `<p><b>FSS (espacios libres, no gastan SC)</b></p><ul>${r.fss.map(x => `<li>Espacio de ${x.max}: <b>${esc(x.n)}</b> (${x.sc}) <button class="x" data-ban="${esc(x.n)}" aria-label="${esc(t('remove'))} ${esc(x.n)}">✕</button><small>${esc(T.desc(x.d).slice(0, 140))} · ${esc(x.arks.join('; '))}</small></li>`).join('')}</ul>` : '';
    const cutTxt = r.limit < 130 && r.cut.remove.length ? `<div class="cut"><b>${esc(t('cutFor', r.limit, r.cut.remove.join(', '), r.cut.left))}</b></div>` : (r.limit < 130 ? `<div class="cut">${esc(t('allFits', r.limit, r.total))}</div>` : '');
    const skip = r.skip.length ? `<p><b>${esc(t('noVan'))}</b> ${esc(t('noVanWhy'))}: ${esc(r.skip.map(([n, w]) => n + ' — ' + T.msg(w)).join('; '))}.</p>` : '';
    const drop = r.dropped.length ? `<p><b>${esc(t('dropped'))}</b> ${esc(t('droppedWhy'))}: ${esc(r.dropped.join(', '))}.</p>` : '';
    const want = r.want.length ? `<div class="card"><h3>${esc(t('want'))}</h3><ul>${r.want.map(w => `<li><b>${esc(w.name)}</b> ${rarB(w.r)} — ${esc(w.slot === 'Arca' ? t('ark') : w.slot === 'Arma' ? t('weapon') : w.slot === 'Armadura' ? t('armor') : t('acc'))}${esc(t('wantGain', w.gain))}${w.why ? '<small>' + esc(T.why(w.why)) + '</small>' : ''}</li>`).join('')}</ul></div>` : '';
    const teachable = [...new Set(DB.arks.filter(a => S.a.includes(a[0])).flatMap(a => a[3]))].map(i => DB.skills[i][0]).filter(n => !r.rows.some(x => x.n === n)).sort();
    const notes = r.notes.concat(warn).map(x => T.msg(x));
    $('res').innerHTML = `<section class="card" style="border-left:3px solid var(--gold)">${summary(r,o).map((s,i)=>i?`<p>${esc(s)}</p>`:`<h3>${esc(s)}</h3>`).join("")}</section><section class="card combatReport">${analysisLines(r,o).map((s,i)=>i?`<p>${esc(s)}</p>`:`<h3>${esc(s)}</h3>`).join("")}</section><div class="card"><h3>${esc(U.n)} · ${esc(T.role(r.mode, LCE))}${o.el ? ' · ' + esc(t('only') + ' ' + T.el(o.el, LCE)) : ''}</h3>
      <p class="count">${esc(t('dmgLine', elTxt, dTxt, r.soloDmg ? t('fSolo') : t('fWith'), o.race ? T.race(o.race) : ''))}</p>
      <table class="eq"><thead><tr><th>${esc(t('slot'))}</th><th>${esc(t('what'))}</th></tr></thead><tbody>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${b}</td></tr>`).join('')}</tbody></table>
      ${Object.keys(lock).length ? `<button class="sm" id="unlock" style="margin-top:8px">${esc(t('resetAll'))}</button>` : ''}</div>
      <div class="cols"><div class="card"><h3>${esc(t('play'))}</h3><ul>${r.play.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="count exp">${esc(t('power'))}: <b>${r.power}</b> — ${esc(t('powerNote'))}</p></div>
      <div class="card"><h3>${esc(t('stats'))}</h3><div class="scroll"><table class="stats"><thead><tr><th></th>${['HP', 'MP', 'STR', 'DEF', 'INT', 'MND'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>
      <tr class="exp"><td>${esc(t('statBase'))}</td>${r.stats.base.map(v => `<td>${v.toLocaleString()}</td>`).join('')}</tr><tr class="exp"><td>${esc(t('statGear'))}</td>${r.stats.gear.map((v, k) => `<td>+${v.toLocaleString()}${r.stats.wMul[k] ? '<small>' + esc(t('armMul', 1 + r.stats.wMul[k] / 100)) + '</small>' : ''}</td>`).join('')}</tr>
      <tr class="exp"><td>${esc(t('statPct'))}</td>${r.stats.pct.map(v => `<td>${v ? '+' + v + '%' : ''}</td>`).join('')}</tr><tr><td><b>${esc(t('statNoBuff'))}</b></td>${r.stats.final.map(v => `<td><b>${v.toLocaleString()}</b></td>`).join('')}</tr>
      <tr id="battleRow"><td><b>${esc(t('statBattle'))}</b></td>${r.stats.final.map(() => '<td></td>').join('')}</tr></tbody></table></div>
      <div class="bar" style="margin-top:8px"><label>${esc(t('buffSel'))} <select id="bBuff"><option value="0">${esc(t('buffNone'))}</option><option value="20">${esc(t('buffNorm'))}</option><option value="35">${esc(t('buffGrand'))}</option></select></label><label><input type="checkbox" id="bCond"> ${esc(t('condMax'))}</label></div>
      ${r.stats.condSrc.length ? `<details class="exp"><summary class="count">${esc(t('condList'))} (${r.stats.condSrc.length})</summary><ul>${r.stats.condSrc.map(c => `<li><small>${esc(T.desc(c))}</small></li>`).join('')}</ul></details>` : ''}
      <p class="count">${esc(t('statNote2'))}</p></div></div>
      ${notes.length ? `<div class="card warn"><ul>${notes.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      <div class="card"><h3>${esc(t('skills'))} (${r.total})</h3>${fssTxt}${cutTxt}
      <div class="scroll"><table class="stack sk"><thead><tr><th class="num">${esc(t('num'))}</th><th>${esc(t('skill'))}</th><th class="num">SC</th><th class="num">${esc(t('acc2'))}</th><th>${esc(t('teaches'))}</th><th></th></tr></thead><tbody>${skRows}</tbody></table></div>
      <div class="bar" style="margin-top:10px"><input type="search" id="addSk" list="teachList" placeholder="${esc(t('addPh'))}" style="flex:1 1 240px;min-height:40px;border:2px solid var(--line);border-radius:10px;background:var(--bg);padding:0 10px"><datalist id="teachList">${teachable.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist><button class="sm" id="addBtn">${esc(t('add'))}</button></div>
      ${drop}${skip}
      <div class="bar" style="margin-top:12px"><button class="sm" id="bSave">${esc(t('save'))}</button><button class="sm" id="bCmp">${esc(pinned ? t('stopCompare') : t('compare'))}</button><button class="sm" id="bCopy">${esc(t('copy'))}</button><button class="sm" id="bShare">${esc(t('share'))}</button><button class="sm" id="bImg">${esc(t('image'))}</button><button class="sm" id="bDisc">${esc(t('discord'))}</button><button class="sm exp" id="bVar">${esc(t('variants'))}</button><button class="sm" id="bPub">${esc(t('publish'))}</button><a class="sm" id="bRep" target="_blank" rel="noopener">${esc(t('report'))}</a><span id="cpm" class="count"></span></div></div>
      ${want}`;
    $('bRep').href = issueURL(r, o);
    const bb = () => { const v = r.stats.battle(+$('bBuff').value, $('bCond').checked); [...$('battleRow').cells].slice(1).forEach((c, k) => c.innerHTML = `<b>${v[k].toLocaleString()}</b>`); S.bBuff = $('bBuff').value; S.bCond = $('bCond').checked; save(); };
    $('bBuff').value = S.bBuff || '35'; $('bCond').checked = S.bCond !== false; $('bBuff').onchange = bb; $('bCond').onchange = bb; bb();
  }
  // buscador de cualquier otra pieza (no solo las recomendadas)
  function pickOther(slot) {
    const r = last.r, U = r.unit, kindOf = slot === 'ark' ? 'ark' : slot.startsWith('acc') ? 'accessory' : slot === 'armor' ? 'attire' : 'weapon';
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div style="width:min(96vw,680px)"><h3>${esc(t('pickOther'))}</h3><div class="bar"><input type="search" id="poQ" placeholder="${esc(t('search'))}" style="flex:1;min-height:40px;border:2px solid var(--line);border-radius:10px;background:var(--bg);padding:0 10px"><label class="count"><input type="checkbox" id="poAll"> ${esc(t('inclAll'))}</label></div><div id="poL" class="list" style="max-height:60vh;overflow:auto"></div><button class="sm" id="poC" style="margin-top:8px">${esc(t('close'))}</button></div>`;
    document.body.appendChild(m);
    const cur = slot === 'ark' ? r.ark : slot === 'w1' ? r.w1 : slot === 'w2' ? r.w2 : slot === 'armor' ? r.armor : r.accs[+slot.slice(3)];
    const draw = () => {
      const all = $('poAll').checked, q = norm($('poQ').value);
      let rated;
      if (kindOf === 'ark') rated = LCE.rateArks(DB, DB.arks.filter(a => (all || S.a.includes(a[0])) && (!q || norm(a[0]).includes(q))), r.ctx);
      else rated = LCE.rateItems(DB, U, DB.items.filter(it => it[2] === kindOf && LCE.canEquip(U, it) && (all || S.i.includes(it[0])) && (!q || norm(it[1]).includes(q))), r.ctx);
      const ref = cur ? (kindOf === 'ark' ? LCE.rateArks(DB, [cur], r.ctx)[0][0] : LCE.rateItems(DB, U, [cur], r.ctx)[0][0]) : 0;
      rated.sort((a, b) => b[0] - a[0]);
      $('poL').innerHTML = rated.slice(0, 200).map(([sc, x]) => { const id = kindOf === 'ark' ? x[0] : x[0], nm = kindOf === 'ark' ? x[0] : x[1], mine = kindOf === 'ark' ? S.a.includes(x[0]) : S.i.includes(x[0]);
        return `<button class="row" data-id="${esc(id)}" ${mine ? '' : 'disabled'} style="text-align:left;width:100%;cursor:${mine ? 'pointer' : 'default;opacity:.55'}"><span>${kindOf === 'ark' ? '' : elDot(x[5])}</span><span><b>${esc(nm)}</b>${x === cur ? ' <small class="lock">' + esc(t('curLbl')) + '</small>' : ''}<small>${kindOf === 'ark' ? '' : esc(T.type(x[3], LCE)) + ' · '}${esc(t('vsCur'))} ${ref > 0 ? Math.round(sc / ref * 100) : '—'}%${mine ? '' : ' · ' + esc(t('notOwnedTag'))}</small></span>${rarB(kindOf === 'ark' ? x[1] : x[4])}</button>`; }).join('');
    };
    $('poQ').oninput = draw; $('poAll').onchange = draw; draw();
    m.addEventListener('click', e => {
      if (e.target === m || e.target.id === 'poC') { m.remove(); return; }
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const v = b.dataset.id;
      if (slot.startsWith('acc')) { const k = +slot.slice(3); lock.acc = lock.acc || [r.accs[0] && r.accs[0][0], r.accs[1] && r.accs[1][0]]; lock.acc[k] = v; } else lock[slot] = v;
      m.remove(); go();
    });
  }
  // acciones dentro del resultado
  $('res').addEventListener('change', e => {
    const s = e.target.closest('select.swap'); if (!s || !s.value) return;
    const slot = s.dataset.slot, v = s.value;
    if (v === '__search') { s.value = ''; pickOther(slot); return; }
    if (slot.startsWith('acc')) { const k = +slot.slice(3); lock.acc = lock.acc || [last.r.accs[0] && last.r.accs[0][0], last.r.accs[1] && last.r.accs[1][0]]; if (v === '__auto') delete lock.acc; else lock.acc[k] = v; }
    else if (v === '__auto') delete lock[slot]; else lock[slot] = v;
    if (slot === 'w2' && v === 'none') delete lock.armor;
    go();
  });
  $('res').addEventListener('click', async e => {
    const b = e.target.closest('button');
    const tr = e.target.closest('tr[data-n]'); if (tr && !b) tr.classList.toggle('open');
    if (!b) return;
    if (b.dataset.has) {
      const list = b.dataset.list, key = list === 'i' ? DB.items.find(it => String(it[0]) === b.dataset.key)[0] : b.dataset.key;
      const k = S[list].indexOf(key);
      if (b.dataset.has === '1' && k < 0) S[list].push(key);
      if (b.dataset.has === '0' && k >= 0) S[list].splice(k, 1);
      save(); renderList(); remind(); go(); return;
    }
    if (b.dataset.ver) { ver = +b.dataset.ver; go(); return; }
    if (b.dataset.ban) { const n = b.dataset.ban; lock.ban = [...new Set([...(lock.ban || []), n])]; lock.skills = (lock.skills || []).filter(x => x !== n); go(); return; }
    if (b.id === 'unlock') { lock = {}; go(); return; }
    if (b.id === 'addBtn') { const n = $('addSk').value.trim(); if (!DB.skillIdx.has(n)) return; lock.skills = [...new Set([...(lock.skills || []), n])]; lock.ban = (lock.ban || []).filter(x => x !== n); go(); return; }
    if (b.id === 'bSave') {
      const res = { items: [last.r.w1, last.r.w2, last.r.armor, ...last.r.accs].filter(Boolean).map(i => i[0]), ark: last.r.ark && last.r.ark[0], text: buildText(last.r, last.o) };
      const entry = { name: `${sceneName(last.o)} · ${last.unit} · ${T.role(last.mode, LCE)}${last.o.el ? ' · ' + T.el(last.o.el, LCE) : ''}${last.o.focus === 'farm' ? ' · ' + t('fFarm').split(' (')[0] : ''}`, unit: last.unit, mode: last.mode, o: { ...last.o, excludeItems: undefined, excludeArks: undefined }, res, date: Date.now() };
      const k = S.saved.findIndex(x => (x.o.scenario||scenarios[0])===entry.o.scenario && x.unit === entry.unit && x.mode === entry.mode && (x.o.el || '') === (entry.o.el || '') && (x.o.focus || '') === (entry.o.focus || ''));
      if (k >= 0) { const old = S.saved.splice(k, 1)[0]; entry.versions = [{ o: old.o, res: old.res, date: old.date }, ...(old.versions || [])].slice(0, 10); entry.tags = old.tags; entry.notes = old.notes; }
      S.saved.unshift(entry); S.saved = S.saved.slice(0, 100); save(); renderSaved(); fillSelects(); $('cpm').textContent = t('saved'); return;
    }
    if (b.id === 'bDisc') { copyText(discordText(last.r, last.o), t('copied')); return; }
    if (b.id === 'bVar') { showVariants(last.r, last.o); return; }
    if (b.id === 'bPub') { const code = await pack(sharePayload(last.r, last.o)); window.open(publishURL(last.r, last.o, code), '_blank', 'noopener'); return; }
    if (b.id === 'bCmp') { pinned = pinned ? null : { ...last }; go(); return; }
    if (b.id === 'bCopy') { copyText(buildText(last.r, last.o), t('copied')); return; }
    if (b.id === 'bShare') { const code = await pack(sharePayload(last.r, last.o)); copyText(location.href.split('#')[0] + '#b=' + code, t('shareOk')); return; }
    if (b.id === 'bImg') { showImage(last.r, last.o); return; }
  });
  $('res').addEventListener('keydown', e => { if (e.target.id === 'addSk' && e.key === 'Enter') $('addBtn').click(); });
  async function copyText(txt, ok) { try { await navigator.clipboard.writeText(txt); $('cpm') && ($('cpm').textContent = ok); return true; } catch (e) { $('cpm') && ($('cpm').textContent = t('copyFail')); prompt('', txt); return false; } }
  function buildText(r, o) {
    return [...summary(r,o),`${r.unit.n} — ${T.role(r.mode, LCE)}${o.el ? ' (' + T.el(o.el, LCE) + ')' : ''}`, `${t('ark')}: ${r.ark ? r.ark[0] : '-'}`, `${t('weapon')}: ${r.w1 ? r.w1[1] : '-'}`,
      r.w2 ? `${t('weapon')} 2: ${r.w2[1]}` : `${t('armor')}: ${r.armor ? r.armor[1] : '-'}`, `${t('acc')}: ${r.accs.map(a => a[1]).join(' + ') || '-'}`,
      `${t('crest')}: ${r.crest.name} (${r.crest.traits.join(', ')})`, `${t('skills')} (${r.total}): ` + r.rows.map(x => `${x.n} ${x.sc}`).join(', '), r.fss.length ? 'FSS: ' + r.fss.map(x => x.n).join(', ') : '',
      r.limit < 130 && r.cut.remove.length ? t('cutFor', r.limit, r.cut.remove.join(', '), r.cut.left) : ''].filter(Boolean).join('\n');
  }
  function discordText(r, o) {
    const E = { Fire: '🔥', Ice: '❄️', Earth: '🪨', Thunder: '⚡', Light: '✨', Dark: '🌑', None: '⚪' };
    return [...summary(r,o),`**${r.unit.n}** — ${T.role(r.mode, LCE)} ${r.els.map(e => E[e] || '').join('')}`, `> **${t('ark')}:** ${r.ark ? r.ark[0] : '-'}`, `> **${t('weapon')}:** ${r.w1 ? r.w1[1] : '-'}${r.w2 ? ' + ' + r.w2[1] : ''}`,
      r.w2 ? '' : `> **${t('armor')}:** ${r.armor ? r.armor[1] : '-'}`, `> **${t('acc')}:** ${r.accs.map(a => a[1]).join(' + ')}`, `> **${t('crest')}:** ${r.crest.name} (${r.crest.traits.join(', ')})`,
      `**${t('skills')} (${r.total}):** ${r.rows.map(x => x.n + ' `' + x.sc + '`').join(', ')}`, r.fss.length ? '**FSS:** ' + r.fss.map(x => x.n).join(', ') : '', r.limit < 130 && r.cut.remove.length ? `*${t('cutFor', r.limit, r.cut.remove.join(', '), r.cut.left)}*` : '', `<${location.href.split('#')[0]}>`].filter(Boolean).join('\n');
  }
  function showVariants(r, o) {
    const U = r.unit, vs = DB.units.filter(u => (u.c || u.n) === (U.c || U.n) && u.md[r.mode]);
    const rows = vs.map(u => { const x = LCE.build(DB, u.n, r.mode, own(), { ...o, lock: {} }); return [u, x]; }).sort((a, b) => b[1].power - a[1].power);
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div><h3>${esc(t('variantsH', U.c || U.n))}</h3><table><thead><tr><th>${esc(t('unit'))}</th><th class="num">${esc(t('power'))}</th><th>${esc(t('ark'))}</th></tr></thead><tbody>${rows.map(([u, x]) => `<tr><td>${u.els.map(elDot).join('')}${esc(u.n)}${S.u[u.n] ? ' ✓' : ''}</td><td class="num">${x.power}</td><td>${esc(x.ark ? x.ark[0] : '-')}</td></tr>`).join('')}</tbody></table><p class="count">${esc(t('powerNote'))}</p><button class="sm" id="clV">${esc(t('close'))}</button></div>`;
    document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.id === 'clV') m.remove(); });
  }
  function publishURL(r, o, code) {
    const link = location.href.split('#')[0] + '#b=' + code;
    const title = `[Build] ${r.unit.n} · ${r.mode}${o.el ? ' · ' + o.el : ''}`;
    const body = `<!-- lcb:${code} -->\n${buildText(r, o)}\n\n[Abrir en el armador / Open in the builder](${link})\n\n_Votá con 👍 si te funcionó y 👎 si no. / Vote 👍 if it worked, 👎 if not._`;
    return 'https://github.com/Edan1603/-Last-Cloudia-Build-Maker/issues/new?labels=build&title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body.slice(0, 7000));
  }
  function issueURL(r, o) {
    const title = `Build: ${r.unit.n} · ${r.mode}`;
    const body = `**Qué está mal / What's wrong:**\n\n\n---\n${buildText(r, o)}\n\nOpciones: ${JSON.stringify({ sc: o.sc, el: o.el, focus: o.focus, race: o.race, enemyEl: o.enemyEl, enemyType: o.enemyType, insight: o.insight })}\nDatos: ${DB.meta.exported}`;
    return 'https://github.com/Edan1603/-Last-Cloudia-Build-Maker/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body.slice(0, 6000));
  }

  // ---------- comparar ----------
  function renderCompare() {
    if (!pinned || !last) { $('cmp').innerHTML = ''; return; }
    const A = pinned.r, B = last.r;
    const gear = r => [[t('ark'), r.ark && r.ark[0]], [t('weapon'), r.w1 && r.w1[1]], [r.w2 ? t('weapon') + ' 2' : t('armor'), r.w2 ? r.w2[1] : r.armor && r.armor[1]], [t('acc'), r.accs.map(a => a[1]).join(' + ')], [t('crest'), r.crest.name]];
    const ga = gear(A), gb = gear(B);
    const sa = new Set(A.rows.map(x => x.n)), sb = new Set(B.rows.map(x => x.n));
    const col = (r, g, mine, other, cls, label) => `<div class="card"><h3>${esc(label)}</h3><p class="count">${esc(r.unit.n)} · ${esc(T.role(r.mode, LCE))}</p><table class="eq"><tbody>${g.map(([k, v], i) => `<tr><td><b>${esc(k)}</b></td><td class="${v !== (i < ga.length && (cls === 'onlyA' ? gb : ga)[i][1]) ? cls : ''}">${esc(v || '-')}</td></tr>`).join('')}</tbody></table><p>${r.rows.map(x => `<span class="${other.has(x.n) ? '' : cls}">${esc(x.n)} ${x.sc}</span>`).join(', ')}</p></div>`;
    $('cmp').innerHTML = `<h3 style="margin-top:16px">${esc(t('comparing'))}</h3><div class="cols">${col(A, ga, sa, sb, 'onlyA', 'A')}${col(B, gb, sb, sa, 'onlyB', 'B')}</div>`;
  }

  // ---------- equipo ----------
  function teamCfg() { if (!S.team) S.team = { n: 1, sq: [[{}, {}, {}, {}]] }; while (S.team.sq.length < 4) S.team.sq.push([{}, {}, {}, {}]); return S.team; }
  $('auto9').onchange=()=>{$('pool9').hidden=!$('auto9').checked;$('sqs').hidden=$('auto9').checked;};
  function renderTeamSlots() {
    const sel=new Set([...$('candidates9').selectedOptions].map(o=>o.value));
    const names=Object.keys(S.u).filter(n=>DB.unitBy.has(n)).sort();
    $('candidates9').replaceChildren(...names.map(n=>new Option(n,n,false,sel.has(n))));
    const T0 = teamCfg(); $('nsq').value = String(T0.n || 1);
    let h = '';
    for (let s = 0; s < (T0.n || 1); s++) {
      h += `<div class="card"><h3>${esc(t('squad', s + 1))}</h3><div class="squad">` + T0.sq[s].map((m, k) => `<div class="slot"><b>${esc(t('slotN', k + 1))}</b><select data-s="${s}" data-k="${k}" data-f="unit"><option value="">—</option>${names.map(n=>`<option ${m.unit===n?"selected":""}>${esc(n)}</option>`).join("")}</select><select data-s="${s}" data-k="${k}" data-f="mode"><option value="">${esc(t('autoRole'))}</option><option value="DEBUFF" ${m.mode==="DEBUFF"?"selected":""}>Debuffer</option>${MODES.map(x => `<option value="${x}" ${m.mode === x ? 'selected' : ''}>${esc(T.role(x, LCE))}</option>`).join('')}</select><select data-s="${s}" data-k="${k}" data-f="el"><option value="">${esc(t('allMine'))}</option>${ELX.map(e => `<option value="${e}" ${m.el === e ? 'selected' : ''}>${esc(t('only') + ' ' + T.el(e, LCE))}</option>`).join('')}</select></div>`).join('') + `</div></div>`;
    }
    $('sqs').innerHTML = h;
  }
  $('nsq').addEventListener('change', () => { teamCfg().n = +$('nsq').value; save(); renderTeamSlots(); });
  $('sqs').addEventListener('change', e => {
    const el = e.target; if (el.dataset.s === undefined) return;
    const m = teamCfg().sq[+el.dataset.s][+el.dataset.k];
    if (el.dataset.f === 'unit') { const U = findUnit(el.value); m.unit = U ? U.n : el.value; if (U) el.value = U.n; } else m[el.dataset.f] = el.value;
    save();
  });
  $('tgo').addEventListener('click', () => {
    const T0 = teamCfg();
    const goal=$('goal9').value;
    let plan=T0.sq.slice(0,T0.n||1);
    if($('auto9').checked){
      const sel=[...$('candidates9').selectedOptions].map(o=>o.value);
      let pool=(sel.length?sel:Object.keys(S.u)).map(n=>DB.unitBy.get(n)).filter(Boolean);
      const count=new Set(pool.map(u=>u.c||u.n)).size;
      if(count<T0.n){$('tres').textContent='Faltan personajes distintos para armar todos los equipos.';return;}
      plan=plan.map((_,j)=>{
        const team=[],size=Math.min(4,Math.floor(count/T0.n)+(j<count%T0.n?1:0));
        while(team.length<size){
          const ranked=pool.map(u=>{
            const modes=modesFor(u),target=goal==='DEBUFF'?'SUPPORT':goal;
            const mode=modes.find(m=>goal==='survive'?['TANK','HEAL','SUPPORT'].includes(m):m===target)||modes[0]||u.modes[0];
            const [hp,mp,str,def,int,mnd]=u.st||[0,0,0,0,0,0];
            let score=(goal==='survive'||mode==='TANK'?hp/10+def+mnd:mode==='MAG'?int+mp:mode==='HYB'?str+int:mode==='HEAL'||mode==='SUPPORT'?mp+mnd:str*1.3)/100;
            if(mode===target)score+=35;
            if(goal==='DEBUFF'&&/give all enemies.*debuff/i.test(JSON.stringify(u.tr)))score+=35;
            if(goal==='survive'&&['HEAL','TANK','SUPPORT'].includes(mode))score+=18;
            if(!goal&&!['MAG','HYB','PHYS','ULTI'].includes(mode))score-=8;
            const text=(u.tr||[]).map(t=>t[1]).join(' ');
            if($('encounter').value==='boss'&&/damage (?:dealt )?to boss/i.test(text))score+=8;
            if(($('waves9').checked||$('encounter').value==='adds')&&/when defeating|each wave|wave end/i.test(text))score+=6;
            if($('trace').value&&text.toLowerCase().includes('anti-'+$('trace').value.toLowerCase()))score+=10;
            if(team.length&&/give all allies|give other allies/i.test(text))score+=4;
            score+=(S.u[u.n].sc||100)/10;
            const link=(a,b)=>a.n==='Eris Greyrat'&&b.g==='male'&&b.modes.includes('MAG')?32:a.n==='Emperor Lelouch'&&b.els.includes('Light')?16:a.n==='Estelle Bright'&&b.modes.includes('PHYS')?14:a.n==='Spirit Maiden Sera'?12:0;
            const pair=b=>link(u,b)+link(b,u);
            score+=team.length?Math.max(...team.map(v=>pair(DB.unitBy.get(v.unit)))):size>1?Math.max(0,...pool.filter(b=>b!==u).map(pair))*.45:0;
            return {u,mode,score};
          }).sort((a,b)=>b.score-a.score);
          const {u,mode}=ranked[0];team.push({unit:u.n,mode});
          pool=pool.filter(b=>(b.c||b.n)!==(u.c||u.n));
        }
        return team;
      });
    }
    const squads=plan.map(sq=>sq.filter(m=>m.unit&&S.u[m.unit]&&DB.unitBy.has(m.unit)).map(m => { const U = DB.unitBy.get(m.unit); return { unit: U.n, mode: m.mode==='DEBUFF'?'SUPPORT':m.mode || modesFor(U).find(v=>goal==='survive'?['TANK','HEAL','SUPPORT'].includes(v):v===(goal==='DEBUFF'?'SUPPORT':goal)) || U.modes[0], opts: { debuff:m.mode==='DEBUFF'||goal==='DEBUFF'||U.n==='Archbeing Labyreth'&&m.mode==='SUPPORT', el: m.el || undefined, sc: (S.u[U.n] && S.u[U.n].sc) || 100 } }; }));
    if(!squads.some(s=>s.length)){$('tres').textContent='Seleccioná personajes de tu colección.';return;}
    const common = { ...readScene(),encounter:$('encounter').value,waves:$('waves9').checked,focus:goal==='survive'?'tank':$('tfocus').value, race: $('trace').value || undefined, enemyEl: $('teel').value || undefined, enemyType: $('tetype').value || undefined };
    const res = LCE.buildTeam(DB, squads, own(), common);
    let h = res.warn.length ? `<div class="card warn"><ul>${res.warn.map(w => `<li>${esc(T.msg(w))}</li>`).join('')}</ul></div>` : '';
    res.squads.forEach((sq, si) => {
      h += `<div class="card"><h3>${esc(t('squad', si + 1))}</h3>`;
      if (sq.warn.length) h += `<ul class="warn">${sq.warn.map(w => `<li style="color:var(--warn)">${esc(T.msg(w))}</li>`).join('')}</ul>`;
      if (sq.notes.length) h += `<p><b>${esc(t('groupSk'))}:</b> ${esc(sq.notes.map(T.msg).join(' '))}</p>`;
      if (sq.shared.length) h += `<p class="count">${esc(t('shared'))}: ${esc(sq.shared.join(', '))}</p>`;
      sq.members.forEach(r => {
        h += `<div class="member"><b>${r.els.map(elDot).join('')}${esc(r.unit.n)}</b> · ${esc(T.role(r.mode, LCE))} <button class="sm" data-open="${esc(r.unit.n)}" data-mode="${r.mode}">${esc(t('open'))}</button>
          <small>${esc(t('ark'))}: ${esc(r.ark ? r.ark[0] : '-')} · ${esc(t('weapon'))}: ${esc(r.w1 ? r.w1[1] : '-')}${r.w2 ? ' + ' + esc(r.w2[1]) : ' · ' + esc(t('armor')) + ': ' + esc(r.armor ? r.armor[1] : '-')} · ${esc(t('acc'))}: ${esc(r.accs.map(a => a[1]).join(' + '))} · ${esc(t('crest'))}: ${esc(r.crest.name)}</small>
          <small>${esc(t('skills'))} (${r.total}): ${esc(r.rows.map(x => x.n + ' ' + x.sc).join(', '))}</small>${r.fss.length ? `<small>FSS: ${esc(r.fss.map(x => x.n).join(', '))}</small>` : ''}${r.limit < 130 && r.cut.remove.length ? `<small>${esc(t('cutFor', r.limit, r.cut.remove.join(', '), r.cut.left))}</small>` : ''}</div>`;
      });
      h += '</div>';
    });
    $('tres').innerHTML = `<div class="bar"><button class="sm" id="tShare">${esc(t('shareTeam'))}</button><span id="tsm" class="count"></span></div>` + h;
    teamResults=res.squads.flatMap(x=>x.members); LAST_TEAM = { squads: plan, n: T0.n, common };
  });
  let LAST_TEAM = null,teamResults=[];
  $('tres').addEventListener('click', async e => {
    if (e.target.id === 'tShare' && LAST_TEAM) { const link = location.href.split('#')[0] + '#t=' + (await pack(LAST_TEAM)); try { await navigator.clipboard.writeText(link); $('tsm').textContent = t('shareOk'); } catch (er) { prompt('', link); } return; }
    const b = e.target.closest('button[data-open]'); if (!b) return; $('unit').value = b.dataset.open; role = b.dataset.mode; lock = {}; location.hash='#armar';showRoles();
    const r=teamResults.find(x=>x.unit.n===b.dataset.open&&x.mode===role);
    if(r){const o={...r.teamOptions};delete o.party;last={r,o,unit:r.unit.n,mode:role};$('el').value=o.el||'';render(r,o);showRules(r);}else go(); });

  // ---------- mis builds ----------
  function renderSaved() {
    const ft = (S.savedFilter || '').toLowerCase();
    const tagsAll = [...new Set(S.saved.flatMap(s => s.tags || []))];
    $('savedList').innerHTML = (tagsAll.length ? `<div class="chips">${['', ...tagsAll].map(x => `<button class="sm ${ft === x.toLowerCase() ? 'on' : ''}" data-tf="${esc(x)}">${esc(x || '·')}</button>`).join('')}</div>` : '') + (S.saved.length ? S.saved.map((s, k) => (ft && !(s.tags || []).some(x => x.toLowerCase() === ft)) ? '' : `<div class="card"><div class="bar" style="justify-content:space-between"><span><b>${esc(s.name)}</b> <small class="count">${esc(new Date(s.date).toLocaleString(T.lang))}${s.o && s.o.lock && Object.keys(s.o.lock).length ? ' · 🔒' : ''}</small></span><span class="bar" style="margin:0"><button class="sm" data-so="${k}">${esc(t('open'))}</button><button class="sm" data-sd="${k}">${esc(t('del'))}</button></span></div>
      <label class="count">${esc(t('tags'))} <input data-tg="${k}" value="${esc((s.tags || []).join(', '))}" style="width:100%;min-height:36px;border:1px solid var(--line);border-radius:8px;background:var(--bg);padding:0 8px"></label>
      <label class="count">${esc(t('notes'))} <textarea data-nt="${k}" rows="2" style="width:100%;border:1px solid var(--line);border-radius:8px;background:var(--bg);padding:6px">${esc(s.notes || '')}</textarea></label>
      ${(s.versions || []).length ? `<details><summary class="count">${esc(t('versions', s.versions.length))}</summary>${s.versions.map((v, j) => `<div class="bar"><small>${esc(new Date(v.date).toLocaleString(T.lang))} · ${esc((v.res && v.res.ark) || '')}</small><button class="sm" data-rv="${k}:${j}">${esc(t('restore'))}</button></div>`).join('')}</details>` : ''}</div>`).join('') : `<p class="count">${esc(t('noSaved'))}</p>`);
  }
  $('savedList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sd !== undefined) { S.saved.splice(+b.dataset.sd, 1); save(); renderSaved(); fillSelects(); return; }
    if (b.dataset.tf !== undefined) { S.savedFilter = b.dataset.tf; save(); renderSaved(); return; }
    if (b.dataset.rv) { const [k, j] = b.dataset.rv.split(':').map(Number); const s0 = S.saved[k], v = s0.versions[j]; loadOpts(s0.unit, s0.mode, v.o); location.hash = '#armar'; go(); return; }
    const s = S.saved[+b.dataset.so]; if (!s) return;
    loadOpts(s.unit, s.mode, s.o); location.hash = '#armar'; go();
  });
  $('savedList').addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.tg !== undefined) { S.saved[+el.dataset.tg].tags = el.value.split(',').map(x => x.trim()).filter(Boolean); save(); renderSaved(); }
    if (el.dataset.nt !== undefined) { S.saved[+el.dataset.nt].notes = el.value; save(); }
  });
  function loadOpts(unit, mode, o) {
    $('unit').value = unit; role = mode; curUnit = null; showRoles();
    redraw(o);
    $('sc').value = String(o.sc || 100); $('el').value = o.el || ''; $('focus').value = o.focus || 'dmg'; $('ins').checked = !!o.insight;
    $('etype').value = o.enemyType || ''; $('eel').value = o.enemyEl || ''; $('erace').value = o.race || '';
    lock = JSON.parse(JSON.stringify(o.lock || {}));
    ver = o.ver || 0; verKey = unit + '|' + mode;
  }

  // ---------- compresión y códigos ----------
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function deflate(bytes) { if (!window.CompressionStream) return null; const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(cs).arrayBuffer()); }
  async function inflate(bytes) { const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(ds).arrayBuffer()); }
  async function pack(obj) { const raw = new TextEncoder().encode(JSON.stringify(obj)); const z = await deflate(raw); return z ? 'z' + b64u(z) : 'j' + b64u(raw); }
  async function unpack(code) { const b = unb64u(code.slice(1)); return JSON.parse(new TextDecoder().decode(code[0] === 'z' ? await inflate(b) : b)); }
  // colección en bits (cada cosa = 1 bit en el orden fijo de keys.json): el código queda corto
  function bits(list, set) { const out = new Uint8Array(Math.ceil(list.length / 8)); list.forEach((k, i) => { if (set.has(k)) out[i >> 3] |= 1 << (i & 7); }); return out; }
  function unbits(list, bytes) { const r = []; list.forEach((k, i) => { if (bytes[i >> 3] & (1 << (i & 7))) r.push(k); }); return r; }
  async function collCode() {
    const parts = [bits(KEYS.u, new Set(Object.keys(S.u))), bits(KEYS.a, new Set(S.a)), bits(KEYS.i, new Set(S.i)), bits(KEYS.c, new Set(S.c))];
    const sc = KEYS.u.filter(n => S.u[n]).map(n => Math.round((S.u[n].sc || 100) / 10));
    const head = [KEYS.u.length, KEYS.a.length, KEYS.i.length, KEYS.c.length].flatMap(n => [n >> 8, n & 255]);
    const all = new Uint8Array(head.length + parts.reduce((t2, p) => t2 + p.length, 0) + sc.length);
    let o = 0; all.set(head, o); o += head.length; for (const p of parts) { all.set(p, o); o += p.length; } all.set(sc, o);
    const z = await deflate(all);
    return 'LC2.' + (z ? 'z' + b64u(z) : 'r' + b64u(all));
  }
  async function importAny(txt) {
    txt = txt.trim();
    if (txt.includes('#c=')) txt = decodeURIComponent(txt.split('#c=')[1]);
    if (txt.startsWith('LC2.')) {
      const body = txt.slice(4); let b = unb64u(body.slice(1)); if (body[0] === 'z') b = await inflate(b);
      const n = [0, 2, 4, 6].map(i => (b[i] << 8) | b[i + 1]); let o = 8;
      const take = (len, list) => { const r = unbits(list.slice(0, len), b.subarray(o, o + Math.ceil(len / 8))); o += Math.ceil(len / 8); return r; };
      const u = take(n[0], KEYS.u), a = take(n[1], KEYS.a), i = take(n[2], KEYS.i), c = take(n[3], KEYS.c);
      const U = {}; u.forEach((name, k) => U[name] = { sc: (b[o + k] || 10) * 10 });
      return { u: U, a, i, c };
    }
    const raw = txt.startsWith('LCBM1:') ? decodeURIComponent(escape(atob(txt.slice(6)))) : txt;
    const v = JSON.parse(raw); if (!v || typeof v !== 'object' || !v.u) throw 0;
    return { u: v.u || {}, a: v.a || [], i: v.i || [], c: v.c || [] };
  }
  function applyImport(v) { S.u = v.u; S.a = v.a; S.i = v.i; S.c = v.c; save(); renderList(); }
  $('copy').addEventListener('click', async () => { const code = await collCode(); $('bk').value = code; try { await navigator.clipboard.writeText(code); $('copied').textContent = t('codeCopied'); } catch (e) { $('copied').textContent = t('copyFail'); } S.lastBk = Date.now(); save(); remind(); });
  $('copyLink').addEventListener('click', async () => { const link = location.href.split('#')[0] + '#c=' + (await collCode()); try { await navigator.clipboard.writeText(link); $('copied').textContent = t('linkCopied'); } catch (e) { $('bk').value = link; $('copied').textContent = t('copyFail'); } S.lastBk = Date.now(); save(); remind(); });
  const qrLabel = k => { const b = $('qrBtn'); b.dataset.t = k; b.textContent = t(k); };
  $('qrBtn').addEventListener('click', async () => {
    if ($('qrBtn').dataset.t === 'hideQR') { $('qr').innerHTML = ''; qrLabel('showQR'); return; }
    qrLabel('hideQR');
    const link = location.href.split('#')[0] + '#c=' + (await collCode());
    const draw = () => { if ($('qrBtn').dataset.t !== 'hideQR') return; try { const q = qrcode(0, 'L'); q.addData(link); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { $('qr').textContent = t('copyFail'); } };
    if (window.qrcode) draw(); else { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = draw; s.onerror = () => { $('qr').textContent = 'QR no disponible'; }; document.head.appendChild(s); }
    S.lastBk = Date.now(); save(); remind();
  });
  $('load2').addEventListener('click', async () => { try { applyImport(await importAny($('bk').value)); $('bkmsg').textContent = t('codeOk'); } catch (e) { $('bkmsg').textContent = t('codeBad'); } });
  $('file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; f.text().then(async x => { try { applyImport(await importAny(x)); $('bkmsg').textContent = t('codeOk'); } catch (er) { $('bkmsg').textContent = t('codeBad'); } }); });
  $('saveFile').addEventListener('click', async () => {
    const code = await collCode(); const name = 'lastcloudia-coleccion-' + new Date().toISOString().slice(0, 10) + '.txt';
    const file = new File([code], name, { type: 'text/plain' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); S.lastBk = Date.now(); save(); remind(); return; } } catch (e) {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    S.lastBk = Date.now(); save(); remind();
  });
  // descarga directa, sin pasar por el menú de compartir
  $('dlFile').addEventListener('click', async () => {
    const url = URL.createObjectURL(new Blob([await collCode()], { type: 'text/plain' }));
    const a = document.createElement('a'); a.href = url; a.download = 'lastcloudia-coleccion-' + new Date().toISOString().slice(0, 10) + '.txt';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    S.lastBk = Date.now(); save(); remind(); $('bkmsg').textContent = t('dlOk');
  });
  function remind() {
    const has = Object.keys(S.u).length + S.a.length + S.i.length > 0;
    const old = !S.lastBk || Date.now() - S.lastBk > 7 * 864e5;
    $('remind').innerHTML = has && old ? `<div class="banner"><span>${esc(t('remind'))}</span><a href="#respaldo" class="sm" style="font-weight:800">${esc(t('remindGo'))}</a></div>` : '';
  }

  // ---------- build compartida por link ----------
  function sharePayload(r, o) {
    return { u: r.unit.n, m: r.mode, o: { ...Object.fromEntries([...fields,...battleKeys,...Object.keys(metrics),"scenario","mpCost"].map(k=>[k,o[k]])),sc: o.sc, el: o.el, focus: o.focus, race: o.race, enemyEl: o.enemyEl, enemyType: o.enemyType, insight: o.insight, ver: o.ver }, fss: r.fss.map(x => x.n), ark: r.ark && r.ark[0], w1: r.w1 && r.w1[1], w2: r.w2 && r.w2[1], ar: r.armor && r.armor[1], acc: r.accs.map(a => a[1]), cr: [r.crest.name, r.crest.traits], sk: r.rows.map(x => [x.n, x.sc]), cut: r.limit < 130 ? [r.limit, r.cut.remove] : null };
  }
  async function handleHash() {
    const h = location.hash;
    if (h.startsWith('#c=')) {
      try { const v = await importAny(decodeURIComponent(h.slice(3))); if (confirm(t('importAsk'))) { applyImport(v); S.lastBk = Date.now(); save(); remind(); } } catch (e) { alert(t('codeBad')); }
      history.replaceState(null, '', location.pathname + '#coleccion');
    } else if (h.startsWith('#t=')) {
      try { const p = await unpack(h.slice(3)); S.team = { n: p.n, sq: p.squads.concat([[{}, {}, {}, {}], [{}, {}, {}, {}], [{}, {}, {}, {}]]).slice(0, 4) }; save(); renderTeamSlots();
        $('tfocus').value = p.common.focus || 'dmg'; $('trace').value = p.common.race || ''; $('teel').value = p.common.enemyEl || ''; $('tetype').value = p.common.enemyType || '';
        history.replaceState(null, '', location.pathname + '#equipo'); route(); $('tgo').click(); } catch (e) {}
      return;
    } else if (h.startsWith('#b=')) {
      try {
        const p = await unpack(h.slice(3));
        let acc = 0;
        const no = ' <small class="lock">' + esc(t('notOwnedTag')) + '</small>';
        const ai = n => !n ? '-' : esc(n) + (S.a.includes(n) ? '' : no);
        const ii = n => !n ? '-' : esc(n) + (DB.items.some(it => it[1] === n && S.i.includes(it[0])) ? '' : no);
        $('sharedView').innerHTML = `<div class="card" style="border-color:var(--gold)"><h3>${esc(t('sharedBuild'))}: ${esc(sceneName(p.o))} · ${esc(p.u)} · ${esc(T.role(p.m, LCE))}</h3><p class="count">${esc(t('sharedBy'))}</p>
          <table class="eq"><tbody><tr><td><b>${esc(t('ark'))}</b></td><td>${ai(p.ark)}</td></tr><tr><td><b>${esc(t('weapon'))}</b></td><td>${ii(p.w1)}</td></tr><tr><td><b>${esc(p.w2 ? t('weapon2') : t('armor'))}</b></td><td>${ii(p.w2 || p.ar)}</td></tr><tr><td><b>${esc(t('acc'))}</b></td><td>${(p.acc || []).map(ii).join(' + ')}</td></tr><tr><td><b>${esc(t('crest'))}</b></td><td>${esc(p.cr[0])}${S.c.includes(p.cr[0]) || p.cr[0] === '—' ? '' : no} (${esc(p.cr[1].join(', '))})</td></tr></tbody></table>
          <table class="stack" style="margin-top:10px"><thead><tr><th class="num">${esc(t('num'))}</th><th>${esc(t('skill'))}</th><th class="num">SC</th><th class="num">${esc(t('acc2'))}</th></tr></thead><tbody>${p.sk.map(([n, sc], k) => `<tr><td class="num">${k + 1}</td><td>${esc(n)}</td><td class="num">${sc}</td><td class="num">${acc += sc}</td></tr>`).join('')}</tbody></table>
          ${p.fss && p.fss.length ? `<p><b>FSS:</b> ${esc(p.fss.join(', '))}</p>` : ''}
          ${p.cut && p.cut[1].length ? `<div class="cut">${esc(t('cutFor', p.cut[0], p.cut[1].join(', '), ''))}</div>` : ''}
          <button class="main" id="rebuildMine" style="margin-top:10px">${esc(t('rebuildMine'))}</button></div>`;
        $('rebuildMine').addEventListener('click', () => { loadOpts(p.u, p.m, p.o); $('sharedView').innerHTML = ''; go(); });
      } catch (e) {}
      history.replaceState(null, '', location.pathname + '#armar');
    }
  }

  // ---------- imagen de la build ----------
  function showImage(r, o) {
    const W = 900, pad = 28, lh = 26;
    const gear = [[t('ark'), r.ark && r.ark[0]], [t('weapon'), r.w1 && r.w1[1]], [r.w2 ? t('weapon') + ' 2' : t('armor'), r.w2 ? r.w2[1] : r.armor && r.armor[1]], [t('acc') + ' 1', r.accs[0] && r.accs[0][1]], [t('acc') + ' 2', r.accs[1] && r.accs[1][1]], [t('crest'), r.crest.name + ' — ' + r.crest.traits.join(', ')]];
    const half = Math.ceil((r.rows.length + r.fss.length) / 2);
    const H = pad * 2 + 38 + 70 + gear.length * lh + 50 + half * 24 + (r.limit < 130 && r.cut.remove.length ? 60 : 0) + 30;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#0b1830'; g.fillRect(0, 0, W, H); g.fillStyle = '#2f7fe0'; g.fillRect(0, 0, W, 64);
    g.fillStyle = '#fff'; g.font = 'bold 26px system-ui, sans-serif'; g.fillText(`${r.unit.n} · ${T.role(r.mode, LCE)}`, pad, 42);
    g.font="16px system-ui";g.fillStyle="#ffc23d";g.fillText(summary(r,o)[0],pad,90,W-2*pad);let y = 102 + pad + 6; g.font = '17px system-ui, sans-serif';
    for (const [k, v] of gear) { g.fillStyle = '#9fb3cf'; g.fillText(k, pad, y); g.fillStyle = '#e7f0fc'; g.fillText(String(v || '-').slice(0, 70), pad + 150, y); y += lh; }
    y += 20; g.fillStyle = '#ffc23d'; g.font = 'bold 19px system-ui, sans-serif'; g.fillText(`${t('skills')} (${r.total})`, pad, y); y += 28;
    g.font = '15px system-ui, sans-serif'; g.fillStyle = '#e7f0fc';
    r.rows.concat(r.fss.map(x => ({ n: 'FSS ' + x.n, sc: x.sc }))).forEach((x, k) => { const col = k < half ? 0 : 1, row = k < half ? k : k - half; g.fillText(`${x.n} · ${x.sc}`.slice(0, 48), pad + col * (W / 2 - 10), y + row * 24); });
    y += half * 24 + 10;
    if (r.limit < 130 && r.cut.remove.length) { g.fillStyle = '#ffc23d'; g.font = '15px system-ui, sans-serif'; wrap(g, t('cutFor', r.limit, r.cut.remove.join(', '), r.cut.left), pad, y + 10, W - pad * 2, 20); }
    g.fillStyle = '#9fb3cf'; g.font = '13px system-ui, sans-serif'; g.fillText('PvE · edan1603.github.io/-Last-Cloudia-Build-Maker', pad, H - 12);
    const url = cv.toDataURL('image/png');
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div><p>${esc(t('imgHint'))}</p><img src="${url}" alt="${esc(r.unit.n)}"><div class="bar"><a class="sm" download="build-${esc(r.unit.n.replace(/\W+/g, '-'))}.png" href="${url}">PNG</a><button class="sm" id="shImg">${esc(t('shareImg'))}</button><button class="sm" id="clImg">${esc(t('close'))}</button></div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m || e.target.id === 'clImg') m.remove(); });
    $('shImg').addEventListener('click', () => cv.toBlob(async b => { const f = new File([b], 'build.png', { type: 'image/png' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: r.unit.n }); } catch (e) {} }));
  }
  function wrap(g, text, x, y, w, lh) { let line = ''; for (const word of text.split(' ')) { const tt = line + word + ' '; if (g.measureText(tt).width > w && line) { g.fillText(line, x, y); line = word + ' '; y += lh; } else line = tt; } g.fillText(line, x, y); }

  // ---------- navegación ----------
  const VIEWS = ['coleccion', 'armar', 'equipo', 'guardadas', 'jefes', 'comunidad', 'herramientas', 'respaldo', 'info'];
  function route() {
    const v = (location.hash || '#coleccion').slice(1);
    $(v==='equipo'?'teamHome':'battleHome').after($('scene').closest('label'),$('pvDetails'));
    if(v==='equipo'&&DB)renderTeamSlots(); const ok = VIEWS.includes(v) ? v : 'coleccion';
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + ok));
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === ok));
  }
  addEventListener('hashchange', async () => { if (/^#[cbtp]=/.test(location.hash)) await handleHash(); route(); });
  // lo que usan las otras pestañas (extra.js)
  window.APP = { get DB() { return DB; }, get KEYS() { return KEYS; }, get S() { return S; }, save, own, esc, norm, t, elDot, rarB, pack, unpack, collCode, importAny, findUnit, matches, loadOpts, go: () => go(), route, buildText, sharePayload, renderTeamSlots, teamCfg, get last() { return last; } };
  route();
  boot();
})();
