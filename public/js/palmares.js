/**
 * palmares.js — vue « Palmarès » du trophée (#250) : un seul tableau à la fois, choisi par catégorie, mesure, matériau et période.
 *
 * Le classement officiel de la saison reste dans main.js, inchangé et ouvert par défaut ; `switchHtml` dessine le choix entre les deux vues. Les mesures ouvertes viennent
 * de GET /api/palmares ; une mesure nouvelle = une entrée du registre serveur et ses textes ici (m_, h_, u_). Rien à gagner, rien à réclamer.
 */
const DigPalmares = (() => {
  'use strict';
  const TXT = {
    fr: { aria: 'Classement affiché', official: 'Saison officielle', title: 'Palmarès', cats: 'Catégories', loading: 'Chargement…', net: 'Palmarès indisponible pour le moment.', retry: 'Réessayer',
      c_mine: 'Mine', c_diglings: '{DIGLINGS}', c_challenges: 'Épreuves', c_village: 'Village', c_collections: 'Collections',
      measure: 'Record', item: 'Matériau', period: 'Période', p_season: 'Cette saison', p_all: 'Depuis toujours', p_since: 'Depuis le {d}', from: 'Compté depuis le {d}.',
      m_ore: 'Blocs minés', h_ore: 'Blocs de ce matériau cassés à la main. Auto-Dig, runes, bombes et bonus ne comptent pas.', u_ore: 'Blocs',
      m_depth: 'Profondeur', h_depth: 'Plus grande profondeur atteinte, Auto-Dig compris. Elle ne compte pas pour la saison officielle.', u_depth: 'Mètres',
      m_species: 'Espèces', h_species: 'Espèces différentes que tu as fait éclore. Un double ne compte pas.', u_species: 'Espèces',
      m_expeditions: 'Voyages', h_expeditions: 'Récoltes et découvertes terminées, butin récupéré.', u_expeditions: 'Voyages',
      m_puzzles: 'Énigmes', h_puzzles: 'Grilles différentes réussies dans les filons et les galeries. Rejouer ne compte pas.', u_puzzles: 'Énigmes',
      m_tower: 'Tour des mineurs', h_tower: 'Étage le plus haut réussi.', u_tower: 'Étage',
      m_survival: 'Survie', h_survival: 'Le plus de vagues gagnées en une seule épreuve.', u_survival: 'Vagues',
      m_harvests: 'Récoltes', h_harvests: 'Cultures menées jusqu\'à la récolte.', u_harvests: 'Récoltes',
      m_collections: 'Collections', h_collections: 'Collections de la semaine terminées, 7 objets sur 7.', u_collections: 'Collections',
      player: 'Joueur', me: 'Toi', of: '{r} sur {n}', none_me: 'Tu n\'as pas encore de résultat ici.', me_out: 'hors palmarès', empty: 'Personne n\'est encore classé ici.', more: 'Voir les suivants ({n} joueurs)',
      fun: 'Pour le plaisir : aucune récompense, aucun effet sur la saison.', show: 'Apparaître dans les palmarès' },
    en: { aria: 'Leaderboard shown', official: 'Official season', title: 'Records', cats: 'Categories', loading: 'Loading…', net: 'Records are not available right now.', retry: 'Try again',
      c_mine: 'Mine', c_diglings: '{DIGLINGS}', c_challenges: 'Challenges', c_village: 'Village', c_collections: 'Collections',
      measure: 'Record', item: 'Material', period: 'Period', p_season: 'This season', p_all: 'All time', p_since: 'Since {d}', from: 'Counted since {d}.',
      m_ore: 'Blocks mined', h_ore: 'Blocks of this material broken by hand. Auto-Dig, runes, bombs and bonuses do not count.', u_ore: 'Blocks',
      m_depth: 'Depth', h_depth: 'Greatest depth reached, Auto-Dig included. It does not count for the official season.', u_depth: 'Metres',
      m_species: 'Species', h_species: 'Different species you have hatched. Duplicates do not count.', u_species: 'Species',
      m_expeditions: 'Trips', h_expeditions: 'Gathering and discovery trips finished, loot collected.', u_expeditions: 'Trips',
      m_puzzles: 'Puzzles', h_puzzles: 'Different grids solved in the veins and the galleries. Replays do not count.', u_puzzles: 'Puzzles',
      m_tower: 'Miners\' Tower', h_tower: 'Highest floor cleared.', u_tower: 'Floor',
      m_survival: 'Survival', h_survival: 'Most waves won in a single run.', u_survival: 'Waves',
      m_harvests: 'Harvests', h_harvests: 'Crops grown all the way to harvest.', u_harvests: 'Harvests',
      m_collections: 'Collections', h_collections: 'Weekly collections completed, 7 items out of 7.', u_collections: 'Collections',
      player: 'Player', me: 'You', of: '{r} of {n}', none_me: 'You have no result here yet.', me_out: 'not listed', empty: 'Nobody is ranked here yet.', more: 'Show more ({n} players)',
      fun: 'Just for fun: no reward, no effect on the season.', show: 'Appear in the records' },
    nl: { aria: 'Getoond klassement', official: 'Officieel seizoen', title: 'Records', cats: 'Categorieën', loading: 'Laden…', net: 'Records zijn nu niet beschikbaar.', retry: 'Opnieuw proberen',
      c_mine: 'Mijn', c_diglings: '{DIGLINGS}', c_challenges: 'Proeven', c_village: 'Dorp', c_collections: 'Collecties',
      measure: 'Record', item: 'Materiaal', period: 'Periode', p_season: 'Dit seizoen', p_all: 'Sinds het begin', p_since: 'Sinds {d}', from: 'Geteld sinds {d}.',
      m_ore: 'Gedolven blokken', h_ore: 'Blokken van dit materiaal die je met de hand brak. Auto-Dig, runen, bommen en bonussen tellen niet mee.', u_ore: 'Blokken',
      m_depth: 'Diepte', h_depth: 'Grootste bereikte diepte, Auto-Dig inbegrepen. Telt niet mee voor het officiële seizoen.', u_depth: 'Meter',
      m_species: 'Soorten', h_species: 'Verschillende soorten die je hebt uitgebroed. Dubbele tellen niet mee.', u_species: 'Soorten',
      m_expeditions: 'Reizen', h_expeditions: 'Voltooide verzamel- en ontdekkingstochten, buit opgehaald.', u_expeditions: 'Reizen',
      m_puzzles: 'Puzzels', h_puzzles: 'Verschillende roosters opgelost in de aders en de gangen. Opnieuw spelen telt niet mee.', u_puzzles: 'Puzzels',
      m_tower: 'Mijnwerkerstoren', h_tower: 'Hoogste gehaalde etage.', u_tower: 'Etage',
      m_survival: 'Overleven', h_survival: 'Meeste golven gewonnen in één proef.', u_survival: 'Golven',
      m_harvests: 'Oogsten', h_harvests: 'Gewassen die je tot de oogst bracht.', u_harvests: 'Oogsten',
      m_collections: 'Collecties', h_collections: 'Voltooide weekcollecties, 7 van de 7 voorwerpen.', u_collections: 'Collecties',
      player: 'Speler', me: 'Jij', of: '{r} van {n}', none_me: 'Je hebt hier nog geen resultaat.', me_out: 'niet vermeld', empty: 'Hier staat nog niemand.', more: 'Meer tonen ({n} spelers)',
      fun: 'Voor de lol: geen beloning, geen effect op het seizoen.', show: 'In de records verschijnen' },
    es: { aria: 'Clasificación mostrada', official: 'Temporada oficial', title: 'Récords', cats: 'Categorías', loading: 'Cargando…', net: 'Los récords no están disponibles ahora.', retry: 'Reintentar',
      c_mine: 'Mina', c_diglings: '{DIGLINGS}', c_challenges: 'Pruebas', c_village: 'Aldea', c_collections: 'Colecciones',
      measure: 'Récord', item: 'Material', period: 'Periodo', p_season: 'Esta temporada', p_all: 'Desde siempre', p_since: 'Desde el {d}', from: 'Contado desde el {d}.',
      m_ore: 'Bloques picados', h_ore: 'Bloques de este material rotos a mano. No cuentan Auto-Dig, runas, bombas ni bonus.', u_ore: 'Bloques',
      m_depth: 'Profundidad', h_depth: 'Mayor profundidad alcanzada, con Auto-Dig incluido. No cuenta para la temporada oficial.', u_depth: 'Metros',
      m_species: 'Especies', h_species: 'Especies distintas que has hecho nacer. Los repetidos no cuentan.', u_species: 'Especies',
      m_expeditions: 'Viajes', h_expeditions: 'Recolecciones y descubrimientos terminados, con el botín recogido.', u_expeditions: 'Viajes',
      m_puzzles: 'Enigmas', h_puzzles: 'Cuadrículas distintas resueltas en los filones y las galerías. Repetir no cuenta.', u_puzzles: 'Enigmas',
      m_tower: 'Torre de los mineros', h_tower: 'Piso más alto superado.', u_tower: 'Piso',
      m_survival: 'Supervivencia', h_survival: 'Más oleadas ganadas en una sola prueba.', u_survival: 'Oleadas',
      m_harvests: 'Cosechas', h_harvests: 'Cultivos llevados hasta la cosecha.', u_harvests: 'Cosechas',
      m_collections: 'Colecciones', h_collections: 'Colecciones de la semana completas, 7 objetos de 7.', u_collections: 'Colecciones',
      player: 'Jugador', me: 'Tú', of: '{r} de {n}', none_me: 'Aún no tienes ningún resultado aquí.', me_out: 'fuera de la lista', empty: 'Aún no hay nadie clasificado aquí.', more: 'Ver más ({n} jugadores)',
      fun: 'Por diversión: sin recompensa ni efecto en la temporada.', show: 'Aparecer en los récords' },
    it: { aria: 'Classifica mostrata', official: 'Stagione ufficiale', title: 'Record', cats: 'Categorie', loading: 'Caricamento…', net: 'Record non disponibili al momento.', retry: 'Riprova',
      c_mine: 'Miniera', c_diglings: '{DIGLINGS}', c_challenges: 'Prove', c_village: 'Villaggio', c_collections: 'Collezioni',
      measure: 'Record', item: 'Materiale', period: 'Periodo', p_season: 'Questa stagione', p_all: 'Da sempre', p_since: 'Dal {d}', from: 'Contato dal {d}.',
      m_ore: 'Blocchi scavati', h_ore: 'Blocchi di questo materiale rotti a mano. Auto-Dig, rune, bombe e bonus non contano.', u_ore: 'Blocchi',
      m_depth: 'Profondità', h_depth: 'Massima profondità raggiunta, Auto-Dig incluso. Non conta per la stagione ufficiale.', u_depth: 'Metri',
      m_species: 'Specie', h_species: 'Specie diverse che hai fatto schiudere. I doppioni non contano.', u_species: 'Specie',
      m_expeditions: 'Viaggi', h_expeditions: 'Raccolte e scoperte concluse, bottino ritirato.', u_expeditions: 'Viaggi',
      m_puzzles: 'Enigmi', h_puzzles: 'Griglie diverse risolte nei filoni e nelle gallerie. Rigiocare non conta.', u_puzzles: 'Enigmi',
      m_tower: 'Torre dei minatori', h_tower: 'Piano più alto superato.', u_tower: 'Piano',
      m_survival: 'Sopravvivenza', h_survival: 'Più ondate vinte in una sola prova.', u_survival: 'Ondate',
      m_harvests: 'Raccolti', h_harvests: 'Colture portate fino al raccolto.', u_harvests: 'Raccolti',
      m_collections: 'Collezioni', h_collections: 'Collezioni settimanali complete, 7 oggetti su 7.', u_collections: 'Collezioni',
      player: 'Giocatore', me: 'Tu', of: '{r} su {n}', none_me: 'Non hai ancora un risultato qui.', me_out: 'fuori classifica', empty: 'Nessuno è ancora in classifica qui.', more: 'Mostra altri ({n} giocatori)',
      fun: 'Solo per divertimento: nessuna ricompensa, nessun effetto sulla stagione.', show: 'Comparire nei record' },
  };
  const CATS = { mine: ['creuser', '⛏️'], diglings: ['objets_speciaux', '🥚'], challenges: [null, '/assets/challenges/v1/tour-cible.webp'], village: ['village', '🏡'], collections: ['collection', '📦'] };
  const MORE = 50, REFRESH_MS = 30_000;
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    const s = String((TXT[lang()] || TXT.en)[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (x in v ? v[x] : m));
    try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLINGS\}/g, 'Diglings'); }
  }
  const esc = s => escapeHtml(String(s ?? ''));
  const num = n => Number(n).toLocaleString(lang());
  const day = ms => new Date(ms).toLocaleDateString(lang(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Brussels' });
  const matName = id => { const b = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; return b ? Blocks.displayName(b) : id; };

  let host = null, api = null, info = null, state = 'idle', seq = 0, loadedAt = 0;
  let sel = { key: null, item: 'pierre', period: null };   // choix gardés pendant la visite
  let tab = null, moreBusy = false;                         // { rows, total, me } du tableau affiché, ou null pendant le chargement

  /** Choix « Saison officielle | Palmarès », en tête de la vue du trophée. */
  function switchHtml(view) {
    const b = (id, icon, emoji, label) => `<button type="button" class="pal-view${view === id ? ' is-active' : ''}" data-season-view="${id}" aria-pressed="${view === id}"${id === 'palmares' ? ' data-disc-node="season:palmares"' : ''}>${UiIcons.html(icon, emoji)} <span>${esc(tr(id === 'palmares' ? 'title' : 'official'))}</span></button>`;
    return `<div class="pal-switch" role="group" aria-label="${esc(tr('aria'))}">${b('official', 'saison', '🏆')}${b('palmares', 'medaille_or', '🥇')}</div>`;
  }

  const current = () => info?.measures.find(m => m.key === sel.key) || null;
  /** Mesure choisie → période et matériau valables pour elle. */
  function pick(key) {
    const m = info.measures.find(x => x.key === key) || info.measures[0];
    if (!m) { sel.key = null; return; }
    sel.key = m.key;
    if (!m.periods.includes(sel.period)) sel.period = m.periods[0];
    if (m.items && !m.items.includes(sel.item)) sel.item = m.items[0];
  }

  function select(name, label, options, value) {
    if (options.length < 2) return '';
    return `<label class="pal-pick"><span class="sr-only">${esc(label)}</span><select data-pal-pick="${name}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  }
  const periodName = (m, p) => tr(p === 'season' ? 'p_season' : m.since ? 'p_since' : 'p_all', { d: m.since ? day(m.since) : '' });

  function row(r) {
    const me = typeof _account !== 'undefined' && _account && r.userId === _account.id;
    return `<li><button type="button" class="lb-row lb-row-btn pal-row${me ? ' lb-row-me' : ''}" data-player-id="${esc(r.userId)}" aria-label="${esc(`${r.rank}. ${r.username} : ${num(r.value)} ${tr(`u_${sel.key}`)}`)}">
        <span class="lb-rank">${r.rank <= 3 ? _medalHtml(r.rank) : `#${esc(r.rank)}`}</span><span class="lb-name">${_pioneerName(r.username, r.pioneer)}</span><span class="lb-blocks">${esc(num(r.value))}</span></button></li>`;
  }
  function meHtml() {
    const me = tab.me;
    if (!me) return '';
    if (!me.value) return `<p class="pal-me is-none">${esc(tr('none_me'))}</p>`;
    return `<p class="pal-me"><b>${esc(tr('me'))}</b> <span class="pal-me-v">${esc(num(me.value))} <small>${esc(tr(`u_${sel.key}`))}</small></span> <span class="pal-me-r">${esc(me.rank ? tr('of', { r: `#${num(me.rank)}`, n: num(tab.total) }) : tr('me_out'))}</span></p>`;
  }

  const alertHtml = () => `<p class="season-error" role="alert">${esc(tr('net'))} <button type="button" class="season-retry-btn" data-pal-retry>${esc(tr('retry'))}</button></p>`;
  function render() {
    if (!host || !host.isConnected) return;
    if (!info) { host.innerHTML = state === 'error' ? alertHtml() : `<p class="season-loading">${esc(tr('loading'))}</p>`; return; }
    const m = current();
    if (!m) { host.innerHTML = `<p class="season-empty">${esc(tr('empty'))}</p>`; return; }
    const cats = [...new Set(info.measures.map(x => x.cat))].filter(c => CATS[c]), inCat = info.measures.filter(x => x.cat === m.cat);
    const icon = c => (CATS[c][0] ? UiIcons.html(...CATS[c]) : `<img src="${CATS[c][1]}" alt="" width="28" height="28">`);
    const late = sel.period === 'season' && m.since && info.season && m.since > info.season.startMs;
    let body;
    if (state === 'error' && !tab) body = alertHtml();
    else if (!tab) body = `<p class="season-loading">${esc(tr('loading'))}</p>`;
    else if (!tab.rows.length) body = `${meHtml()}<p class="season-empty">${esc(tr('empty'))}</p>`;
    else body = `${meHtml()}<div class="lb-row lb-head pal-row" aria-hidden="true"><span class="lb-rank">#</span><span class="lb-name">${esc(tr('player'))}</span><span class="lb-blocks">${esc(tr(`u_${m.key}`))}</span></div>
      <ol class="pal-list">${tab.rows.map(row).join('')}</ol>${tab.rows.length < tab.total ? `<button type="button" class="season-more" data-pal-more${moreBusy ? ' disabled' : ''}>${esc(tr('more', { n: num(tab.total) }))}</button>` : ''}`;
    const focus = host.contains(document.activeElement) ? document.activeElement : null, keep = focus && (focus.dataset.palPick ? `[data-pal-pick="${focus.dataset.palPick}"]` : focus.dataset.palCat ? `[data-pal-cat="${focus.dataset.palCat}"]`
      : focus.dataset.playerId ? `[data-player-id="${focus.dataset.playerId}"]` : focus.matches('[data-pal-more]') ? '[data-pal-more]' : focus.matches('[data-pal-show]') ? '[data-pal-show]' : null);
    host.innerHTML = `<div class="pal-cats" role="group" aria-label="${esc(tr('cats'))}">${cats.map(c => `<button type="button" class="pal-cat${c === m.cat ? ' is-active' : ''}" data-pal-cat="${c}" aria-pressed="${c === m.cat}"><span class="pal-ico" aria-hidden="true">${icon(c)}</span><span>${esc(tr(`c_${c}`))}</span></button>`).join('')}</div>
      <div class="pal-picks">${inCat.length > 1 ? select('key', tr('measure'), inCat.map(x => [x.key, tr(`m_${x.key}`)]), m.key) : `<h3 class="pal-one">${esc(tr(`m_${m.key}`))}</h3>`}
        ${m.items ? select('item', tr('item'), m.items.map(i => [i, matName(i)]), sel.item) : ''}
        ${m.periods.length > 1 ? select('period', tr('period'), m.periods.map(p => [p, periodName(m, p)]), sel.period) : `<span class="pal-one is-period">${esc(periodName(m, m.periods[0]))}</span>`}</div>
      <p class="pal-help">${esc(tr(`h_${m.key}`))}${late ? ` ${esc(tr('from', { d: day(m.since) }))}` : ''}</p>
      <div class="pal-body" aria-live="polite">${body}</div>
      <p class="pal-fun">${esc(tr('fun'))}</p>
      ${info.hidden == null ? '' : `<label class="pal-show"><input type="checkbox" data-pal-show${info.hidden ? '' : ' checked'}> <span>${esc(tr('show'))}</span></label>`}`;
    if (keep) host.querySelector(keep)?.focus({ preventScroll: true });
  }

  const url = (offset, limit) => { const q = new URLSearchParams({ period: sel.period, offset, limit }); if (current()?.items) q.set('item', sel.item); return `/api/palmares/${sel.key}?${q}`; };
  async function get(path) { try { const r = await api('GET', path); return r.ok ? r.data : null; } catch (_) { return null; } }

  /** Tableau choisi. `quiet` : relu sans écran de chargement, autant de lignes qu'affichées. */
  async function loadTable({ quiet = false } = {}) {
    if (!sel.key) return render();
    const mine = ++seq;
    if (!quiet) { tab = null; state = 'loading'; render(); }
    const shown = quiet && tab ? Math.max(10, Math.min(50, tab.rows.length)) : 10, d = await get(url(0, shown));
    if (mine !== seq) return;
    if (d) {
      const seen = new Set(d.rows.map(r => r.userId));
      tab = { ...d, rows: quiet && tab && tab.rows.length > shown ? d.rows.concat(tab.rows.slice(shown).filter(r => !seen.has(r.userId))) : d.rows };
      state = 'ok'; loadedAt = Date.now();
    } else if (!tab) state = 'error';
    render();
  }
  async function more() {
    if (moreBusy || !tab) return;
    moreBusy = true; render();
    const mine = seq, d = await get(url(tab.rows.length, MORE));
    moreBusy = false;
    if (mine === seq && d && tab) { const seen = new Set(tab.rows.map(r => r.userId)); tab = { ...tab, total: d.total, rows: tab.rows.concat(d.rows.filter(r => !seen.has(r.userId))) }; }
    render();
  }
  async function load() {
    const mine = ++seq; state = 'loading'; render();
    const d = await get('/api/palmares');
    if (mine !== seq) return;
    if (!d) { if (!info) state = 'error'; render(); return; }
    info = d; pick(sel.key); await loadTable();
  }
  async function setShown(on) {
    let ok = false;
    try { ok = (await api('PUT', '/api/palmares/visibility', { hidden: !on })).ok; } catch (_) { ok = false; }
    if (ok && info) { info.hidden = !on; loadTable({ quiet: true }); } else render();
  }

  function onClick(e) {
    const cat = e.target.closest('[data-pal-cat]');
    if (cat) { if (cat.dataset.palCat !== current()?.cat) { sel.period = null; pick(info.measures.find(m => m.cat === cat.dataset.palCat)?.key); loadTable(); } return; }
    if (e.target.closest('[data-pal-more]')) { more(); return; }
    if (e.target.closest('[data-pal-retry]')) { if (info) loadTable(); else load(); }
  }
  function onChange(e) {
    const p = e.target.closest('[data-pal-pick]');
    if (p) { if (p.dataset.palPick === 'key') { sel.period = null; pick(p.value); } else sel[p.dataset.palPick] = p.value; loadTable(); return; }
    if (e.target.matches('[data-pal-show]')) setShown(e.target.checked);
  }
  /** Affiche la vue dans `el`. */
  function mount(el, apiFetch) {
    host = el; api = apiFetch; info = null; tab = null; moreBusy = false;
    el.addEventListener('click', onClick); el.addEventListener('change', onChange);
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('season:palmares');   // #164
    load();
  }
  /** Actualisation de la vue affichée, au plus toutes les 30 s ; jamais pendant qu'une liste de choix est ouverte. */
  function refresh() { if (host?.isConnected && info && state === 'ok' && !moreBusy && Date.now() - loadedAt >= REFRESH_MS && document.activeElement?.tagName !== 'SELECT') loadTable({ quiet: true }); }
  return { switchHtml, mount, refresh, _txt: TXT, _cats: CATS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigPalmares;
