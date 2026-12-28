/**
 * #176 — Filtres « bloc / catégorie » et « jour de la semaine » du détail des bonus de souvenirs (Collection → Événements).
 * Code réel de public/js/main.js exécuté en vm : chaque total affiché est comparé au moteur (MicroBonus.total) pour toutes
 * les catégories, des blocs exacts et les 7 jours ; doubles, archives, second effet, bonus terminés, états vides, langues.
 * Affichage seul : aucun bonus, calendrier ni calcul du jeu n'est modifié.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const MicroBonus = require('../public/js/microBonus.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const NOW = Date.UTC(2026, 11, 27, 0, 30);   // samedi soir en UTC-1, mais DIMANCHE 27/12 01:30 à Bruxelles
const tx = s => ({ fr: s, en: s, nl: s, es: s });
const b = (kind, value, target = null, schedule = {}, extras) => ({ kind, value, target: target || { type: 'all' }, schedule, ...(extras ? { extras } : {}) });
const cat = id => ({ type: 'category', id });
const it = (id, bonus, extra = {}) => ({ id, found: true, foundAt: '2026-12-02T10:00:00Z', icon: '🎁', names: tx(`Nom ${id}`), descs: {}, rarity: 'rare', bonus, ...extra });
const DATA = {
  active: [{ id: 'dec', icon: '🎄', names: tx('Noël'), taglines: {}, startsAt: '2026-11-30T23:01:00Z', endsAt: '2026-12-31T23:00:00Z', items: [
    it('perm', b('damage_flat', 0.01), { qty: 3 }),
    it('lundi', b('damage_flat', 0.02, null, { weekdays: [1] }, [b('charge_save_pct', 0.5)])),
    it('pierre', b('coins_pct', 0.3, cat('pierre'))),
    it('gres', b('coins_pct', 0.7, { type: 'block', id: 'gres' })),
    it('fini', b('damage_flat', 0.09, null, { to: '2026-12-10' })),
    { id: 'secret', found: false, rarity: 'epique' },
  ] }],
  upcoming: [],
  souvenirs: [{ id: 'nov', icon: '🏛️', names: tx('Novembre'), startsAt: '2026-10-31T23:01:00Z', endsAt: '2026-11-30T23:00:00Z', total: 30, items: [
    it('we', b('coins_pct', 0.4, null, { weekdays: [6, 7] })),
    it('minerai', b('damage_flat', 0.02, cat('minerai'), { weekdays: [6, 7] })),
    it('jan', b('coins_pct', 0.6, cat('terre'), { months: [1] })),
  ] }],
  souvenirBonus: { enabled: true },
};
const ALL = [...DATA.active, ...DATA.souvenirs].flatMap(e => e.items).filter(i => i.bonus).flatMap(i => [i.bonus, ...(i.bonus.extras || [])]);

function game(now = NOW) {
  const R = Date;
  class D extends R { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const nodes = new Map();
  const node = id => { if (!nodes.has(id)) nodes.set(id, { id, innerHTML: '', outerHTML: '' }); return nodes.get(id); };
  const ctx = vm.createContext({ console, Intl, Date: D, MicroBonus, GameState: { pickaxe: { saved: 4 } },
    UiIcons: require('../public/js/uiIcons.js'), RarityUi: require('../public/js/rarityUi.js'),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { language: 'fr-BE', languages: ['fr-BE'] },
    document: { documentElement: {}, querySelectorAll: () => [], querySelector: () => null, getElementById: node, head: { appendChild() {} }, createElement: () => ({}) } });
  ctx.window = ctx;
  for (const f of ['escapeHtml', 'languages', 'i18n', 'locales/it', 'blocks']) {
    vm.runInContext(read(`public/js/${f}.js`) + ({ i18n: '\nthis.I18n = I18n; this.t = t;', blocks: '\nthis.Blocks = Blocks;' }[f] || ''), ctx);
  }
  const main = read('public/js/main.js');
  const cut = (from, to) => { const a = main.indexOf(from), z = main.indexOf(to, a); assert.ok(a >= 0 && z > a, from); return main.slice(a, z); };
  vm.runInContext([cut('function _badgeText(map)', '/** Critère d\'un badge'), cut('let _eventsReq = 0;', '/** Fiche dédiée d\'un objet d\'événement'),
    '_eventsBonusOpen = true; this.sum = (d, l) => _souvenirBonusSummary(d, l); this.bind = (el, d) => { _eventsData = d; _bindEventsPanel(el); };',
    'this.setF = f => { _sbFilter = { block: "", day: 0, ...f }; }; this.getF = () => ({ ..._sbFilter }); this.dayMs = _sbDayMs;'].join('\n'), ctx);
  ctx.I18n.setLang('fr');
  return ctx;
}
const G = game();
const view = (f, lang = 'fr', d = DATA, g = G) => { g.I18n.setLang(lang); g.setF(f); const h = g.sum(d, lang); return h.slice(h.indexOf('class="sb-filters"')); };
/** Tableau affiché → [{ fx, vals }] (nombres). */
const rows = h => [...h.matchAll(/<tr><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)].map(m => ({ fx: m[1],
  vals: [...m[2].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(x => (x[1] === '–' ? 0 : Number(x[1].replace(/[^\d,]/g, '').replace(',', '.')))) }));
const ICON = { damage_flat: '⚔️', coins_pct: '💰', charge_save_pct: '🔋' };
const listed = h => [...h.matchAll(/data-sb-item="([^"]+)"/g)].map(m => m[1]);

test('bloc + jour : totaux = moteur, pour toutes les catégories, tous les blocs actifs et les 7 jours', () => {
  const blocks = G.Blocks.TYPES.filter(x => x.active !== false).map(x => [`b:${G.Blocks.idOf(x)}`, { id: G.Blocks.idOf(x), category: x.category }]);
  const sels = [...MicroBonus.CATEGORIES.map(c => [`c:${c}`, { id: '', category: c }]), ...blocks];
  assert.ok(blocks.length >= 14);
  for (const [value, block] of sels) for (let day = 1; day <= 7; day++) {
    const h = view({ block: value, day });
    for (const kind of MicroBonus.KINDS) {
      const row = rows(h).find(r => r.fx.startsWith(ICON[kind]));
      const want = opts => MicroBonus.total(ALL.filter(opts), { block, nowMs: G.dayMs(day, NOW), kind, cap: Infinity });
      const [always, sched, total] = row ? row.vals : [0, 0, 0];
      assert.strictEqual(total, want(() => true), `${value} jour ${day} ${kind} : total`);
      assert.strictEqual(always, want(x => !Object.keys(x.schedule).length), `${value} jour ${day} ${kind} : permanent`);
      assert.strictEqual(sched, want(x => Object.keys(x.schedule).length), `${value} jour ${day} ${kind} : lié au jour`);
    }
  }
});

test('jour choisi : prochaine date de ce jour à l\'heure de Bruxelles, aujourd\'hui compris', () => {
  assert.strictEqual(MicroBonus.brusselsDay(NOW).weekday, 7, 'dimanche à Bruxelles');
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map(d => MicroBonus.brusselsDay(G.dayMs(d, NOW))).map(x => `${x.weekday}:${x.ymd}`),
    ['1:2026-12-28', '2:2026-12-29', '3:2026-12-30', '4:2026-12-31', '5:2027-01-01', '6:2027-01-02', '7:2026-12-27']);
  const today = view({ day: 7 }), sat = view({ day: 6 });
  assert.match(today, /dimanche 27 décembre \(aujourd’hui\)/);
  assert.ok(!today.includes('Simple aperçu') && sat.includes('Simple aperçu'));
  // Vendredi 1er janvier : le bonus « en janvier » s'applique à cette date, pas le lundi 28 décembre
  assert.ok(listed(view({ day: 5 })).includes('jan') && !listed(view({ day: 1 })).includes('jan'));
});

test('jour seul : les bonus ciblés gardent leur ligne ; seuls les actifs du jour sont listés, archives comprises', () => {
  const h = view({ day: 7 });
  assert.deepStrictEqual(listed(h).sort(), ['gres', 'lundi', 'minerai', 'perm', 'pierre', 'we'].sort(), '« lundi » reste pour sa pioche économe permanente');
  assert.ok(rows(h).some(r => /Minerai/.test(r.fx) && r.vals[1] === 0.02));
  assert.ok(rows(h).some(r => r.fx === '⚔️ Dégâts par coup' && r.vals[2] === 0.01), 'dégât du minerai jamais ajouté au total général');
  assert.match(h, /<details class="souvenir-bonus-list" open><summary>Liés au jour : dimanche · 2<\/summary>/);
  assert.match(h, /novembre 2026/); assert.match(h, /décembre 2026/);
});

test('bloc seul : permanent et certains jours séparés, sans total trompeur ; terminé exclu ; double et second effet comptés une fois', () => {
  const h = view({ block: 'b:gres' });
  assert.ok(!h.includes('sb-total'));
  assert.deepStrictEqual(rows(h).map(r => r.vals), [[0.01, 0.02], [1, 0.4], [0.5, 0]]);
  assert.ok(!listed(h).includes('fini'));
  assert.strictEqual(listed(h).filter(x => x === 'perm').length, 1, '×3 = une seule ligne et un seul bonus');
  // Catégorie entière : le bonus propre au grès est signalé à part, jamais compté
  const c = view({ block: 'c:pierre' });
  assert.deepStrictEqual(rows(c)[1].vals, [0.3, 0.4]);
  assert.match(c, /Un seul bloc de la catégorie \(non compté\) · 1<\/summary>/);
  assert.ok(!view({ block: 'c:terre' }).includes('Un seul bloc'));
});

test('sans filtre : détail complet inchangé ; choix inconnu ignoré ; état vide ; rien sur les souvenirs non découverts', () => {
  const h = view({});
  assert.ok(h.includes('data-sb-block') && h.includes('souvenir-bonus-families') && !h.includes('sb-table') && !h.includes('data-sb-reset'));
  assert.ok(view({ block: 'b:nexiste_pas' }).includes('souvenir-bonus-families'));
  assert.ok(view({ block: 'c:<img>' }).includes('souvenir-bonus-families'));
  const one = { ...DATA, active: [{ ...DATA.active[0], items: [it('p', b('coins_pct', 0.3, cat('pierre'))), { id: 'secret', found: false }] }], souvenirs: [] };
  assert.ok(view({ block: 'c:gemme' }, 'fr', one).includes('Aucun de tes souvenirs'));
  for (const f of [{}, { day: 3 }, { block: 'c:pierre' }]) assert.ok(!view(f).includes('secret'));
});

test('gestes : jour touché puis retouché, bloc choisi, « Tout afficher », aucune donnée modifiée', () => {
  const g = game(); const el = {}; const before = JSON.stringify(DATA);
  g.bind(el, DATA);
  const hit = (sel, node) => ({ target: { closest: s => (s === sel ? node : null) } });
  el.onclick(hit('[data-sb-day]', { dataset: { sbDay: '3' } })); assert.strictEqual(g.getF().day, 3);
  g._openBlockPicker = pick => pick('b:gres');   // choix fait dans la fenêtre
  el.onclick(hit('[data-sb-block]', {})); assert.deepStrictEqual({ ...g.getF() }, { block: 'b:gres', day: 3 });
  el.onclick(hit('[data-sb-day]', { dataset: { sbDay: '3' } })); assert.strictEqual(g.getF().day, 0, 'retoucher = tous les jours');
  el.onclick(hit('[data-sb-reset]', {})); assert.deepStrictEqual({ ...g.getF() }, { block: '', day: 0 });
  assert.strictEqual(JSON.stringify(DATA), before);
  assert.match(read('public/js/main.js'), /_eventsBonusOpen = false;\n  _sbFilter = \{ block: '', day: 0 \};\n  _closeBlockPicker\(\);/, 'filtres oubliés en quittant l\'onglet');
});

test('langues : FR/EN/NL/ES/IT sans clé brute, 7 jours et catégories nommés', () => {
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) for (const f of [{}, { day: 1 }, { block: 'c:pierre' }, { block: 'b:gres', day: 6 }]) {
    const h = view(f, lang);
    assert.ok(!/(events|blk|block|hud)\.[a-z_]+/.test(h), lang);
    assert.strictEqual((h.match(/data-sb-day=/g) || []).length, 7);
    assert.ok(!h.includes('<select'), 'aucun menu natif du téléphone');
    const p = G._sbPickerHtml();
    assert.ok(!/(events|blk|block|hud|collection)\.[a-z_]+/.test(p), `${lang} : sélecteur`);
    assert.strictEqual((p.match(/data-sb-pick="c:/g) || []).length, 5);
  }
  assert.ok(view({ day: 1 }, 'it').includes('Sempre'));
  for (const [lang, name] of [['fr', 'Pierre'], ['en', 'Stone'], ['nl', 'Steen'], ['es', 'Piedra'], ['it', 'Pietra']]) {
    assert.ok(view({ block: 'c:pierre' }, lang).includes(`<span class="sb-pick-name">${name}</span>`), `${lang} : catégorie traduite`);
  }
});

test('retour du 27/12 : sélecteur DIG! — « Tous les blocs », capsules illustrées des catégories, tuiles de tous les blocs actifs', () => {
  G.I18n.setLang('fr'); G.setF({ block: 'c:pierre' });
  const p = G._sbPickerHtml();
  const active = G.Blocks.TYPES.filter(x => x.active !== false).map(x => `b:${G.Blocks.idOf(x)}`);
  assert.deepStrictEqual([...p.matchAll(/data-sb-pick="([^"]*)"/g)].map(m => m[1]), ['', ...MicroBonus.CATEGORIES.map(c => `c:${c}`), ...G._sbCatalog().flatMap(c => c.types.map(b => `b:${G.Blocks.idOf(b)}`))]);
  for (const v of active) assert.ok(p.includes(`data-sb-pick="${v}"`), v);
  assert.strictEqual((p.match(/aria-pressed="true"/g) || []).length, 1, 'choix actuel signalé');
  assert.match(p, /data-sb-pick="c:pierre" aria-pressed="true" aria-label="Pierre \(toute la catégorie\)"><span class="sb-ico sb-ico-duo"/);
  assert.ok(!p.includes('>Pierre (toute la catégorie)<'), 'phrase longue réservée aux lecteurs d\'écran');
  const bar = view({ block: 'c:pierre', day: 3 });
  assert.match(bar, /class="sb-select is-cat"[^>]*aria-haspopup="dialog"/);
  assert.ok(bar.indexOf('sb-days') < bar.indexOf('id="sb-detail"'), 'filtres au-dessus des résultats');
  assert.ok(!view({ block: 'b:gres' }).includes('is-cat'));
});

test('retour du 27/12 : page Bonus avec Retour du téléphone ; ouvrir un mois passé la referme', () => {
  G.setF({});
  assert.match(G.sum(DATA, 'fr'), /data-sb-back="1" data-nav-back="1"/);
  assert.match(read('public/js/main.js'), /if \(eventId\) \{ _eventsMonth = eventId; _eventsBonusOpen = false; \}/);
});
