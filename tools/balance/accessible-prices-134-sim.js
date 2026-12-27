#!/usr/bin/env node
/**
 * accessible-prices-134-sim.js — étude « matériaux, runes et bombes accessibles » (#134, demandes du propriétaire du 26/12/2026).
 *
 * Lecture seule : copie la base donnée (déjà une COPIE, jamais la production) dans un dossier temporaire, charge le vrai
 * code serveur dessus (prix en vigueur, compatibilités, recettes), puis supprime cette copie. Rien n'est appliqué au jeu.
 * Aucun nom ni identifiant de joueur n'est lu.
 *
 * Revenus et blocs/heure : simulateur de saison #49/#129 (pioche à charges de production, tirage exact des blocs).
 * Bombes : politique de jeu OPTIMALE exacte (nature × PV tirés séparément) → gain maximal qu'un joueur peut en tirer.
 *
 * Usage : node tools/balance/accessible-prices-134-sim.js <copie.sqlite> [--runs 12]
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Barèmes proposés, en pièces : matériaux [achat, revente], rune (10 blocs), bombes. Aucun n'est appliqué. */
const PROPOSALS = {
  accessible: {
    label: 'A — accessible',
    materials: {
      terre_meuble: [200, 100], argile: [250, 125], pierre: [600, 300], gres: [750, 375], granite: [1200, 600], charbon: [1500, 750],
      obsidienne: [2000, 1000], minerai_fer: [2500, 1250], quartz: [3000, 1500], minerai_or: [7500, 3000], minerai_argent: [10000, 4000],
      minerai_platine: [15000, 6000], rubis: [25000, 10000], emeraude: [35000, 14000], saphir: [40000, 16000], amethyste: [50000, 20000],
      diamant: [60000, 24000], fer_meteorique: [75000, 30000], cristal_ancien: [100000, 40000],
    },
    runes: {
      terre_meuble: 45000, argile: 63000, pierre: 12000, gres: 18000, granite: 30000, charbon: 40000, obsidienne: 55000, minerai_fer: 70000,
      quartz: 90000, minerai_or: 250000, minerai_argent: 400000, minerai_platine: 600000, rubis: 1200000, emeraude: 1600000,
      saphir: 2000000, amethyste: 2500000, diamant: 3000000,
    },
    bombs: { petard_terre: 2500, bombe_roche: 12000, charge_minerai: 90000, charge_gemmes: 400000 },
  },
  prudent: {
    label: 'B — prudent',
    materials: {
      terre_meuble: [300, 120], argile: [400, 160], pierre: [800, 320], gres: [1000, 400], granite: [1700, 680], charbon: [2200, 880],
      obsidienne: [2400, 960], minerai_fer: [3500, 1400], quartz: [4200, 1680], minerai_or: [10000, 4000], minerai_argent: [13000, 5200],
      minerai_platine: [15000, 6000], rubis: [35000, 14000], emeraude: [45000, 18000], saphir: [50000, 20000], amethyste: [55000, 22000],
      diamant: [60000, 24000], fer_meteorique: [100000, 40000], cristal_ancien: [125000, 50000],
    },
    runes: {
      terre_meuble: 45000, argile: 63000, pierre: 20000, gres: 28000, granite: 50000, charbon: 65000, obsidienne: 90000, minerai_fer: 110000,
      quartz: 140000, minerai_or: 400000, minerai_argent: 650000, minerai_platine: 1000000, rubis: 2000000, emeraude: 2800000,
      saphir: 3300000, amethyste: 4000000, diamant: 5000000,
    },
    bombs: { petard_terre: 3500, bombe_roche: 18000, charge_minerai: 120000, charge_gemmes: 500000 },
  },
};
/** Ordre de progression (valeur du bloc) : prix de rune strictement croissants dans cet ordre. */
const ORDER = ['terre_meuble', 'argile', 'pierre', 'gres', 'granite', 'charbon', 'obsidienne', 'minerai_fer', 'quartz', 'minerai_or',
  'minerai_argent', 'minerai_platine', 'rubis', 'emeraude', 'saphir', 'amethyste', 'diamant', 'fer_meteorique', 'cristal_ancien'];
/**
 * Runes de terre et d'argile : prix INCHANGÉS dans les propositions. Une rune de terre rend tout bloc destructible au pétard
 * (la bombe regarde l'apparence du bloc, server/bombs.js) : la baisser ouvrirait un contournement des bombes chères.
 */
const FROZEN_RUNES = ['terre_meuble', 'argile'];
const BOMB_ORDER = ['petard_terre', 'bombe_roche', 'charge_minerai', 'charge_gemmes'];

/** Contrôles anti-boucle d'un barème ; `compat` : bombe → matériaux. Rend la liste des violations (vide = sûr). */
function guard({ materials, runes, bombs }, compat, capCoins = 50000) {
  const bad = [];
  const sell = id => materials[id]?.[1] ?? 0;
  for (const [id, [b, s]] of Object.entries(materials)) {
    if (!(b > s)) bad.push(`achat ≤ revente : ${id}`);
    if (s > capCoins) bad.push(`invendable (revente > plafond du jour) : ${id}`);
  }
  for (const [id, p] of Object.entries(runes)) if (!(p > 10 * sell(id))) bad.push(`rune ≤ revente des 10 blocs : ${id}`);
  for (const [id, p] of Object.entries(bombs)) for (const m of compat[id] ?? []) if (!(p > sell(m))) bad.push(`bombe ≤ revente : ${id}/${m}`);
  const mono = (ids, f, what) => { const v = ids.map(f).filter(x => x != null); for (let i = 1; i < v.length; i++) if (!(v[i] >= v[i - 1])) bad.push(`${what} non croissant : rang ${i}`); };
  mono(ORDER.filter(id => !FROZEN_RUNES.includes(id)), id => runes[id], 'rune'); mono(ORDER, id => materials[id]?.[0], 'achat'); mono(ORDER, id => materials[id]?.[1], 'revente');
  mono(BOMB_ORDER, id => bombs[id], 'bombe');
  return bad;
}

/** Meilleur revenu (pièces/s) possible avec des bombes : renouvellement, action optimale par bloc. */
function bestIncome(cells, offers) {
  const act = I => {
    let g = 0, used = 0, spent = 0;
    for (const c of cells) {
      const mine = c.v - I * c.t;
      let best = mine, price = 0;
      for (const o of offers) if (o.compat === '*' ? !c.chest : o.compat.has(c.id)) { const x = -o.price - (c.rune || 0) - I * o.t; if (x > best) { best = x; price = o.price; } }
      g += c.p * best; if (price) { used += c.p; spent += c.p * price; }
    }
    return { g, used, spent };
  };
  let lo = 0, hi = 1; while (act(hi).g > 0) hi *= 2;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (act(m).g > 0) lo = m; else hi = m; }
  return { income: lo, used: act(lo).used };
}

/**
 * Revenu optimal avec la rune `r` active en continu (prix `rp` pour 10 blocs) puis des bombes. `strict` = règle du 26/12 :
 * la bombe doit détruire l'apparence ET l'origine ; sinon ancienne règle (apparence seule). Un bloc déjà du matériau de la
 * rune n'en consomme pas. `sell` (facultatif) : revente du matériau obtenu, SANS plafond (majorant volontaire).
 */
function runeBombIncome(cells, r, rp, bombs, compat, { strict = true, sell = null } = {}) {
  const ids = Object.keys(bombs).filter(id => !r || compat[id].includes(r));
  const cs = cells.map(c => {
    if (c.chest) return c;
    const cost = r && c.id !== r ? rp / 10 : 0, mat = sell ? sell(r || c.id) : 0;
    return { ...c, v: c.v - cost + mat, rune: cost - mat };
  });
  return bestIncome(cs, ids.map(id => ({ price: bombs[id], t: 2.5, compat: r && !strict ? '*' : new Set(compat[id]) })));
}

module.exports = { runeBombIncome, PROPOSALS, ORDER, BOMB_ORDER, guard, bestIncome };

if (require.main === module) {
  const src = process.argv[2];
  if (!src || !fs.existsSync(src) || /server\/data\/dig\.sqlite$/.test(fs.realpathSync(src))) {
    console.error('Usage : node tools/balance/accessible-prices-134-sim.js <copie.sqlite> [--runs 12]  (jamais la base de production)');
    process.exit(1);
  }
  const ri = process.argv.indexOf('--runs');
  const RUNS = ri > 0 ? Number(process.argv[ri + 1]) : 12;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-prices-134-'));
  const tmp = path.join(dir, 'copy.sqlite');
  for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(src + ext)) fs.copyFileSync(src + ext, tmp + ext);
  process.env.DB_FILE = tmp;
  const S = f => require(path.join(__dirname, '..', '..', 'server', f));
  const say = console.log; console.log = () => {};
  const db = S('db'); db.initDb();
  const shop = S('materialShop'), sale = S('materialSale'), runesM = S('runes'), bombsM = S('bombs'), FR = S('forgeRecipes'), village = S('village');
  const smelt = S('smelting').DEFAULTS.recipes.lingot_fer, keys = S('chestKeys').DEFAULTS.recipes;
  const sim = require('./economy-sim'), reb = require('./rebalance-129-sim');
  console.log = say;
  const q = (sql, ...a) => db.getDb().prepare(sql).all(...a);
  const f = (n, d = 0) => (n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('fr-BE', { maximumFractionDigits: d }));
  const dur = m => (!Number.isFinite(m) ? '—' : m < 1 ? `${f(m * 60)} s` : m < 90 ? `${f(m)} min` : `${f(m / 60, 1)} h`);
  const table = (h, rows) => say([`| ${h.join(' | ')} |`, `|${h.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n') + '\n');

  // ── Barème en vigueur, lu dans le vrai code ─────────────────────────────────
  const st = sale.priceTable(), bt = shop.buyTable(), rt = runesM.priceTable(), bc = bombsM.catalog();
  const compat = Object.fromEntries(bc.map(b => [b.item, b.compat]));
  const FR_NAMES = { terre_meuble: 'terre meuble', gres: 'grès', minerai_fer: 'minerai de fer', minerai_or: 'minerai d\'or', minerai_argent: 'minerai d\'argent',
    minerai_platine: 'minerai de platine', emeraude: 'émeraude', amethyste: 'améthyste', fer_meteorique: 'fer météorique', cristal_ancien: 'cristal ancien' };
  const names = Object.fromEntries(ORDER.map(id => [id, FR_NAMES[id] ?? id]));
  const cur = { label: 'Actuel', materials: Object.fromEntries(ORDER.map(id => [id, [bt[id].buyCents / 100, st[id].unitCents / 100]])),
    runes: Object.fromEntries(ORDER.filter(id => rt[id].enabled).map(id => [id, rt[id].priceCents / 100])),
    bombs: Object.fromEntries(bc.map(b => [b.item, b.priceCents / 100])) };
  const ALL = { actuel: cur, ...PROPOSALS };
  const MIX = { ...PROPOSALS.accessible, label: 'Recommandé (A, bombes B)', bombs: PROPOSALS.prudent.bombs };
  const cap = sale.settings().dailyCapCents / 100;

  say(`# #134 — barèmes accessibles : simulation (${new Date().toISOString().slice(0, 10)}, ${RUNS} joueurs simulés par profil)\n`);
  say('## 1. Garde-fous anti-boucle\n');
  table(['Barème', 'Violations'], [...Object.values(ALL), MIX].map(p => [p.label, guard(p, compat, cap).join(' ; ') || 'aucune']));

  say('Prix des matériaux (achat / revente, pièces) :\n');
  table(['Matériau', ...Object.values(ALL).map(P => P.label)], ORDER.map(id => [names[id], ...Object.values(ALL).map(P => P.materials[id].map(x => f(x)).join(' / '))]));

  // ── Revenus par tranche de profondeur ───────────────────────────────────────
  const BANDS = [[1, 30], [30, 80], [80, 200], [200, 400], [400, 700], [700, 1200]];
  const inc = {};
  const mainSec = {};
  for (const [k, prof] of Object.entries(reb.PROFILES)) {
    const b = BANDS.map(() => ({ s: 0, c: 0, n: 0, item: {} })), firsts = [];
    let last = null, act = 0, marks = [];
    const onBlock = (type, depth, t, manual, s) => {
      if (last && s === last.s) {
        const dt = t - last.t, dc = s.stats.coinsEarned - last.c;
        if (manual && dt > 0 && dt < 900) {
          act += dt;
          const i = BANDS.findIndex(([a, z]) => last.depth >= a && last.depth < z);
          if (i >= 0) { b[i].s += dt; b[i].c += Math.max(0, dc); b[i].n++; }
          marks.push([s.stats.coinsEarned, act]);
        }
      } else { if (marks.length) firsts.push(marks); marks = []; act = 0; }
      if (manual) { const i = BANDS.findIndex(([a, z]) => depth >= a && depth < z); const id = sim.G.Blocks.idOf(type); if (i >= 0) b[i].item[id] = (b[i].item[id] || 0) + 1; }
      last = { s, t, c: s.stats.coinsEarned, depth };
    };
    reb.season({ ...prof, onBlock }, { runs: RUNS });
    firsts.push(marks); inc[k] = b; mainSec[k] = firsts;
  }
  const perMin = (k, i) => (inc[k][i].s > 600 ? inc[k][i].c / (inc[k][i].s / 60) : null);
  say('## 2. Revenus du minage à la main (pièces par minute de jeu actif), par profondeur\n');
  table(['Profil', ...BANDS.map(([a, z]) => `${a}–${z} m`)], Object.entries(reb.PROFILES).map(([k, p]) => [p.label, ...BANDS.map((_, i) => f(perMin(k, i)))]));
  const resale = (k, i, P) => { const x = inc[k][i]; let v = 0; for (const [id, n] of Object.entries(x.item)) v += n * (P.materials[id]?.[1] ?? 0); return x.s > 600 ? v / (x.s / 60) : null; };
  say(`Revente de tout ce qui est miné (pièces/min, avant plafond de ${f(cap)} par jour) — profil occasionnel puis régulier :\n`);
  table(['Barème', ...['occasionnel', 'regulier'].flatMap(k => BANDS.slice(0, 5).map(([a, z]) => `${k.slice(0, 4)}. ${a}–${z} m`))],
    Object.values(ALL).map(P => [P.label, ...['occasionnel', 'regulier'].flatMap(k => BANDS.slice(0, 5).map((_, i) => f(resale(k, i, P))))]));

  // ── Effort ──────────────────────────────────────────────────────────────────
  const STAGE = [['Débutant (30–80 m, occasionnel)', 'occasionnel', 1], ['Régulier (200–400 m, 1 h/j)', 'regulier', 3], ['Avancé (700–1 200 m, assidu)', 'assidu', 5]];
  const eff = (price) => STAGE.map(([, k, i]) => dur(price / perMin(k, i)));
  say('## 3. Effort : temps de minage pour UN achat (minage seul, sans revente ni autre dépense)\n');
  const H = ['Objet', 'Prix actuel', 'A', 'B', ...['actuel', 'A', 'B'].flatMap(x => STAGE.map(s => `${s[0].split(' ')[0]} (${x})`))];
  const row = (label, get) => { const v = Object.values(ALL).map(get); return [label, ...v.map(x => f(x)), ...v.flatMap(eff)]; };
  table(H, [...ORDER.filter(id => cur.runes[id]).map(id => row(`Rune ${names[id]}`, P => P.runes[id])), ...BOMB_ORDER.map(id => row(bc.find(b => b.item === id).names.fr, P => P.bombs[id]))]);
  say('Première partie de la saison : minutes de jeu actif avant que le TOTAL gagné (améliorations comprises) atteigne le prix (médiane).\n');
  const first = (k, price) => { const v = mainSec[k].map(m => m.find(x => x[0] >= price)?.[1] ?? Infinity).sort((a, b) => a - b); return dur(v[Math.floor(v.length / 2)] / 60); };
  table(['Premier achat', ...Object.values(ALL).flatMap(P => ['occasionnel', 'regulier'].map(k => `${P.label.split(' ')[0]} · ${k}`))],
    [['Rune Pierre', P => P.runes.pierre], ['Rune Grès', P => P.runes.gres], ['Rune Charbon', P => P.runes.charbon], ['Pétard', P => P.bombs.petard_terre], ['Bombe de roche', P => P.bombs.bombe_roche], ['Charge à minerai', P => P.bombs.charge_minerai]]
      .map(([l, g]) => [l, ...Object.values(ALL).flatMap(P => ['occasionnel', 'regulier'].map(k => first(k, g(P))))]));

  // ── Rune : bilan des dix blocs ──────────────────────────────────────────────
  say('## 4. Une rune : prix, revente des 10 matériaux, achat des 10 en boutique\n');
  table(['Rune', ...Object.values(ALL).flatMap(P => [`${P.label} : prix`, 'perte si revente', '× le prix boutique'])], ORDER.filter(id => cur.runes[id]).map(id => [names[id],
    ...Object.values(ALL).flatMap(P => [f(P.runes[id]), `${f((1 - 10 * P.materials[id][1] / P.runes[id]) * 100)} %`, f(P.runes[id] / 10 / P.materials[id][0], 1)])]));

  // ── Bombes : politique optimale ─────────────────────────────────────────────
  const EQ = [...sim.FIXED.slice(0, 3), { label: 'Confirmé — 500 m, pioche 15', depth: 500, pick: 15, luck: 10, bag: 12, auto: 6, relics: { eye_of_miner: 2, golden_heart: 2 }, cps: 5 }, sim.FIXED[3]];
  const cellsOf = (e, blunt) => {
    const relic = id => (e.relics?.[id] ? sim.G.Relics.DEFS.find(d => d.id === id).bonus.values[e.relics[id] - 1] : 0);
    const o = sim.oddsAt(e.depth, e.luck, relic('cracked_lens'));
    const dist = t => t.types.map((x, i) => [x, (t.cum[i] - (i ? t.cum[i - 1] : 0)) / t.cum[t.cum.length - 1]]);
    const out = [], dmg = (blunt ? 1 : e.pick + relic('eye_of_miner')) * e.cps + e.auto + relic('ancient_engine');
    for (const [ty, p] of dist(o.type)) for (const [h, ph] of dist(o.hp)) {
      const hp = Math.ceil(h.hpBase * (1 + (e.depth - 1) * 0.12) * (1 - Math.min(0.9, relic('obsidian_claw'))));
      out.push({ id: sim.G.Blocks.idOf(ty), chest: !!ty.isChest, p: p * ph, v: ty.isChest ? 0 : ty.reward * (1 + (e.depth - 1) * 0.05) * (1 + e.bag * 0.3) * (1 + relic('golden_heart')), t: Math.max(1, Math.ceil(hp / dmg * e.cps)) / e.cps + 0.35 });
    }
    return out;
  };
  say('## 5. Bombes : gain net MAXIMAL en pièces/min d\'un joueur qui choisit parfaitement (2,5 s par bombe) — et part des blocs bombardés\n');
  say('« Meilleure rune + bombe » : une rune active en continu (payée sur CHAQUE bloc ordinaire) change l\'apparence des blocs, donc la bombe qui suffit. Entre parenthèses : part des blocs bombardés, ou rune utilisée.\n');
  const pct = x => x <= -0.995 ? 'à perte' : `${x >= 0 ? '+' : '−'}${f(Math.abs(x) * 100)} %`;
  const rows5 = [];
  for (const e of EQ) for (const blunt of [false, true]) {
    const cells = cellsOf(e, blunt), base = bestIncome(cells, []).income;
    rows5.push([`${e.label.split(',')[0]}${blunt ? ' · pioche émoussée' : ''}`, f(base * 60), ...[...Object.values(ALL), MIX].flatMap(P => {
      const offers = BOMB_ORDER.map(id => ({ price: P.bombs[id], t: 2.5, compat: new Set(compat[id]) }));
      const x = bestIncome(cells, offers);
      let y = null;
      for (const [r, rp] of Object.entries(P.runes)) {   // rune active en continu : payée sur chaque bloc ordinaire, bombe la moins chère de CE matériau
        const price = Math.min(...BOMB_ORDER.filter(id => compat[id].includes(r)).map(id => P.bombs[id]));
        const z = bestIncome(cells.map(c => (c.chest ? c : { ...c, v: c.v - rp / 10, rune: rp / 10 })), [{ price, t: 2.5, compat: '*' }]);
        if (!y || z.income > y.income) y = { ...z, r };
      }
      return [`${pct((x.income / base - 1))} (${f(x.used * 100)} %)`, `${pct((y.income / base - 1))} (${names[y.r]})`];
    })]);
  }
  table(['Situation', 'Sans bombe', ...[...Object.values(ALL), MIX].flatMap(P => [P.label, 'meilleure rune + bombe'])], rows5);

  // ── Règle du 26/12 et runes d'entrée ────────────────────────────────────────
  const { TABLE } = S('accessiblePrices134');
  say('## 5 bis. Bombe liée au matériau d\'origine : TOUTES les runes × toutes les bombes (barème appliqué)\n');
  say('Écart de revenu maximal face aux bombes SEULES (négatif = la rune fait perdre des pièces). « Revente » : tout matériau obtenu revendu sans aucun plafond, majorant volontaire.\n');
  const cand = [[3000, 6000], [4000, 8000], [5000, 9000], [45000, 63000]];
  const rowsR = [], sellT = id => TABLE.materials[id]?.[1] ?? 0;
  let combos = 0, positive = 0;
  for (const e of EQ) for (const blunt of [false, true]) {
    const cells = cellsOf(e, blunt);
    const alone = runeBombIncome(cells, null, 0, TABLE.bombs, compat).income, aloneS = runeBombIncome(cells, null, 0, TABLE.bombs, compat, { sell: sellT }).income;
    const best = (prices, opt, ref) => Math.max(...Object.entries(prices).map(([r, rp]) => runeBombIncome(cells, r, rp, TABLE.bombs, compat, opt).income / ref - 1));
    for (const sell of [null, sellT]) for (const [r, rp] of Object.entries(TABLE.runes)) { combos++; if (runeBombIncome(cells, r, rp, TABLE.bombs, compat, { sell }).income > (sell ? aloneS : alone) * (1 + 1e-9)) positive++; }
    rowsR.push([`${e.label.split(',')[0]}${blunt ? ' · pioche émoussée' : ''}`, f(alone * 60), ...cand.flatMap(([t, a]) => {
      const p = { ...TABLE.runes, terre_meuble: t, argile: a };
      return [pct(best(p, { strict: false }, alone)), pct(best(p, {}, alone))];
    }), pct(best(TABLE.runes, { sell: sellT }, aloneS))]);
  }
  table(['Situation', 'Bombes seules (pièces/min)', ...cand.flatMap(([t, a]) => [`terre ${f(t)} / argile ${f(a)} : ancienne règle`, 'nouvelle règle']), `${f(TABLE.runes.terre_meuble)} / ${f(TABLE.runes.argile)} + revente sans plafond`], rowsR);
  say(`Combinaisons rune × situation testées : ${combos} ; rune rentable avec la nouvelle règle : ${positive}.\n`);
  table(['Rune', 'Prix', 'Revente des 10', 'Achat des 10 en boutique', ...STAGE.map(s => s[0])], ['terre_meuble', 'argile', 'pierre'].map(id => [names[id], f(TABLE.runes[id]), f(10 * TABLE.materials[id][1]), f(10 * TABLE.materials[id][0]), ...eff(TABLE.runes[id])]));
  const week = income => income * 3 * 3600 * 7;
  say('Saison (7 jours × 3 h, politique parfaite en continu), pièces : barème d\'avant, puis barème appliqué, puis avec la meilleure rune en plus.\n');
  table(['Situation', 'Sans bombe', 'Bombes, ancien barème', 'Ancien barème + meilleure rune (ancienne règle)', 'Bombes, barème appliqué', 'Barème appliqué + meilleure rune'], EQ.map(e => {
    const c = cellsOf(e, false), top = (P, strict) => Math.max(...Object.entries(P.runes).map(([r, rp]) => runeBombIncome(c, r, rp, P.bombs, compat, { strict }).income));
    return [e.label.split(',')[0], ...[bestIncome(c, []).income, runeBombIncome(c, null, 0, cur.bombs, compat).income, top(cur, false), runeBombIncome(c, null, 0, TABLE.bombs, compat).income, top(TABLE, true)].map(x => f(week(x)))];
  }));

  // ── Recettes ────────────────────────────────────────────────────────────────
  const add = (...rs) => { const o = {}; for (const r of rs) for (const [k, n] of Object.entries(r)) o[k] = (o[k] || 0) + n; return o; };
  const ing = (n, extra = {}) => add(Object.fromEntries(Object.entries(smelt.materials).map(([k, v]) => [k, v * n])), extra);
  const keyM = id => { const { lingot_fer: n = 0, ...r } = keys[id].materials; return ing(n, r); };
  const stone = (m, r, n) => Object.fromEntries(Object.entries(FR.v3Stone(m, r).materials).map(([k, v]) => [k, v * n]));
  const v3 = l => add(...FR.v3Table('pierre').slice(0, l).map((r, i) => add(stone('pierre', 'commun', i + 1), Object.fromEntries(Object.entries(r.recipe.materials).filter(([k]) => !k.startsWith('affinite_'))))));
  const cat = id => village.DEFAULT_CATALOG.find(c => c.id === id)?.recipe.materials;
  const monu = q('SELECT names, recipe FROM monuments WHERE status = ?', 'active').map(m => [`Monument « ${JSON.parse(m.names).fr} » (toute la communauté)`, Object.fromEntries(JSON.parse(m.recipe).map(x => [x.item, x.qty]))]);
  const REC = [['Forge Pierre +1, barème actif', FR.v1Table('pierre')[0].recipe.materials], ['Forge Pierre +1, v3 (pierre d\'affinité comprise)', v3(1)], ['Forge Pierre +1 à +5, v3', v3(5)],
    ['1 pierre d\'affinité Pierre', stone('pierre', 'commun', 1)], ['1 pierre d\'affinité Diamant', stone('diamant', 'legendaire', 1)], ['1 lingot de fer', ing(1)],
    ['Clé de vieille caisse', keyM('cle_commun')], ['Clé de coffre en bois', keyM('cle_rare')], ['Clé de coffre en fer', keyM('cle_epique')],
    ['Bâtiment Forge', cat('forge')], ['Terrain du village', village.DEFAULT_SETTINGS.landRecipe.materials], ...monu];
  const cost = (r, P, j = 0) => Object.entries(r).reduce((s, [k, n]) => s + n * P.materials[k][j], 0);
  say('## 6. Coût des recettes si TOUS les matériaux étaient achetés en boutique (pièces, hors pièces de la recette)\n');
  table(['Recette', 'Matériaux', ...Object.values(ALL).map(P => P.label), 'Écart A'], REC.filter(r => r[1]).map(([l, r]) => [l, Object.entries(r).map(([k, n]) => `${n} ${names[k]}`).join(' + '), ...Object.values(ALL).map(P => f(cost(r, P))), `${f((cost(r, PROPOSALS.accessible) / cost(r, cur) - 1) * 100)} %`]));

  // ── Offre ───────────────────────────────────────────────────────────────────
  say('## 7. Offre réelle : stock commun et production des 7 derniers jours (tous joueurs, anonyme)\n');
  const pool = Object.fromEntries(q("SELECT item, qty FROM material_pool WHERE scope = 'real'").map(r => [r.item, r.qty]));
  const led = q("SELECT item, kind, SUM(delta) d FROM inventory_ledger WHERE created_at >= datetime('now', '-7 days') GROUP BY 1, 2");
  const L = (id, ...k) => led.filter(r => r.item === id && k.includes(r.kind)).reduce((s, r) => s + r.d, 0);
  const held = Object.fromEntries(q('SELECT item, SUM(qty) q FROM inventory_stock GROUP BY 1').map(r => [r.item, r.q]));
  table(['Matériau', 'Stock commun', 'Miné à la main', 'Auto-Dig absent', 'Consommé (village, dons, incubateur)', 'Détenu par les joueurs'], ORDER.map(id => [names[id], f(pool[id] ?? 0), f(L(id, 'mined')), f(L(id, 'autodig_offline')), f(-L(id, 'village', 'contribute', 'incubator') || 0), f(held[id] ?? 0)]));
  say('Matériaux ramassés à la main par heure de jeu, profil régulier puis assidu, selon la profondeur :\n');
  const perH = (k, i, id) => (inc[k][i].s > 600 ? (inc[k][i].item[id] || 0) / (inc[k][i].s / 3600) : null);
  table(['Profil · profondeur', 'Blocs/h', ...['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or'].map(x => names[x])],
    ['regulier', 'assidu'].flatMap(k => BANDS.map(([a, z], i) => [`${k} · ${a}–${z} m`, f(inc[k][i].s > 600 ? inc[k][i].n / (inc[k][i].s / 3600) : null), ...['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or'].map(m => f(perH(k, i, m), 1))]).filter(r => r[1] !== '—')));

  // ── Ratio et plafond ────────────────────────────────────────────────────────
  say(`## 8. Report d'une saison à l'autre (acheter en fin de saison, revendre ensuite), plafond ${f(cap)} pièces/jour\n`);
  table(['Barème', 'Perte à l\'aller-retour (pierre)', 'Pièces à dépenser pour revendre 1 jour plein', 'Pierres nécessaires', 'Maximum revendu sur 7 jours'], Object.values(ALL).map(P => { const [b, s] = P.materials.pierre, u = Math.floor(cap / s); return [P.label, `${f((1 - s / b) * 100)} %`, f(u * b), f(u), f(u * s * 7)]; }));

  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
}
