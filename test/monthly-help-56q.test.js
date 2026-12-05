/**
 * #56 — décision du propriétaire du 05/12 (20:45) : le petit ? à côté de « Souvenirs du mois » explique
 * le fonctionnement réel des souvenirs : ×1/×2/×3 en inventaire, UN bonus par type (jamais par copie),
 * types de tous les mois cumulés, bonus jamais effacés à la fin d'un événement, échanges pas encore
 * ouverts. La ligne de plafond suit MicroBonus.SOUVENIR_CAPS : affichée tant qu'un plafond existe,
 * absente dès qu'il est levé (#81) — jamais un plafond présenté comme règle s'il n'existe plus.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LANGS = ['fr', 'en', 'nl', 'es', 'it'];

function load(lang, caps) {
  const store = new Map([['dig_lang', lang]]);
  if (lang === 'it') store.set('dig_lang_preview', '1');
  const ctx = {
    console, Intl, URLSearchParams, location: { search: '' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}) },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/escapeHtml.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  if (caps === 'real') vm.runInContext(`${read('public/js/microBonus.js')}\n;this.MicroBonus = MicroBonus;`, ctx);
  else if (caps !== undefined) ctx.MicroBonus = { SOUVENIR_CAPS: caps };
  vm.runInContext(`${read('public/js/help.js')}\n;this.DigHelp = DigHelp;`, ctx);
  ctx.I18n.init();
  return ctx;
}

test('aide « Souvenirs du mois » : ×1/×2/×3, un bonus par type, cumul entre mois, permanence — 5 langues', () => {
  const fr = load('fr');
  const short = fr.I18n.get('help.topics.monthly.short', 'fr');
  assert.match(short, /tu les gardes à vie/);
  assert.match(short, /ne disparaît pas à la fin de l'événement/);
  assert.match(short, /y compris ceux des mois passés/);
  assert.match(short, /×1, ×2, ×3…/);
  assert.match(short, /un double ne multiplie pas son bonus/);
  assert.match(fr.I18n.get('help.topics.monthly.more1', 'fr'), /trois exemplaires d'un même souvenir donnent le même bonus qu'un seul/);
  assert.match(fr.I18n.get('help.topics.monthly.more2', 'fr'), /condition indiquée sur leur fiche/);
  assert.match(fr.I18n.get('help.topics.monthly.more3', 'fr'), /pas encore ouverts/);
  for (const lang of LANGS) {
    const c = load(lang);
    for (const k of ['title', 'short', 'more1', 'more2', 'more3', 'cap_note']) {
      const v = c.I18n.get(`help.topics.monthly.${k}`, lang);
      assert.ok(typeof v === 'string' && v.length > 3, `${lang} ${k}`);
      if (lang !== 'fr') assert.notStrictEqual(v, fr.I18n.get(`help.topics.monthly.${k}`, 'fr'), `${lang} ${k} traduit`);
      if (k !== 'cap_note') assert.doesNotMatch(v, /0,02|0\.02|2 ?%|3 ?%/, `${lang} ${k} : aucun plafond chiffré en dur`);
    }
    assert.match(c.I18n.get('help.topics.monthly.short', lang), /×1, ×2, ×3…/);
    assert.deepStrictEqual([...c.I18n.get('help.topics.monthly.cap_note', lang).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort(), ['coins', 'dmg', 'save']);
  }
});

test('ligne de plafond : suit les plafonds réels du client, disparaît dès qu\'ils sont levés', () => {
  const real = load('fr', 'real');
  const caps = real.MicroBonus.SOUVENIR_CAPS;
  const note = real.DigHelp.capNote('monthly');
  if ([caps.damage, caps.coinsPct, caps.chargeSavePct].every(v => Number.isFinite(v) && v > 0)) {
    assert.match(note, /^Pour l'instant, le total de ces bonus est plafonné : \+[\d,]+ dégât par coup/);
    assert.ok(real.DigHelp.open && note.includes(`${caps.coinsPct} % de pièces`));
  } else assert.strictEqual(note, null);
  assert.strictEqual(real.DigHelp.capNote('weekly'), null);

  const fr = load('fr', { damage: 0.02, coinsPct: 2, chargeSavePct: 3 });
  assert.strictEqual(fr.DigHelp.capNote('monthly'), "Pour l'instant, le total de ces bonus est plafonné : +0,02 dégât par coup, +2 % de pièces et 3 % de charges économisées.");
  const en = load('en', { damage: 0.02, coinsPct: 2, chargeSavePct: 3 });
  assert.match(en.DigHelp.capNote('monthly'), /\+0\.02 damage per hit, \+2% coins and 3% charges saved/);
  for (const lifted of [{ damage: Infinity, coinsPct: Infinity, chargeSavePct: Infinity }, { damage: 0, coinsPct: 0, chargeSavePct: 0 }, {}, null]) {
    assert.strictEqual(load('fr', lifted).DigHelp.capNote('monthly'), null, JSON.stringify(lifted));
  }
  assert.strictEqual(load('fr').DigHelp.capNote('monthly'), null);   // MicroBonus absent
});

test('Collection : pas de liens d\'ancrage en tête, ? partagé à côté du titre « Souvenirs du mois » (#39)', () => {
  const main = read('public/js/main.js');
  assert.doesNotMatch(read('public/index.html'), /collection-guide/);
  assert.doesNotMatch(main, /collection-guide|cg-item/);
  assert.match(main, /DigHelp\.tipHtml\('monthly'\)/);
});
