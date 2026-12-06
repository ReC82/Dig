'use strict';
/**
 * #115 — Profil compact : sélecteur « Aperçu | Badges | Compte », un seul panneau dans le DOM, carte courte
 * des badges, vue dédiée (filtres, recherche, catégories repliées), Compte en lignes avec sous-vues,
 * confidentialité en fiche, libellés de séries distincts, retour Android / Échap. Contrôles statiques ;
 * parcours réel : test/e2e/profile-compact-115.e2e.js (serveur de test uniquement).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const main = read('public/js/main.js');
const section = main.slice(main.indexOf('// ── Rendu profil (#63'), main.indexOf('// ── Compte Discord lié'));
const fnBody = name => {
  const start = main.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  const ends = ['\nfunction ', '\nasync function ', '\nwindow.', '\nconst ', '\nlet '].map(k => main.indexOf(k, start + 10)).filter(i => i > 0);
  return main.slice(start, Math.min(...ends));
};

test('trois onglets, un seul panneau rendu, Aperçu par défaut et deep-links', () => {
  assert.match(section, /const PROFILE_TABS = \['overview', 'badges', 'account'\];/);
  const panel = fnBody('_renderProfilePanel');
  assert.match(panel, /panel\.innerHTML = _profileOverviewHtml\(\)/);
  assert.match(panel, /'<div id="badges-panel" aria-live="polite"><\/div>'/);
  assert.match(panel, /panel\.innerHTML = _profileAccountHtml\(\)/);
  assert.match(fnBody('_profileTabsHtml'), /role="tablist"[\s\S]*role="tab"[\s\S]*aria-selected/);
  const rp = fnBody('renderProfile');
  assert.doesNotMatch(rp, /view-title-bar/, 'plus de sous-titre « Profil » doublé avec le bouton d’en-tête');
  assert.match(main, /switchView\('profile', \{ profileTab: 'account', profileSub: 'discord' \}\)/, 'retour Discord → Compte → Comptes liés');
  assert.match(main, /_toggleHeaderView\('profile', \{ profileTab: 'badges' \}\)/, 'Collection → vue Badges');
  assert.match(main, /if \(viewId !== 'profile'\) _leaveProfile\(\);/);
});

test('Aperçu : 6 chiffres au plus, pas de grande grille, statistiques complètes en fiche', () => {
  const ov = fnBody('_profileOverviewHtml');
  assert.ok((ov.match(/tile\('profile\./g) || []).length <= 6, 'au plus 6 cases');
  for (const gone of ['_referralCardHtml', '_discordCardHtml', 'btn_season', 'public_info', 'private_info', 'stat_streak']) assert.ok(!ov.includes(gone), gone);
  assert.match(ov, /id="badges-summary"/);
  const all = fnBody('_showProfileStats');
  for (const k of ['stat_depth_now', 'stat_depth_record', 'stat_pickaxe', 'stat_damage', 'stat_manual_season', 'stat_blocks_all', 'stat_coins',
    'stat_chests', 'stat_gems', 'stat_relics', 'stat_collection', 'stat_daily_day', 'stat_mining_streak', 'stat_active_days']) assert.ok(all.includes(`'profile.${k}'`), k);
  assert.match(all, /_openItemSheet\(/);
  assert.match(all, /t\('profile\.stat_manual'\)/);
  assert.match(all, /acc && _pointsData \?/, 'points de saison seulement s’ils sont déjà chargés');
  // Sources inchangées : jour du cycle de récompense ≠ série de minage (serveur)
  assert.match(all, /GameState\.daily\?\.streakDay/);
  assert.match(all, /bd\.streak\.current/);
  assert.match(fnBody('_profileManualText'), /manualBlocks/);
});

test('Badges : carte courte + vue dédiée (filtres, recherche, catégories repliées)', () => {
  const sum = fnBody('_renderBadgesSummary');
  assert.match(sum, /_badgesNext\(badges\)\[0\]/, 'UN prochain objectif');
  assert.match(sum, /pinned\.length \? pinned : \(latest \? \[latest\] : \[\]\)/, '3 épinglés sinon le dernier badge');
  const p = fnBody('_renderBadgesPanel');
  assert.match(main, /const BADGE_FILTERS = \['earned', 'progress', 'all'\];/);
  assert.match(p, /id="badges-search"/);
  assert.match(p, /if \(open\) \{/, 'cartes seulement pour une catégorie dépliée');
  assert.match(p, /aria-expanded="\$\{open\}"/);
  assert.match(p, /b\.earned \|\| !b\.group \|\| nextOf\.get\(b\.group\) === b\.id/, 'paliers suivants repliés');
  assert.match(p, /!b\.hidden && `\$\{_badgeText\(b\.names\)\}/, 'la recherche ne révèle jamais un badge secret');
  for (const f of ['name', 'icon']) assert.ok(fnBody('_badgeMiniHtml').includes(`escapeHtml(${f === 'icon' ? 'b.icon' : 'name'})`), f);
});

test('Compte : lignes, sous-vues Discord / parrainage, confidentialité en fiche', () => {
  const acc = fnBody('_profileAccountHtml');
  assert.match(acc, /data-prof-sub="discord"/);
  assert.match(acc, /data-prof-sub="referral"/);
  assert.match(acc, /data-profile-go="settings"/);
  assert.match(acc, /data-profile-go="privacy"/);
  assert.match(fnBody('_onProfileClick'), /k === 'privacy'\) _openItemSheet\(\{[^\n]*public_info[^\n]*private_info/);
  assert.match(fnBody('_profileReferralState'), /referral_count/);
  for (const k of ['_rerenderDiscordCard', '_rerenderReferralCard']) assert.match(fnBody(k), /_refreshProfileAccountRows\(\)/, k);
});

test('Retour Android / Échap : un niveau plus haut, entrée d’historique consommée en quittant', () => {
  assert.match(fnBody('_syncProfileHist'), /history\.pushState\(\{ digProfile: 1 \}/);
  assert.match(fnBody('_leaveProfile'), /_profSkipPop = true;[\s\S]*history\.back\(\)/);
  assert.match(main, /if \(history\.state && history\.state\.digProfile\) return;/, 'fiche du HUD refermée par-dessus le Profil');
  assert.match(fnBody('_onProfileKey'), /e\.key === 'Escape'/);
  assert.match(fnBody('_profileUp'), /_closeProfileSub\(\)[\s\S]*_setProfileTab\('overview'/);
  assert.match(fnBody('_setProfileTab'), /_profScroll/, 'défilement de l’Aperçu restauré');
});

test('textes FR/EN/NL/ES : nouvelles clés présentes et traduites', () => {
  const ctx = { console, Intl, URLSearchParams, location: { search: '' },
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}) } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  const keys = ['profile.tab_overview', 'profile.tab_badges', 'profile.tab_account', 'profile.btn_all_stats', 'profile.stat_daily_day',
    'profile.stat_mining_streak', 'profile.row_linked', 'profile.referral_count', 'badges.show_earned', 'badges.show_progress',
    'badges.show_all', 'badges.search', 'badges.sum_next', 'badges.sum_count'];
  const fr = {};
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    ctx.I18n.setLang(lang);
    for (const k of keys) {
      const v = ctx.t(k, { n: 2, total: 3, max: 3 });
      assert.notStrictEqual(v, k, `${lang} ${k}`);
      if (lang === 'fr') fr[k] = v;
      else if (!['profile.tab_badges', 'badges.sum_count'].includes(k) || lang === 'es') assert.notStrictEqual(v, fr[k], `${lang} ${k} traduit`);
    }
    assert.doesNotMatch(ctx.t('badges.streak_current', { n: 1 }), /^Série :/, 'série de minage nommée');
  }
});

test('CSS : cibles tactiles ≥ 44 px pour les nouveaux contrôles', () => {
  const css = read('public/css/style.css');
  for (const sel of ['.badge-mini', '.bsum-next', '.bpanel-filter', '.bcat-head', '.bpanel-search']) {
    const m = css.match(new RegExp(`\\n${sel.replace('.', '\\.')} \\{[^}]*\\}`));
    assert.ok(m, sel);
    assert.match(m[0], /(min-)?height: 44px/, sel);
  }
});
