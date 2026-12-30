/**
 * diglingStats.js — Statistiques d'un Digling (#254) : bloc de sa fiche (valeurs du niveau, gains du prochain, vitesse d'expédition) et essai rapide
 * `DigStatsTrial`. Affichage seul : toutes les valeurs viennent du serveur (server/diglingStats.js), les mêmes qu'en combat.
 */
const DigStats = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { hp: 'PV', atk: 'Attaque', def: 'Défense', shield: 'Bouclier', speed: 'Initiative', equilibre: 'Équilibré', robuste: 'Robuste', offensif: 'Offensif', agile: 'Agile', next: 'En vert : les gains du niveau {l}', trip: 'Expédition', trip_v: '{t} au lieu de {b}', trip_up: 'vitesse +{v} %, niveau {l} : +{n} %', trip_v1: 'vitesse +{v} %', help: 'À quoi ça sert\u00a0?',
      h1: 'PV, attaque et défense montent à chaque niveau, selon le profil de l\'espèce.', h2: 'Initiative : le plus rapide agit en premier à chaque tour. À égalité, chacun son tour. Se protéger marche toujours, même pour le plus lent.', h3: 'La vitesse d\'expédition raccourcit les récoltes ordinaires. Ni l\'énergie, ni le butin, ni les aventures ne changent.', h4: 'Le bouclier absorbe les premiers dégâts d\'un combat. Il ne monte pas.',
      title: 'Niveaux et statistiques : essai rapide', try_it: 'Essayer les statistiques (1 min)', s_level: '1. Le niveau', lvl: 'Niveau {n}', s_fight: '2. L\'initiative', slow: 'Adversaire plus lent', fast: 'Adversaire plus rapide', tie: 'Même initiative', slow_t: 'Tu agis en premier', fast_t: 'Il agit en premier', tie_t: 'Chacun son tour', won: 'Gagné en {n} tours · {a} / {b} PV', lost: 'Perdu en {n} tours', at: 'niveau {n}', s_race: '3. L\'expédition', race: 'Faire partir les deux', racing: 'Encore {t}', back: 'Rentré', race_d: 'Niveau {a} : {x}. Niveau {b} : {y}.', race_n: 'Ici, 100 fois plus vite.', leave: 'Arrêter ce combat' },
    en: { hp: 'HP', atk: 'Attack', def: 'Defense', shield: 'Shield', speed: 'Initiative', equilibre: 'Balanced', robuste: 'Sturdy', offensif: 'Offensive', agile: 'Agile', next: 'In green: what level {l} brings', trip: 'Expedition', trip_v: '{t} instead of {b}', trip_up: 'speed +{v}%, level {l}: +{n}%', trip_v1: 'speed +{v}%', help: 'What are they for?',
      h1: 'HP, attack and defense go up with every level, depending on the species\' profile.', h2: 'Initiative: the fastest acts first each turn. On a tie, they take turns. Guarding always works, even for the slower one.', h3: 'Expedition speed shortens ordinary gathering trips. Energy, loot and adventures don\'t change.', h4: 'The shield absorbs the first damage of a fight. It doesn\'t go up.',
      title: 'Levels and stats: quick trial', try_it: 'Try the stats (1 min)', s_level: '1. The level', lvl: 'Level {n}', s_fight: '2. Initiative', slow: 'Slower opponent', fast: 'Faster opponent', tie: 'Same initiative', slow_t: 'You act first', fast_t: 'It acts first', tie_t: 'Taking turns', won: 'Won in {n} turns · {a} / {b} HP', lost: 'Lost in {n} turns', at: 'level {n}', s_race: '3. The expedition', race: 'Send both', racing: '{t} left', back: 'Back', race_d: 'Level {a}: {x}. Level {b}: {y}.', race_n: 'Here, 100 times faster.', leave: 'Stop this fight' },
    nl: { hp: 'LP', atk: 'Aanval', def: 'Verdediging', shield: 'Schild', speed: 'Initiatief', equilibre: 'Evenwichtig', robuste: 'Stevig', offensif: 'Aanvallend', agile: 'Lenig', next: 'In het groen: wat niveau {l} oplevert', trip: 'Expeditie', trip_v: '{t} in plaats van {b}', trip_up: 'snelheid +{v}%, niveau {l}: +{n}%', trip_v1: 'snelheid +{v}%', help: 'Waar dient dit voor?',
      h1: 'LP, aanval en verdediging stijgen bij elk niveau, volgens het profiel van de soort.', h2: 'Initiatief: de snelste handelt elke beurt eerst. Bij gelijke stand om de beurt. Afweren werkt altijd, ook voor de traagste.', h3: 'Expeditiesnelheid maakt gewone oogsttochten korter. Energie, buit en avonturen veranderen niet.', h4: 'Het schild vangt de eerste schade van een gevecht op. Het stijgt niet.',
      title: 'Niveaus en statistieken: snelle proef', try_it: 'Statistieken uitproberen (1 min)', s_level: '1. Het niveau', lvl: 'Niveau {n}', s_fight: '2. Het initiatief', slow: 'Tragere tegenstander', fast: 'Snellere tegenstander', tie: 'Zelfde initiatief', slow_t: 'Jij handelt eerst', fast_t: 'Hij handelt eerst', tie_t: 'Om de beurt', won: 'Gewonnen in {n} beurten · {a} / {b} LP', lost: 'Verloren in {n} beurten', at: 'niveau {n}', s_race: '3. De expeditie', race: 'Allebei sturen', racing: 'Nog {t}', back: 'Terug', race_d: 'Niveau {a}: {x}. Niveau {b}: {y}.', race_n: 'Hier 100 keer sneller.', leave: 'Dit gevecht stoppen' },
    es: { hp: 'PV', atk: 'Ataque', def: 'Defensa', shield: 'Escudo', speed: 'Iniciativa', equilibre: 'Equilibrado', robuste: 'Robusto', offensif: 'Ofensivo', agile: 'Ágil', next: 'En verde: lo que da el nivel {l}', trip: 'Expedición', trip_v: '{t} en vez de {b}', trip_up: 'velocidad +{v} %, nivel {l}: +{n} %', trip_v1: 'velocidad +{v} %', help: '¿Para qué sirven?',
      h1: 'PV, ataque y defensa suben con cada nivel, según el perfil de la especie.', h2: 'Iniciativa: el más rápido actúa primero en cada turno. Si empatan, se alternan. Protegerse funciona siempre, incluso para el más lento.', h3: 'La velocidad de expedición acorta las recolecciones normales. Ni la energía, ni el botín, ni las aventuras cambian.', h4: 'El escudo absorbe el primer daño de un combate. No sube.',
      title: 'Niveles y estadísticas: prueba rápida', try_it: 'Probar las estadísticas (1 min)', s_level: '1. El nivel', lvl: 'Nivel {n}', s_fight: '2. La iniciativa', slow: 'Rival más lento', fast: 'Rival más rápido', tie: 'Misma iniciativa', slow_t: 'Actúas primero', fast_t: 'Actúa primero', tie_t: 'Por turnos', won: 'Ganado en {n} turnos · {a} / {b} PV', lost: 'Perdido en {n} turnos', at: 'nivel {n}', s_race: '3. La expedición', race: 'Enviar a los dos', racing: 'Quedan {t}', back: 'De vuelta', race_d: 'Nivel {a}: {x}. Nivel {b}: {y}.', race_n: 'Aquí, 100 veces más rápido.', leave: 'Parar este combate' },
    it: { hp: 'PV', atk: 'Attacco', def: 'Difesa', shield: 'Scudo', speed: 'Iniziativa', equilibre: 'Equilibrato', robuste: 'Robusto', offensif: 'Offensivo', agile: 'Agile', next: 'In verde: i vantaggi del livello {l}', trip: 'Spedizione', trip_v: '{t} invece di {b}', trip_up: 'velocità +{v}%, livello {l}: +{n}%', trip_v1: 'velocità +{v}%', help: 'A cosa servono?',
      h1: 'PV, attacco e difesa aumentano a ogni livello, secondo il profilo della specie.', h2: 'Iniziativa: il più veloce agisce per primo a ogni turno. In parità, a turno. Proteggersi funziona sempre, anche per il più lento.', h3: 'La velocità di spedizione accorcia le raccolte ordinarie. Energia, bottino e avventure non cambiano.', h4: 'Lo scudo assorbe i primi danni di un combattimento. Non aumenta.',
      title: 'Livelli e statistiche: prova rapida', try_it: 'Prova le statistiche (1 min)', s_level: '1. Il livello', lvl: 'Livello {n}', s_fight: '2. L\'iniziativa', slow: 'Avversario più lento', fast: 'Avversario più veloce', tie: 'Stessa iniziativa', slow_t: 'Agisci per primo', fast_t: 'Agisce per primo', tie_t: 'A turno', won: 'Vinto in {n} turni · {a} / {b} PV', lost: 'Perso in {n} turni', at: 'livello {n}', s_race: '3. La spedizione', race: 'Falli partire entrambi', racing: 'Ancora {t}', back: 'Tornato', race_d: 'Livello {a}: {x}. Livello {b}: {y}.', race_n: 'Qui, 100 volte più veloce.', leave: 'Ferma questo combattimento' },
  };
  const tr = Q.translator(TXT), { el } = Q;
  const KEYS = ['hp', 'atk', 'def', 'shield', 'speed'], ICON = { hp: '❤️', atk: '⚔️', def: '🛡️', shield: '🔰', speed: '⚡' };
  const _l = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const num = n => Number(n || 0).toLocaleString(_l(), { maximumFractionDigits: 1 });
  /** Durée à la seconde : « 28 min 34 s », « 30 min ». */
  const exact = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return [h && `${h} h`, m && `${m} min`, (r || !s) && `${r} s`].filter(Boolean).join(' ').replace(/ (?=h|min|s)/g, '\u00a0'); };
  const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };

  /** Cinq statistiques ; sous chacune, ce que rapporte le prochain niveau. `d` : { stats, growth }. */
  function grid(d) {
    const g = el('dl', 'dgs-stats'), next = d.growth && d.growth.next;
    for (const k of KEYS) {
      const x = el('div'), dt = el('dt', null, tr(k)), dd = el('dd', null, num(d.stats[k])); dt.prepend(hide(el('span', null, ICON[k])));
      if (next && next[k]) dd.appendChild(el('small', 'dgs-up', `+${num(next[k])}`));
      x.append(dt, dd); g.appendChild(x);
    }
    return g;
  }
  /** Vitesse d'expédition : durée réelle face à la base. null si elle ne change rien à ce Digling. */
  function tripLine(d, ms, baseMs) {
    const g = d.growth; if (!g || !ms || ms >= baseMs) return null;
    const p = el('p', 'dgs-trip'); p.append(hide(el('span', null, '🧭')), el('span', null, `${tr('trip')} : `), el('b', null, tr('trip_v', { t: exact(ms), b: exact(baseMs) })),
      el('small', null, g.tripNext > g.trip ? tr('trip_up', { v: num(g.trip), l: num(d.level + 1), n: num(g.tripNext) }) : tr('trip_v1', { v: num(g.trip) }))); return p;
  }
  function help(d) {
    const x = el('details', 'dgs-help'); x.appendChild(el('summary', null, `ⓘ ${tr('help')}`)); for (const k of d.growth ? ['h1', 'h2', 'h3', 'h4'] : ['h2', 'h4']) x.appendChild(el('p', null, tr(k))); return x;
  }
  /** Bloc complet de la fiche. */
  function block(c) {
    const out = [], g = c.growth, r = c.exploration && c.exploration.rules;
    if (g) { const h = el('p', 'dgs-prof'); h.appendChild(el('b', null, tr(g.profile))); if (g.next) h.appendChild(el('small', null, tr('next', { l: num(c.level + 1) }))); out.push(h); }
    out.push(grid(c)); const t = r && r.durationMs && tripLine(c, r.durationMs, r.durationMinutes * 60_000); if (t) out.push(t);
    out.push(help(c)); return out;
  }
  return { block, grid, tripLine, exact, tr, num, _txt: TXT };
})();

const DigStatsTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial'), { tr, grid, tripLine, exact, num } = DigStats;
  let clock = 0;
  function draw(ui) {
    const d = ui.data, { el, btn } = ui, img = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; return i; }; clearInterval(clock);
    ui.body.classList.toggle('is-battle', d.step === 'fight');
    if (d.step === 'fight') {
      const b = d.battle, n = DigWildCave.fight.nodes(b, d.cave, action => ui.act('turn', { n: b.n, turn: b.turn, action }));
      ui.body.append(n.arena, n.acts, btn('btn btn-secondary fyd-wide', tr('leave'), () => ui.act('leave'), 'leave')); return;
    }
    const card = k => { const c = el('section', 'wc-card'); c.appendChild(el('h3', 'sl-h', tr(k))); ui.body.appendChild(c); return c; }, off = !!d.job;
    const a = card('s_level'), head = el('div', 'sl-head'), info = el('span', 'dgt-id'), pick = el('div', 'dgt-row');
    info.append(el('b', null, ui.pick(d.digling.names)), el('small', null, [d.digling.growth && tr(d.digling.growth.profile), tr('lvl', { n: d.level })].filter(Boolean).join(' · '))); head.append(img(d.digling.image, 'dgt-pic'), info);
    for (const l of d.levels) { const b = btn(`btn btn-secondary${l === d.level ? ' is-on' : ''}`, tr('lvl', { n: l }), () => { if (l !== d.level) ui.act('level', { level: l }); }, `lvl-${l}`); b.setAttribute('aria-pressed', String(l === d.level)); b.disabled = off; pick.appendChild(b); }
    a.append(head, pick, grid(d.digling)); const t = tripLine(d.digling, d.tripMs, d.baseMs); if (t) a.appendChild(t);
    const f = card('s_fight');
    for (const k of ['slow', 'fast', 'tie']) {
      const r = d.fights[k], b = btn('sl-row', null, () => ui.act('fight', { rival: k }), k === 'slow' ? 'main' : `fight-${k}`), x = el('span', 'dgt-id'); b.disabled = off;
      x.append(el('b', null, tr(k)), el('small', null, r ? `${r.won ? tr('won', { n: r.turns, a: num(r.hp), b: num(r.max) }) : tr('lost', { n: r.turns })} (${tr('at', { n: r.level })})` : tr(`${k}_t`))); b.append(x, el('span', 'sl-tag', r ? '✓' : '⚔️')); f.appendChild(b);
    }
    const e = card('s_race');
    if (d.job) {
      const rows = d.job.runs.map(r => { const p = el('p', 'fyd-busy'), s = el('span'), bar = el('span', 'fyd-bar'), fill = el('span'); bar.appendChild(fill); p.append(s, bar); e.appendChild(p); return { r, s, fill }; });
      const show = () => { for (const { r, s, fill } of rows) { const l = ui.left({ endsAt: r.endsAt }); s.textContent = `${tr('lvl', { n: r.level })} · ${l > 0 ? tr('racing', { t: ui.dur(l) }) : `✓ ${tr('back')}`}`; fill.style.width = `${Math.min(100, 100 - l / Math.max(1, r.endsAt - d.job.startedAt) * 100)}%`; } };
      show(); clock = setInterval(() => { if (!rows[0].s.isConnected) { clearInterval(clock); return; } show(); if (ui.left() <= 0) { clearInterval(clock); win.reload(); } }, 250); return;
    }
    if (d.race) { const [x, y] = d.race, p = el('p', 'fyd-done', tr('race_d', { a: x.level, x: exact(x.realMs), b: y.level, y: exact(y.realMs) })); p.setAttribute('role', 'status'); e.appendChild(p); }
    e.append(btn('btn btn-primary wc-go', tr('race'), () => ui.act('race'), 'race'), el('p', 'fyd-note', tr('race_n')));
    if (d.race || Object.keys(d.fights).length) ui.body.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
  }
  /** Le tour est rejoué dans la scène avant le redessin (même rendu que les grottes). */
  async function replay(result, ui, alive) {
    if (!result.events || !ui.data.battle) return;
    const b = ui.data.battle, mine = result.events.find(e => e.who === 'me' && e.act !== 'thorns'), did = mine ? mine.act : 'attack';
    for (const x of ui.body.querySelectorAll('.wc-act')) { x.disabled = true; x.classList.toggle('is-played', x.classList.contains(`is-${did}`)); }
    await DigWildCave.fight.replay(ui.body, b, result.events, did, alive);
  }
  const win = Q.create({ id: 'stats-trial-modal', api: '/api/quick-trial/stats', title: () => tr('title'), draw, replay });
  return { open: win.open, close: win.close };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { DigStats, DigStatsTrial };
