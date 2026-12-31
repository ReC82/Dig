'use strict';
/**
 * #277 — « Récolte » et « Découverte » remplacent « Expédition » et « Aventure » pour le joueur, dans toutes les langues : aucun ancien mot dans les écrans,
 * notifications et refus ; mots des deux activités distincts ; textes déjà enregistrés (fiche de Niviko, missions publiées) mis à jour sans toucher au reste.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-names-277-'), 'unit.sqlite');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const OLD = /exp[ée]dition|expedi[ct]i|expeditie|spedizion|\baventur|avventur|avontu|\badventur/i, LANGS = ['fr', 'en', 'nl', 'es', 'it'];
const strings = src => [...src.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)].map(m => m[0].slice(1, -1).replace(/\$\{[^`]*\}/g, ''));   // code des gabarits retiré
/** Identifiants techniques (inchangés) : un seul mot, un chemin ou une clé. */
const technical = s => /^[\w:/.${}()\-]*$/.test(s) && !/^[A-ZÉ]/.test(s);

test('écrans du joueur : aucun ancien nom, dans aucune langue', () => {
  const dir = path.join(ROOT, 'public/js'), left = [];
  for (const f of [...fs.readdirSync(dir).filter(x => x.endsWith('.js')), 'locales/it.js']) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    for (const s of strings(src)) if (OLD.test(s) && !technical(s)) left.push(`${f} : ${s.slice(0, 90)}`);
  }
  assert.deepStrictEqual(left.filter(s => !/^splash\.js : .*(rêve d|dreaming of|droomt een|sueña con)/.test(s)), [], 'seule la phrase d\'ambiance « rêve d\'aventure » reste');
});

test('les deux activités ont des mots distincts, les mêmes d\'un écran à l\'autre', () => {
  const X = require('../public/js/adventures')._txt, T = require('../public/js/trips')._txt;
  assert.deepStrictEqual([X.fr.tab_exp, X.fr.tab_adv, X.fr.s_exp, X.fr.s_adv, X.fr.adv, X.fr.s_loot, X.fr.s_found, X.fr.title], ['Récolte', 'Découverte', 'En récolte', 'En découverte', 'Découvrir un lieu', 'Butin prêt', 'Découverte prête', 'Exploration']);
  const cards = read('public/js/diglingCards.js');
  for (const l of LANGS) {
    const t = X[l]; for (const [a, b] of [['tab_exp', 'tab_adv'], ['k_exp', 'k_adv'], ['s_exp', 's_adv'], ['who_exp', 'who_adv'], ['s_loot', 's_found'], ['tab_exp', 'g_plant']]) assert.notStrictEqual(t[a], t[b], `${l} ${a}`);
    assert.strictEqual(T[l].k_adventure, t.k_adv, l); assert.notStrictEqual(T[l].back_1, T[l].back_adv, l);
    assert.ok(cards.includes(`exp: '${t.s_exp}', adv: '${t.s_adv}', loot: '${t.s_loot}', found: '${t.s_found}'`), `${l} : mêmes états dans la galerie`);
    assert.ok(Math.max(...[t.tab_exp, t.tab_adv].map(s => s.length)) <= 10, `${l} : onglets courts, sans débordement à 320 px`);
  }
});

test('notifications : récolte et découverte, dans la langue du joueur', () => {
  const { TXT, render } = require('../server/pushText');
  for (const l of LANGS) for (const s of [TXT[l].expedition(1), TXT[l].expedition(3), TXT[l].advTitle]) assert.doesNotMatch(s, OLD, l);
  assert.match(render({ id: 1, kind: 'activity' }, [{ kind: 'expedition' }], 'fr').t, /rentré de récolte/); assert.match(render({ id: 1, kind: 'activity' }, [{ kind: 'adventure' }], 'fr').t, /rentré de découverte/);
});

test('refus du serveur lus par le joueur : aucun ancien nom', () => {
  for (const f of ['adventures', 'leather', 'seals', 'survival', 'wildCave', 'training']) for (const m of read(`server/${f}.js`).matchAll(/Error\(4\d\d, (?:[^'\n]*\? )?'((?:[^'\\]|\\.)*)'/g)) assert.doesNotMatch(m[1], OLD, f);
});

test('mission de la semaine : version publiée figée, affichée avec le nouveau nom ; texte réécrit gardé', () => {
  const wc = require('../server/weeklyCatalog'), now = wc.PROPOSAL.missions.find(m => m.id === 'expeditions').descs;
  const old = { fr: 'Terminer {t} expédition{s}', en: 'Complete {t} expedition{s}', nl: '{t} expedities voltooien', es: 'Completar {t} expediciones' };
  assert.deepStrictEqual(wc.currentDescs(old), now); assert.deepStrictEqual(wc.currentDescs(now), now); assert.deepStrictEqual(wc.currentDescs({ fr: 'Mon texte' }), { fr: 'Mon texte' }); assert.deepStrictEqual(wc.currentDescs(undefined), {});
  for (const m of wc.PROPOSAL.missions) for (const s of [...Object.values(m.names), ...Object.values(m.descs)]) assert.doesNotMatch(s, OLD, m.id);
});

test('fiche de Niviko : anciens textes remplacés une seule fois, tout le reste identique', () => {
  const db = require('../server/db'), c = () => db.getDb(); db.initDb();
  for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'village', 'gemLedger', 'iconStudio', 'creatures']) require(`../server/${m}`).init();
  const creatures = require('../server/creatures'), D = creatures.OWNER_DECISIONS.filter(d => d.kind === 'gatheringText277'); assert.strictEqual(D.length, 1);
  const row = () => c().prepare("SELECT def, published FROM creature_species WHERE id = 'givrelutin'").get(), forget = () => c().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(D[0].id);
  const fresh = row(); assert.doesNotMatch(fresh.def, /Expédition|expédition, 2 fois/);
  const talent = { id: 'expedition_hivernale', names: { fr: 'Expédition hivernale', en: 'Winter expedition', nl: 'Winterexpeditie', es: 'Expedición invernal' },
    descriptions: { fr: 'envoie-le en courte expédition, 2 fois par jour.', en: 'send it on a short expedition, twice a day.', nl: 'stuur hem op een korte expeditie, 2 keer per dag.', es: 'envíalo de expedición corta, 2 veces al día.' } };
  const def = { ...JSON.parse(fresh.def), talents: { exploration: talent } }, pub = { names: { fr: 'Niviko' }, talents: { exploration: talent } };
  c().prepare("UPDATE creature_species SET def = ?, published = ? WHERE id = 'givrelutin'").run(JSON.stringify(def), JSON.stringify(pub)); forget();
  assert.deepStrictEqual(creatures.applyOwnerDecisions(D)[0].done, { fiche: 'renommée', publiee: 'renommée' });
  const a = JSON.parse(row().def), t = a.talents.exploration; assert.strictEqual(t.id, 'expedition_hivernale'); assert.strictEqual(t.names.fr, 'Récolte hivernale');
  for (const s of [...Object.values(t.names), ...Object.values(t.descriptions)]) assert.doesNotMatch(s, OLD); assert.deepStrictEqual({ ...a, talents: 0 }, { ...def, talents: 0 }); assert.deepStrictEqual(JSON.parse(row().published).talents.exploration, t);
  assert.deepStrictEqual(creatures.applyOwnerDecisions(D), [], 'jamais rejouée');
  const mine = JSON.stringify({ ...def, talents: { exploration: { ...talent, names: { fr: 'Balade en expédition' }, descriptions: {} } } }); c().prepare("UPDATE creature_species SET def = ?, published = NULL WHERE id = 'givrelutin'").run(mine); forget();
  assert.deepStrictEqual(creatures.applyOwnerDecisions(D)[0].done, { fiche: 'inchangée', publiee: 'inchangée' }); assert.strictEqual(row().def, mine, 'texte du panel gardé');
});
