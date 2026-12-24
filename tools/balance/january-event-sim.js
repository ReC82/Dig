#!/usr/bin/env node
/**
 * tools/balance/january-event-sim.js — simulation de l'événement préparé « Janvier, la mine remonte le temps » (#165).
 *
 * Drops : réutilise le simulateur de novembre (#86, vrai code du jeu via economy-sim : blocs, PV, pioche, Auto-Dig,
 * saisons hebdomadaires qui remettent la profondeur à 1) avec les 31 objets et le barème du fichier préparé (celui de
 * novembre, publié : commun 0,25 %, peu commun 0,15 %, rare 0,08 %, épique 0,05 % dès 10 m, légendaire 0,03 % dès 20 m).
 * Bonus : effets que le moteur #81 attribuerait réellement à ces 31 souvenirs (barème v1 + v2 figés par rareté, sync()
 * sur une base temporaire qui contient déjà novembre et Noël), et total pour une collection complète.
 *
 * Lancer : node tools/balance/january-event-sim.js [--runs 2000] [--scale 1]   |   --bonus (effets seulement)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

if (!process.env.DB_FILE) process.env.DB_FILE = path.join(os.tmpdir(), `dig-jan165-sim-${process.pid}.sqlite`);
const nov = require('./november-event-sim');
const EVENT = require(path.join(__dirname, '..', '..', 'server', 'content', 'events', 'janvier-histoire-2027.json'));

const DAYS = 31;
const CHECK_DAYS = [1, 5, 15, 22, 31];
const PROFILES = {
  debutant: { ...nov.PROFILES.debutant },
  entrant:  { ...nov.PROFILES.entrant, label: 'Nouveau joueur du 15/01 (1 h/j, 17 jours)', startDay: 14 },
  regulier: { ...nov.PROFILES.regulier },
  assidu:   { ...nov.PROFILES.assidu },
  auto:     { ...nov.PROFILES.auto },
};
const pct = x => (x >= 0.995 && x < 1 ? '> 99 %' : x > 0 && x < 0.005 ? '< 1 %' : `${Math.round(x * 100)} %`);

function drops({ runs = 2000, scale = 1 } = {}) {
  const rar = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
  const out = [`### Drops — ${runs} parcours de janvier par profil (barème du fichier préparé${scale !== 1 ? ` × ${scale}` : ''})\n`,
    `| Profil | Blocs validés en janvier (médiane) | ${CHECK_DAYS.map(d => `Jour ${d}`).join(' | ')} | Collection complète | ${rar.join(' | ')} |`,
    `|---|---|${CHECK_DAYS.map(() => '---').join('|')}|---|${rar.map(() => '---').join('|')}|`];
  const results = {};
  for (const [pid, p] of Object.entries(PROFILES)) {
    const r = nov.run(p, { runs, scale, seed: 165, items: EVENT.items, totalDays: DAYS, checkDays: CHECK_DAYS });
    results[pid] = r;
    const cells = CHECK_DAYS.map(d => { const x = r.byDay.find(b => b.day === d); return x ? `${x.mean.toFixed(1)} obj. (${x.hours} h)` : '—'; });
    out.push(`| ${p.label} | ${r.blocks.p50} | ${cells.join(' | ')} | **${pct(r.all)}** | ${rar.map(k => pct(r.byRarity[k] ?? 0)).join(' | ')} |`);
  }
  out.push('\nCellule « Jour N » : nombre moyen de souvenirs (sur 31) à la fin du N-ième jour de jeu, et heures de jeu actif correspondantes. Colonnes de rareté : part moyenne des joueurs qui ont un objet de cette rareté fin janvier.');
  return { text: out.join('\n'), results };
}

/** Effets #81 que recevraient les 31 souvenirs (figés à la première attribution, par rang dans la rareté). */
function bonuses() {
  const db = require('../../server/db');
  db.initDb();
  const ev = require('../../server/monthlyEvents');
  ev.init();
  const se = require('../../server/souvenirEffects');
  se.init();
  const MicroBonus = require('../../public/js/microBonus');
  const dir = path.join(__dirname, '..', '..', 'server', 'content', 'events');
  ev.importPrepared(dir);   // novembre, Noël, candidat Nobel, janvier : rangs identiques à la production (même ordre d'objets)
  se.sync();
  const rows = db.getDb().prepare("SELECT item_id, rarity, effect FROM souvenir_effects WHERE event_id = 'janvier_histoire_2027'").all();
  const extras = new Map(db.getDb().prepare("SELECT item_id, effect FROM souvenir_effect_extras WHERE event_id = 'janvier_histoire_2027'").all().map(r => [r.item_id, JSON.parse(r.effect)]));
  const order = new Map(EVENT.items.map((it, k) => [it.id, k]));
  rows.sort((a, b) => order.get(a.item_id) - order.get(b.item_id));
  const out = ['### Bonus #81 attribués par le moteur (un par TYPE possédé, doubles sans bonus supplémentaire)\n',
    '| Date | Souvenir | Rareté | Effet v1 | Effet v2 |', '|---|---|---|---|---|'];
  const sum = { damage_all: 0, damage_targeted: 0, coins_all: 0, coins_targeted: 0, save: 0 };
  for (const r of rows) {
    const it = EVENT.items[order.get(r.item_id)];
    const e = JSON.parse(r.effect), x = extras.get(r.item_id);
    const always = !e.schedule || !Object.keys(e.schedule).length;
    if (e.kind === 'damage_flat') sum[e.target?.type === 'all' && always ? 'damage_all' : 'damage_targeted'] += e.value;
    if (e.kind === 'coins_pct') sum[e.target?.type === 'all' && always ? 'coins_all' : 'coins_targeted'] += e.value;
    if (x) sum.save += x.value;
    out.push(`| ${it.refDate.slice(3)}/01 | ${it.names.fr} | ${r.rarity} | ${MicroBonus.describe(e, 'fr')} | ${x ? MicroBonus.describe(x, 'fr') : '—'} |`);
  }
  const f = n => String(Math.round(n * 1000) / 1000).replace('.', ',');
  out.push(`\nCollection complète (31/31) : +${f(sum.damage_all)} dégât permanent sur tous les blocs, +${f(sum.damage_targeted)} dégât ciblé ou calendaire (cumul brut), +${f(sum.coins_all)} % de pièces permanent, +${f(sum.coins_targeted)} % de pièces ciblé ou calendaire (cumul brut), +${f(sum.save)} % de coups sans charge (pioche économe).`);
  try {
    db.getDb().close();
    if (process.env.DB_FILE.includes('dig-jan165-sim-')) for (const s of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + s, { force: true });
  } catch (_) { /* base temporaire */ }
  return { text: out.join('\n'), rows: rows.length, sum };
}

module.exports = { PROFILES, drops, bonuses, DAYS };

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  if (!process.argv.includes('--bonus')) console.log(drops({ runs: arg('--runs', 2000), scale: arg('--scale', 1) }).text);
  console.log('\n' + bonuses().text);
}
