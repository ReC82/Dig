/**
 * server/diglingAnim.js — catalogue des animations de Diglings (#185, prototype).
 *
 * Source unique : server/content/creature-anims.json, écrit par tools/creatures/build-anim.js. Une animation est liée à
 * l'illustration dont elle est tirée (`image`) : si le propriétaire applique une autre image à l'espèce, l'animation ne
 * correspond plus et l'illustration fixe est servie. Planche absente du disque = pas d'animation. Aucun appel IA, aucune base.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'content', 'creature-anims.json');
const PUBLIC = path.join(__dirname, '..', 'public');
/** off = illustrations fixes · test = démonstration ouverte à tous + Diglings de recette · public = tous les Diglings (décision du propriétaire). */
const MODES = ['off', 'test', 'public'];
/** Espèce montrée dans la démonstration (la seule animée tant que le rendu n'est pas validé). */
const DEMO_SPECIES = 'opalisse';

function validClip(c) {
  return !!c && /^\/assets\/creatures\/anim\/v1\/[a-z0-9_-]+\.webp$/.test(c.src) && Number.isInteger(c.frames) && c.frames >= 1 && c.frames <= 8
    && Array.isArray(c.sequence) && c.sequence.length > 0 && c.sequence.length <= 24
    && c.sequence.every(s => Array.isArray(s) && Number.isInteger(s[0]) && s[0] >= 0 && s[0] < c.frames && s[1] >= 60 && s[1] <= 20_000);
}
function load(file = FILE, publicDir = PUBLIC) {
  const out = new Map();
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return out; }
  for (const [id, a] of Object.entries(raw)) {
    const clips = Object.fromEntries(Object.entries(a.clips ?? {}).filter(([, c]) => validClip(c) && fs.existsSync(path.join(publicDir, c.src))));
    if (clips.idle && a.image && ['left', 'right'].includes(a.facing)) out.set(id, { image: a.image, facing: a.facing, clips });
  }
  return out;
}
let _cat = null;
const catalog = () => (_cat ??= load());

/** Animation à joindre à la fiche d'une créature, ou null (illustration fixe). `species` = fiche vue par le joueur. */
function forCreature(species, { mode = 'off', test = false } = {}, cat = catalog()) {
  if (!species?.image || !(mode === 'public' || (mode === 'test' && test))) return null;
  const a = cat.get(species.id);
  return a && a.image === species.image ? { facing: a.facing, clips: a.clips } : null;
}

module.exports = { MODES, DEMO_SPECIES, load, catalog, forCreature };
