/**
 * #114 — Collection en trois onglets (Semaine | Événements | Reliques), mois en cours compact, mois passés en
 * tuiles ouvrables, résumé ultra-compact des bonus de souvenirs (retour du propriétaire du 06/12).
 *  - serveur : les mois passés donnent le vrai dénominateur (`total` = types publiés) sans rien révéler des
 *    objets non trouvés ;
 *  - jeu (code réel de public/js/main.js exécuté en vm) : 1, 12 et 36 mois d'archives = 1 tuile par mois, aucune
 *    grille passée dans le DOM tant qu'un mois n'est pas ouvert ; ouverture → grille ×N et retour ; « Jusqu'au
 *    31/12 » exact (heure de Bruxelles) ; un seul compteur x/y ; résumé des bonus en centièmes exacts, actifs
 *    aujourd'hui / sous conditions, détail seulement sur demande ; textes FR/EN/NL/ES/IT ;
 *  - page : tablist accessible, Semaine par défaut, lien « reliques » de la fiche Pioche → onglet Reliques.
 * Aucun gain, aucune probabilité, aucun bonus n'est modifié. Base temporaire hors server/data/.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-114-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_AI_FAKE = '1';

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const news         = require('../server/news');
const gemLedger    = require('../server/gemLedger');
const testRuns     = require('../server/testRuns');
const ev           = require('../server/monthlyEvents');

const HOUR = 3_600_000, DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
const item = (id, extra = {}) => ({ id, icon: '🎁', rarity: 'commun', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Objet ${id}`), descs: tx(`Desc ${id}`), ...extra });
let season;

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); news.init(); gemLedger.init(); testRuns.init();
  require('../server/blockAi').init();
  ev.init();
  season = db.getActiveSeason();
});
test.after(() => { db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('serveur : mois passé = types trouvés + vrai total publié, rien sur les objets non trouvés', () => {
  const now = Date.UTC(2038, 2, 10, 12);
  ev.createEvent({ id: 'arch114', icon: '🏛️', audience: 'public', names: tx('Archive'), taglines: tx('x'),
    startsAt: iso(now - 3 * DAY), endsAt: iso(now - DAY), items: [item('aa1', { chancePct: 100 }), item('aa2'), item('aa3'), item('aa4', { minDepth: 999 })] });
  ev.scheduleEvent('arch114', { confirmRates: true, confirmPublic: true, confirmElapsed: true });
  const u = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('u114', 'x').lastInsertRowid;
  // Découverte enregistrée (même table que processSave) : l'objet aa1 a été trouvé pendant l'événement
  db.getDb().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at, depth) VALUES (?, ?, ?, ?, ?)').run(u, 'arch114', 'aa1', iso(now - 2 * DAY), 5);
  const view = ev.publicView(u, now);
  const s = view.souvenirs.find(x => x.id === 'arch114');
  assert.ok(s, 'mois passé présent');
  assert.strictEqual(s.total, 4, 'dénominateur réel = 4 types publiés');
  assert.strictEqual(s.startsAt, iso(now - 3 * DAY));
  assert.deepStrictEqual(s.items.map(i => i.id), ['aa1'], 'seuls les objets possédés sont envoyés');
  assert.ok(!JSON.stringify(s).includes('Objet aa2'), 'aucun nom d\'objet non trouvé');
});

// ── Vue Événements réelle (main.js) en vm ────────────────────────────────────

function panel(payload, { now = Date.now(), saved = 0 } = {}) {
  const store = new Map();
  const nodes = new Map();
  const node = id => { if (!nodes.has(id)) nodes.set(id, { id, hidden: true, innerHTML: '', scrollTop: 0, querySelectorAll: () => [], querySelector: () => null }); return nodes.get(id); };
  const RealDate = Date;
  class FixedDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const ctx = vm.createContext({
    console, Intl, JSON, Math, Object, Array, Number, String, Boolean, Set, Map, Promise, setTimeout, Date: FixedDate,
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] },
    UiIcons: require('../public/js/uiIcons.js'),
    RarityUi: require('../public/js/rarityUi.js'),
    MicroBonus: require('../public/js/microBonus.js'),
    GameState: { pickaxe: { saved } },
    location: { search: '', href: 'https://dig.example/' },
    history: { pushState() {}, back() {} },
    document: { documentElement: {}, querySelectorAll: () => [], querySelector: () => null, getElementById: node, head: { appendChild: () => {} }, createElement: () => ({}) },
  });
  ctx.window = ctx;
  vm.runInContext(read('public/js/escapeHtml.js'), ctx);
  for (const f of ['languages.js', 'i18n.js', 'locales/it.js']) {
    vm.runInContext(read(`public/js/${f}`) + (f === 'i18n.js' ? '\nthis.I18n = I18n; this.t = t;' : ''), ctx);
  }
  const main = read('public/js/main.js');
  const cut = (from, to) => { const a = main.indexOf(from), b = main.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return main.slice(a, b); };
  vm.runInContext([
    "let _collTab = 'events';",
    cut('function _badgeText(map)', '/** Critère d\'un badge'),
    cut('let _eventsReq = 0;', '/** Fiche dédiée d\'un objet d\'événement'),
    'this.renderEvents = renderEvents; this._monthArchivesHtml = _monthArchivesHtml; this._souvenirBonusSummary = _souvenirBonusSummary;',
    'this._setMonth = id => { _eventsMonth = id; }; this._setBonusOpen = v => { _eventsBonusOpen = v; }; this._eventDayShort = _eventDayShort;',
  ].join('\n'), Object.assign(ctx, { _apiFetch: async () => ({ ok: true, data: payload }) }));
  return {
    ctx,
    async render(lang = 'fr') { ctx.I18n.setLang(lang); await ctx.renderEvents(); return node('events-panel').innerHTML; },
    t: (k, p) => ctx.t(k, p),
  };
}

const card = (id, found, extra = {}) => (found ? { id, found: true, foundAt: '2026-12-02T10:00:00Z', icon: '🎁', image: null, names: tx(`Nom ${id}`), descs: {}, rarity: 'rare', ...extra } : { id, found: false, rarity: 'epique' });
const noel = (n, total = 31) => ({ id: 'noel_2026', icon: '🎄', names: tx('Noël sous la mine'), taglines: tx('Accroche narrative très longue'),
  startsAt: '2026-11-30T23:01:00Z', endsAt: '2026-12-31T23:00:00Z', test: false,
  items: Array.from({ length: total }, (_, i) => card(`n${i}`, i < n, i === 0 ? { qty: 3 } : {})) });
/** k mois passés, du plus récent au plus ancien (fin de chaque mois civil, en remontant depuis novembre 2026). */
function pastMonths(k) {
  return Array.from({ length: k }, (_, j) => {
    const start = Date.UTC(2026, 10 - j, 1) - HOUR, end = Date.UTC(2026, 11 - j, 1) - HOUR;
    return { id: `m${j}`, icon: '🏛️', names: tx(`Mois ${j}`), startsAt: iso(start), endsAt: iso(end), total: 30,
      items: Array.from({ length: 9 }, (_, i) => card(`m${j}_${i}`, true, i === 0 ? { qty: 2 } : {})) };
  });
}

test('mois en cours : un en-tête « 🎄 Noël sous la mine · 11/31 », « Jusqu\'au 31/12 » exact, ×N, sans paragraphes', async () => {
  const p = panel({ active: [noel(11)], upcoming: [], souvenirs: [] });
  const html = await p.render('fr');
  assert.ok(html.includes('🎄 Noël sous la mine · 11/31</h3>'));
  assert.strictEqual((html.match(/11\/31/g) || []).length, 1, 'un seul compteur');
  assert.ok(html.includes('Jusqu’au 31/12'), 'fin le 31/12 (minuit du 1er janvier à Bruxelles = dernier jour 31/12)');
  assert.ok(!/1(er)? janvier|01\/01/.test(html), 'jamais « jusqu\'au 1er janvier »');
  assert.ok(!html.includes('Accroche narrative'), 'accroche seulement dans la fiche de l\'événement');
  assert.ok(html.includes('>×3</span>') && html.includes('>×1</span>'), '×N sur les cartes possédées');
  assert.strictEqual((html.match(/class="find-card/g) || []).length, 31, 'grille complète du mois actif');
  assert.ok(!html.includes(p.t('collection.month_rule')), 'règle des doubles seulement dans le ?');
  // 12/31 : progression
  const p2 = panel({ active: [noel(12)], upcoming: [], souvenirs: [] });
  assert.ok((await p2.render('fr')).includes('· 12/31</h3>'));
  // 0/31 et 31/31
  assert.ok((await panel({ active: [noel(0)], upcoming: [], souvenirs: [] }).render('fr')).includes('· 0/31</h3>'));
  assert.ok((await panel({ active: [noel(31)], upcoming: [], souvenirs: [] }).render('fr')).includes('· 31/31</h3>'));
  // Fuseau : la date affichée ne dépend pas du fuseau de la machine (calcul en Europe/Brussels)
  assert.strictEqual(p.ctx._eventDayShort('2026-11-30T23:00:00Z', 'fr-BE'), '30/11');
});

test('mois passés : 1, 12 et 36 mois → une tuile par mois, intertitres d\'années, aucune grille avant ouverture', async () => {
  for (const k of [1, 12, 36]) {
    const p = panel({ active: [noel(11)], upcoming: [], souvenirs: pastMonths(k) });
    const html = await p.render('fr');
    assert.strictEqual((html.match(/class="month-tile"/g) || []).length, k, `${k} tuiles`);
    assert.strictEqual((html.match(/class="find-card/g) || []).length, 31, `${k} : seule la grille du mois actif est dans le DOM`);
    assert.ok(html.includes('<span class="month-tile-count" aria-hidden="true">9/30</span>'), 'types trouvés / total publié');
    assert.ok(html.includes('aria-label="Mois 0 — 9 sur 30 trouvés"'), 'tuile accessible');
    const years = (html.match(/class="month-year"/g) || []).length;
    if (k === 1) assert.strictEqual(years, 0, 'une seule année : pas d\'intertitre');
    else {
      assert.ok(years >= 2, `${k} mois : regroupés par année`);
      assert.strictEqual((html.match(/<details class="month-year-group">/g) || []).length, years - 1, 'années précédentes repliées');
      assert.ok(/<summary class="month-year">20\d\d · \d+ mois<\/summary>/.test(html));
    }
    assert.ok(html.indexOf('Mois 0') < html.indexOf(`Mois ${k - 1}`) || k === 1, 'plus récent d\'abord');
  }
  // Ouverture d'un mois : sa grille (×N) remplace les tuiles ; retour = tuiles
  const p = panel({ active: [noel(11)], upcoming: [], souvenirs: pastMonths(12) });
  await p.render('fr');
  p.ctx._setMonth('m1');
  const open = p.ctx._monthArchivesHtml(await p.ctx._apiFetch().then(r => r.data), 'fr');
  assert.ok(open.includes('data-month-back="1"') && open.includes('Mois précédents'), 'bouton retour');
  assert.ok(open.includes('🏛️ Mois 1 · 9/30</h3>'));
  assert.strictEqual((open.match(/class="find-card/g) || []).length, 9, 'les 9 souvenirs du mois');
  assert.ok(open.includes('>×2</span>'), 'doubles ×2 conservés');
  assert.ok(!open.includes('class="month-tile"'), 'une seule vue à la fois');
  p.ctx._setMonth(null);
  assert.strictEqual((p.ctx._monthArchivesHtml(await p.ctx._apiFetch().then(r => r.data), 'fr').match(/class="month-tile"/g) || []).length, 12);
});

test('résumé des bonus : quelques lignes, sommes exactes, actifs aujourd\'hui / sous conditions, détail sur demande', async () => {
  // Lundi 07/12/2026 midi (Bruxelles)
  const now = Date.UTC(2026, 11, 7, 11);
  const b = (kind, value, extra = {}) => ({ kind, value, target: { type: 'all' }, schedule: {}, ...extra });
  const items = [
    card('x1', true, { bonus: b('damage_flat', 0.01) }),
    card('x2', true, { bonus: b('damage_flat', 0.02) }),
    card('x3', true, { bonus: b('coins_pct', 0.1, { extras: [b('charge_save_pct', 0.5)] }) }),
    card('x4', true, { bonus: b('coins_pct', 0.2) }),
    card('x5', true, { bonus: b('coins_pct', 0.3, { schedule: { weekdays: [3] } }) }),   // mercredi seulement
    card('x6', true, { bonus: b('damage_flat', 0.05, { target: { type: 'category', id: 'pierre' } }) }),
  ];
  const payload = { active: [{ ...noel(0, 4), items: [...items.slice(0, 3), card('u', false)] }], upcoming: [],
    souvenirs: [{ id: 'nov', icon: '🏛️', names: tx('Novembre'), startsAt: '2026-10-31T23:01:00Z', endsAt: '2026-11-30T23:00:00Z', total: 30, items: items.slice(3) }],
    souvenirBonus: { enabled: true, count: 6 } };
  const p = panel(payload, { now, saved: 4 });
  // #176 (retour du 27/12) : bouton en haut, avant la grille ; le résumé est dans la page Bonus
  const grid = await p.render('fr');
  assert.ok(grid.indexOf('data-sb-open') > 0 && grid.indexOf('data-sb-open') < grid.indexOf('collection-series-grid'), 'accès Bonus avant les cartes');
  assert.ok(!grid.includes('id="souvenir-bonus"'), 'plus de gros résumé sous la grille');
  p.ctx._setBonusOpen(true);
  const html = await p.render('fr');
  assert.ok(!html.includes('find-card') && !html.includes('month-tile'), 'page Bonus : seule vue dans le DOM');
  const box = html.slice(html.indexOf('id="souvenir-bonus"'), html.indexOf('class="sb-sub"'));
  assert.ok(box.includes('⚔️ +0,03 dégât par coup · Pierre +0,05<'), '0,01 + 0,02 = 0,03 exactement ; bonus ciblé sur la même ligne');
  assert.ok(box.includes('💰 +0,3 % de pièces<'), '0,1 + 0,2 actifs aujourd\'hui (le bonus du mercredi n\'est pas compté)');
  assert.ok(box.includes('🔋 0,5 % de coups sans charge'), 'pioche économe');
  assert.ok(box.includes('+1 sous conditions'), 'bonus conditionnel compté, pas présenté comme actif');
  assert.ok(!box.includes(p.t('events.bonus_rule')) && !box.includes('Nom x1'), 'aucune liste ni règle au premier niveau');
  assert.strictEqual((box.match(/<li>/g) || []).length, 3, 'une ligne par effet (3 au plus)');
  // Totaux et listes repliées, sous le résumé du jour
  const det = p.ctx._souvenirBonusSummary(payload, 'fr');
  assert.ok(det.includes('id="sb-detail"') && det.includes('data-nav-back'));
  assert.ok(det.includes('💰 +0,6 % de pièces') && det.includes('dont +0,3 seulement certains jours'), 'total de famille + part conditionnelle');
  assert.ok(det.includes('4 charge(s) déjà économisée(s)'));
  assert.ok(det.includes(`${p.t('events.bonus_today').replace(/'/g, '&#39;')} · 6</summary>`) && det.includes(`${p.t('events.bonus_cond')} · 1</summary>`), 'listes repliées par état');
  assert.ok(det.includes('data-sb-ev="nov" data-sb-item="x5"'), 'chaque ligne ouvre la fiche du souvenir (même archivé)');
  // Aucun souvenir avec bonus : une ligne
  const none = panel({ active: [noel(0, 3)], upcoming: [], souvenirs: [], souvenirBonus: { enabled: true } });
  none.ctx._setBonusOpen(true);
  assert.ok((await none.render('fr')).includes(none.t('events.bonus_none')));
  // Bonus désactivés côté serveur : rien
  const off = panel({ active: [noel(1, 3)], upcoming: [], souvenirs: [], souvenirBonus: { enabled: false } });
  assert.ok(!(await off.render('fr')).includes('sb-open'));
  off.ctx._setBonusOpen(true);
  assert.ok(!(await off.render('fr')).includes('souvenir-bonus'), 'bonus coupés : la grille reste affichée');
});

test('langues : FR/EN/NL/ES propres, IT traduit, aucune clé technique affichée', async () => {
  const keys = ['collection.tab_week', 'collection.tab_events', 'collection.tab_relics', 'collection.tabs_aria', 'events.past_title', 'events.past_back',
    'events.past_tile_aria', 'events.past_year', 'events.chip_damage_flat', 'events.chip_coins_pct', 'events.chip_charge_save_pct', 'events.bonus_today', 'events.bonus_none_today',
    'events.bonus_more_cond', 'events.flt_cats', 'events.flt_blocks', 'events.bonus_totals', 'events.bonus_cond', 'events.load_error',
    'relic.sheet_effect', 'relic.sheet_first', 'relic.sheet_next', 'relic.sheet_locked'];
  const payload = { active: [noel(11)], upcoming: [], souvenirs: pastMonths(2), souvenirBonus: { enabled: true } };
  const p = panel(payload);
  const fr = {};
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    p.ctx.I18n.setLang(lang);
    for (const k of keys) {
      const v = p.ctx.I18n.get(k, lang);
      assert.ok(v, `${lang} : ${k}`);
      if (lang === 'fr') fr[k] = v; else if (!/^[📅🎉✨]/.test(v)) assert.notStrictEqual(v, fr[k], `${lang} : ${k} traduit`);
    }
    const html = await p.render(lang);
    assert.ok(!/(events|collection|relic)\.[a-z_]+/.test(html), `${lang} : aucune clé brute`);
  }
});

test('page : onglets accessibles, Semaine par défaut, vues masquées vidées, liens directs (#187/#192 : Diglings à la place des Reliques)', () => {
  const html = read('public/index.html');
  const main = read('public/js/main.js');
  const tabs = html.slice(html.indexOf('id="collection-tabs"'), html.indexOf('id="coll-panel-week"'));
  assert.match(tabs, /role="tablist"/);
  for (const k of ['week', 'events', 'creatures', 'inventory', 'trades', 'grimoire']) {
    assert.match(tabs, new RegExp(`role="tab" id="coll-tab-${k}" data-coll-tab="${k}"(?: data-disc-node="coll:${k}")? aria-controls="coll-panel-${k}"`));
    assert.match(html, new RegExp(`id="coll-panel-${k}" role="tabpanel" aria-labelledby="coll-tab-${k}"`));
  }
  assert.match(tabs, /id="coll-tab-week"[^>]*aria-selected="true"/);
  assert.match(html, /id="coll-panel-events"[^>]*hidden/);
  assert.match(html, /id="coll-panel-creatures"[^>]*hidden/);
  assert.doesNotMatch(tabs, /href="#/, 'pas des ancres');
  // Ouverture normale : Semaine ; retour d'une vue de l'en-tête : onglet conservé ; fiche Pioche : Reliques (Amélios, #187)
  assert.match(main, /_setCollectionTab\(opts\.collectionTab \|\| \(opts\.keepCollectionTab \? _collTab : 'week'\)/);
  assert.match(main, /switchView\('upgrades', \{ upgradesTab: 'relics' \}\)/);
  assert.match(main, /switchView\(_previousView, \{ keepCollectionTab: true \}\)/);
  // Vues masquées : rien à rendre, contenu vidé
  assert.match(main, /if \(_collTab !== 'week'\) return;/);
  assert.match(main, /if \(_upgTab !== 'relics'\) \{ grid\.innerHTML = ''; return; \}/);
  assert.match(main, /if \(_collTab !== 'events'\) \{ el\.innerHTML = ''; return; \}/);
  // Clavier : flèches, Début, Fin
  // (#132 : la liste des onglets suit l'accès à l'inventaire, 4e onglet « 🎒 Inventaire » masqué sinon)
  assert.match(main, /ArrowRight: i \+ 1, ArrowLeft: i - 1, Home: 0, End: tabs\.length - 1/);
  assert.match(html, /id="coll-tab-inventory"[^>]*hidden/);
  assert.match(html, /id="coll-panel-inventory"[^>]*hidden/);
  // Retour Android (#196) : le mois ouvert est un niveau du gestionnaire commun, qui le referme
  assert.match(main, /_eventsMonth\) add\(1, 'month', _closeEventMonth\)/);
  // Cibles tactiles
  const css = read('public/css/style.css');
  assert.match(css, /\.coll-tab \{[^}]*min-height: 44px/);
  assert.match(css, /\.month-tile \{[^}]*min-height: 48px/);
  assert.match(css, /\.coll-tabs \{[^}]*grid-template-columns: 1fr 1fr 1fr/);
});
