#!/usr/bin/env node
/**
 * tools/balance/cart-281-sim.js — une récolte longue (#281) contre quatre récoltes ordinaires. Moteur réel (creatureExplore.trialTrip) sur une base temporaire, tirage
 * reproductible, moins d'une minute.   node tools/balance/cart-281-sim.js [tirages]
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-cart-281-'));
process.env.DB_FILE = path.join(dir, 'sim.sqlite'); process.env.NODE_ENV = 'test';
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const db = require('../../server/db'), previews = require('../../server/previews'), monuments = require('../../server/monuments'), village = require('../../server/village');
const leather = require('../../server/leather'), sawmill = require('../../server/sawmill'), creatures = require('../../server/creatures'), explore = require('../../server/creatureExplore'), forage = require('../../server/creatureForage'), Stats = require('../../server/diglingStats');
db.initDb(); require('../../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); leather.init(); sawmill.init(); creatures.init(); explore.init(); require('../../server/training').init();
creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
const c = db.getDb(), d = JSON.parse(c.prepare('SELECT data FROM creature_explore_settings').get().data);
Object.assign(d, { normal: { enabled: true, durationMinutes: 30, staminaCost: 10, staminaRegenPerHour: 20 }, harvest: { ...d.harvest, activeAt: '2026-12-27T00:00:00Z' } });
d.forage.public = { ...d.forage.public, enabled: true, openedAt: '2026-12-26T00:00:00Z', findsMin: 1, finds: 2, seedZones: { ...forage.SEED_ZONES }, seedGuarantee: 10 };
c.prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));

let seed = 281; const rand = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
const N = Number(process.argv[2]) || 250, r2 = x => Math.round(x * 100) / 100, L = sawmill.longOf('carriole'), n = explore.settings().normal;
const bagsOf = ids => ids.flatMap((id, i) => leather.sourceOf(id, i + 1));
const group = id => (forage.isSeed(id) ? 'graines' : forage.resource(id)?.rarity === 'rare' ? 'rares' : id === 'bois' ? 'bois' : explore.BUILD_ITEMS.has(id) ? 'construction' : 'nature');
const mean = (species, zone, bags, rounds, times) => { const s = {}; for (let i = 0; i < N * times; i++) for (const [k, q] of Object.entries(explore.trialTrip(species, bags, rand, zone, 0, rounds).loot)) s[group(k)] = (s[group(k)] ?? 0) + q / N; return s; };
console.log(`Récolte longue : ${L.durationMinutes} min, ⚡${L.staminaCost}, ${L.rounds} récoltes, XP ×${L.xpTimes} — quatre récoltes : ${4 * n.durationMinutes} min, ⚡${4 * n.staminaCost}`);
for (const [species, zone] of [['mousselin', 'lisiere'], ['mousselin', 'rives_lac'], ['sleeto', 'ravin_racines'], ['sleeto', 'foret_brumes']]) for (const ids of [[], ['grande_besace', 'grand_recolte']]) {
  const bags = bagsOf(ids), four = mean(species, zone, bags, 1, 4), one = mean(species, zone, bags, L.rounds, 1);
  console.log(`\n${species} · ${zone} · ${ids.join(' + ') || 'sans sacoche'}`);
  for (const g of ['bois', 'construction', 'nature', 'rares', 'graines']) if (four[g]) console.log(`  ${g.padEnd(13)} 4 × 30 min ${String(r2(four[g])).padStart(6)}   1 × longue ${String(r2(one[g] ?? 0)).padStart(6)}   (${Math.round((one[g] ?? 0) / four[g] * 100)} %)`);
}
console.log('\nRythme de fond, énergie comprise (+20/h, aucune pendant une sortie) : minutes par lot de quatre récoltes');
const cycle = (min, cost) => min + cost / n.staminaRegenPerHour * 60;
console.log(`  4 récoltes : ${4 * cycle(n.durationMinutes, n.staminaCost)} · longue : ${cycle(L.durationMinutes, L.staminaCost)} (${r2((4 * cycle(n.durationMinutes, n.staminaCost) / cycle(L.durationMinutes, L.staminaCost) - 1) * 100)} % de mieux)`);
console.log(`  réserve pleine (⚡100) : ${Math.floor(100 / n.staminaCost)} récoltes courtes, ou ${Math.floor(100 / L.staminaCost)} longues`);
console.log('\nDurée réelle selon vitesse / charge (min) :'); for (const v of [0, 5, 12, 20]) console.log(`  vitesse +${v} % : ${[0, 6, 12].map(l => `charge ${l} % = ${r2(Stats.tripMs(L.durationMinutes * 60_000, v, l) / 60_000)}`).join(' · ')}`);
const r = sawmill.recipeOf('carriole'), logs = r.materials.bois + r.materials.planche_bois * 2;
console.log(`\nCarriole : ${JSON.stringify(r.materials)} + ${r.coins} pièces, ${r.minutes} min → ${logs} bois en tout, soit environ ${Math.ceil(logs / 3)} récoltes ordinaires (3 bois en moyenne)`);
