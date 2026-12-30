/**
 * Partager une invitation (#278) : message localisé avec le vrai lien, WhatsApp, partage natif, copie et replis,
 * aperçu social sans code personnel, compte de recette (#270) sans lien. L'attribution reste couverte par referral-99.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LINK = 'https://dig.example.test/?ref=abcdefghjk';
const { builtinDictionaries, flatten } = require('../tools/i18n/lib');
const it = JSON.parse(read('i18n/it.json')).entries;
const MESSAGES = { ...Object.fromEntries(Object.entries(builtinDictionaries()).map(([l, d]) => [l, flatten(d)['referral.message']])), it: it['referral.message'].text };

function client({ navigator = {}, lang = 'fr', exec = () => true } = {}) {
  const areas = [];
  const ctx = {
    navigator, URLSearchParams, Date, JSON, encodeURIComponent, location: { search: '', pathname: '/', hash: '' }, history: { replaceState() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    t: (k, p) => MESSAGES[lang].replace('{link}', p.link).replace('{DIGLINGS}', 'Diglings'),
    document: { activeElement: null, execCommand: exec, body: { appendChild: e => areas.push(e) },
      createElement: () => ({ style: {}, focus() {}, select() {}, setSelectionRange() {}, remove() { this.removed = true; } }) },
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/referral.js')}\nthis.R = DigReferral;`, ctx);
  return { R: ctx.R, areas };
}

test('message : 5 langues, lien exact une seule fois, bêta dite, aucune promesse de gain', () => {
  assert.deepStrictEqual(Object.keys(MESSAGES).sort(), ['en', 'es', 'fr', 'it', 'nl']);
  for (const lang of Object.keys(MESSAGES)) {
    const m = client({ lang }).R.message(LINK);
    assert.strictEqual(m.split(LINK).length, 2, lang);
    assert.match(m, new RegExp(`👉 ${LINK.replace(/[?.]/g, '\\$&')}\\n`), `${lang} : lien seul sur sa ligne`);
    assert.match(m, /DIG!/); assert.match(m, /b[eêèé]ta/i);
    assert.doesNotMatch(m, /[{}]|fragment|frammento|€|argent|money|geld|dinero|vite|hurry/i, lang);
    assert.ok(m.length < 320, `${lang} : ${m.length} caractères`);
  }
});

test('WhatsApp : lien officiel sans destinataire, texte retrouvé à l’identique après décodage', () => {
  for (const lang of Object.keys(MESSAGES)) {
    const { R } = client({ lang });
    const u = new URL(R.whatsappUrl(R.message(LINK)));
    assert.strictEqual(u.origin + u.pathname, 'https://wa.me/');
    assert.deepStrictEqual([...u.searchParams.keys()], ['text']);
    assert.strictEqual(u.searchParams.get('text'), R.message(LINK));
  }
});

test('partage natif : texte complet, annulation sans effet, refus signalé pour passer à la copie', async () => {
  let got;
  const ok = client({ navigator: { share: async d => { got = d; } } });
  assert.strictEqual(ok.R.canShare(), true);
  assert.strictEqual(await ok.R.share('abc'), 'shared');
  assert.strictEqual(JSON.stringify(got), JSON.stringify({ title: 'DIG!', text: 'abc' }));
  const fail = name => client({ navigator: { share: async () => { throw Object.assign(new Error(name), { name }); } } }).R.share('abc');
  assert.strictEqual(await fail('AbortError'), 'cancelled');
  assert.strictEqual(await fail('NotAllowedError'), 'failed');
  assert.strictEqual(client().R.canShare(), false);
});

test('copie : presse-papiers, repli si refusé ou absent, échec annoncé', async () => {
  let got;
  assert.strictEqual(await client({ navigator: { clipboard: { writeText: async v => { got = v; } } } }).R.copy('a\nb'), true);
  assert.strictEqual(got, 'a\nb');
  const refused = client({ navigator: { clipboard: { writeText: async () => { throw new Error('NotAllowedError'); } } } });
  assert.strictEqual(await refused.R.copy('a\nb'), true);
  assert.strictEqual(refused.areas[0].value, 'a\nb');
  assert.ok(refused.areas[0].removed);
  assert.strictEqual(await client({ exec: () => false }).R.copy('x'), false);
  assert.strictEqual(await client({ exec: () => { throw new Error('x'); } }).R.copy('x'), false);
});

test('aperçu social : adresses fixes sans code, image JPEG 1200×630 légère', () => {
  const html = read('public/index.html');
  const og = Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)">/g)].map(m => [m[1], m[2]]));
  for (const k of ['og:title', 'og:description', 'og:type', 'og:image:alt', 'twitter:card']) assert.ok(og[k], k);
  assert.strictEqual(og['og:url'], html.match(/rel="canonical" href="([^"]+)"/)[1]);
  assert.doesNotMatch(JSON.stringify(og), /ref=/);
  const img = new URL(og['og:image']);
  assert.strictEqual(img.origin, 'https://dig.lodygames.com');
  const b = fs.readFileSync(path.join(ROOT, 'public', img.pathname));
  assert.ok(b.length < 300_000, `${b.length} octets`);
  let i = 2;                                                    // segments JPEG jusqu'à SOF0–SOF2
  while (b[i] === 0xff && !(b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2)) i += 2 + b.readUInt16BE(i + 2);
  assert.deepStrictEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630]);
  assert.deepStrictEqual([og['og:image:width'], og['og:image:height']], ['1200', '630']);
});

test('compte de recette : aucun lien proposé ; joueur normal : même code à chaque lecture', () => {
  process.env.DB_FILE = path.join(makeTmpDir('dig-invite-278-'), 'invite.sqlite');
  const db = require('../server/db');
  const referral = require('../server/referral');
  const qa = require('../server/qaAccount');
  db.initDb?.();
  const c = db.getDb();
  referral.init();
  const user = n => c.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)').run(n, `${n}@example.invalid`, 'x').lastInsertRowid;
  const a = Number(user('inv278a')), q = Number(user('inv278q'));
  const v = referral.playerView(a, 'https://dig.example.test');
  assert.match(v.link, /^https:\/\/dig\.example\.test\/\?ref=[a-z2-9]{10}$/);
  assert.strictEqual(referral.playerView(a, 'https://dig.example.test').link, v.link);
  assert.ok(!('ineligible' in v));
  c.prepare('INSERT INTO qa_accounts (user_id, identity) VALUES (?, ?)').run(q, qa.identityOf(c.prepare('SELECT * FROM users WHERE id = ?').get(q)));
  const w = referral.playerView(q, 'https://dig.example.test');
  assert.deepStrictEqual([w.enabled, w.link, w.ineligible], [false, null, true]);
  assert.strictEqual(c.prepare('SELECT COUNT(*) n FROM referral_codes WHERE user_id = ?').get(q).n, 0);
});
