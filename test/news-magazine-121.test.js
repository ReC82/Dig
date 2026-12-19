/**
 * Fil magazine compact de la cloche (#121, recette du propriétaire du 19/12/2026) :
 * - vignette facultative servie pour toute annonce (panel, changelog `image` contrôlé, décision une fois) ;
 * - onglets alignés, vides masqués, « À venir » fondu dans 🔜 Bientôt (plus de doublon) ;
 * - carte : titre, date, résumé ; détail au toucher, qui marque la nouveauté lue (pastille qui baisse) ;
 * - barre compacte (non lues au singulier/pluriel, Récap, Tout lu, Discord) ;
 * - textes FR/EN/NL/ES (+ aperçu IT).
 * Lancer : npm test
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-news-mag-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
const news = require('../server/news');
const whatsNew = require('../server/whatsNew');

db.initDb();
news.init();
const conn = () => db.getDb();
const T4 = (fr, en = 'en', nl = 'nl', es = 'es') => ({ fr, en, nl, es });
let seq = 0;
const newUser = () => conn().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(`mag_${++seq}`).lastInsertRowid;

function entry(key, extra = {}) {
  return { key, kind: 'feature', importance: 'major', icon: '🔮', link: 'shop',
    titles: T4('Titre ' + key), summaries: T4('Résumé court.'), ...extra };
}

// ── Serveur ─────────────────────────────────────────────────────────────────

test('changelog : `image` = fichier du jeu existant, sinon refusé', () => {
  assert.strictEqual(whatsNew.validateEntry(entry('a-ok', { image: '/assets/news/v1/runes-256.webp' })).entry.image, '/assets/news/v1/runes-256.webp');
  for (const bad of ['https://evil.example/x.png', '/assets/news/v1/absente-256.webp', 'javascript:alert(1)', '/assets/../server/db.js', 42]) {
    const r = whatsNew.validateEntry(entry('a-bad', { image: bad }));
    assert.strictEqual(r.entry, null, String(bad));
    assert.match(r.errors.join(' '), /image/);
  }
  // Sans image : empreinte inchangée (les entrées existantes ne sont pas réimportées pour rien)
  assert.ok(!('image' in whatsNew.validateEntry(entry('a-none')).entry));
});

test('changelog : la vignette est importée, servie aux joueurs, et une image du panel n\'est pas écrasée', () => {
  const cdir = path.join(dir, 'changelog');
  fs.mkdirSync(cdir, { recursive: true });
  const write = e => fs.writeFileSync(path.join(cdir, `${e.key}.json`), JSON.stringify(e));
  write(entry('mag-runes', { image: '/assets/news/v1/runes-256.webp' }));
  write(entry('mag-plain'));
  whatsNew.importChangelog({ dir: cdir });
  const row = k => conn().prepare('SELECT id, image_url FROM news_items WHERE auto_key = ?').get('changelog:' + k);
  assert.strictEqual(row('mag-runes').image_url, '/assets/news/v1/runes-256.webp');
  assert.strictEqual(row('mag-plain').image_url, null);
  for (const k of ['mag-runes', 'mag-plain']) news.publishItem(row(k).id);
  const user = newUser();
  const v = news.publicView(user);
  const it = v.changes.items.find(x => x.id === row('mag-runes').id);
  assert.strictEqual(it.imageUrl, '/assets/news/v1/runes-256.webp');
  assert.ok(!('imageUrl' in v.changes.items.find(x => x.id === row('mag-plain').id)));
  // Image choisie dans le panel, puis texte du fichier corrigé sans image : l'image du panel reste
  news.updateItem(row('mag-plain').id, { ...news.getItem(row('mag-plain').id), imageUrl: '/assets/news/v1/duels-256.webp' });
  write(entry('mag-plain', { summaries: T4('Résumé corrigé.') }));
  whatsNew.importChangelog({ dir: cdir });
  assert.strictEqual(row('mag-plain').image_url, '/assets/news/v1/duels-256.webp');
  // Annonce ordinaire avec vignette : servie aussi
  const plain = news.publishItem(news.createItem({ category: 'season', titles: T4('Saison'), imageUrl: '/assets/village/v1/house-1-256.webp' }).id);
  assert.strictEqual(news.publicView(null).latest.find(x => x.id === plain.id).imageUrl, '/assets/village/v1/house-1-256.webp');
});

test('décision : vignette de l\'annonce Bientôt « village » posée une fois, jamais par-dessus une image choisie', () => {
  const [village] = news.SOON_DECISIONS.filter(d => d.soonKey === 'village-evolutions');
  news.applySoonDecisions([village]);
  const get = () => conn().prepare("SELECT id, image_url FROM news_items WHERE auto_key = 'soon:village-evolutions'").get();
  assert.strictEqual(get().image_url, null);
  const [d] = news.SOON_IMAGE_DECISIONS;
  assert.ok(fs.existsSync(path.join(ROOT, 'public', d.image)), 'fichier présent');
  assert.strictEqual(news.applySoonImageDecisions()[0].outcome, 'applied');
  assert.strictEqual(get().image_url, d.image);
  // Jamais rejouée (même si l'admin retire l'image ensuite)
  conn().prepare('UPDATE news_items SET image_url = NULL WHERE id = ?').run(get().id);
  assert.deepStrictEqual(news.applySoonImageDecisions(), []);
  assert.strictEqual(get().image_url, null);
  // Image déjà choisie : décision consignée « skipped », rien d'écrasé
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(d.id);
  conn().prepare("UPDATE news_items SET image_url = '/assets/news/v1/cartes-256.webp' WHERE id = ?").run(get().id);
  assert.strictEqual(news.applySoonImageDecisions()[0].outcome, 'skipped');
  assert.strictEqual(get().image_url, '/assets/news/v1/cartes-256.webp');
});

test('vignettes du lot : fichiers WebP présents et légers, référencés par les entrées importantes', () => {
  for (const id of ['runes', 'bombes', 'duels', 'echanges', 'cartes', 'oeuf-lithor']) {
    const f = path.join(ROOT, 'public/assets/news/v1', `${id}-256.webp`);
    assert.ok(fs.existsSync(f), id);
    assert.ok(fs.statSync(f).size < 40_000, `${id} léger`);
  }
  const { entries, problems } = whatsNew.loadEntries();
  assert.deepStrictEqual(problems.filter(p => p.errors.length), []);
  const img = k => entries.find(e => e.key === k)?.image;
  assert.strictEqual(img('2026-12-17-runes-transmutation'), '/assets/news/v1/runes-256.webp');
  assert.strictEqual(img('2026-12-19-oeufs-fossilises-fondateurs'), '/assets/news/v1/oeuf-lithor-256.webp');
  assert.strictEqual(img('2026-12-17-mon-village'), '/assets/village/v1/house-1-256.webp');
  assert.ok(entries.filter(e => e.kind === 'fix').every(e => !e.image), 'aucune image pour une correction');
});

// ── Navigateur : news.js dans un DOM minimal ─────────────────────────────────

function fakeDom() {
  const byId = new Map();
  class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.className = ''; this._text = ''; this.hidden = false; this.listeners = {}; this.dataset = {}; this.style = { setProperty() {} }; }
    get childNodes() { return this.children; }
    set id(v) { this.attrs.id = v; byId.set(v, this); }
    get id() { return this.attrs.id; }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    appendChild(c) { this.children.push(c); return c; }
    append(...cs) { cs.forEach(c => this.appendChild(c)); }
    remove() {}
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    removeEventListener() {}
    click() { for (const f of this.listeners.click || []) f({ target: this }); }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    focus() {}
    get classList() {
      const el = this;
      const list = () => el.className.split(' ').filter(Boolean);
      return { add: c => { if (!list().includes(c)) el.className = [...list(), c].join(' '); },
        remove: c => { el.className = list().filter(x => x !== c).join(' '); },
        toggle: (c, on) => { const has = list().includes(c); const want = on === undefined ? !has : on; if (want && !has) el.className = [...list(), c].join(' '); if (!want && has) el.className = list().filter(x => x !== c).join(' '); },
        contains: c => list().includes(c) };
    }
    find(pred) { if (pred(this)) return this; for (const c of this.children) { const r = c.find?.(pred); if (r) return r; } return null; }
    all(pred, out = []) { if (pred(this)) out.push(this); for (const c of this.children) c.all?.(pred, out); return out; }
  }
  const doc = {
    documentElement: {}, head: { appendChild() {} }, body: new El('body'),
    createElement: tag => new El(tag), createDocumentFragment: () => new El('#fragment'),
    getElementById: id => byId.get(id) || null, contains: () => true,
    querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, activeElement: null,
  };
  for (const id of ['news-body', 'news-panel', 'btn-news', 'news-badge', 'btn-news-close']) { const el = new El('div'); el.id = id; }
  byId.get('news-panel').hidden = true;
  return doc;
}

function load(lang, data) {
  const store = new Map([['dig_lang', lang]]);
  const document = fakeDom();
  const posts = [];
  const ctx = {
    console, Intl, URLSearchParams, document, setTimeout, clearTimeout, setInterval: () => 0,
    location: { search: '' }, navigator: {}, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    fetch: async (url, opts = {}) => {
      if (opts.method === 'POST') { posts.push({ url, body: opts.body ? JSON.parse(opts.body) : null }); return { ok: true, json: async () => ({}) }; }
      return { ok: true, json: async () => JSON.parse(JSON.stringify(data)) };
    },
    requestAnimationFrame: f => f(),
  };
  ctx.self = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/escapeHtml.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  vm.runInContext(`${read('public/js/news.js')}\n;this.DigNews = DigNews;`, ctx);
  ctx.I18n.init();
  return { ctx, posts, $: id => document.getElementById(id) };
}

const ch = (id, kind, extra = {}) => ({ id, kind, importance: 'minor', icon: kind === 'fix' ? '🛠️' : '✨', appLink: 'shop',
  titles: T4(`Titre ${id}`), summaries: T4(`Résumé ${id}`), bodies: {}, publishAt: '2026-12-18T10:00:00Z', availableAt: '2026-12-18T10:00:00Z', state: 'read', ...extra });

const DATA = () => ({
  upcoming: [{ id: 50, category: 'event', icon: '🎄', titles: T4('Événement daté'), summaries: T4('Bientôt.'), bodies: {}, eventAt: '2026-12-24T10:00:00Z', publishAt: '2026-12-10T10:00:00Z' }],
  latest: [],
  soon: [{ id: 60, icon: '🏘️', titles: T4('Ton village va grandir'), summaries: T4('Nouveaux bâtiments.'), bodies: T4('Détail Bientôt.'), imageUrl: '/assets/village/v1/house-1-256.webp' }],
  changes: { items: [ch(1, 'feature', { state: 'unread', importance: 'major', imageUrl: '/assets/news/v1/runes-256.webp', bodies: T4('Texte complet.') }), ch(2, 'feature')], total: 2, unread: 1 },
  discordUrl: null, mentions: false, serverTime: '2026-12-19T10:00:00Z', seenAt: '2026-12-19T09:00:00Z', unreadNews: 0, unread: 1, prefs: { publicMentions: false },
});

const flush = () => new Promise(r => setImmediate(r));

test('fil : onglets non vides seulement (Corrections et Actus masqués), « À venir » fondu dans Bientôt', async () => {
  const { ctx, $ } = load('fr', DATA());
  await ctx.DigNews.open();
  const body = $('news-body');
  const tabs = body.all(e => e.className === 'nm-tab');
  assert.deepStrictEqual(tabs.map(b => b.id), ['wn-tab-feature', 'wn-tab-soon'], 'onglets vides masqués');
  assert.strictEqual(tabs[0].getAttribute('aria-selected'), 'true', 'onglet du non lu en premier');
  assert.strictEqual(tabs[0].find(e => e.className === 'nm-tab-n')?.textContent, '1');
  assert.ok(!body.find(e => /news-section-title/.test(e.className)), 'plus de sections « À venir » / « Dernières » en double');
  // Carte : titre, date, résumé ; la 1re importante illustrée passe « à la une »
  const cards = body.all(e => /\bnm-card\b/.test(e.className));
  assert.strictEqual(cards.length, 2);
  assert.match(cards[0].className, /nm-hero/);
  assert.match(cards[0].className, /is-new/);
  assert.ok(cards[0].find(e => e.tagName === 'IMG' && e.src === '/assets/news/v1/runes-256.webp'));
  assert.match(cards[0].find(e => e.className === 'nm-meta').textContent, /2026.*Important/);
  // Bientôt : l'événement daté (📅) puis l'annonce Bientôt, sans pastille
  tabs[1].click();
  const soonCards = $('news-body').all(e => /\bnm-card\b/.test(e.className));
  assert.deepStrictEqual(soonCards.map(c => c.dataset.id), [50, 60]);
  assert.match(soonCards[0].find(e => e.className === 'nm-meta').textContent, /📅/);
  assert.ok(!soonCards[1].find(e => e.className === 'nm-meta'), 'aucune date pour Bientôt');
  assert.ok(!soonCards.some(c => /is-new/.test(c.className)));
});

test('fil : toucher une nouveauté ouvre son détail et la marque lue — la pastille disparaît', async () => {
  const { ctx, posts, $ } = load('fr', DATA());
  await ctx.DigNews.open();
  await flush();
  assert.strictEqual($('news-badge').hidden, false, 'ouvrir la cloche ne lit pas les nouveautés (#102)');
  assert.strictEqual($('news-badge').textContent, '1');
  const topbar = $('news-body').find(e => e.className === 'news-topbar');
  assert.match(topbar.textContent, /1 non lue(?!s)/, 'singulier : « 1 non lue »');
  const main = $('news-body').find(e => e.id === 'nm-b-feature-1');
  assert.strictEqual(main.getAttribute('aria-expanded'), 'false');
  main.click();
  await flush();
  assert.deepStrictEqual(posts.filter(p => p.url === '/api/news/read').map(p => p.body), [{ ids: [1] }]);
  assert.strictEqual($('news-badge').hidden, true, 'pastille éteinte après lecture');
  const card = $('news-body').find(e => e.id === 'nm-b-feature-1');
  assert.strictEqual(card.getAttribute('aria-expanded'), 'true', 'détail toujours ouvert après le rafraîchissement');
  const det = $('news-body').find(e => e.id === 'nm-d-feature-1');
  assert.strictEqual(det.hidden, false);
  assert.match(det.textContent, /Texte complet\./);
  assert.match(det.textContent, /Voir la Boutique/, 'action contextuelle');
  assert.ok(!$('news-body').find(e => e.className === 'news-topbar'), 'plus de non lues : barre masquée (sans Discord)');
  // Seconde ouverture du détail : aucune nouvelle requête
  card.click(); card.click();
  assert.strictEqual(posts.filter(p => p.url === '/api/news/read').length, 1);
});

test('fil : pluriel, Récap et Tout lu compacts, Discord compact ; textes FR/EN/NL/ES', async () => {
  const data = DATA();
  data.changes.items[1].state = 'unread';
  data.changes.unread = 2; data.unread = 2;
  data.discordUrl = 'https://discord.gg/abcdef';
  for (const [lang, re] of [['fr', /2 non lues/], ['en', /2 unread/], ['nl', /2 ongelezen/], ['es', /2 sin leer/]]) {
    const { ctx, $ } = load(lang, data);
    await ctx.DigNews.open();
    const bar = $('news-body').children[0];
    assert.strictEqual(bar.className, 'news-topbar');
    assert.match(bar.textContent, re, lang);
    assert.strictEqual(bar.all(e => e.className === 'nm-chip').length, 2, 'Récap + Tout lu');
    assert.ok(bar.find(e => /news-discord is-compact/.test(e.className)));
    for (const k of ['feature', 'soon']) assert.ok(ctx.t(`news.tab_${k === 'feature' ? 'features' : k}`) && !/news\./.test(ctx.t(`news.tab_${k === 'feature' ? 'features' : k}`)), `${lang} ${k}`);
  }
  const i18n = read('public/js/i18n.js');
  for (const k of ['tab_features', 'tab_fixes', 'tab_soon', 'tab_news', 'wn_recap_short', 'wn_read_all_short', 'wn_open_village']) {
    assert.strictEqual((i18n.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
  }
  assert.match(i18n, /wn_recap_btn: \{ one: '📋 Récapitulatif \(\{n\} non lue\)'/, '« 1 non lues » corrigé');
  const it = read('public/js/locales/it.js');
  for (const k of ['"tab_news"', '"wn_read_all_short"', '"wn_open_village"']) assert.ok(it.includes(k), k);
});

test('admin : vignette facultative avec aperçu et repli, écran Village', () => {
  const html = read('public/admin/index.html');
  assert.match(html, /id="nw-image"/);
  assert.match(html, /Vignette du fil/);
  assert.match(html, /<option value="village">Village<\/option>/);
  const js = read('public/admin/admin.js');
  assert.match(js, /nw-thumb-prev/);
  assert.match(js, /Image introuvable/);
});

test.after(() => {
  try { db.getDb().close(); } catch (_) { /* déjà fermée */ }
  fs.rmSync(dir, { recursive: true, force: true });
});
