/**
 * Tests de la bibliothèque d'icônes (#22) : rendu legacy/v1 côté jeu, traitement d'image,
 * client OpenAI (sans aucun appel réseau). Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');
const sharp  = require('sharp');

const ROOT = path.join(__dirname, '..');
const IconLibrary = require('../public/js/iconLibrary');
const oa = require('../tools/icons/openai-images');
const { processIcon, checkSource } = require('../tools/icons/process');
const { buildPrompt } = require('../tools/icons/generate');

// ── Environnement DOM minimal ────────────────────────────────────────────────

class FakeEl {
  constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this._text = ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  contains(c) { return this.children.includes(c); }
}
global.document = { createElement: (t) => new FakeEl(t) };

function loadBlockTypes() {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/js/blocks.js'), 'utf8') + '\nthis.TYPES = Blocks.TYPES;', ctx);
  return Array.from(ctx.TYPES, (t) => ({ ...t })); // objets du contexte courant (comparaisons strictes)
}

const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

function withLibrary({ config, search = '', storage = memoryStorage() }, fn) {
  const saved = { override: IconLibrary.override, config: IconLibrary.config };
  IconLibrary.config = config;
  IconLibrary.failed = new Set();
  IconLibrary.override = () => saved.override.call(IconLibrary, search, storage);
  try { return fn(); } finally { IconLibrary.override = saved.override; IconLibrary.config = saved.config; }
}

const V1_PIERRE = {
  defaultLibrary: 'v1',
  libraries: { v1: { base: 'assets/icons/v1/', materials: { pierre: { webp: { 128: 'pierre-128.webp', 256: 'pierre-256.webp' } } } } },
};

// ── Rendu en jeu ─────────────────────────────────────────────────────────────

test('14 matériaux réels, identifiants stables', () => {
  const types = loadBlockTypes();
  assert.strictEqual(types.length, 14);
  assert.deepStrictEqual(types.map((t) => IconLibrary.materialId(t)), [
    'terre_meuble', 'argile', 'pierre', 'gres', 'granite', 'charbon', 'minerai_fer', 'minerai_or',
    'vieille_caisse', 'coffre_bois', 'coffre_fer', 'rubis', 'emeraude', 'diamant']);
});

test('legacy par défaut : rendu strictement identique à l\'ancien (texte = emoji, aucun attribut)', () => {
  for (const config of [null, { defaultLibrary: 'legacy' }, { defaultLibrary: 'inconnu' }, { ...V1_PIERRE, defaultLibrary: 'legacy' }]) {
    withLibrary({ config }, () => {
      for (const type of loadBlockTypes()) {
        const el = new FakeEl('span');
        IconLibrary.render(el, type);
        assert.strictEqual(el.textContent, type.icon);
        assert.deepStrictEqual(el.children, []);
        assert.deepStrictEqual(el.attrs, {});
      }
    });
  }
});

test('v1 : image pour la pierre uniquement, les 13 autres matériaux restent en legacy', () => {
  withLibrary({ config: V1_PIERRE }, () => {
    for (const type of loadBlockTypes()) {
      const el = new FakeEl('span');
      IconLibrary.render(el, type);
      if (IconLibrary.materialId(type) === 'pierre') {
        assert.strictEqual(el.attrs['data-icon-lib'], 'v1');
        assert.strictEqual(el.children.length, 1);
        assert.strictEqual(el.children[0].src, 'assets/icons/v1/pierre-128.webp');
        assert.match(el.children[0].srcset, /pierre-256\.webp 2x/);
      } else {
        assert.strictEqual(el.textContent, type.icon, IconLibrary.materialId(type));
        assert.deepStrictEqual(el.attrs, {});
      }
    }
  });
});

test('v1 : image en erreur → repli legacy immédiat et définitif pour la session', () => {
  withLibrary({ config: V1_PIERRE }, () => {
    const pierre = loadBlockTypes().find((t) => IconLibrary.materialId(t) === 'pierre');
    const el = new FakeEl('span');
    IconLibrary.render(el, pierre);
    el.children[0].onerror();
    assert.strictEqual(el.textContent, '🪨');
    assert.deepStrictEqual(el.attrs, {});
    const el2 = new FakeEl('span');
    IconLibrary.render(el2, pierre);
    assert.strictEqual(el2.textContent, '🪨', 'plus de nouvel essai après un échec');
  });
});

test('manifeste livré : v1 par défaut (validation du propriétaire du 30/10), matériaux hors manifeste en legacy', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  assert.strictEqual(lib.defaultLibrary, 'v1', 'v1 est la valeur par défaut livrée');
  assert.ok(Object.values(lib.libraries.v1.materials).every((e) => e.validated), '14 blocs validés');
  withLibrary({ config: lib }, () => assert.strictEqual(IconLibrary.active(), 'v1', 'sans paramètre ni choix mémorisé'));
  withLibrary({ config: { ...lib, defaultLibrary: 'v1' } }, () => {
    for (const type of loadBlockTypes()) {
      const el = new FakeEl('span');
      IconLibrary.render(el, type);
      if (!lib.libraries.v1.materials[IconLibrary.materialId(type)]) assert.strictEqual(el.textContent, type.icon);
    }
  });
});

test('pierre v1 validée : manifeste, exports et référence officielle cohérents (empreintes)', () => {
  const crypto = require('crypto');
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'art/icons/v1/reference/pierre.json'), 'utf8'));
  assert.strictEqual(lib.libraries.v1.materials.pierre.validated, '2026-10-29');
  assert.strictEqual(sha('art/icons/v1/reference/pierre.png'), ref.sha256);
  for (const size of ['128', '256']) {
    const file = 'public/assets/icons/v1/' + lib.libraries.v1.materials.pierre.webp[size];
    assert.strictEqual(sha(file), ref.exports[size].sha256, `export ${size} conforme à la référence validée`);
  }
  assert.strictEqual(require('../tools/icons/generate').officialReference(), path.join(ROOT, 'art/icons/v1/reference/pierre.png'));
});

test('pilotes v1 : chaque matériau hors pierre a une provenance cohérente (empreintes, coût, référence)', () => {
  const crypto = require('crypto');
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  const blocks = loadBlockTypes().map((t) => IconLibrary.materialId(t));
  for (const [id, entry] of Object.entries(lib.libraries.v1.materials)) {
    assert.ok(blocks.includes(id), `${id} : bloc existant`);
    if (id === 'pierre') continue;
    const prov = JSON.parse(fs.readFileSync(path.join(ROOT, entry.provenance), 'utf8'));
    if (entry.validated) {
      assert.strictEqual(entry.status, undefined, `${id} : validé, plus de statut pilote`);
      assert.strictEqual(prov.status, 'validé');
    } else {
      assert.strictEqual(entry.status, 'pilote', `${id} : non validé, donc pilote`);
    }
    assert.strictEqual(prov.material, id);
    assert.strictEqual(prov.reference, 'art/icons/v1/reference/pierre.png', `${id} : généré depuis la pierre C`);
    assert.ok(prov.cost_usd > 0 && prov.raw_sha256 && prov.candidate.startsWith(id + '-'));
    for (const size of ['128', '256']) {
      const file = 'public/assets/icons/v1/' + entry.webp[size];
      assert.strictEqual(prov.exports[size].file, file);
      assert.strictEqual(sha(file), prov.exports[size].sha256, `${id} ${size} : export conforme à la provenance`);
    }
  }
});

test('validations du propriétaire : pierre (29/10), puis les 13 autres blocs (30/10)', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  const m = lib.libraries.v1.materials;
  assert.strictEqual(m.pierre.validated, '2026-10-29');
  assert.strictEqual(m.charbon.validated, '2026-10-30');
  assert.strictEqual(m.minerai_fer.validated, '2026-10-30');
  for (const id of ['terre_meuble', 'argile', 'gres', 'granite', 'minerai_or', 'vieille_caisse', 'coffre_bois', 'coffre_fer', 'rubis', 'emeraude', 'diamant']) {
    assert.strictEqual(m[id].validated, '2026-10-30', id);
  }
  // Le diamant validé est le diamant brut (refait), pas l'ancien « glaçon ».
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, m.diamant.provenance), 'utf8')).replaces, 'diamant-20261030-095353-c');
});

test('lot complet v1 : les 14 blocs ont une image, fichiers présents, aucun export orphelin', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  const ids = loadBlockTypes().map((t) => IconLibrary.materialId(t));
  assert.deepStrictEqual(Object.keys(lib.libraries.v1.materials), ids, 'un asset par bloc, dans l\'ordre du jeu');
  const used = new Set();
  for (const id of ids) {
    for (const f of Object.values(lib.libraries.v1.materials[id].webp)) {
      assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/icons/v1', f)), `${id} : ${f} présent`);
      used.add(f);
    }
  }
  const files = fs.readdirSync(path.join(ROOT, 'public/assets/icons/v1'));
  assert.deepStrictEqual(files.filter((f) => !used.has(f)), [], 'aucun export orphelin');
  withLibrary({ config: { ...lib, defaultLibrary: 'v1' } }, () => {
    for (const type of loadBlockTypes()) {
      const el = new FakeEl('span');
      IconLibrary.render(el, type);
      assert.strictEqual(el.attrs['data-icon-lib'], 'v1', IconLibrary.materialId(type));
    }
  });
});

test('promote.js : nom d\'export avec empreinte (cache « immutable ») pour tout nouveau pilote', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/icons/library.json'), 'utf8'));
  for (const [id, entry] of Object.entries(lib.libraries.v1.materials)) {
    if (entry.status !== 'pilote') continue;
    for (const size of ['128', '256']) assert.match(entry.webp[size], new RegExp(`^${id}-[0-9a-f]{8}-${size}\\.webp$`));
  }
});

test('planche de prévisualisation : 14 blocs, statuts du manifeste', () => {
  const entries = require('../tools/icons/board').boardEntries();
  assert.strictEqual(entries.length, 14);
  assert.ok(entries.every((e) => e.image), 'chaque bloc a son image');
  assert.ok(entries.every((e) => e.validated), 'les 14 blocs validés');
});

test('surcharge par navigateur : ?icons=v1 / legacy mémorisé, ?icons=default efface', () => {
  const storage = memoryStorage();
  assert.strictEqual(IconLibrary.override('?icons=v1', storage), 'v1');
  assert.strictEqual(IconLibrary.override('', storage), 'v1');
  assert.strictEqual(IconLibrary.override('?icons=legacy', storage), 'legacy');
  assert.strictEqual(IconLibrary.override('?icons=default', storage), null);
  assert.strictEqual(IconLibrary.override('?icons=nimporte', storage), null);
  withLibrary({ config: V1_PIERRE, search: '?icons=legacy' }, () => assert.strictEqual(IconLibrary.active(), 'legacy'));
});

test('passage à v1 par défaut : un ancien choix « legacy » mémorisé (ancienne clé) est ignoré et effacé', () => {
  const storage = memoryStorage();
  storage.setItem('dig.iconLibrary', 'legacy');
  assert.strictEqual(IconLibrary.override('', storage), null);
  assert.strictEqual(storage.getItem('dig.iconLibrary'), null);
  withLibrary({ config: V1_PIERRE, storage }, () => assert.strictEqual(IconLibrary.active(), 'v1'));
});

test('chargement de la configuration : aucun emoji affiché en attendant, puis rendu final', async () => {
  const pierre = loadBlockTypes().find((t) => IconLibrary.materialId(t) === 'pierre');
  const saved = { fetch: global.fetch, config: IconLibrary.config, pending: IconLibrary.pending, override: IconLibrary.override };
  IconLibrary.override = () => null;
  IconLibrary.failed = new Set();
  try {
    for (const [name, fake, expectLib] of [
      ['v1', () => Promise.resolve({ ok: true, json: () => Promise.resolve(V1_PIERRE) }), 'v1'],
      ['erreur réseau', () => Promise.reject(new Error('hors ligne')), undefined],
      ['404', () => Promise.resolve({ ok: false }), undefined],
    ]) {
      global.fetch = fake;
      IconLibrary.config = null;
      IconLibrary.pending = true;
      const el = new FakeEl('span');
      IconLibrary.render(el, pierre);
      assert.strictEqual(el.textContent, '', `${name} : rien pendant le chargement`);
      assert.deepStrictEqual(el.children, []);
      let calls = 0;
      await IconLibrary.load(() => { calls++; IconLibrary.render(el, pierre); });
      assert.strictEqual(calls, 1, name);
      assert.strictEqual(IconLibrary.pending, false, name);
      assert.strictEqual(el.attrs['data-icon-lib'], expectLib, name);
      if (!expectLib) assert.strictEqual(el.textContent, '🪨', `${name} : repli emoji`);
    }
  } finally {
    Object.assign(IconLibrary, { config: saved.config, pending: saved.pending, override: saved.override });
    global.fetch = saved.fetch;
  }
});

// ── Traitement d'image ───────────────────────────────────────────────────────

async function syntheticStone(file, { opaque = false } = {}) {
  // Polygone gris décentré (anti-crénelé) sur fond transparent, 1024×1024.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    ${opaque ? '<rect width="1024" height="1024" fill="#222"/>' : ''}
    <polygon points="300,250 620,200 760,420 700,700 420,760 260,560" fill="#8a929c"/>
    <polygon points="300,250 620,200 520,420" fill="#c9ced4"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

test('process : vrai alpha, normalisation à 12 % de marge, exports 1024 / 256 / 128 avec alpha', async () => {
  const dir = makeTmpDir('dig-icons-test-');
  try {
    const src = path.join(dir, 'brut.png');
    await syntheticStone(src);
    const r = await processIcon(src, path.join(dir, 'out'), 'pierre');
    assert.ok(r.source.ok);
    assert.deepStrictEqual([r.verify.png.width, r.verify.png.height, r.verify.png.channels, r.verify.png.hasAlpha], [1024, 1024, 4, true]);
    assert.deepStrictEqual([r.verify.webp256.width, r.verify.webp256.hasAlpha], [256, true]);
    assert.deepStrictEqual([r.verify.webp128.width, r.verify.webp128.hasAlpha], [128, true]);
    const m = r.margins;
    assert.ok(Math.abs(Math.min(m.left, m.right, m.top, m.bottom) - 0.12) < 0.004, JSON.stringify(m));
    assert.ok(Math.abs(m.left - m.right) < 0.004 && Math.abs(m.top - m.bottom) < 0.004, 'objet centré');
    assert.ok(r.legibility.contrast['bloc pierre (#374151)'] > 1);
    assert.ok(fs.existsSync(r.files.darkPreview));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('process : une image sans vraie transparence est refusée', async () => {
  const dir = makeTmpDir('dig-icons-test-');
  try {
    const src = path.join(dir, 'opaque.png');
    await syntheticStone(src, { opaque: true });
    const c = await checkSource(src);
    assert.strictEqual(c.ok, false);
    assert.ok(c.problems.some((p) => /coins non transparents/.test(p)), c.problems.join(' ; '));
    await assert.rejects(processIcon(src, path.join(dir, 'out'), 'x'), /source refusée/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── Client OpenAI (aucun appel réseau) ───────────────────────────────────────

function tmpConfig(extra = '') {
  const dir = makeTmpDir('dig-oa-test-');
  const key = path.join(dir, 'key.env');
  fs.writeFileSync(key, 'OPENAI_API_KEY=sk-test-ABCDEFGHIJKLMNOP1234\n', { mode: 0o600 });
  const cfg = path.join(dir, 'openai.env');
  fs.writeFileSync(cfg, `DIG_OPENAI_KEY_FILE=${key}\nDIG_IMAGE_BUDGET_USD=1\nDIG_IMAGE_EST_COST_USD=0.4\nDIG_IMAGE_MAX_PER_RUN=3\n${extra}`, { mode: 0o600 });
  return { dir, key, cfg };
}

test('openai : configuration et clé refusées si lisibles par d\'autres comptes', () => {
  const t = tmpConfig();
  try {
    fs.chmodSync(t.cfg, 0o644);
    assert.throws(() => oa.loadConfig(t.cfg), /trop ouvert/);
    fs.chmodSync(t.cfg, 0o600);
    fs.chmodSync(t.key, 0o664);
    assert.throws(() => oa.loadKey(oa.loadConfig(t.cfg)), /trop ouvert/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('openai : clé brute sur une seule ligne acceptée, sans apparaître dans les erreurs', () => {
  const t = tmpConfig();
  try {
    fs.writeFileSync(t.key, 'sk-test-brute-0123456789\n', { mode: 0o600 });
    assert.strictEqual(oa.loadKey(oa.loadConfig(t.cfg)), 'sk-test-brute-0123456789');
    fs.writeFileSync(t.key, '# commentaire\nAUTRE=1\n', { mode: 0o600 });
    assert.throws(() => oa.loadKey(oa.loadConfig(t.cfg)), (e) => /absente/.test(e.message) && !/AUTRE=1/.test(e.message));
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('openai : plafond de budget et nombre d\'images par commande', () => {
  const t = tmpConfig();
  try {
    const cfg = oa.loadConfig(t.cfg);
    assert.doesNotThrow(() => oa.checkBudget(cfg, 2, [], { common: [] }));
    assert.throws(() => oa.checkBudget(cfg, 3, []), /budget dépassé/);
    assert.throws(() => oa.checkBudget(cfg, 1, [{ cost_usd: 0.7 }]), /budget dépassé/);
    assert.throws(() => oa.checkBudget(cfg, 4, []), /maximum 3/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('openai : requête sans référence (JSON, fond transparent) et avec référence (édition multipart)', async () => {
  const t = tmpConfig('DIG_IMAGE_EDIT_MODEL=modele-edition\n');
  try {
    const cfg = oa.loadConfig(t.cfg);
    const gen = oa.buildRequest(cfg, { prompt: 'p' });
    assert.match(gen.endpoint, /images\/generations$/);
    assert.deepStrictEqual(JSON.parse(gen.body), { model: cfg.model, prompt: 'p', size: '1024x1024', quality: 'high', n: 1, background: 'transparent', output_format: 'png' });
    const ref = path.join(t.dir, 'ref.png');
    await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(ref);
    const edit = oa.buildRequest(cfg, { prompt: 'p', reference: ref });
    assert.match(edit.endpoint, /images\/edits$/);
    assert.strictEqual(edit.body.get('model'), 'modele-edition');
    assert.strictEqual(edit.body.get('input_fidelity'), null, 'input_fidelity absent sauf configuration explicite');
    assert.strictEqual(oa.buildRequest({ ...cfg, inputFidelity: 'high' }, { prompt: 'p', reference: ref }).body.get('input_fidelity'), 'high');
    assert.strictEqual(edit.body.get('background'), 'transparent');
    assert.ok(edit.body.get('image[]'), 'référence jointe');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('openai : aucune trace de la clé dans les erreurs (y compris la forme masquée renvoyée par OpenAI)', async () => {
  const t = tmpConfig();
  try {
    const cfg = oa.loadConfig(t.cfg);
    const fakeFetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: {
      type: 'invalid_request_error', code: 'invalid_api_key',
      message: 'Incorrect API key provided: sk-test-****************1234. You can find your API key at https://platform.openai.com/account/api-keys.' } }) });
    await assert.rejects(oa.callImages(cfg, oa.buildRequest(cfg, { prompt: 'p' }), { fetchImpl: fakeFetch }), (err) => {
      assert.match(err.message, /401 invalid_request_error invalid_api_key/);
      assert.doesNotMatch(err.message, /sk-|1234|ABCDEF/);
      return true;
    });
    const okFetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }], usage: { input_tokens: 100, output_tokens: 1000 } }) });
    const r = await oa.callImages(cfg, oa.buildRequest(cfg, { prompt: 'p' }), { fetchImpl: okFetch });
    assert.strictEqual(r.png.toString(), 'png');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('prompt : texte du propriétaire mot pour mot sans référence ; gabarit maître + clause avec référence', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/icons/materials.json'), 'utf8')).materials;
  const blocks = fs.readFileSync(path.join(ROOT, 'public/js/blocks.js'), 'utf8');
  for (const [id, m] of Object.entries(materials)) {
    assert.strictEqual(m.block, `block.${id}`, `${id} : clé = identifiant du bloc (IconLibrary.materialId)`);
    assert.ok(blocks.includes(`name: '${m.block}'`), `${id} : bloc existant dans blocks.js`);
    for (const k of ['subject', 'details', 'palette']) assert.ok(m[k], `${id} : ${k} renseigné`);
  }
  const owner = buildPrompt(materials.pierre, { withReference: false });
  assert.strictEqual(owner.prompt, materials.pierre.ownerPrompt);
  const ref = buildPrompt(materials.pierre, { withReference: true });
  assert.match(ref.prompt, /^A single irregular gray stone, premium stylized 3D low-poly/);
  assert.match(ref.prompt, /Match exactly the rendering style/);
  assert.doesNotMatch(ref.prompt, /\{\{/);
  assert.strictEqual(ref.masterVersion, 'v1.0');
});
