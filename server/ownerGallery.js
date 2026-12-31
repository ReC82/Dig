'use strict';
/**
 * ownerGallery.js — Galerie privée du propriétaire (#178) : bestiaire complet et catalogue visuel des bâtiments.
 *
 *   GET /galerie                              page HTML autonome (données du moment déjà incluses)
 *   GET /api/galerie                          mêmes données en JSON (rafraîchissement au retour sur l'onglet)
 *   GET /api/galerie/image/:key/:size         visuel (`mini` | `grande`) d'une entrée du catalogue
 *   GET /api/galerie/export                   fichier HTML autonome, miniatures intégrées (téléchargement)
 *
 * Accès : session JOUEUR normale du compte propriétaire, vérifiée ICI à chaque requête (page, JSON, images, export) :
 * identifiant stable ET pseudo en base, version d'authentification du compte. Rien n'est lu dans l'URL, un paramètre
 * ou un en-tête. Cet accès n'ouvre aucune route admin (celles-ci gardent leur clé) et ce module n'écrit rien.
 * Anonyme : 401 neutre ; autre compte : 404. Aucune réponse n'est réutilisable sans nouveau contrôle d'accès.
 *
 * Source unique : catalogues réels (créatures, village, monuments, cultures) relus à chaque affichage. Une nouvelle
 * espèce, un nouveau bâtiment ou un nouveau visuel apparaît sans toucher à cette page ; un visuel absent est signalé.
 * Aucune donnée de joueur : seuls les compteurs globaux des éditions limitées sont repris.
 */
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');

const db            = require('./db');
const creatures     = require('./creatures');
const forage        = require('./creatureForage');
const village       = require('./village');
const monuments     = require('./monuments');
const crops         = require('./crops');
const previews      = require('./previews');
const VillageAssets = require('../public/js/villageAssets');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PAGE_FILE  = path.join(__dirname, 'ownerGalleryPage.html');
const SIZES = { mini: { px: 256, quality: 76 }, grande: { px: 768, quality: 84 } };
/** Au-delà, le plafond d'une édition est une simple sécurité technique (œuf de départ, Noël) : pas une « édition limitée ». */
const LIMITED_CAP = 100_000;
const RARITY_FR = { commun: 'Commun', 'peu-commun': 'Peu commun', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };
const SOURCE_FR = { fossil: 'Fossile', event: 'Événement', referral: 'Parrainage', starter: 'Premier œuf', progress: 'Progression', hidden: 'Œuf caché', cave: 'Grotte', test: 'Recette', quest: 'Grimoire', other: 'Autre', none: 'Sans édition' };

// ── Accès ───────────────────────────────────────────────────────────────────────

/** 'owner' | 'anonymous' | 'other' — relu en base à chaque requête, jamais mémorisé en session. */
function accessOf(req) {
  const uid = req.session?.userId;
  if (!uid) return 'anonymous';
  const u = db.getUserAuth(uid);
  // Compte supprimé ou mot de passe changé depuis la connexion : la session ne vaut plus rien
  if (!u || (req.session.authVersion ?? 0) !== (u.auth_version ?? 0)) return 'anonymous';
  const owner = creatures.TEST_ACCOUNT;
  return u.id === owner.id && u.username === owner.username ? 'owner' : 'other';
}

function privateHeaders(res) {
  res.set({
    'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
  });
}

const LOGIN_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Connexion nécessaire</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;text-align:center;padding:24px;background:#0f0f1a;color:#e8e8f0;font:16px system-ui,sans-serif}a{color:#0f0f1a;background:#f5c518;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none}</style></head>
<body><p>Connecte-toi à ton compte de jeu, puis rouvre cette page.</p><a href="/">Ouvrir le jeu</a></body></html>`;

function gate(kind) {
  return (req, res, next) => {
    privateHeaders(res);
    let who = 'other';
    try { who = accessOf(req); } catch (err) { console.error('[galerie] accès', err.message); }
    // Données, images et export ne réécrivent jamais la session : une image encore en cours d'envoi pendant une déconnexion
    // recréerait le fichier de session (session-file-store). Seule la page prolonge la connexion, comme le reste du site.
    if (kind !== 'page') req.session = null;
    if (who === 'owner') return next();
    const code = who === 'anonymous' ? 401 : 404;
    if (kind === 'page' && code === 401) return res.status(401).type('html').send(LOGIN_PAGE);
    if (kind === 'json') return res.status(code).json({ error: code === 401 ? 'Non connecté.' : 'Introuvable.' });
    return res.status(code).type('text').send(code === 401 ? 'Non connecté.' : 'Introuvable.');
  };
}

// ── Images ──────────────────────────────────────────────────────────────────────

let _index = new Map();   // clé opaque → source lisible par le serveur ; remplie par catalogue(), rien d'autre n'est servi
const _thumbs = new Map();
const MAX_THUMBS = 300;

/** Source d'un visuel du catalogue (base ou fichier livré avec le jeu), ou null s'il n'existe pas réellement. */
function _source(url) {
  const clean = String(url ?? '').split('?')[0].replace(/^(?=assets\/)/, '/');
  const m = /^\/media\/(icons|blocks)\/([a-f0-9]{16})\.webp$/.exec(clean);
  if (m) {
    const table = m[1] === 'icons' ? 'icon_studio_assets' : 'block_ai_images';
    try { return db.getDb().prepare(`SELECT 1 FROM ${table} WHERE sha = ?`).get(m[2]) ? { id: clean, kind: m[1], sha: m[2] } : null; } catch (_) { return null; }
  }
  if (!clean.startsWith('/assets/')) return null;
  const file = path.normalize(path.join(PUBLIC_DIR, clean));
  if (!file.startsWith(path.join(PUBLIC_DIR, 'assets') + path.sep)) return null;
  try { const st = fs.statSync(file); return st.isFile() ? { id: `${clean}:${st.size}:${Math.round(st.mtimeMs)}`, kind: 'file', file } : null; } catch (_) { return null; }
}

function _register(index, url) {
  const src = url ? _source(url) : null;
  if (!src) return null;
  const key = crypto.createHash('sha256').update(src.id).digest('hex').slice(0, 24);
  index.set(key, src);
  return key;
}

function _bytes(src) {
  if (src.kind === 'file') return fs.promises.readFile(src.file);
  return (src.kind === 'icons' ? require('./iconStudio') : require('./blockAi')).getImage(src.sha)?.bytes ?? null;
}

/** Visuel redimensionné (WebP), ou null si la clé n'appartient pas au catalogue du moment. */
async function image(key, size) {
  if (!/^[0-9a-f]{24}$/.test(String(key)) || !Object.hasOwn(SIZES, size)) return null;
  if (!_index.has(key)) catalogue();
  const src = _index.get(key);
  if (!src) return null;
  const id = `${key}/${size}`;
  if (_thumbs.has(id)) return _thumbs.get(id);
  const raw = await _bytes(src);
  if (!raw) return null;
  const { px, quality } = SIZES[size];
  const out = await require('sharp')(raw).resize(px, px, { fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
  if (size === 'mini') {
    if (_thumbs.size >= MAX_THUMBS) _thumbs.delete(_thumbs.keys().next().value);
    _thumbs.set(id, out);
  }
  return out;
}

// ── Catalogue ───────────────────────────────────────────────────────────────────

const fr = o => o?.fr || o?.en || '';

function _sourceOf(e, pool) {
  if (e.id === creatures.TEST_EDITION) return 'test';
  if (e.id === require('./spiritSpecies292').EDITION_ID) return 'quest';   // #292
  if (e.category === 'event' || e.channels.event.quota > 0) return 'event';
  if (pool.has(e.id) || e.channels.mining.quota > 0) return 'fossil';
  if (e.channels.referral.quota > 0) return 'referral';
  if (e.channels.starter.quota > 0) return 'starter';
  if (e.channels.progress.quota > 0) return 'progress';
  if (e.channels.hidden.quota > 0) return 'hidden';
  if (e.channels.cave.quota > 0) return 'cave';
  return 'other';
}

/** Date SQLite (UTC, sans fuseau) → ISO. */
const _iso = t => { const d = new Date(`${String(t ?? '').replace(' ', 'T')}Z`); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

function _diglings(index) {
  const st = creatures.settings();
  const types = new Map(creatures.types().map(t => [t.id, t]));
  const pool = new Set(creatures.dropPool(st.drop));
  const bySpecies = new Map();
  for (const e of creatures.editions()) {
    if (!bySpecies.has(e.speciesId)) bySpecies.set(e.speciesId, []);
    bySpecies.get(e.speciesId).push(e);
  }
  return creatures.species().map(sp => {
    const image = _register(index, sp.image), egg = _register(index, sp.eggImage);
    const eds = bySpecies.get(sp.id) ?? [];
    const published = sp.catalogStatus === 'published';
    const inGame = published && sp.status === 'active' && creatures.publicSources(sp.id, st).length > 0;
    const t = types.get(sp.typeId);
    const d = forage.diet(sp.dietDetail ? `${sp.diet}/${sp.dietDetail}` : sp.diet);
    return {
      id: sp.id, name: fr(sp.names) || sp.id, description: fr(sp.descriptions), color: sp.color ?? null,
      image, egg, missing: [!image && 'créature', !egg && 'œuf'].filter(Boolean),
      // Visuel remplacé depuis la publication : les joueurs voient encore l'ancien
      unpublishedVisual: published && !!sp.published && (sp.published.image !== sp.image || sp.published.eggImage !== sp.eggImage),
      type: t ? { id: t.id, name: fr(t.names), icon: t.icon, color: t.color, sort: t.sort } : null,
      diet: d ? { id: d.id, name: fr(d.names), icon: d.icon } : null,
      rarity: sp.rarity,
      // #262 : données de jeu de la fiche, lues à la source
      stats: sp.stats ?? null, incubationHours: sp.incubation?.durationHours ?? null,
      skills: ['active', 'passive'].flatMap(k => (sp.skills?.[k] ?? []).map(x => fr(x.names))).filter(Boolean),
      variants: (sp.variants ?? []).filter(v => v.id !== 'normal').map(v => fr(v.names)).filter(Boolean),
      minDepth: Math.min(...eds.filter(e => e.status === 'active' && e.minDepth > 0).map(e => e.minDepth), Infinity), addedAt: _iso(sp.publishedAt),
      state: inGame ? 'live' : published ? 'published' : image && egg ? 'illustrated' : 'draft',
      hidden: sp.status !== 'active',
      sources: eds.length ? [...new Set(eds.map(e => _sourceOf(e, pool)))] : ['none'],
      editions: eds.map(e => ({ name: fr(e.names) || e.id, source: _sourceOf(e, pool), status: e.status, minDepth: e.minDepth,
        limited: e.cap > 0 && e.cap < LIMITED_CAP, cap: e.cap, remaining: e.remaining })),
    };
  }).map(d => ({ ...d, minDepth: Number.isFinite(d.minDepth) ? d.minDepth : null }));
}

/** Une vignette par niveau ou stade. `reused` : aucun visuel propre, le jeu réutilise celui du niveau indiqué. */
const _step = (label, image, extra = {}) => ({ label, image, missing: !image, ...extra });

function _buildings(index, ownerId) {
  const out = [];
  const asset = file => _register(index, VillageAssets.buildingUrl(file, VillageAssets.BUILDING_SIZES[0]));
  for (const t of village.catalog()) {
    const av = village.availability(t, ownerId);
    const own = VillageAssets.BUILDINGS[t.id] || VillageAssets.BUILDINGS[t.kind] || {};
    const levels = [...new Set([1, ...village.levels(t.id).map(l => l.level), ...Object.keys(own).map(Number)])].sort((a, b) => a - b);
    const steps = levels.map(level => {
      const a = VillageAssets.buildingAsset({ type: t.id, kind: t.kind, level });
      const image = a ? asset(a.file) : level === 1 ? _register(index, t.image) : null;
      return _step(`Niv. ${level}`, image, { reused: image && a && a.level !== level ? `visuel du niv. ${a.level}` : null, closed: level > 1 && !av.levelsOpen });
    });
    if (t.kind === 'well') for (const f of VillageAssets.WELL_FILES) steps.push(_step({ 'well-shaft': 'Intérieur', 'well-bucket-empty': 'Seau vide', 'well-bucket-full': 'Seau plein' }[f] ?? f, asset(f)));
    out.push({ id: `village:${t.id}`, group: 'village', name: fr(t.names) || t.id, description: fr(t.descriptions), icon: t.icon,
      state: av.status === 'hidden' ? 'hidden' : av.test ? 'test' : av.status === 'soon' ? 'soon' : 'live', steps });
  }
  for (const m of monuments.allMonuments()) {
    const stages = m.stages ?? [];
    const steps = stages.length ? stages.map(s => _step(`${s.at} %`, _register(index, monuments.stageImage(s.image)?.big)))
      : [_step('Monument', _register(index, m.imageSha ? `/media/blocks/${m.imageSha}.webp` : null))];
    out.push({ id: `monument:${m.id}`, group: 'monument', name: fr(m.names) || m.slug, description: fr(m.descriptions), icon: m.icon,
      state: m.status === 'draft' ? 'draft' : m.status === 'archived' ? 'archived' : m.visibility === 'public' ? 'live' : 'test', steps });
  }
  const cropMode = previews.settings(crops.KEY).mode;
  for (const p of crops.PLANTS) {
    out.push({ id: `crop:${p.id}`, group: 'crop', name: fr(p.names) || p.id, description: '', icon: '🌱',
      state: cropMode === 'public' ? 'live' : cropMode === 'off' ? 'hidden' : 'test',
      steps: [['sown', 'Semé'], ['grow', 'Pousse'], ['ripe', 'Mûr']].map(([k, label]) => { const f = VillageAssets.cropFile(p.id, k); return _step(label, f ? asset(f) : null); }) });
  }
  const orchard = require('./orchard'), orchardMode = previews.settings(orchard.KEY).mode;   // #241
  for (const p of orchard.PLANTS) {
    out.push({ id: `orchard:${p.id}`, group: 'crop', name: fr(p.names), description: '', icon: '🌳', state: orchardMode === 'public' ? 'live' : orchardMode === 'off' ? 'hidden' : 'test',
      steps: [['ready', 'Terrain prêt', null], ['grow', 'Pousse', p.id], ['adult', 'Adulte', p.id], ['ripe', 'Fruits mûrs', p.id]].map(([k, label, id]) => _step(label, asset(VillageAssets.orchardFile(id, k)))) });
  }
  return out;
}

function catalogue({ now = new Date() } = {}) {
  const index = new Map();
  const diglings = _diglings(index);
  const buildings = _buildings(index, creatures.TEST_ACCOUNT.id);
  _index = index;
  const changedAt = [...creatures.species(), ...creatures.editions()].map(x => _iso(x.updatedAt)).filter(Boolean).sort().at(-1) ?? null;   // #262 : dernier changement du bestiaire
  return { generatedAt: now.toISOString(), changedAt, rarities: RARITY_FR, sources: SOURCE_FR, diglings, buildings };
}

// ── Page et export ──────────────────────────────────────────────────────────────

const _inline = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
let _page = null;
/** Même page en ligne et hors ligne ; `images` (clé → data:) n'existe que dans l'export. */
function render(data, { nonce, images = null }) {
  _page ??= fs.readFileSync(PAGE_FILE, 'utf8');
  const parts = { __NONCE__: nonce, __DATA__: _inline(data), __IMAGES__: _inline(images) };
  return _page.replace(/__(NONCE|DATA|IMAGES)__/g, m => parts[m]);
}

async function exportHtml() {
  const data = catalogue();
  const images = {};
  const keys = new Set([...data.diglings.flatMap(d => [d.image, d.egg]), ...data.buildings.flatMap(b => b.steps.map(s => s.image))].filter(Boolean));
  for (const key of keys) {
    const b = await image(key, 'mini');
    if (b) images[key] = `data:image/webp;base64,${b.toString('base64')}`;
  }
  return { html: render(data, { nonce: 'export', images }), generatedAt: data.generatedAt };
}

function register(app, { limit }) {
  const fail = (res, err, label) => { console.error(`[${label}]`, err); res.status(500).type('text').send('Erreur serveur.'); };
  app.get('/galerie', gate('page'), (_req, res) => {
    try {
      const nonce = crypto.randomBytes(16).toString('base64');
      const html = render(catalogue(), { nonce });
      res.set('Content-Security-Policy', `default-src 'none'; img-src 'self' data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
      res.type('html').send(html);
    } catch (err) { fail(res, err, 'GET /galerie'); }
  });
  app.get('/api/galerie', gate('json'), limit.profile, (_req, res) => {
    try { res.json(catalogue()); } catch (err) { fail(res, err, 'GET /api/galerie'); }
  });
  app.get('/api/galerie/image/:key/:size', gate('image'), async (req, res) => {
    try {
      const bytes = await image(req.params.key, req.params.size);
      if (!bytes) return res.status(404).end();
      // « no-cache » : le navigateur peut garder l'octet, mais redemande au serveur (donc recontrôle l'accès) à chaque usage
      res.set('Cache-Control', 'private, no-cache');
      res.type('image/webp').send(bytes);   // ETag faible posé par Express → 304
    } catch (err) { fail(res, err, 'GET /api/galerie/image'); }
  });
  app.get('/api/galerie/export', gate('json'), limit.profile, async (_req, res) => {
    try {
      const { html, generatedAt } = await exportHtml();
      res.set('Content-Disposition', `attachment; filename="galerie-dig-${generatedAt.slice(0, 16).replace(/[T:]/g, '-')}.html"`);
      res.type('html').send(html);
    } catch (err) { fail(res, err, 'GET /api/galerie/export'); }
  });
}

module.exports = { register, catalogue, image, exportHtml, accessOf, render };
