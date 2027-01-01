/**
 * #293 — incantation récitée au micro : comparaison tolérante (cinq langues), ce que l'appareil sait faire, écoute bornée et toujours arrêtée, aucun envoi ni trace,
 * serveur inchangé (même œuf, même contrôle), drapeau réversible, ouverture unique, essai isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-voice-293-'), 'unit.sqlite');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const V = require('../public/js/voiceRite'), UI = require('../public/js/grimoire');
const S = m => require(`../server/${m}`), db = S('db'), previews = S('previews'), G = S('grimoire'), T = S('grimoireTrial');
const SPOKEN = G.PAGES[0].spoken, LANGS = ['fr', 'en', 'nl', 'es', 'it'], STEPS = [1, 2, 3, 4, 5], rid = () => crypto.randomBytes(8).toString('hex');

test('formule reconnue : casse, accents, ponctuation, mots coupés ou voisins ; phrase incomplète, inversée ou conversation refusée', () => {
  const yes = { fr: ['que le voile s ouvre que l esprit s éveille', 'QUE LES VOILES OUVRENT. QUE LES PRIX S\'EVEILLENT', 'euh que le voile souvre et que l esprit c est veille', 'que le voile que le voile s\'ouvre que l\'esprit s\'éveille'],
    en: ['let the veil open let the spirit a waken', 'let the vale open let the spirits awaken'], nl: ['laat de sluier open gaan laat de geest ontwaken'], es: ['que el velo se habra que el espiritu despierte'], it: ['che il velo si apra che lo spirito si risveglia'] };
  const no = { fr: ['', 'que le voile s\'ouvre', 'que le voile s\'ouvre que l\'esprit', 'que l\'esprit s\'éveille que le voile s\'ouvre', 'il faut que le ciel se couvre pour que je me réveille', 'que le ventre ouvre demain et que le prix sera bon'],
    en: ['let the veil open', 'let me open this and let the kids awake', 'let the door open and let the dog in'], nl: ['laat de deur maar open staan laat de hond uit'], es: ['que el cielo se abra que el perro despierte'], it: ['che il negozio apra che lo so'] };
  for (const l of LANGS) {
    const n = SPOKEN[l].split(/\s+/).length; assert.deepStrictEqual(V.judge(SPOKEN[l], SPOKEN[l]), { ok: true, lit: n }, l); assert.strictEqual(SPOKEN[l].split(',').length, 2);
    for (const t of yes[l]) assert.strictEqual(V.judge(SPOKEN[l], t).ok, true, `${l} ${t}`); for (const t of no[l]) assert.strictEqual(V.judge(SPOKEN[l], t).ok, false, `${l} ${t}`);
    for (const o of LANGS) if (o !== l) assert.strictEqual(V.judge(SPOKEN[l], SPOKEN[o]).ok, false, `${l} ${o}`);
  }
  assert.ok(V.judge(SPOKEN.fr, 'que le voile').lit >= 3); assert.ok(V.judge(SPOKEN.fr, 'que le voile s\'ouvre que').lit >= 4);
});

/** Faux navigateur : `emit` joue les évènements du moteur. */
function browser({ local = null, install = true, legacy = false } = {}) {
  const made = [], on = new Map(), doc = { hidden: false, addEventListener: (k, f) => on.set(k, f), removeEventListener: k => on.delete(k) };
  class R { constructor() { made.push(this); this.calls = []; } start() { this.calls.push('start'); if (R.boom) throw new Error('boom'); } abort() { this.calls.push('abort'); } }
  if (local) { R.prototype.processLocally = false; R.available = async o => { R.asked = o; return local; }; R.install = async o => { R.installed = o; return install; }; }
  const win = { document: doc, isSecureContext: true, navigator: {}, addEventListener: (k, f) => on.set(k, f), removeEventListener: k => on.delete(k), [legacy ? 'webkitSpeechRecognition' : 'SpeechRecognition']: R };
  global.window = win; return { R, made, on, doc, win };
}
const said = (...texts) => ({ results: texts.map(t => [{ transcript: t }]) });
const start = (x = {}) => { const out = { ends: [], texts: [], started: 0 }; out.stop = V.listen({ lang: 'fr', formula: SPOKEN.fr, local: false, alive: () => true, onStart: () => { out.started++; }, onText: (t, n) => out.texts.push([t, n]), onEnd: w => out.ends.push(w), ...x }); return out; };
test.afterEach(() => { delete global.window; });

test('appareil : local, à télécharger, service du navigateur ou rien ; jamais « local » supposé', async () => {
  delete global.window; assert.strictEqual(V.supported(), false); assert.strictEqual(await V.probe('fr'), 'none');
  for (const [s, want] of [['available', 'local'], ['downloadable', 'pack'], ['downloading', 'pack'], ['unavailable', 'remote']]) { const b = browser({ local: s }); assert.strictEqual(await V.probe('nl'), want); assert.deepStrictEqual(b.R.asked, { langs: ['nl-NL'], processLocally: true }); }
  browser({ legacy: true }); assert.strictEqual(V.supported(), true); assert.strictEqual(await V.probe('fr'), 'remote'); assert.strictEqual(await V.probe('xx'), 'none');
  const bad = browser({ local: 'available' }); bad.R.available = async () => { throw new Error('non'); }; assert.strictEqual(await V.probe('fr'), 'remote');
  browser({ local: 'downloadable', install: false }); assert.strictEqual(await V.install('fr'), false); browser({ local: 'downloadable' }); assert.strictEqual(await V.install('fr'), true);
  const win = browser().win; win.isSecureContext = false; assert.strictEqual(V.supported(), false);
  const who = ua => V.service({ userAgent: ua }); assert.strictEqual(who('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/145.0 Mobile Safari/537.36'), 'Google'); assert.strictEqual(who('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) AppleWebKit Version/19.0 Mobile Safari/604.1'), 'Apple');
  assert.strictEqual(who('Mozilla/5.0 (Windows NT 10.0) Chrome/145.0 Safari/537.36 Edg/145.0'), 'Microsoft'); assert.strictEqual(who('Mozilla/5.0 (Linux; Android 15) SamsungBrowser/28 Chrome/130 Safari'), null);
});

test('écoute : succès, mauvaise phrase, silence, refus et pannes ; micro coupé à chaque fois, une seule fin', () => {
  let b = browser(), o = start(); b.made[0].onstart(); assert.strictEqual(o.started, 1); b.made[0].onresult(said('que le voile')); assert.strictEqual(o.ends.length, 0); const r = b.made[0], late = r.onresult; r.onresult(said('que le voile s\'ouvre', 'que l\'esprit s\'éveille'));
  assert.deepStrictEqual(o.ends, ['ok']); assert.deepStrictEqual(r.calls, ['start', 'abort']); assert.strictEqual(r.onresult, null); assert.strictEqual(b.on.size, 0, 'plus d\'écouteur'); late(said(SPOKEN.fr)); assert.strictEqual(o.ends.length, 1);
  b = browser(); o = start(); b.made[0].onstart(); b.made[0].onresult(said('bonjour tout le monde')); b.made[0].onend(); assert.deepStrictEqual(o.ends, ['wrong']);
  b = browser(); o = start(); b.made[0].onstart(); b.made[0].onend(); assert.deepStrictEqual(o.ends, ['silent']);
  for (const [e, why] of [['not-allowed', 'denied'], ['audio-capture', 'nomic'], ['network', 'net'], ['no-speech', 'silent'], ['service-not-allowed', 'unable'], ['language-not-supported', 'unable'], ['aborted', 'left'], ['inconnu', 'unable']]) { b = browser(); o = start(); b.made[0].onerror({ error: e }); assert.deepStrictEqual(o.ends, [why], e); assert.ok(b.made[0].calls.includes('abort')); }
  b = browser(); b.R.boom = true; assert.deepStrictEqual(start().ends, ['unable']);
  b = browser(); o = start(); b.made[0].onstart(); const alt = [{ transcript: 'que le ventre ouvre que l\'esprit' }, { transcript: SPOKEN.fr }]; b.made[0].onresult({ results: [alt] }); assert.deepStrictEqual(o.ends, ['ok'], 'autre proposition du moteur');
});

test('écoute : 12 s au plus, arrêt à l\'annulation, onglet caché, écran quitté ; une seule à la fois ; local exigé', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let b = browser(), o = start(); b.made[0].onstart(); t.mock.timers.tick(V.LISTEN_MS - 1); assert.strictEqual(o.ends.length, 0); t.mock.timers.tick(1); assert.deepStrictEqual(o.ends, ['silent']); assert.ok(V.LISTEN_MS <= 15_000);
  b = browser(); o = start(); t.mock.timers.tick(V._test.ASK_MS); assert.deepStrictEqual(o.ends, ['unable'], 'demande de micro sans réponse');
  b = browser(); o = start(); b.made[0].onstart(); o.stop(); assert.deepStrictEqual([o.ends, b.made[0].calls], [[], ['start', 'abort']]);
  b = browser(); o = start(); b.doc.hidden = true; b.on.get('visibilitychange')(); assert.deepStrictEqual(o.ends, ['left']);
  b = browser(); o = start(); b.on.get('pagehide')(); assert.deepStrictEqual(o.ends, ['left']);
  let here = true; b = browser(); o = start({ alive: () => here }); here = false; t.mock.timers.tick(200); assert.deepStrictEqual(o.ends, ['left']); assert.ok(b.made[0].calls.includes('abort'));
  b = browser(); o = start(); start(); assert.ok(b.made[0].calls.includes('abort')); assert.strictEqual(o.ends.length, 0);
  b = browser({ local: 'available' }); start({ local: true }); assert.strictEqual(b.made[0].processLocally, true); b = browser({ local: 'available' }); start(); assert.strictEqual(b.made[0].processLocally, false);
  b = browser(); o = start({ local: true }); assert.deepStrictEqual(o.ends, ['unable'], 'local impossible : jamais le service distant à la place'); assert.ok(!b.made[0].calls.includes('start'));
});

test('vie privée : ni envoi, ni stockage, ni journal ; l\'incantation part sans dire comment', () => {
  const src = read('public/js/voiceRite.js'); assert.ok(!/fetch\(|_apiFetch|XMLHttp|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|console\.|MediaRecorder|getUserMedia/.test(src));
  const g = read('public/js/grimoire.js'); assert.deepStrictEqual([...g.matchAll(/cast\((order|steps)?\)/g)].map(m => m[0]).filter(x => x !== 'cast()').sort(), ['cast(order)', 'cast(order)', 'cast(steps)']); assert.match(g, /send\('ritual', \{ page: p\.id, steps \}/);
  for (const l of LANGS) for (const k of Object.keys(UI._test.TXT[l]).filter(x => x.startsWith('v_'))) assert.ok(UI._test.TXT[l][k].length > 3, `${l} ${k}`);
  assert.ok(Object.values(UI._test.TXT).every(t => /DIG!/.test(t.v_remote) && /\{s\}/.test(t.v_remote))); assert.match(read('server/legal.js'), /Voix \(facultatif/);
  const html = read('public/index.html'); assert.ok(html.indexOf('js/voiceRite.js') > 0 && html.indexOf('js/voiceRite.js') < html.indexOf('js/grimoire.js'));
});

test('serveur : formule donnée seulement page assemblée et drapeau ouvert ; œuf, contrôle et unicité inchangés ; OFF réversible ; ouverture unique', () => {
  db.initDb(); for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'village', 'crops', 'creatures', 'creatureExplore', 'training', 'adventures', 'grimoire']) S(m).init(); const c = db.getDb(), GO = { mode: 'public', go: 'GO', note: 'test #293' };
  const u = Number(c.prepare("INSERT INTO users (username, password_hash) VALUES ('voix293', 'x')").run().lastInsertRowid), page = () => G.view(u).pages[0], trial = () => T.view(u).page;
  for (const k of ['inventory', 'creatures', 'grimoire']) previews.updateSettings(k, GO); previews.updateSettings('grimoire_trial', { mode: 'test', note: 'test #293' });
  G.SOURCES.forEach((s, i) => c.prepare("INSERT INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, found_ms) VALUES (?, 'voiles', ?, ?, 'luck', 1, 1)").run(u, `p${i + 1}`, s));
  const open = () => G.applyOpening(G.VOICE_OPENING); assert.deepStrictEqual(open().done, { grimoire_voice: 'public' }); assert.strictEqual(open(), null); assert.strictEqual(page().spoken, null, 'pas avant l\'assemblage');
  G.assemble(u, { page: 'voiles' }); assert.deepStrictEqual(page().spoken, SPOKEN); T.trial.run('assemble', u, { requestId: rid() }); assert.deepStrictEqual(trial().spoken, SPOKEN);
  previews.updateSettings('grimoire_voice', { mode: 'off', note: 'arrêt' }); assert.strictEqual(page().spoken, null); assert.strictEqual(trial().spoken, null); assert.strictEqual(page().state, 'assembled'); assert.strictEqual(open(), null); assert.strictEqual(previews.settings('grimoire_voice').mode, 'off', 'OFF du panel respecté');
  assert.throws(() => G.ritual(u, { page: 'voiles', voice: true, text: SPOKEN.fr }), e => e.code === 'wrong_signs', 'la voix ne prouve rien');
  assert.deepStrictEqual(T.trial.run('ritual', u, { requestId: rid(), steps: STEPS }).result, { cast: true }); assert.strictEqual(trial().spoken, null);
});
