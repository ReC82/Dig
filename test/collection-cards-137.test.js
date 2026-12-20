/**
 * #137 — Fiches de collection au format « carte à collectionner Dig » (GO du propriétaire du 17/12/2026).
 *  - composant DigCard (public/js/digCard.js) : dos de carte sans rien révéler, rareté en forme + texte, effets exacts
 *    fournis par l'appelant, exemplaires, échappement, version compacte (prévisualisation d'échange) ;
 *  - interrupteur serveur `collection_cards` (avant-premières #131) : invité → ancienne fiche, décision du propriétaire
 *    appliquée une seule fois sans écraser le panel ;
 *  - numéro de carte des souvenirs (rang parmi les objets publiés), jamais pour un « ? » ;
 *  - intégration main.js / trades.js / index.html (contrôles statiques).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-cards-137-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const cards        = require('../server/collectionCards');
const ev           = require('../server/monthlyEvents');
const DigCard      = require('../public/js/digCard.js');
const MicroBonus   = require('../public/js/microBonus.js');

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HOUR = 3_600_000, DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
const item = (id, extra = {}) => ({ id, icon: '🎁', rarity: 'commun', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Objet ${id}`), descs: tx(`Desc ${id}`), ...extra });
let n = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`card_user_${++n}`, 'x').lastInsertRowid;

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init();
  require('../server/badges').init(); require('../server/news').init(); require('../server/gemLedger').init(); require('../server/testRuns').init();
  require('../server/blockAi').init();
  ev.init();
});

// ── Composant ────────────────────────────────────────────────────────────────

test('dos de carte : aucun nom, image, histoire, numéro ni effet d\'un objet non trouvé, même si l\'appelant les passe', () => {
  const h = DigCard.html({ found: false, kind: 'weekly', rarity: 'epique', rarityLabel: 'Épique', name: 'À découvrir', story: 'Continue à miner.',
    image: '/img/secret.png', icon: '🗝️', setName: 'Série secrète', no: 3, total: 7, effects: [{ text: 'SECRET +1' }], qty: 3, meta: ['secret date'] });
  for (const leak of ['secret.png', '🗝️', 'Série secrète', '3/7', 'SECRET', '×3', 'secret date']) assert.ok(!h.includes(leak), `fuite : ${leak}`);
  assert.match(h, /dc-back/);
  assert.match(h, /dc-rar-epique/, 'rareté publique conservée');
  assert.match(h, /◆◆◆◆</, '4 pépites pour épique');
  assert.match(h, /Épique/, 'rareté aussi en texte');
  assert.match(h, /Carte à découvrir/);
  // Sans rareté publique (archives) : cadre neutre, aucune pépite
  const h2 = DigCard.html({ found: false, rarity: null, name: 'À découvrir' });
  assert.match(h2, /dc-rar-none/);
  assert.ok(!h2.includes('dc-pips'));
});

test('carte trouvée : nom, illustration, collection + n°, histoire, effets avec état et permanence, exemplaires', () => {
  const h = DigCard.html({ found: true, kind: 'monthly', rarity: 'legendaire', rarityLabel: 'Légendaire', name: 'Étoile <b>', image: '/assets/x.png', icon: '⭐',
    setIcon: '🎄', setName: 'Noël sous la mine', no: 12, total: 31, story: 'Une étoile.', meta: ['Trouvé le 3 décembre 2026'],
    effects: [{ text: '+0,02 dégât par coup sur tous les blocs', state: 'active', permanent: true },
      { text: '+1 % de pièces — les lundis', state: 'inactive', stateText: 'prochain créneau le 21/12/2026', permanent: true }],
    qty: 3, doubles: 2, titleId: 'find-modal-card-title' });
  assert.match(h, /id="find-modal-card-title"/);
  assert.ok(h.includes('Étoile &lt;b&gt;') && !h.includes('<b>Étoile'), 'nom échappé');
  assert.match(h, /src="\/assets\/x\.png"/);
  assert.match(h, /🎄 Noël sous la mine/);
  assert.match(h, /N° 12\/31/);
  assert.match(h, /◆◆◆◆◆</);
  assert.match(h, /Effets en jeu/);
  assert.match(h, /dc-state-active">Actif</);
  assert.match(h, /Inactif · prochain créneau le 21\/12\/2026/);
  assert.match(h, /♾️ Effet permanent/);
  assert.match(h, /Possédé ×3/);
  assert.match(h, /2 double\(s\) échangeable\(s\)/);
  assert.match(h, /Souvenir du mois/);
});

test('pas d\'effet → pas de bloc d\'effets ; bonus suspendus → état « Suspendu » et explication', () => {
  assert.ok(!DigCard.html({ found: true, kind: 'weekly', name: 'X', rarity: 'rare' }).includes('dc-fx'));
  const h = DigCard.html({ found: true, kind: 'monthly', name: 'X', rarity: 'rare', qty: 1, suspended: true,
    effects: [{ text: '+1 % de pièces', state: 'active', permanent: true }] });
  assert.match(h, /dc-state-suspended">Suspendu</);
  assert.match(h, /suspendus pour le moment/);
  assert.match(h, /Possédé ×1/);
  assert.ok(!h.includes('double(s)'), 'aucun double à ×1');
  // Objet de la semaine : un seul exemplaire, jamais de ×N
  const w = DigCard.html({ found: true, kind: 'weekly', name: 'X', rarity: 'rare' });
  assert.match(w, /Un seul exemplaire par joueur/);
  assert.ok(!/×\d/.test(w));
});

test('sécurité : image limitée au site ou à https, échappement des attributs', () => {
  assert.strictEqual(DigCard.safeImage('javascript:alert(1)'), null);
  assert.strictEqual(DigCard.safeImage('data:image/png;base64,xx'), null);
  assert.strictEqual(DigCard.safeImage('//evil.example/x.png'), null);
  assert.strictEqual(DigCard.safeImage('/assets/a.png'), '/assets/a.png');
  const h = DigCard.html({ found: true, name: 'x', image: 'javascript:alert(1)', icon: '"><img onerror=1>' });
  assert.ok(!h.includes('javascript:'));
  assert.ok(!h.includes('"><img'));
});

test('version compacte (prévisualisation d\'échange) : pas d\'histoire ni d\'effets', () => {
  const h = DigCard.html({ found: true, kind: 'monthly', compact: true, name: 'X', story: 'Longue histoire', rarity: 'rare',
    effects: [{ text: 'effet', state: 'active' }], qty: 2 });
  assert.match(h, /dc-compact/);
  assert.ok(!h.includes('Longue histoire') && !h.includes('dc-fx'));
  assert.match(h, /Possédé ×2/);
});

test('textes : mêmes clés en FR/EN/NL/ES/IT, langue inconnue → anglais', () => {
  const keys = Object.keys(DigCard.TXT.fr).sort();
  for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(Object.keys(DigCard.TXT[l]).sort(), keys, l);
  assert.strictEqual(DigCard.tr('effects', {}, 'xx'), 'In-game effects');
  for (const l of ['en', 'nl', 'es']) {
    const h = DigCard.html({ found: true, kind: 'monthly', name: 'X', rarity: 'rare', qty: 2, lang: l });
    assert.ok(h.includes(DigCard.TXT[l].kind_monthly.replace(/'/g, '&#39;')), l);
  }
});

test('effets : texte et état du vrai moteur MicroBonus (main.js _cardEffects)', () => {
  const main = read('public/js/main.js');
  const i = main.indexOf('function _cardEffects(');
  const body = main.slice(i, main.indexOf('\n}\n', i) + 2);
  const fn = new Function('MicroBonus', `${body}; return _cardEffects;`)(MicroBonus);
  const now = Date.UTC(2026, 11, 18, 12);   // vendredi
  const fx = fn({ kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: {},
    extras: [{ kind: 'coins_pct', value: 1, target: { type: 'all' }, schedule: { weekdays: [1] } }] }, 'fr', now);
  assert.strictEqual(fx.length, 2);
  assert.strictEqual(fx[0].text, MicroBonus.describe({ kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: {} }, 'fr'));
  assert.strictEqual(fx[0].state, 'active');
  assert.strictEqual(fx[0].permanent, true);
  assert.strictEqual(fx[1].state, 'inactive');
  assert.match(fx[1].text, /lundis/);
  assert.match(fx[1].stateText, /21\/12\/2026/);
  const ended = fn({ kind: 'coins_pct', value: 1, target: { type: 'all' }, schedule: { to: '2026-11-30' } }, 'fr', now);
  assert.strictEqual(ended[0].state, 'ended');
  assert.strictEqual(ended[0].permanent, false);
  assert.deepStrictEqual(fn(null, 'fr', now), []);
});

// ── Serveur ──────────────────────────────────────────────────────────────────

test('interrupteur collection_cards : OFF par défaut, invité jamais, décision du propriétaire une seule fois', () => {
  assert.ok(previews.FEATURES.collection_cards, 'déclaré dans les avant-premières');
  const u = newUser();
  assert.deepStrictEqual(cards.access(u), { enabled: false, mode: 'off' });
  const d = cards.applyOwnerDecisions();
  assert.strictEqual(d.length, 1);
  assert.deepStrictEqual(d[0].done, { collection_cards: 'public' });
  assert.deepStrictEqual(cards.access(u), { enabled: true, mode: 'public' });
  assert.strictEqual(cards.access(null).enabled, false, 'invité : ancienne fiche');
  assert.deepStrictEqual(cards.applyOwnerDecisions(), [], 'jamais rejouée');
  // Retour arrière depuis le panel : OFF respecté, la décision ne le réécrit pas
  previews.updateSettings('collection_cards', { mode: 'off' });
  assert.strictEqual(cards.access(u).enabled, false);
  assert.deepStrictEqual(cards.applyOwnerDecisions(), []);
  // Décision neuve sur un réglage déjà touché dans le panel : inchangé
  const r = cards.applyOwnerDecisions([{ id: 'test-137-other', note: 'test' }]);
  assert.deepStrictEqual(r[0].done, { collection_cards: 'inchangé (off)' });
  previews.updateSettings('collection_cards', { mode: 'public', go: 'GO', note: 'test #137' });
});

test('souvenirs : numéro = rang parmi les objets publiés, jamais pour un « ? »', () => {
  const now = Date.UTC(2038, 4, 10, 12);
  ev.createEvent({ id: 'cards137', icon: '🃏', audience: 'public', names: tx('Cartes'), taglines: tx('x'),
    startsAt: iso(now - 3 * DAY), endsAt: iso(now - DAY), items: [item('cc1'), item('cc2'), item('cc3')] });
  ev.scheduleEvent('cards137', { confirmRates: true, confirmPublic: true, confirmElapsed: true });
  const u = newUser();
  db.getDb().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at, depth) VALUES (?, ?, ?, ?, ?)').run(u, 'cards137', 'cc2', iso(now - 2 * DAY), 5);
  const s = ev.publicView(u, now).souvenirs.find(x => x.id === 'cards137');
  assert.strictEqual(s.total, 3);
  assert.deepStrictEqual(s.items.map(i => [i.id, i.no]), [['cc2', 2]]);
});

// ── Intégration (statique) ───────────────────────────────────────────────────

test('intégration : index, fiche commune en mode carte, action d\'échange gardée, aperçu d\'échange', () => {
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/digCard.js') > 0 && html.indexOf('js/digCard.js') < html.indexOf('js/trades.js'));
  assert.match(html, /css\/digCard\.css/);
  assert.match(html, /id="find-modal-card" hidden/);
  const main = read('public/js/main.js');
  const body = name => { const i = main.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return main.slice(i, main.indexOf('\n}\n', i)); };
  assert.match(body('showFindSheet'), /_cardsOn\(\)/);
  assert.match(body('showEventItemSheet'), /_cardsOn\(\)/);
  assert.match(body('_openItemSheet'), /DigCard\.mount\(/);
  assert.match(body('_openItemSheet'), /aria-labelledby', asCard \? 'find-modal-card-title'/);
  const evCard = body('_eventItemCard');
  assert.match(evCard, /_tradesAccess\.allowed/, 'échange seulement si le serveur ouvre les échanges');
  assert.match(evCard, /doubles > 0/, 'et seulement avec un double libre');
  assert.match(evCard, /found \? _cardEffects/, 'aucun effet pour un « ? »');
  assert.match(body('_loadCardsAccess'), /\/api\/collection\/cards/);
  const trades = read('public/js/trades.js');
  assert.match(trades, /DigCard\.isEnabled\(\)/);
  assert.match(trades, /compact: true/);
  const css = read('public/css/digCard.css');
  assert.match(css, /prefers-reduced-motion/);
});

// ── Recette mobile du propriétaire du 19/12 ──────────────────────────────────

test('19/12 : explications « fait du jour » (Noël) distinguées de « Pourquoi cet objet ? », mapping objet ↔ explication intact', () => {
  assert.strictEqual(ev.loreKindOf('noel_2026'), 'day');
  assert.strictEqual(ev.loreKindOf('novembre_histoire_2026'), null, 'Novembre : les faits expliquent l\'objet');
  assert.strictEqual(ev.loreKindOf('inconnu'), null);
  const lore = JSON.parse(read('server/content/event-lore/noel_2026.json'));
  const props = JSON.parse(read('server/content/event-proposals/noel-2026.json'));
  const list = Array.isArray(props.items) ? props.items : (props.proposals || []);
  // Chaque explication est rattachée à l'objet de la même date éditoriale (le 18/12 = Pull de Noël ↔ Grotte Chauvet du 18/12/1994)
  const pull = lore.items.noel26_18_pull_qui_gratte;
  assert.ok(pull && /Chauvet/.test(pull.sourceTitle) && pull.refDate === '12-18' && pull.historicDate.endsWith('-12-18'));
  for (const [id, l] of Object.entries(lore.items)) if (l.refDate) assert.ok(l.historicDate.endsWith(l.refDate), id);   // AAAA-MM-JJ ou MM-JJ (chaque année)
  if (list.length) {
    const p = list.find(x => x.id === 'noel26_18_pull_qui_gratte');
    if (p) assert.strictEqual(p.refDate, '12-18');
  }
  const main = read('public/js/main.js');
  assert.match(main, /lore\.kind === 'day' \? 'events\.lore_title_day' : 'events\.lore_title'/);
});

test('19/12 : disponibilité ≠ effet permanent, textes à jour quand les échanges sont ouverts (FR/EN/NL/ES)', () => {
  global.window = undefined;
  const I18nSrc = read('public/js/i18n.js');
  for (const k of ['lore_title_day', 'avail_until', 'avail_ended', 'story_label', 'dup_note_open', 'trade_short_aria']) {
    assert.strictEqual((I18nSrc.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 4, `${k} en FR/EN/NL/ES`);
  }
  assert.doesNotMatch(I18nSrc.match(/dup_note_open: '[^\n]*/)[0], /ouverture des échanges/);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.match(DigCard.tr('permanent', {}, l), /ff|ect|eff|lijvend/i);
  const h = DigCard.html({ found: true, kind: 'monthly', name: 'Pull', meta: ['⛏️ Trouvable en minant jusqu’au 1 janvier'],
    effects: [{ text: '+1 % de pièces', state: 'active', permanent: true }], qty: 2 });
  assert.match(h, /♾️ Effet permanent/);
  assert.match(h, /⛏️ Trouvable en minant jusqu’au 1 janvier/);
  const main = read('public/js/main.js');
  const body = name => { const i = main.indexOf(`function ${name}(`); return main.slice(i, main.indexOf('\n}\n', i)); };
  assert.match(body('showEventItemSheet'), /events\.avail_until' : 'events\.avail_ended'/);
  assert.match(body('_eventItemCard'), /meta: found \? \[avail/, 'la carte affiche la disponibilité, jamais « Jusqu\'au » seul');
  assert.match(body('_eventItemCard'), /_tradesAccess\.allowed \? 'events\.dup_note_open' : 'events\.dup_note'/);
});

test('19/12 : fiche-carte — ✕ en haut, action d\'échange dans la barre fixe du bas, histoire/provenance repliées', () => {
  const html = read('public/index.html');
  assert.match(html, /id="btn-find-modal-x"/);
  assert.match(html, /id="find-modal-actions"[^>]*><button id="btn-find-modal-close"/);
  const main = read('public/js/main.js');
  const body = name => { const i = main.indexOf(`function ${name}(`); return main.slice(i, main.indexOf('\n}\n', i)); };
  const card = body('_eventItemCard');
  assert.match(card, /details: \{ summary: t\('events\.story_label'\)/);
  assert.match(card, /details: \{ summary: `🧭 \$\{t\('events\.prov_label'\)\}`/);
  assert.match(card, /action: \{ bar: true/);
  assert.match(card, /_openTradeFor\(ev\.id, it\.id/);
  const sheet = body('_openItemSheet');
  assert.match(sheet, /line\.action\.bar && asCard && bar/);
  assert.match(sheet, /document\.createElement\('details'\)/);
  assert.match(sheet, /collapsible: asCard/);
  const css = read('public/css/digCard.css');
  assert.match(css, /#find-modal-actions\.fm-actions-fixed \{ position: sticky; bottom: 0/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /\.fm-top \{ position: sticky; top: 0/);
  assert.match(css, /\.collection-series-grid \{ grid-auto-rows: 1fr; \}/);
});

test('19/12 : pastille Échanges hors flux, raccourci grille et présélection sans envoi automatique', () => {
  const css = read('public/css/trades.css');
  assert.match(css, /\.coll-tab \.trd-dot \{ position: absolute;/);
  assert.doesNotMatch(css, /\.coll-tab \.trd-dot \{ display: inline-block/);
  const main = read('public/js/main.js');
  const body = name => { const i = main.indexOf(`function ${name}(`); return main.slice(i, main.indexOf('\n}\n', i)); };
  assert.match(body('_eventCardHtml'), /Number\(it\.tradeable\) > 0 && _tradesAccess\.allowed/);
  assert.match(body('_eventCardHtml'), /class="find-trade"/);
  assert.match(body('_setCollectionTab'), /DigTrades\.render\(el, _apiFetch, \{ preselect: pre/);
  const trades = read('public/js/trades.js');
  assert.match(trades, /function render\(holder, apiFn, opts = \{\}\)/);
  assert.match(trades, /give: selCard\(\)/);
  // Aucun envoi déclenché par la présélection : les seuls POST restent derrière un clic
  const renderBody = trades.slice(trades.indexOf('function render('), trades.indexOf('async function access('));
  assert.doesNotMatch(renderBody, /POST/);
  // Écran compact : plus de <details> d'introduction dans le flux, ℹ️ accessible
  assert.doesNotMatch(trades, /el\('details', 'trd-info'\)/);
  assert.match(trades, /aria-expanded', String\(infoOpen\)/);
  const T = require('../public/js/trades.js');
  for (const l of ['fr', 'en', 'nl', 'es']) for (const k of ['sel_title', 'sel_clear', 'back', 'f_sel', 'sel_none', 'quota', 'quota_aria', 'info_aria', 'pick_mine']) {
    assert.ok(T._txt[l][k], `${l}.${k}`);
  }
});
