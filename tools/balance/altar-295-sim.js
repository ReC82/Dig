#!/usr/bin/env node
/**
 * altar-295-sim.js — Autel du bois (#295) : prix réels par fabrication, dépense hebdomadaire selon l'usage, part d'un solde, débutant et joueur avancé.
 * Recettes lues dans les modules du jeu, aucune base réelle. Instantané.
 *   node tools/balance/altar-295-sim.js [--coins 35000000]
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-altar-295-${process.pid}.sqlite`;
const path = require('path'), fs = require('fs'), root = (...p) => path.join(__dirname, '..', '..', ...p);
const { DigAltar } = require(root('public', 'js', 'altar')), A = require(root('server', 'altars')), K = require(root('server', 'chestKeys')), S = require(root('server', 'sawmill'));
const i = process.argv.indexOf('--coins'), COINS = i < 0 ? 35_000_000 : Number(process.argv[i + 1]), x = A.DEFAULTS.autel_bois, MIN = 60_000, f = n => Math.round(n).toLocaleString('fr-FR');
const table = (h, r) => console.log(`\n| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n${r.map(l => `| ${l.join(' | ')} |`).join('\n')}`);
const plank = K.DEFAULTS.recipes.planche_bois.minutes, lots = [['1 planche', plank], ['5 planches', 5 * plank], ['Carriole', S.DEFAULTS.carts.carriole.minutes]];
const price = (min, mode) => DigAltar.quote(x, min * MIN, mode).price;
console.log('Prix au lancement du lot (le plus haut possible)');
table(['Fabrication', 'Durée', 'Moitié', 'Fin immédiate', 'Moitié puis fin'], lots.map(([n, m]) => [n, `${m} min`, f(price(m, 'half')), f(price(m, 'finish')), f(price(m, 'half') + price(m / 2, 'finish'))]));
const full = price(5 * plank, 'finish');
console.log(`\nDépense par semaine, lots de 5 planches finis aussitôt (solde de départ ${f(COINS)})`);
table(['Lots par semaine', 'Bois utilisé', 'Temps gagné', 'Pièces', 'Part du solde'], [1, 3, 7, 14, 28, 54].map(n => [n, n * 10, `${f(n * 5 * plank / 60)} h`, f(n * full), `${(100 * n * full / COINS).toFixed(1)} %`]));
console.log(`\nAvec ${f(COINS)} pièces : ${Math.floor((COINS - 1_000_000) / full)} lots finis après l'achat de l'autel. Un débutant à 5 000 pièces ne peut ni construire l'autel ni accélérer ; sa Scierie garde la même durée et le même coût.`);
for (const e of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + e, { force: true });
