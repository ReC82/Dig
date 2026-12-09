/**
 * Tests du ticket #112 — candidat S50 « L'Or des Premiers Nobel » (06/12/2026).
 *
 * Le propriétaire veut valider les textes et les 8 images AVANT toute publication. Le candidat est donc livré :
 *   - en pack hebdomadaire conforme au gabarit #48, mais dans `server/content/weekly-candidates/` (dossier JAMAIS
 *     lu par la publication automatique) : « Grottes et dés » reste la S50 publiée ;
 *   - en événement BROUILLON TEST sans testeur (`server/content/events/candidat-s50-nobel-2026.json`), objets
 *     désactivés : seule fonction, faire apparaître les 8 cibles dans l'atelier d'icônes (une image par clic de
 *     l'admin, chaîne #40/#65/#110 inchangée). Aucun drop, aucune visibilité joueur, planification impossible.
 * Base temporaire hors server/data/, transport d'images factice (aucun appel payant).
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-nobel112-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db      = require('../server/db');
const blocks  = require('../server/blockCatalog');
const coll    = require('../server/collectionCatalog');
const studio  = require('../server/iconStudio');
const ev      = require('../server/monthlyEvents');
const auto    = require('../server/weeklyCollectionsAuto');
const decisions = require('../server/collectionDecisions');

const CAND_DIR = path.join(ROOT, 'server/content/weekly-candidates');
const CAND_FILE = '2026-w50-or-premiers-nobel.json';
const PACK = JSON.parse(fs.readFileSync(path.join(CAND_DIR, CAND_FILE), 'utf8'));
const EV_FILE = path.join(ROOT, 'server/content/events/candidat-s50-nobel-2026.json');
const EV = JSON.parse(fs.readFileSync(EV_FILE, 'utf8'));
const LORE = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/event-lore/candidat_s50_nobel.json'), 'utf8'));
const GROTTES = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/weekly-collections/2026-w50-grottes-des.json'), 'utf8'));
const LANGS = ['fr', 'en', 'nl', 'es'];
const IDS = ['nobel_testament_alfred', 'nobel_plaque_rayons_x', 'nobel_fiole_osmose', 'nobel_ampoule_serum',
  'nobel_manuscrit_poete', 'nobel_insigne_croix_rouge', 'nobel_rameau_paix'];
const TROPHY = 'nobel_premiere_medaille';

const prompts = [];
studio.setFakeTransport({ image: async ({ prompt, target }) => { prompts.push({ prompt, target }); return { png: await studio.fakeIconPng(prompts.length * 37) }; } });

test.before(() => {
  db.initDb();
  blocks.init();
  coll.init();
  studio.init();
  ev.init();
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pack candidat : conforme au gabarit #48 et au barème S50 publié, sources NobelPrize.org, 10/12/1901 seul fait daté', () => {
  assert.strictEqual(PACK.week, '2026-W50');
  assert.strictEqual(PACK.status, 'candidate');
  assert.strictEqual(PACK.series.names.fr, "L'Or des Premiers Nobel");
  assert.deepStrictEqual(PACK.items.map(i => i.id), IDS, 'ordre lun → dim de la commande');
  assert.deepStrictEqual(auto.checkPack(PACK, { file: CAND_FILE, others: [], published: { series: [], items: [] }, draft: null }), []);
  // Même rareté que l'objet de « Grottes et dés » à la même place (barème S50 publié, aucune chance inventée)
  const byDay = Object.fromEntries(GROTTES.items.map(i => [i.refDate, i.rarity]));
  for (const i of PACK.items) assert.strictEqual(i.rarity, byDay[i.refDate], `${i.id} : rareté du ${i.refDate}`);
  for (const i of PACK.items) {
    assert.match(i.sourceUrl, /^https:\/\/www\.nobelprize\.org\//, `${i.id} : source NobelPrize.org`);
    for (const l of LANGS) assert.ok(i.names[l] && i.stories[l] && i.context[l], `${i.id} : textes ${l}`);
  }
  // Seul le 10 décembre est un fait de la semaine ; le testament (1895) mène explicitement aux prix de 1901
  for (const i of PACK.items.slice(1)) assert.match(i.context.fr, /^10 décembre 1901 : /, i.id);
  assert.match(PACK.items[0].context.fr, /10 décembre 1901/);
  assert.ok(!PACK.items.some(i => /économi/i.test(i.context.fr)), 'pas de prix d\'économie en 1901');
  // Deux co-lauréats de la paix, jamais présentés comme prix unique
  for (const id of ['nobel_insigne_croix_rouge', 'nobel_rameau_paix']) assert.match(PACK.items.find(i => i.id === id).context.fr, /moitié/);
  // Trophée : fiche à part, non minable, récompense #100 inchangée
  assert.strictEqual(PACK.trophy.id, TROPHY);
  assert.ok(!PACK.items.some(i => i.id === TROPHY), 'le trophée n\'est jamais une case à miner');
  assert.match(PACK.trophy.reward, /moteur #100 inchangé/);
});

test('la publication automatique #48 ignore le candidat : « Grottes et dés » reste la seule S50', () => {
  assert.notStrictEqual(path.resolve(decisions.CONTENT_DIR), path.resolve(CAND_DIR));
  const files = fs.readdirSync(decisions.CONTENT_DIR);
  assert.ok(!files.includes(CAND_FILE));
  assert.deepStrictEqual(files.filter(f => f.startsWith('2026-w50-')), ['2026-w50-grottes-des.json']);
  assert.ok(!fs.readdirSync(path.join(ROOT, 'server/content/seasons')).some(f => /nobel/i.test(f)), 'aucun thème de saison Nobel préparé');
});

test('événement candidat : brouillon TEST sans testeur, objets désactivés, aucun drop ni visibilité, planification refusée', () => {
  assert.strictEqual(EV.status, undefined);
  assert.strictEqual(EV.audience, 'test');
  assert.deepStrictEqual(EV.testers, []);
  const done = ev.importPrepared(path.dirname(EV_FILE));
  assert.ok(done.includes('candidat_s50_nobel'));
  assert.deepStrictEqual(ev.importPrepared(path.dirname(EV_FILE)), [], 'import unique');
  const e = ev.getEvent('candidat_s50_nobel', Date.parse('2026-12-10T12:00:00Z'));
  assert.strictEqual(e.status, 'draft');
  assert.deepStrictEqual(e.items.map(i => i.id), [...IDS, TROPHY], 'mêmes identifiants que le pack + trophée');
  assert.ok(e.items.every(i => i.enabled === false), 'aucun objet tirable');
  assert.strictEqual(new Set(e.items.map(i => i.brief)).size, 8, 'une consigne d\'image distincte par objet');
  assert.ok(e.items.every(i => i.refDate === '12-10'), 'fait central : 10/12');
  assert.ok(ev.readiness(e).blocking.some(b => /sans testeur/.test(b)));
  assert.throws(() => ev.scheduleEvent('candidat_s50_nobel', { confirmRates: true, confirmPublic: true, confirmElapsed: true, nowMs: Date.parse('2026-12-06T12:00:00Z') }));
  assert.strictEqual(ev.getEvent('candidat_s50_nobel').status, 'draft');
  assert.deepStrictEqual(ev.activeFor(1, Date.parse('2026-12-10T12:00:00Z')), []);
  const view = ev.publicView(null, Date.parse('2026-12-10T12:00:00Z'));
  assert.ok(!JSON.stringify(view).includes('candidat_s50_nobel'), 'rien côté joueur');
  // « Pourquoi cet objet ? » : sources relues, importées pour la recette admin
  assert.ok(ev.importLore(path.join(ROOT, 'server/content/event-lore')) >= 8);
  const lore = ev.getLore('candidat_s50_nobel');
  for (const id of [...IDS, TROPHY]) assert.strictEqual(lore[id].sourceUrl, LORE.items[id].sourceUrl, id);
});

test('atelier : 8 cibles, gabarit objet commun, aucune consigne en conflit ; une image par clic, rien sans action', async () => {
  const keys = studio.listTargets().map(t => t.key).filter(k => k.startsWith('event:candidat_s50_nobel/'));
  assert.deepStrictEqual(keys, [...IDS, TROPHY].map(id => `event:candidat_s50_nobel/${id}`));
  assert.strictEqual(prompts.length, 0, 'aucune image générée sans clic');
  const master = fs.readFileSync(path.join(ROOT, 'tools/icons/prompt-master.md'), 'utf8');
  const common = master.match(/<!-- PROMPT_OBJECT -->\n([\s\S]*?)\n<!-- \/PROMPT_OBJECT -->/)[1].split('{{SUBJECT}}')[1].slice(0, 60).trim();
  for (const k of keys) {
    const t = studio.getTarget(k);
    assert.ok(t.prompt.includes(common.replace(/\s{2,}/g, ' ').slice(0, 40)), `${k} : gabarit PROMPT_OBJECT commun`);
    assert.match(t.prompt, /^Object to depict: "/);
  }
  // Simulation des 8 clics avec le transport factice : aucune consigne refusée (sujet d'un autre objet)
  for (const k of keys) {
    studio.generate(k);
    const done = await studio.waitJob();
    assert.notStrictEqual(done.status, 'error', `${k} : ${JSON.stringify(done)}`);
  }
  assert.strictEqual(prompts.length, 8, 'exactement une image par clic');
  assert.deepStrictEqual(prompts.map(p => p.target), keys);
  assert.ok(prompts.every(p => !/medal/i.test(p.prompt) || p.target.endsWith(TROPHY)), 'la médaille n\'apparaît que dans le trophée');
});
