/**
 * Inviter depuis l'Aperçu du Profil (#294) : même lien et même message que la carte de Compte (#278), partage natif sinon
 * WhatsApp / copie, rien pour un invité, un compte non éligible (#270) ou la fiche publique d'un joueur.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const main = read('public/js/main.js');
const fn = name => {
  const s = main.search(new RegExp(`\\n(async )?function ${name}\\(`)) + 1;
  assert.ok(s > 0, name);
  return main.slice(s, main.indexOf('\n}\n', s) + 2);
};
const LINK = 'https://dig.example.test/?ref=abcdefghjk';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function setup({ view, error, native = true, uid = 7, shareError = null, copyOk = true } = {}) {
  const log = [];
  const navigator = { clipboard: { writeText: async v => { if (!copyOk) throw new Error('x'); log.push(['copy', v]); } } };
  if (native) navigator.share = async d => { log.push(['share', d.text]); if (shareError) throw Object.assign(new Error(shareError), { name: shareError }); };
  const ctx = {
    navigator, URLSearchParams, location: { search: '', pathname: '/', hash: '' }, history: { replaceState() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, escapeHtml: esc,
    t: (k, p) => (k === 'referral.message' ? `Salut !\n👉 ${p.link}\n(bêta)` : k),
    document: { activeElement: null, execCommand: () => false, body: { appendChild() {} }, createElement: () => ({ style: {}, focus() {}, select() {}, setSelectionRange() {}, remove() {} }) },
    getSelection: () => ({ selectAllChildren: el => log.push(['select', el.id]) }),
    _account: { id: 7 }, _referralData: view || error ? { uid, at: 0, view, error } : null,
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/referral.js')}\n${fn('_inviteCardHtml')}\n${fn('_bindReferralCard')}\nthis.html = _inviteCardHtml; this.bind = _bindReferralCard; this.R = DigReferral;`, ctx);
  const html = ctx.html();
  const els = {};
  for (const m of html.matchAll(/<(\w+)([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    els[`#${m[3]}`] = { id: m[3], hidden: /\shidden\b/.test(m[2]), textContent: '', attrs: {}, on: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, f) { this.on[k] = f; } };
  }
  if (els['#referral-link']) els['#referral-link'].textContent = html.match(/id="referral-link"[^>]*>([^<]*)</)[1];
  ctx.bind({ querySelector: s => els[s] || null });
  const click = id => els[id].on.click({ currentTarget: els[id] });
  return { html, els, click, log, message: ctx.R.message(LINK) };
}
const OK = { enabled: true, link: LINK };

test('Aperçu : lien du serveur tel quel, carte juste sous l’identité et avant Paramètres, comptes connectés seulement', () => {
  const { html, message } = setup({ view: OK });
  assert.ok(html.includes(`>${LINK}</span>`));
  const wa = new URL(html.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&'));
  assert.strictEqual(wa.origin + wa.pathname, 'https://wa.me/');
  assert.strictEqual(wa.searchParams.get('text'), message);
  const ov = fn('_profileOverviewHtml');
  assert.match(ov, /\$\{acc \? `<div id="prof-invite">\$\{_inviteCardHtml\(\)\}<\/div>` : ''\}/);
  const at = k => ov.indexOf(k);
  assert.ok(at('profile-card') < at('prof-invite') && at('prof-invite') < at('prof-row-settings') && at('prof-row-settings') < at('prof-friends'));
});

test('non éligible, en pause, autre compte : aucun lien ; chargement et erreur annoncés sans bouton', () => {
  for (const v of [{ enabled: false, link: null, ineligible: true }, { enabled: false, link: LINK }, { enabled: true, link: null }]) assert.strictEqual(setup({ view: v }).html, '');
  for (const [o, k] of [[{}, 'badges.loading'], [{ error: true }, 'referral.error'], [{ view: OK, uid: 8 }, 'badges.loading']]) {
    const { html } = setup(o);
    assert.ok(html.includes(k) && !html.includes('ref=') && !html.includes('btn-referral'), k);
  }
});

test('partage natif : message complet, annulation sans effet, refus → message copié et choix affichés', async () => {
  const a = setup({ view: OK });
  await a.click('#btn-referral-share');
  assert.deepStrictEqual(a.log, [['share', a.message]]);
  assert.ok(a.els['#referral-choices'].hidden);
  const b = setup({ view: OK, shareError: 'AbortError' });
  await b.click('#btn-referral-share');
  assert.strictEqual(b.log.length, 1); assert.ok(b.els['#referral-choices'].hidden); assert.strictEqual(b.els['#referral-msg'].textContent, '');
  const c = setup({ view: OK, shareError: 'NotAllowedError' });
  await c.click('#btn-referral-share');
  assert.deepStrictEqual(c.log[1], ['copy', c.message]);
  assert.ok(!c.els['#referral-choices'].hidden); assert.strictEqual(c.els['#referral-msg'].textContent, 'referral.message_copied');
});

test('sans partage natif : le bouton ouvre et referme WhatsApp / copie ; copie du lien seul ; copie impossible → texte sélectionné', async () => {
  const a = setup({ view: OK, native: false });
  const share = a.els['#btn-referral-share'];
  await a.click('#btn-referral-share');
  assert.ok(!a.els['#referral-choices'].hidden); assert.strictEqual(share.attrs['aria-expanded'], 'true');
  await a.click('#btn-referral-share');
  assert.ok(a.els['#referral-choices'].hidden); assert.strictEqual(share.attrs['aria-expanded'], 'false');
  await a.click('#btn-referral-copy'); await a.click('#btn-referral-copy-message');
  assert.deepStrictEqual(a.log, [['copy', LINK], ['copy', a.message]]);
  const b = setup({ view: OK, native: false, copyOk: false });
  await b.click('#btn-referral-copy-message');
  assert.deepStrictEqual(b.log, [['select', 'referral-message']]);
  assert.ok(!b.els['#referral-message'].hidden); assert.strictEqual(b.els['#referral-msg'].textContent, 'referral.copy_failed');
});

test('fiche publique : ni lien ni code de parrainage', () => {
  assert.doesNotMatch(fn('_playerCardHtml'), /referral|invite/i);
  assert.match(fn('_profileAccountHtml'), /data-prof-sub="referral"/, 'accès historique conservé');
});
