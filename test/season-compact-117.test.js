/**
 * #117 — Onglet Saison compact : titre court, onglets « Classement | Récompenses | Historique », un seul
 * panneau dans le DOM, points « crédités » ≠ « estimation », boutique de cadeaux seulement si elle a des
 * articles, prochaine saison telle que servie, règles exactes dans « Comprendre les saisons », archives
 * paginées et regroupées par année (saisons de même numéro distinguées par leurs dates), retour Android.
 * Rendu : blocs de public/js/main.js exécutés seuls avec les vraies traductions.
 * Serveur : GET /api/seasons/archive (server/seasonArchive.js) sur une base temporaire, lecture seule.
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
const MAIN = read('public/js/main.js');
const dir  = makeTmpDir('dig-season-117-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const slice = (from, to) => {
  const a = MAIN.indexOf(from), b = MAIN.indexOf(to, a);
  assert.ok(a > 0 && b > a, `bloc introuvable : ${from}`);
  return MAIN.slice(a, b);
};

function load({ lang = 'fr', account = { id: 1, username: 'lody' } } = {}) {
  const store = new Map([['dig_lang', lang]]);
  const ctx = vm.createContext({
    console, Date, JSON, Math, Number, String, Array, Object, Set, Map, isNaN, encodeURIComponent, Intl,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    navigator: { language: lang },
    history: { state: null, pushState() {}, back() {} },
    document: { querySelector: () => null, getElementById: () => null, documentElement: {}, querySelectorAll: () => [], addEventListener: () => {} },
  });
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.runInContext(read('public/js/escapeHtml.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\nthis.I18n = I18n;`, ctx);
  vm.runInContext(`${read('public/js/uiIcons.js')}\nthis.UiIcons = UiIcons;`, ctx);
  ctx.I18n.init?.();
  ctx.t = (k, p) => ctx.I18n.t(k, p);
  ctx.DigHelp = { tipHtml: id => `<button data-help="${id}"></button>` };
  ctx.isViewActive = () => false;   // aucun chargement réseau déclenché par le rendu
  ctx._account = account;
  const code = [
    slice('// ── Rendu vue Saison (refonte compacte #117)', "/** Point discret sur l'onglet Saison"),
    slice('/** Date UTC du serveur', '// ── Boutique de cadeaux (#34)'),
    slice('// ── Boutique de cadeaux (#34)', 'function _shopRequestId('),
    slice('/** Classement reçu : page 1', "// ── Fiche publique d'un joueur (#107)"),
  ].join('\n');
  vm.runInContext(`${code}
    this.set = o => {
      if ('data' in o) _seasData = o.data; if ('lb' in o) _seasLb = o.lb; if ('pts' in o) _pointsData = o.pts;
      if ('shop' in o) _shopData = o.shop; if ('arch' in o) _seasArch = o.arch; if ('tab' in o) _seasTab = o.tab;
      if ('sub' in o) _seasSub = o.sub; if ('nextOpen' in o) _seasNextOpen = o.nextOpen; if ('uncOpen' in o) _seasUncOpen = o.uncOpen;
    };
    this.panel = () => _seasonPanelHtml();
    this.short = n => _seasonShortName(n);
    this.tabs = () => _seasonTabsHtml();`, ctx);
  return ctx;
}

const text = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const row = (rank, name, blocks, depth, userId = rank + 100) => ({ rank, username: name, userId, manualBlocks: blocks, maxDepth: depth, league: { icon: '🌼' } });
const LB3 = { seasonId: 12, rows: [row(1, 'lody', 1400, 464, 1), row(2, 'bob', 90, 31), row(3, 'eve', 12, 400)], page: 1, pageSize: 50, totalPages: 1, total: 3, state: 'ok' };
const DATA = {
  season: { id: 12, name: 'Saison 49-2026', startAt: '2026-11-30 00:00:00', endAt: '2026-12-06 23:59:59', status: 'active',
    theme: { names: { fr: 'La Saison de Saint-Nicolas', en: 'Saint Nicholas Season' }, icon: '🎅' }, collection: { names: { fr: 'Saint-Nicolas' }, icon: '🎁', count: 7 } },
  next: { startAt: '2026-12-07 00:00:00', theme: { names: { fr: 'Grottes et dés' }, taglines: { fr: 'Lancez les dés.' }, icon: '🎲' }, collection: null },
  history: [],
  config: { gemsCap: 100 },
  player: { isActive: true, rank: 1, rankGlobal: 1, rankInLeague: 1, manualBlocks: 1400, maxDepth: 464, league: { id: 1, name: 'Mimosa', icon: '🌼', level: 0 } },
};
const PTS = { mode: 'live', balance: 34, potential: { rank: 1, points: 100, eligibleCount: 3, tier: 't1' },
  scale: { tiers: [{ id: 't1', rankMax: 1, points: 100 }] }, history: [{ kind: 'season_award', delta: 34, seasonId: 9, seasonName: 'Saison 46-2026' }], awards: [] };
const SHOP_EMPTY = { balance: 34, items: [], orders: [], realEnabled: false, notice: null };

test('titre court : numéro sans année, saisons de même numéro distinguées, autres langues', () => {
  const fr = load();
  assert.strictEqual(fr.short('Saison 49-2026'), 'Saison 49');
  assert.strictEqual(fr.short('Saison 44-2026 · 2'), 'Saison 44 · 2');
  assert.strictEqual(fr.short('Saison spéciale'), 'Saison spéciale');
  assert.strictEqual(load({ lang: 'en' }).short('Saison 1-2027'), 'Season 1');
  assert.strictEqual(load({ lang: 'es' }).short('Saison 49-2026'), 'Temporada 49');
});

test('onglets : tablist de trois touches, Classement sélectionné par défaut', () => {
  const ctx = load();
  const h = ctx.tabs();
  assert.match(h, /role="tablist"/);
  assert.strictEqual((h.match(/role="tab"/g) || []).length, 3);
  assert.match(h, /id="season-tab-ranking"[^>]*aria-selected="true"/);
  assert.match(text(h), /Classement .* Récompenses .* Historique/);
});

test('Classement : rang et ligue sur une ligne, joueurs cliquables, une seule explication (le ?)', () => {
  const ctx = load();
  ctx.set({ data: DATA, lb: LB3, pts: PTS, shop: SHOP_EMPTY });
  const h = ctx.panel();
  const t = text(h);
  assert.match(t, /Ligue Mimosa · Rang #1\/3/);
  assert.ok(!/palier/.test(t), 'palier 1 non affiché (pas pertinent)');
  assert.strictEqual((h.match(/data-help=/g) || []).length, 1, 'un seul ?');
  assert.match(h, /data-help="ranking"/);
  assert.ok(!t.includes('Le rang dépend uniquement'), 'règle du classement seulement dans le ?');
  assert.strictEqual((h.match(/lb-head/g) || []).length, 1, 'un seul en-tête de colonnes');
  assert.strictEqual((h.match(/data-player-id=/g) || []).length, 3, 'fiche publique #107 au toucher');
  assert.match(h, /lb-row lb-row-me/);
  assert.match(t, /1 400/);
  assert.match(t, /464 m/);
  assert.ok(!/Blocs détruits manuellement :/.test(t), 'plus de carte joueur répétant blocs et profondeur');
  // Lignes courtes : points (sans promesse), prochaine saison servie, règles
  assert.match(t, /34 pts · \+100 possibles si le classement ne change pas Détails ›/);
  assert.match(h, /data-season-tab-go="rewards"/);
  assert.match(t, /Prochaine saison · .* · Grottes et dés/);
  assert.ok(!/Nobel/.test(h), 'jamais le candidat non publié de #112');
  assert.match(t, /Comprendre les saisons ›/);
  assert.ok(!/Crédit réel actif|Où dépenser|shop-guide|season-shop/.test(h), 'ni bannière technique ni boutique ici');
});

test('Classement : détails de la saison suivante au toucher, absents sans annonce', () => {
  const ctx = load();
  ctx.set({ data: DATA, lb: LB3, pts: PTS });
  assert.match(ctx.panel(), /id="season-next-more" hidden/);
  ctx.set({ nextOpen: true });
  assert.match(ctx.panel(), /id="season-next-more">[\s\S]*Lancez les dés/);
  ctx.set({ data: { ...DATA, next: null }, nextOpen: false });
  assert.ok(!/Prochaine saison/.test(ctx.panel()));
});

test('Classement : 100 joueurs paginés, ma ligne ajoutée si je suis plus loin, 1 et 0 joueur', () => {
  const ctx = load();
  const rows = Array.from({ length: 50 }, (_, i) => row(i + 1, `p${i + 1}`, 1000 - i, 10));
  ctx.set({ data: { ...DATA, player: { ...DATA.player, rank: 87, rankGlobal: 87, manualBlocks: 3 } },
    lb: { seasonId: 12, rows, page: 1, pageSize: 50, totalPages: 2, total: 100, state: 'ok' }, pts: null });
  let h = ctx.panel();
  assert.match(text(h), /Rang #87\/100/);
  assert.match(h, /data-season-lb-more/);
  assert.match(text(h), /Voir les 50 suivants \(sur 100\)/);
  assert.match(h, /lb-gap/);
  assert.match(h, /lb-row lb-row-me[\s\S]*#87/);
  assert.strictEqual((h.match(/data-player-id=/g) || []).length, 11, 'top 10 + ma ligne');

  ctx.set({ data: DATA, lb: { ...LB3, rows: [LB3.rows[0]], total: 1 } });
  h = ctx.panel();
  assert.match(text(h), /Rang #1\/1/);
  assert.ok(!/data-season-lb-more|lb-gap/.test(h));

  ctx.set({ data: { ...DATA, player: null }, lb: { ...LB3, rows: [], total: 0 } });
  h = ctx.panel();
  assert.match(text(h), /Aucun joueur actif/);
  assert.match(text(h), /Cassez au moins 1 bloc/);
});

test('Classement : visiteur sans compte, erreur avec Réessayer', () => {
  const ctx = load({ account: null });
  ctx.set({ data: { ...DATA, player: null }, lb: LB3 });
  const h = ctx.panel();
  assert.match(text(h), /Connectez-vous pour participer/);
  assert.ok(!/data-season-tab-go/.test(h), 'pas de ligne points sans compte');
  ctx.set({ lb: { seasonId: 12, rows: [], page: 0, totalPages: 0, total: 0, state: 'error' } });
  assert.match(ctx.panel(), /data-season-lb-retry/);
});

test('Récompenses : déjà crédités ≠ estimation, barème et historique repliés, cadeaux à venir', () => {
  const ctx = load();
  ctx.set({ data: DATA, pts: PTS, shop: SHOP_EMPTY, tab: 'rewards' });
  const h = ctx.panel();
  const t = text(h);
  assert.match(t, /Déjà crédités 34 pts/);
  assert.match(t, /Estimation fin de saison \+100 pts/);
  assert.match(t, /Estimation seulement : rien n'est acquis avant la clôture/);
  assert.ok(!/Crédit réel actif/.test(t), 'bannière redondante retirée');
  assert.match(h, /<details class="points-details points-scale">/);
  assert.match(h, /<details class="points-details points-history">/);
  assert.match(t, /Cadeaux à venir/);
  assert.ok(!/season-shop|Où dépenser|shop-guide|Boutique de cadeaux/.test(h), 'boutique vide : aucune carte, aucun guide');
  assert.ok(!/argent réel|€/.test(t), 'aucune promesse monétaire');
});

test('Récompenses : 0 pt, simulation, boutique avec articles (sans guide)', () => {
  const ctx = load();
  ctx.set({ data: DATA, pts: { ...PTS, balance: 0, potential: null, history: [] }, shop: SHOP_EMPTY, tab: 'rewards' });
  let t = text(ctx.panel());
  assert.match(t, /Déjà crédités 0 pt/);
  assert.match(t, /Estimation fin de saison —/);
  assert.match(t, /Aucun mouvement/);

  ctx.set({ pts: { ...PTS, mode: 'simulation' } });
  t = text(ctx.panel());
  assert.match(t, /Solde \(aperçu\)/);
  assert.match(t, /pas encore crédités/);

  ctx.set({ pts: PTS, shop: { ...SHOP_EMPTY, items: [{ id: 1, kind: 'virtual', cost: 50, texts: { fr: { title: 'Badge doré' } }, icon: '🏅', stock: null, territories: [] }] } });
  const h = ctx.panel();
  assert.match(h, /id="season-shop"/);
  assert.match(text(h), /Badge doré/);
  assert.ok(!/shop-guide|Cadeaux à venir/.test(h));
});

test('Historique : une ligne par saison, regroupée par année, place officielle, même numéro distingué', () => {
  const ctx = load();
  const s = (id, name, start, end, me = null, eligible = 1) => ({ id, name, startAt: start, endAt: end, theme: null, frozen: true, participants: eligible, eligible, me });
  ctx.set({ data: DATA, tab: 'history', arch: { state: 'ok', page: 1, totalPages: 2, total: 25, rows: [
    s(11, 'Saison 48-2026', '2026-11-23 00:00:00', '2026-11-29 23:59:59', { rank: 1, eligible: true }, 2),
    s(7, 'Saison 44-2026 · 2', '2026-10-30 15:45:01', '2026-11-01 23:59:59', { rank: null, eligible: false }),
    s(6, 'Saison 44-2026', '2026-10-26 00:00:00', '2026-10-30 15:45:00'),
    s(1, 'Saison 52-2025', '2025-12-22 00:00:00', '2025-12-28 23:59:59'),
  ] } });
  const h = ctx.panel();
  const t = text(h);
  assert.strictEqual((h.match(/class="season-arch-row"/g) || []).length, 4);
  assert.match(t, /Saison 44 · 2/);
  assert.match(t, /Saison 44 /);
  assert.match(h, /data-season-arch="7"/);
  assert.match(h, /data-season-arch="6"/);
  assert.match(h, /<details class="season-year" data-season-year="2026" open>/);
  assert.match(h, /<details class="season-year" data-season-year="2025">/);
  assert.match(t, /2026 · 3 saisons/);
  assert.match(h, /season-arch-place">#1 sur 2/);
  assert.strictEqual((h.match(/season-arch-place/g) || []).length, 1, 'aucune place sans classement officiel');
  assert.match(h, /data-season-arch-more/);
  assert.ok(!/season-arch-detail/.test(h), 'détail seulement au toucher');
});

test('Historique : aucune saison passée, une seule année sans regroupement', () => {
  const ctx = load();
  ctx.set({ data: DATA, tab: 'history', arch: { state: 'ok', page: 1, totalPages: 1, total: 0, rows: [] } });
  assert.match(text(ctx.panel()), /Aucune saison terminée/);
  ctx.set({ arch: { state: 'ok', page: 1, totalPages: 1, total: 1, rows: [{ id: 3, name: 'Saison 48-2026', startAt: '2026-11-23 00:00:00', endAt: '2026-11-29 23:59:59', theme: { names: { fr: 'Grottes' }, icon: '🪨' }, me: null, eligible: 0 }] } });
  const h = ctx.panel();
  assert.ok(!/season-year/.test(h));
  assert.match(text(h), /Saison 48 · 🪨 Grottes/);
  assert.ok(!/data-season-arch-more/.test(h));
});

test('Comprendre les saisons : règles exactes du code (plafond de gemmes réel, boost, profondeur)', () => {
  const ctx = load();
  ctx.set({ data: DATA, shop: SHOP_EMPTY, sub: 'rules', tab: 'ranking' });
  const t = text(ctx.panel());
  assert.match(t, /‹ Saison/);
  assert.match(t, /Remis à zéro .*Coins .*Profondeur .*Améliorations et niveau de pioche .*Boost de pièces en cours/);
  assert.match(t, /Conservé .*Gemmes, jusqu'à 100 .*Fragments .*Reliques .*Bonus permanents .*Collections, souvenirs et badges .*Points de récompense/);
  assert.match(t, /Aucun tirage au sort/);
  assert.match(t, /La profondeur est affichée pour information/);
  assert.match(t, /Cadeaux à venir/);
  // Le plafond suit la configuration servie
  ctx.set({ data: { ...DATA, config: { gemsCap: 250 } } });
  assert.match(text(ctx.panel()), /Gemmes, jusqu'à 250/);
  // Sans le plafond reçu du code, le résumé de rotation reste celui du client
  assert.match(MAIN, /GameState\.gems\s+= Math\.min\(GameState\.gems, gemsCap\)/);
  assert.match(MAIN, /GameState\.coinBoost\s+= \{ multiplier: 1, expiresAt: 0 \}/);
});

test('navigation : un seul panneau, retour Android et sortie de l\'onglet', () => {
  const sw = MAIN.slice(MAIN.indexOf('function switchView('), MAIN.indexOf('// ── Guide des trois boutiques'));
  assert.match(sw, /_leaveSeason\(\)/);
  assert.match(sw, /opts\.seasonTab/);
  assert.match(MAIN, /add\(\(_seasTab !== 'ranking'\) \+ !!_seasSub, 'season', _seasonUp\)/);   // gestionnaire commun (#196)
  assert.match(MAIN, /e\.key === 'Escape'[^\n]*_seasonUp\(\)/);
  // Collection → Semaine, jamais une ancre
  assert.match(MAIN, /data-season-collection\]'\)\) \{ switchView\('collection', \{ collectionTab: 'week' \}\)/);
  assert.ok(!/href="#season-/.test(MAIN));
});

test('traductions FR/EN/NL/ES complètes des nouveaux textes', () => {
  const keys = ['season.short_name', 'season.see_collection', 'season.tab_ranking', 'season.tab_rewards', 'season.tab_history',
    'season.league_short', 'season.rank_of', 'season.pts_possible', 'season.next_line', 'season.lb.more', 'season.rules.title',
    'season.rules.k_gems_cap', 'season.rules.r_boosts', 'season.arch.hint', 'points.credited', 'points.estimate',
    'points.estimate_note', 'points.rules_short', 'giftshop.soon'];
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const ctx = load({ lang });
    for (const k of keys) assert.ok(ctx.I18n.has(k, lang), `${lang} : ${k}`);
    assert.notStrictEqual(ctx.t('season.arch.count', { n: 2 }), 'season.arch.count', `${lang} : pluriel`);
  }
});

// ── Serveur : archives en lecture seule ──────────────────────────────────────

test('GET /api/seasons/archive : saisons closes paginées, place officielle, aucune écriture', () => {
  const db       = require('../server/db');
  const cal      = require('../server/seasonCalendar');
  const standings = require('../server/standings');
  const archive  = require('../server/seasonArchive');
  db.initDb();
  const c = db.getDb();
  const user = n => c.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(n, 'x').lastInsertRowid;
  const a = user('arch_a'), b = user('arch_b');
  const mk = (name, startMs, endMs) => db.createSeason(name, cal.fmtUtc(new Date(startMs)), cal.fmtUtc(new Date(endMs)), 'closed');
  const base = Date.UTC(2026, 9, 26);
  const s1 = mk('Saison 44-2026', base, base + 4.6 * 86400_000);
  const s2 = mk('Saison 44-2026 · 2', base + 4.6 * 86400_000 + 1000, base + 7 * 86400_000 - 1000);
  for (let i = 0; i < 22; i++) mk(`Saison ${i + 1}-2025`, Date.UTC(2025, 0, 6) + i * 7 * 86400_000, Date.UTC(2025, 0, 6) + (i + 1) * 7 * 86400_000 - 1000);
  const put = (sid, uid, blocks) => c.prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, reported_max_depth, manual_blocks,
      effective_manual_blocks, is_active, manual_blocks_reached_at) VALUES (?, ?, 10, 10, ?, ?, 1, '2026-10-27 10:00:00')`).run(sid.id ?? sid, uid, blocks, blocks);
  put(s1, a, 50); put(s1, b, 80); put(s2, a, 5);
  standings.freezeSeasonStandings(s1.id ?? s1, { source: 'backfill' });
  const sid1 = s1.id ?? s1, sid2 = s2.id ?? s2;

  const counts = () => ['seasons', 'season_rankings', 'season_snapshots', 'season_standings'].map(tb => c.prepare(`SELECT COUNT(*) n FROM ${tb}`).get().n);
  const before = counts();
  const p1 = archive.list({ page: 1, userId: a });
  assert.strictEqual(p1.total, 24);
  assert.strictEqual(p1.totalPages, 2);
  assert.strictEqual(p1.seasons.length, 20);
  assert.deepStrictEqual(p1.seasons.slice(0, 2).map(s => s.id), [sid2, sid1], 'plus récente d\'abord, deux entrées distinctes');
  const [x2, x1] = p1.seasons;
  assert.strictEqual(x1.frozen, true);
  assert.deepStrictEqual(x1.me, { rank: 2, eligible: true });
  assert.strictEqual(x1.eligible, 2);
  assert.strictEqual(x2.frozen, false, 'pas d\'instantané : aucune place inventée');
  assert.strictEqual(x2.me, null);
  assert.ok(!JSON.stringify(p1).match(/email|password|hash/i), 'aucun champ privé');
  const p2 = archive.list({ page: 2 });
  assert.strictEqual(p2.seasons.length, 4);
  assert.ok(p2.seasons.every(s => s.me === null), 'visiteur : aucune place');
  assert.strictEqual(archive.list({ page: 99 }).page, 2, 'page bornée');
  assert.deepStrictEqual(counts(), before, 'lecture seule');
  // Route déclarée, sans écriture, avec la session pour « me »
  const idx = read('server/index.js');
  assert.match(idx, /app\.get\('\/api\/seasons\/archive'[\s\S]{0,300}seasonArchive\.list\(\{ page, userId: req\.session\.userId \?\? null \}\)/);
});
