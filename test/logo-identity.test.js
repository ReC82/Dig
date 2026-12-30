'use strict';
/**
 * #41/#264 — Identité DIG! : logo B « Digling de feu » par défaut (aperçu ?logo=… des anciennes propositions)
 * et icônes Profil / Paramètres différenciées dans l'en-tête.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const LogoPreview = require('../public/js/logoPreview.js');

test('aperçu ?logo= : propositions connues et emblèmes de l\'atelier seulement', () => {
  assert.strictEqual(LogoPreview.resolve('a'), 'assets/logo/a-lingot.svg');
  assert.strictEqual(LogoPreview.resolve(' D '), 'assets/logo/d-pioche.svg');
  assert.strictEqual(LogoPreview.resolve('media:0123456789abcdef'), '/media/icons/0123456789abcdef.webp');
  for (const bad of [null, '', 'e', 'toString', '__proto__', '../a', 'media:123', 'media:0123456789abcdeg',
    'media:0123456789abcdef/../x', 'javascript:alert(1)', 'https://exemple.test/logo.svg']) {
    assert.strictEqual(LogoPreview.resolve(bad), null, String(bad));
  }
});

test('propositions SVG : fichiers sûrs et encombrement compact (≤ 150 px de large à 40 px de haut)', () => {
  for (const [id, rel] of Object.entries(LogoPreview.PROPOSALS)) {
    const svg = read(path.join('public', rel));
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, id);
    assert.doesNotMatch(svg, /<script|on\w+=|href=|<image|@import|url\((?!#)/i, `${id} : aucun contenu actif ni ressource externe`);
    const [, , w, h] = svg.match(/viewBox="([-\d. ]+)"/)[1].trim().split(/\s+/).map(Number);
    assert.ok(w / h * 40 <= 150, `${id} : ${Math.round(w / h * 40)} px de large à 40 px de haut`);
  }
});

/** Dimensions d'un WebP avec transparence (en-tête VP8X). */
function webp(rel) {
  const b = fs.readFileSync(path.join(ROOT, 'public', rel));
  assert.strictEqual(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWEBPVP8X', rel);
  return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1, alpha: !!(b[20] & 0x10), kb: b.length / 1024 };
}

test('logo par défaut : B « Digling de feu » (#264, choix du propriétaire), texte alternatif DIG!, aperçu ?logo= conservé', () => {
  const html = read('public/index.html');
  const h1 = html.match(/<h1 id="game-logo"[\s\S]*?<\/h1>/)[0];
  const [, src, w, h] = h1.match(/<img src="([^"]+)" alt="DIG!" width="(\d+)" height="(\d+)">/);
  assert.strictEqual(src, 'assets/logo/digling-feu-entete.webp');
  const i = webp(src);
  assert.ok(i.alpha && i.kb < 40, 'fond transparent, fichier léger');
  assert.strictEqual(+h, 40);
  assert.strictEqual(i.h, 120, 'net jusqu\'à 3 pixels physiques par pixel CSS');
  assert.ok(Math.abs(i.w / i.h - w / h) < 0.02, 'place réservée aux bonnes proportions : aucun saut au chargement');
  assert.ok(+w > 102 && +w <= 144, 'plus large que l\'ancien, mais tient entre les boutons à 320 px');
  assert.match(read('public/css/style.css'), /#game-logo\.logo-img img[^{]*\{[^}]*height: 40px;/, 'hauteur compacte : en-tête inchangé');
  assert.match(html, /<script src="js\/logoPreview\.js"><\/script>/);
});

test('déclinaisons du logo B prêtes pour l\'écran de chargement et les icônes (#272), même source', () => {
  const large = webp('assets/logo/digling-feu-large.webp'), carre = webp('assets/logo/digling-feu-carre.webp');
  assert.ok(large.alpha && large.w === 960 && large.kb < 100);
  assert.ok(carre.alpha && carre.w === 512 && carre.h === 512 && carre.kb < 100);
});

test('en-tête : Profil (personne) lisible, label et zone tactile ; plus d\'engrenage (#194)', () => {
  const html = read('public/index.html');
  const btn = id => html.match(new RegExp(`<button id="${id}"[\\s\\S]*?</button>`))[0];
  const profile = btn('btn-account');
  assert.doesNotMatch(html, /btn-settings|data-ui-icon="parametres"/);
  assert.match(profile, /data-i18n-aria="account\.header_aria"/);
  assert.match(profile, /<circle /, 'tête de la silhouette');
  assert.doesNotMatch(profile, /👤|⚙/);
  for (const b of [profile]) {
    assert.match(b, /aria-hidden="true"/, 'pictogramme décoratif, le libellé porte le sens');
    assert.match(b, /type="button"/);
  }
  const i18n = read('public/js/i18n.js');
  assert.strictEqual((i18n.match(/header_aria: +'/g) ?? []).length, 4, 'libellé Profil en fr, en, nl et es');
  assert.match(i18n, /data-i18n-title/);
  const css = read('public/css/style.css');
  const rule = css.match(/\.header-btns button \{[\s\S]*?\}/)[0];
  assert.match(rule, /width: 44px;/);
  assert.match(rule, /height: 44px;/);
  assert.match(css, /\.header-btns \{\s*position: absolute;/, 'boutons hors du flux : hauteur d\'en-tête inchangée');
});

test('atelier d\'icônes : cible « logo » (emblème compact, sans texte) générable depuis le panel', () => {
  const { UI_TARGETS } = require('../server/iconStudio.js');
  const logo = UI_TARGETS.find(u => u.id === 'logo');
  assert.ok(logo);
  assert.match(logo.details, /no text/);
  assert.match(read('public/admin/admin.js'), /key === 'ui:logo'[\s\S]{0,200}\/\?logo=media:\$\{sel\.sha\}/);
});
