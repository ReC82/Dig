/**
 * #209 — notifications du téléphone : chiffrement (vecteur de la RFC 8291), signature, adresses acceptées, opt-in strict, transitions
 * uniques, regroupement et limites, heures calmes, résumé hebdomadaire, reprises, appareils morts, séparation des comptes.
 * Base temporaire, horloge figée, transport simulé : aucun envoi réel.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-push-209-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
const T  = require('../server/pushTransport');
const X  = require('../server/pushText');
const push = require('../server/push');
const mods = ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'village', 'iconStudio', 'creatures', 'creatureExplore', 'smelting', 'chestKeys', 'crops', 'news'].map(m => require(`../server/${m}`));
const [, , previews, monuments, , village, , creatures] = mods;

const MIN = 60_000, H = 3_600_000, D = 24 * H;
const T0 = Date.parse('2026-12-28T09:00:00Z');   // lundi 10 h à Bruxelles
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const realNow = Date.now;
let clock = T0, seq = 0, sent = [], answer = () => ({ status: 201 });
const at = ms => { clock = ms; Date.now = () => clock; };
const tick = async (ms = clock) => { at(ms); sent = []; await push.tick(ms); return sent; };

/** Un vrai couple de clés de navigateur. */
function browser(host = 'fcm.googleapis.com') {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh: e, auth, sub: { endpoint: `https://${host}/fcm/send/${rid()}`, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } } };
}
const user = () => Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`p209_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
const ctx = sid => ({ sid, ua: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', site: 'dig.example' });
/** Compte avec un appareil et les catégories voulues, heures calmes coupées sauf demande. */
function on(cats, { quiet = false, uid = user(), sid = rid(), lang = 'fr' } = {}) {
  const b = browser();
  push.subscribe(uid, { subscription: b.sub, lang }, ctx(sid));
  push.setPrefs(uid, { cats: Object.fromEntries(cats.map(k => [k, true])), quiet: { on: quiet } });
  return { uid, sid, b };
}
const works = (uid, ends, level = 1) => Number(c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, work_target, work_started_ms, work_ends_ms) VALUES ('real', ?, 'maison', 12, 12, 4, 4, ?, ?, ?, ?)").run(uid, level, level + 1, clock, ends).lastInsertRowid);
const expedition = (uid, ends, test = 0) => Number(c().prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, ?, 'z', ?, ?, 10, '{}', '{}')").run(rid(), uid, rid(), test, clock, ends).lastInsertRowid);
const smelt = (uid, ends) => Number(c().prepare("INSERT INTO village_smelts (scope, user_id, recipe, output, qty, cost, version, started_ms, ready_ms) VALUES ('real', ?, 'fer', 'lingot', 1, '{}', 1, ?, ?)").run(uid, clock, ends).lastInsertRowid);
const n = (sql, ...a) => c().prepare(sql).get(...a).n;
const delivery = uid => c().prepare('SELECT * FROM push_deliveries WHERE user_id = ? ORDER BY message_id DESC').all(uid);

test.before(() => {
  db.initDb(); for (const m of mods) m.init();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #209' });
  creatures.applyIncubator157(); creatures.applyStarter163(); creatures.applyHoliday168(); creatures.applyEventIncubator168();
  push.init(); push.init();
  push._setTransport({ mode: 'test', available: true, reason: null, send: async (sub, payload, o) => { sent.push({ endpoint: sub.endpoint, payload, ...o }); const r = answer(sub); if (r instanceof Error) throw r; return { retryAfter: null, ...r }; } });
  at(T0);
});
test.beforeEach(() => { answer = () => ({ status: 201 }); c().exec('DELETE FROM push_subscriptions; DELETE FROM push_prefs; DELETE FROM push_watch; DELETE FROM push_events; DELETE FROM push_messages; DELETE FROM push_deliveries;'); push.updateSettings({ enabled: true, off: [], weeklyDay: 7, weeklyHour: 18, gapMinutes: 5, dailyMax: 12 }); });
test.after(() => { Date.now = realNow; });

// ── Transport ─────────────────────────────────────────────────────────────────

/** Déchiffrement indépendant, côté navigateur (RFC 8291 §3, RFC 8188 §2). */
function decrypt(body, priv, auth) {
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), len = body[20], as = body.subarray(21, 21 + len), data = body.subarray(21 + len);
  const e = crypto.createECDH('prime256v1'); e.setPrivateKey(priv);
  const mac = (k, ...x) => crypto.createHmac('sha256', k).update(Buffer.concat(x.map(v => Buffer.from(v)))).digest();
  const ikm = mac(mac(auth, e.computeSecret(as)), 'WebPush: info\0', e.getPublicKey(), as, [1]), prk = mac(salt, ikm);
  const k = mac(prk, 'Content-Encoding: aes128gcm\0', [1]).subarray(0, 16), iv = mac(prk, 'Content-Encoding: nonce\0', [1]).subarray(0, 12);
  const d = crypto.createDecipheriv('aes-128-gcm', k, iv); d.setAuthTag(data.subarray(-16));
  const p = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  assert.strictEqual(rs, 4096); assert.strictEqual(p.at(-1), 2, 'dernier enregistrement');
  return p.subarray(0, -1).toString();
}
test('chiffrement : vecteur de la RFC 8291 (annexe A) et déchiffrement indépendant', () => {
  const b = s => Buffer.from(s, 'base64url');
  const out = T.encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    { privateKey: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: b('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.strictEqual(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  const w = browser(), txt = JSON.stringify({ t: 'Œuf prêt ✓' });
  assert.strictEqual(decrypt(T.encrypt(txt, w.sub.keys), w.ecdh.getPrivateKey(), w.auth), txt);
  assert.notDeepStrictEqual(T.encrypt(txt, w.sub.keys), T.encrypt(txt, w.sub.keys), 'sel et clé neufs à chaque envoi');
  assert.throws(() => T.encrypt('x'.repeat(4000), w.sub.keys));
});

test('signature VAPID vérifiable avec la clé publique ; fichier de clé privé et stable', () => {
  const env = { DB_FILE: path.join('..', '..', path.relative(path.join(__dirname, '..'), path.join(dir, 'vapid'))) };
  T._reset(); const k = T.vapid(env), file = path.join(dir, 'vapid.push-vapid.json');
  assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
  T._reset(); assert.strictEqual(T.vapid(env).publicKey, k.publicKey, 'même clé au redémarrage');
  const h = T.authorization('https://fcm.googleapis.com/fcm/send/abc', { keys: k, subject: 'https://dig.example', nowMs: T0 });
  const [, head, body, sig, pub] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  const p = Buffer.from(pub, 'base64url'), key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
  assert.deepStrictEqual(JSON.parse(Buffer.from(body, 'base64url')), { aud: 'https://fcm.googleapis.com', exp: T0 / 1000 + 12 * 3600, sub: 'https://dig.example' });
  assert.ok(!h.includes(JSON.parse(fs.readFileSync(file)).privateKey));
  T._reset();
});

test('adresses : services officiels seulement, jamais une adresse interne', async () => {
  for (const u of ['https://fcm.googleapis.com/fcm/send/a:b', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/Qx', 'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.ok(T.checkEndpoint(u), u);
  for (const u of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/fcm.googleapis.com', 'https://127.0.0.1/x', 'https://localhost/x',
    'https://notify.windows.com.evil.test/', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com\\@127.0.0.1/', 'https://169.254.169.254/latest', `https://fcm.googleapis.com/${'a'.repeat(2000)}`, 'file:///etc/passwd', '', null, {}]) assert.strictEqual(T.checkEndpoint(u), null, String(u).slice(0, 60));
  for (const ip of ['8.8.8.8', '142.250.75.10', '2a00:1450:4007::200e']) assert.ok(T.isPublicIp(ip), ip);
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.20.1.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', 'x']) assert.ok(!T.isPublicIp(ip), ip);
  await assert.rejects(new Promise((ok, no) => T.safeLookup('localhost', {}, (e, a) => (e ? no(e) : ok(a)))), e => e.code === 'EPUSHADDR');
  const b = browser();
  assert.ok(T.checkKeys(b.sub.keys));
  for (const k of [{}, { ...b.sub.keys, auth: 'abc' }, { ...b.sub.keys, p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url') }, { p256dh: 5, auth: 6 }]) assert.strictEqual(T.checkKeys(k), null);
});

test('envoi réel coupé hors production, sur une copie de base, sous test ou avec DIG_PUSH=0', () => {
  const prod = { NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://dig.example' };
  for (const env of [{}, { NODE_ENV: 'development' }, { ...prod, DB_FILE: 'copie.sqlite' }, { ...prod, DIG_PUSH: '0' }, { ...prod, NODE_TEST_CONTEXT: 'child' }, { ...prod, PUSH_TRANSPORT: 'file', PUSH_OUTBOX_DIR: dir }, { ...prod, PUSH_TRANSPORT: 'off' }]) assert.strictEqual(T.resolveTransport(env).available, false, JSON.stringify(env));
  assert.strictEqual(T.resolveTransport({ PUSH_TRANSPORT: 'file', PUSH_OUTBOX_DIR: dir }).available, true);
});

// ── Consentement ──────────────────────────────────────────────────────────────

test('tout est éteint au départ ; activer un appareil ne coche aucune catégorie', async () => {
  at(T0); const u = user(), v = push.view(u);
  assert.strictEqual(v.enabled, false); assert.ok(Object.values(v.cats).every(x => x === false)); assert.deepStrictEqual(v.devices, []); assert.strictEqual(v.quiet.on, true);
  const b = browser(), r = push.subscribe(u, { subscription: b.sub }, ctx('s'));
  assert.ok(Object.values(r.cats).every(x => x === false)); assert.strictEqual(r.enabled, true);
  assert.strictEqual(r.devices[0].label, 'Chrome · Android'); assert.ok(r.devices[0].current);
  assert.ok(!JSON.stringify(r).includes(b.sub.endpoint) && !JSON.stringify(r).includes(b.sub.keys.auth), 'adresse et clés jamais renvoyées');
  works(u, T0 + H);
  assert.deepStrictEqual(await tick(T0 + 2 * H), []);
  assert.throws(() => push.subscribe(u, { subscription: { ...b.sub, endpoint: 'https://127.0.0.1/x' } }, ctx('s')), e => e.status === 400);
  assert.throws(() => push.setPrefs(u, { cats: { pub: true } }), e => e.status === 400);
  assert.throws(() => push.setPrefs(u, { cats: { egg: 1 } }), e => e.status === 400);
  assert.throws(() => push.setPrefs(u, { quiet: { from: 24 } }), e => e.status === 400);
});

test('catégories choisies sans appareil : rien n\'est envoyé ni accumulé', async () => {
  at(T0); const u = user(); push.setPrefs(u, { enabled: true, cats: { works: true } }); works(u, T0 + H);
  assert.deepStrictEqual(await tick(T0 + 2 * H), []); assert.strictEqual(n('SELECT COUNT(*) n FROM push_events WHERE user_id = ?', u), 0);
});

// ── Événements ────────────────────────────────────────────────────────────────

test('travaux : une notification à la fin, jamais avant, jamais deux ; ce qui était déjà fini à l\'activation est ignoré', async () => {
  at(T0); const u = user(); works(u, T0 - H);
  const a = on(['works'], { uid: u }), id = works(u, T0 + H);
  assert.deepStrictEqual(await tick(T0 + MIN), []);
  assert.deepStrictEqual(await tick(T0 + 59 * MIN), []);
  const m = await tick(T0 + 61 * MIN);
  assert.strictEqual(m.length, 1); assert.strictEqual(m[0].endpoint, a.b.sub.endpoint);
  assert.strictEqual(m[0].payload.t, 'Travaux terminés'); assert.match(m[0].payload.b, /niveau 2 atteint/); assert.strictEqual(m[0].payload.u, `/?go=building-${id}`);
  assert.ok(m[0].ttl > 0 && m[0].ttl <= 4 * 3600);
  assert.ok(!JSON.stringify(m[0].payload).includes('p209_'), 'aucun pseudo sur l\'écran verrouillé');
  for (const k of [2, 60, 600]) assert.deepStrictEqual(await tick(T0 + H + k * MIN), []);
});

test('travaux annulés avant la fin : rien ; déjà vus en jeu depuis longtemps : rien', async () => {
  at(T0); const { uid } = on(['works']), id = works(uid, T0 + H); await tick(T0 + MIN);
  c().prepare('DELETE FROM village_buildings WHERE id = ?').run(id);
  assert.deepStrictEqual(await tick(T0 + 2 * H), []);
  at(T0); const b = on(['works'], { quiet: true }); works(b.uid, T0 + 14 * H); await tick(T0 + MIN);   // fini à minuit, heures calmes
  assert.deepStrictEqual(await tick(T0 + 14 * H + MIN), []);
  c().prepare('UPDATE village_buildings SET level = 2, work_target = NULL, work_started_ms = NULL, work_ends_ms = NULL WHERE user_id = ?').run(b.uid);   // joueur passé dans la nuit
  assert.deepStrictEqual(await tick(T0 + 23 * H), [], 'constaté en jeu : inutile le matin');
});

test('fabrication : sous-option des travaux, coupée seule ; lot récupéré avant l\'envoi : annulé', async () => {
  at(T0); const a = on(['works']), b = on(['works', 'craft']), d = on(['craft']);
  for (const x of [a, b, d]) smelt(x.uid, T0 + H);
  await tick(T0 + MIN);
  const m = await tick(T0 + 61 * MIN);
  assert.deepStrictEqual(m.map(x => x.endpoint), [b.b.sub.endpoint]); assert.strictEqual(m[0].payload.b, 'Tes lingots sont prêts');
  at(T0 + 2 * H); const e = on(['works', 'craft'], { quiet: true }); smelt(e.uid, T0 + 14 * H); await tick(T0 + 2 * H + MIN); await tick(T0 + 14 * H + MIN);
  assert.strictEqual(n("SELECT COUNT(*) n FROM push_events WHERE user_id = ? AND status = 'pending'", e.uid), 1, 'attend la fin des heures calmes');
  c().prepare('UPDATE village_smelts SET collected_ms = ready_ms, claimed_ms = ? WHERE user_id = ?').run(T0 + 15 * H, e.uid);
  assert.deepStrictEqual(await tick(T0 + 23 * H), []); assert.strictEqual(n("SELECT COUNT(*) n FROM push_events WHERE user_id = ? AND status = 'cancelled'", e.uid), 1);
});

test('expédition : retour annoncé sans dévoiler le butin ; essai gratuit exclu', async () => {
  at(T0); const { uid } = on(['return']); expedition(uid, T0 + H, 1); const x = expedition(uid, T0 + H);
  await tick(T0 + MIN); const m = await tick(T0 + 61 * MIN);
  assert.strictEqual(m.length, 1); assert.match(m[0].payload.t, /^Un Digling est rentré/); assert.strictEqual(m[0].payload.u, '/?go=creatures'); assert.ok(x);
});

test('culture mûre : une fois ; récoltée avant l\'envoi : rien', async () => {
  at(T0); const a = on(['return']), b = on(['return'], { quiet: true });
  const plant = (u, px) => c().prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, water_given, grown_ms, since_ms, planted_ms) VALUES ('real', ?, ?, 3, 'ble', 's', 'h', 1, ?, 0, 0, 0, ?, ?)").run(u, px, 13 * H, clock, clock);
  plant(a.uid, 3); plant(b.uid, 3); await tick(T0 + MIN);
  assert.deepStrictEqual((await tick(T0 + 13 * H + MIN)).map(x => x.payload.t), ['Une culture est mûre']);
  assert.deepStrictEqual(await tick(T0 + 13 * H + 20 * MIN), []);
  c().prepare("UPDATE village_crops SET ended_ms = ?, ended = 'harvest' WHERE user_id = ?").run(clock, b.uid);
  assert.deepStrictEqual(await tick(T0 + 23 * H), []);
});

test('incubation : une fois par arrêt, cause claire, reprise puis nouvel arrêt ; prêt une seule fois ; catégories indépendantes', async () => {
  const IN = Date.parse('2026-12-28T08:00:00Z'); at(IN);
  const u = user();
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne']) monuments.adjustStock('real', u, it, 1000, { kind: 'mined' });
  village.buyLand(u, { requestId: rid() }); village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() });
  const e = creatures.processHoliday(u, { nowMs: IN, trigger: 'test' }).uuid, act = (f, x = {}) => creatures[f](u, { eggUuid: e, requestId: rid(), ...x });
  on(['incubation'], { uid: u });
  act('incubate'); act('fuel', { qty: 1 });              // 1 h de chaleur sur 2 h
  assert.deepStrictEqual(await tick(IN + MIN), []);
  let m = await tick(IN + 61 * MIN);
  assert.strictEqual(m.length, 1); assert.strictEqual(m[0].payload.t, 'Ton œuf n\'avance plus'); assert.match(m[0].payload.b, /chaleur/); assert.match(m[0].payload.u, /^\/\?go=building-\d+$/);
  for (const k of [70, 200, 600]) assert.deepStrictEqual(await tick(IN + k * MIN), [], 'même arrêt : silence');
  act('fuel', { qty: 1 }); c().prepare('UPDATE creature_incubations SET fuel_milli = 500 WHERE egg_uuid = ?').run(e); c().prepare('UPDATE creature_incubator_heat SET fuel_milli = 0 WHERE user_id = ?').run(u);   // une demi-heure de chaleur
  assert.deepStrictEqual(await tick(IN + 601 * MIN), [], 'relancé');
  assert.strictEqual((await tick(IN + 640 * MIN)).length, 1, 'nouvel arrêt : nouvelle notification');
  act('fuel', { qty: 3 }); await tick(IN + 641 * MIN);
  assert.deepStrictEqual(await tick(IN + 800 * MIN), [], 'œuf prêt mais catégorie « prêt » non cochée');
  assert.strictEqual(creatures.incubationStates(u, clock)[0].ready, true);
  push.setPrefs(u, { cats: { egg: true } });
  assert.deepStrictEqual(await tick(IN + 801 * MIN), [], 'déjà prêt au moment du choix : pas de rattrapage');
});

test('œuf prêt : annoncé une fois, annulé s\'il a éclos avant l\'envoi ; un arrêt réparé avant l\'envoi ne part pas', async () => {
  const st = new Map(), real = creatures.incubationStates;
  creatures.incubationStates = u => st.get(u) ?? [];
  try {
    at(T0); const egg = o => [{ id: 7, buildingId: 70, building: {}, ready: false, stopped: false, heat: false, care: false, ...o }];
    const a = on(['egg', 'incubation']), b = on(['egg', 'incubation'], { quiet: true });
    st.set(a.uid, egg()); st.set(b.uid, egg()); await tick(T0 + MIN);
    st.set(a.uid, egg({ ready: true }));
    assert.deepStrictEqual((await tick(T0 + H)).map(x => [x.payload.t, x.payload.u]), [['Un œuf est prêt à éclore', '/?go=building-70']]);
    assert.deepStrictEqual(await tick(T0 + 2 * H), []);
    st.set(b.uid, egg({ stopped: true, care: true })); assert.deepStrictEqual(await tick(T0 + 14 * H), [], 'nuit');
    st.set(b.uid, egg()); assert.deepStrictEqual(await tick(T0 + 23 * H), [], 'réparé avant le matin');
    st.set(b.uid, egg({ ready: true })); await tick(T0 + 38 * H); st.set(b.uid, []); assert.deepStrictEqual(await tick(T0 + 47 * H), [], 'déjà éclos');
    st.set(b.uid, egg({ stopped: true, heat: true, care: true })); await tick(T0 + 48 * H);
    assert.deepStrictEqual(sent, [], 'premier état observé : point de départ');
  } finally { creatures.incubationStates = real; }
});

// ── Regroupement et limites ───────────────────────────────────────────────────

test('événements proches réunis ; délai minimal puis maximum par jour', async () => {
  at(T0); const { uid } = on(['works', 'craft', 'return']);
  expedition(uid, T0 + H); expedition(uid, T0 + H); works(uid, T0 + H); smelt(uid, T0 + H + 2 * MIN); await tick(T0 + MIN);
  let m = await tick(T0 + H + MIN);
  assert.strictEqual(m.length, 1); assert.strictEqual(m[0].payload.t, 'Du nouveau dans ton village'); assert.match(m[0].payload.b, /2 Diglings/); assert.match(m[0].payload.b, /Maison/i);
  assert.deepStrictEqual(await tick(T0 + H + 3 * MIN), [], 'moins de 5 min : attend');
  assert.strictEqual((await tick(T0 + H + 7 * MIN)).length, 1);
  push.updateSettings({ dailyMax: 3, gapMinutes: 0 });
  for (let i = 0; i < 4; i++) expedition(uid, T0 + (3 + i) * H);
  await tick(T0 + 2 * H); let k = 0; for (let i = 0; i < 4; i++) k += (await tick(T0 + (3 + i) * H + MIN)).length;
  assert.strictEqual(k, 1, '3 messages au plus en 24 h');
});

test('heures calmes à Bruxelles, plage à cheval sur minuit, événement trop vieux abandonné', async () => {
  const q = { on: true, from: 22, to: 8 }, h = s => push.isQuiet(q, Date.parse(s));
  assert.deepStrictEqual(['2026-12-28T20:59:00Z', '2026-12-28T21:00:00Z', '2026-12-29T06:59:00Z', '2026-12-29T07:00:00Z'].map(h), [false, true, true, false]);
  assert.strictEqual(h('2026-07-01T20:00:00Z'), true, 'heure d\'été'); assert.strictEqual(push.isQuiet({ on: true, from: 13, to: 14 }, Date.parse('2026-12-28T12:30:00Z')), true);
  assert.strictEqual(push.isQuiet({ on: true, from: 8, to: 8 }, T0), false);
  at(T0); const { uid } = on(['return'], { quiet: true }); expedition(uid, T0 + 14 * H); await tick(T0 + MIN);
  assert.deepStrictEqual(await tick(T0 + 14 * H + MIN), []);
  assert.strictEqual((await tick(T0 + 22 * H + MIN)).length, 1, 'livré à 8 h');
  at(T0); const b = on(['return'], { quiet: true }); expedition(b.uid, T0 + 14 * H); await tick(T0 + MIN); await tick(T0 + 14 * H + MIN);
  assert.deepStrictEqual(await tick(T0 + 3 * D), []); assert.strictEqual(n("SELECT COUNT(*) n FROM push_events WHERE user_id = ? AND status = 'expired'", b.uid), 1);
});

// ── Résumé hebdomadaire ───────────────────────────────────────────────────────

const SUN = Date.parse('2027-01-03T17:00:00Z');   // dimanche 18 h à Bruxelles
const fmt = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const item = (title, ms, o = {}) => c().prepare("INSERT INTO news_items (status, source, category, icon, titles, summaries, bodies, publish_at, kind, importance, audience) VALUES (?, 'manual', ?, '•', ?, '{}', '{}', ?, ?, 'minor', ?)")
  .run(o.status ?? 'published', o.category ?? 'update', JSON.stringify({ fr: title, en: `${title} EN` }), fmt(ms), o.kind === undefined ? 'feature' : o.kind, o.audience ?? 'all');

test('résumé : un par semaine, changelog publié seulement, dans la langue de l\'appareil, lien vers la cloche', async () => {
  c().exec("UPDATE news_items SET status = 'draft'"); at(T0);
  const a = on(['weekly']), b = on(['weekly'], { lang: 'en' }), off = on(['works']);
  for (let i = 1; i <= 5; i++) item(`Nouveauté ${i}`, T0 + i * H);
  item('Trop vieille', T0 - 9 * D); item('Brouillon', T0 + H, { status: 'draft' }); item('Bientôt', T0 + H, { kind: null, category: 'soon' }); item('Annonce simple', T0 + H, { kind: null }); item('Future', SUN + H);
  assert.deepStrictEqual(await tick(SUN - MIN), []);
  const m = await tick(SUN + MIN);
  assert.deepStrictEqual(m.map(x => x.endpoint).sort(), [a.b.sub.endpoint, b.b.sub.endpoint].sort()); assert.ok(off);
  const fr = m.find(x => x.endpoint === a.b.sub.endpoint), en = m.find(x => x.endpoint === b.b.sub.endpoint);
  assert.strictEqual(fr.payload.b, '• Nouveauté 5\n• Nouveauté 4\n• Nouveauté 3\n… et 2 autres'); assert.strictEqual(fr.payload.u, '/?go=news'); assert.match(en.payload.b, /Nouveauté 5 EN/);
  for (const k of [2, 60, 700, 3 * 1440]) assert.deepStrictEqual(await tick(SUN + k * MIN), []);
  push.updateSettings({ weeklyDay: 1, weeklyHour: 9 }); item('Lundi', SUN + 2 * H);
  const m2 = await tick(Date.parse('2027-01-04T08:01:00Z'));
  assert.ok(m2.every(x => !/Nouveauté/.test(x.payload.b)), 'horaire changé : rien n\'est répété');
});

test('résumé : aucune nouveauté → aucun envoi ; activé après coup ou serveur arrêté trop longtemps → rien', async () => {
  c().exec("UPDATE news_items SET status = 'draft'"); at(T0); const a = on(['weekly']);
  assert.deepStrictEqual(await tick(SUN + MIN), []);
  item('Tard', SUN - H); assert.deepStrictEqual(await tick(SUN + 13 * H), [], 'plus de 12 h après l\'heure prévue');
  at(SUN + 2 * MIN); const b = on(['weekly']); assert.deepStrictEqual((await tick(SUN + 5 * MIN)).filter(x => x.endpoint === b.b.sub.endpoint), []); assert.ok(a);
});

test('créneau : heure de Bruxelles stable à travers les changements d\'heure', () => {
  const s = { weeklyDay: 7, weeklyHour: 18 }, slot = x => new Date(push.weeklySlot(Date.parse(x), s).slot).toISOString();
  assert.strictEqual(slot('2027-03-27T12:00:00Z'), '2027-03-21T17:00:00.000Z'); assert.strictEqual(slot('2027-03-28T20:00:00Z'), '2027-03-28T16:00:00.000Z'); assert.strictEqual(slot('2027-10-31T20:00:00Z'), '2027-10-31T17:00:00.000Z');
  assert.strictEqual(push.weeklySlot(Date.parse('2027-01-03T18:00:00Z'), s).week, '2026-12-28');
});

// ── Envoi, reprises, appareils ────────────────────────────────────────────────

test('échec passager : nouveaux essais limités et espacés ; abonnement mort : retiré', async () => {
  at(T0); const a = on(['return']); expedition(a.uid, T0 + H); await tick(T0 + MIN);
  answer = () => ({ status: 503 });
  let t = T0 + H + MIN, k = (await tick(t)).length; for (let i = 0; i < 60; i++) k += (await tick(t += MIN)).length;
  assert.strictEqual(k, 4); assert.strictEqual(delivery(a.uid)[0].status, 'failed'); assert.strictEqual(push.view(a.uid).devices.length, 1);
  for (const code of [404, 410]) {
    at(T0); const b = on(['return']); expedition(b.uid, T0 + H); await tick(T0 + MIN); answer = s => ({ status: s.endpoint === b.b.sub.endpoint ? code : 201 });
    await tick(T0 + H + MIN); assert.deepStrictEqual(push.view(b.uid).devices, [], String(code)); assert.strictEqual(push.prefs(b.uid).cats.return, true, 'choix gardés');
  }
  at(T0); const d = on(['return']); expedition(d.uid, T0 + H); await tick(T0 + MIN); answer = () => Object.assign(new Error('x'), { code: 'ECONNRESET' });
  await tick(T0 + H + MIN); assert.strictEqual(delivery(d.uid)[0].status, 'pending'); answer = () => ({ status: 429, retryAfter: 600 });
  await tick(T0 + H + 3 * MIN); assert.strictEqual(delivery(d.uid)[0].next_ms, T0 + H + 13 * MIN, 'Retry-After respecté'); answer = () => ({ status: 201 });
  assert.strictEqual((await tick(T0 + H + 14 * MIN)).length, 1);
});

test('arrêt du serveur pendant un envoi : jamais de doublon ; événements en attente conservés', async () => {
  at(T0); const a = on(['return']); expedition(a.uid, T0 + H); await tick(T0 + MIN); at(T0 + H + MIN);
  push.scan(a.uid, clock); push.compose(a.uid, clock); c().prepare("UPDATE push_deliveries SET status = 'sending'").run();
  clearInterval(push.start(1e8)); assert.deepStrictEqual(await tick(T0 + H + 2 * MIN), []); assert.strictEqual(delivery(a.uid)[0].status, 'failed');
  expedition(a.uid, T0 + 2 * H); await tick(T0 + H + 10 * MIN); push.scan(a.uid, T0 + 2 * H + 1); clearInterval(push.start(1e8));
  assert.strictEqual((await tick(T0 + 2 * H + MIN)).length, 1);
});

test('plusieurs appareils : chacun une fois ; retirer l\'un ne touche pas l\'autre ; essai sur le seul appareil demandé', async () => {
  at(T0); const a = on(['return']), b2 = browser('updates.push.services.mozilla.com'); push.subscribe(a.uid, { subscription: b2.sub, lang: 'nl' }, ctx('autre'));
  push.subscribe(a.uid, { subscription: b2.sub, lang: 'nl' }, ctx('autre')); assert.strictEqual(push.view(a.uid).devices.length, 2, 'réactiver ne duplique pas');
  expedition(a.uid, T0 + H); await tick(T0 + MIN); const m = await tick(T0 + H + MIN);
  assert.strictEqual(m.length, 2); assert.match(m.find(x => x.endpoint === b2.sub.endpoint).payload.t, /terug van het verzamelen/);
  sent = []; await push.sendTest(a.uid, { endpoint: b2.sub.endpoint }); assert.deepStrictEqual(sent.map(x => x.endpoint), [b2.sub.endpoint]);
  await assert.rejects(push.sendTest(user(), { endpoint: b2.sub.endpoint }), e => e.status === 404);
  push.unsubscribe(a.uid, { id: push.view(a.uid, { endpoint: b2.sub.endpoint }).devices.find(d => d.current).id });
  expedition(a.uid, T0 + 3 * H); await tick(T0 + 2 * H); assert.deepStrictEqual((await tick(T0 + 3 * H + MIN)).map(x => x.endpoint), [a.b.sub.endpoint]);
});

test('compte suivant sur le même appareil : l\'ancien ne reçoit plus rien ; retrait impossible par un autre compte', async () => {
  at(T0); const a = on(['return']), b = user(), id = push.view(a.uid).devices[0].id;
  push.unsubscribe(b, { id }); push.unsubscribe(b, { endpoint: a.b.sub.endpoint }); assert.strictEqual(push.view(a.uid).devices.length, 1);
  assert.throws(() => push.renew(b, { oldEndpoint: a.b.sub.endpoint, subscription: browser().sub }, ctx('z')), e => e.status === 404);
  expedition(a.uid, T0 + H); await tick(T0 + MIN);
  push.subscribe(b, { subscription: a.b.sub }, ctx('s2'));
  assert.deepStrictEqual(await tick(T0 + H + MIN), []); assert.deepStrictEqual(push.view(a.uid).devices, []); assert.strictEqual(push.view(b).devices.length, 1); assert.ok(Object.values(push.prefs(b).cats).every(x => !x));
  assert.deepStrictEqual(push.check(a.uid, { endpoint: a.b.sub.endpoint }, ctx('s3')), { known: false }); assert.deepStrictEqual(push.view(b).devices, [], 'compte différent au chargement : retiré');
});

test('déconnexion, mot de passe, compte supprimé, interrupteur : plus aucun envoi, sans rattrapage', async () => {
  at(T0); const a = on(['return']), p = on(['return'], { sid: 'garde' }), other = browser(), g = on(['return']), o = on(['return']), ad = on(['return']);
  push.subscribe(p.uid, { subscription: other.sub }, ctx('autre-session'));
  for (const x of [a, p, g, o, ad]) expedition(x.uid, T0 + H); await tick(T0 + MIN);
  assert.strictEqual(push.revokeSession(a.sid), 1); assert.strictEqual(push.revokeSession(null), 0);
  db.setUserPassword(p.uid, 'y'); push.keepSession(p.uid, 'garde');
  c().prepare('DELETE FROM users WHERE id = ?').run(g.uid);
  push.setPrefs(o.uid, { enabled: false });
  const m = await tick(T0 + H + MIN);
  assert.deepStrictEqual(m.map(x => x.endpoint).sort(), [p.b.sub.endpoint, ad.b.sub.endpoint].sort());
  push.setPrefs(o.uid, { enabled: true }); assert.deepStrictEqual(await tick(T0 + H + 9 * MIN), [], 'rallumé : pas de rattrapage');
  // session fermée ailleurs (mot de passe changé par un lien e-mail) : comparé au moment de l'envoi
  at(T0 + 2 * H); expedition(p.uid, T0 + 3 * H); await tick(T0 + 2 * H + MIN); db.setUserPassword(p.uid, 'z'); assert.deepStrictEqual(await tick(T0 + 3 * H + MIN), []); assert.deepStrictEqual(push.view(p.uid).devices, []);
  // arrêt admin
  at(T0 + 4 * H); expedition(ad.uid, T0 + 5 * H); await tick(T0 + 4 * H + MIN); push.updateSettings({ enabled: false });
  assert.deepStrictEqual(await tick(T0 + 5 * H + MIN), []); assert.strictEqual(push.view(ad.uid).available, false); assert.strictEqual(push.view(ad.uid).publicKey, null);
  push.updateSettings({ enabled: true }); assert.deepStrictEqual(await tick(T0 + 5 * H + 2 * MIN), []);
  expedition(ad.uid, T0 + 7 * H); await tick(T0 + 6 * H); push.updateSettings({ off: ['return'] }); assert.deepStrictEqual(await tick(T0 + 7 * H + MIN), []);
  assert.throws(() => push.updateSettings({ off: ['x'] }), e => e.status === 400); assert.throws(() => push.updateSettings({ weeklyHour: 24 }), e => e.status === 400);
});

test('renouvellement par le navigateur, appareil oublié, vue admin sans donnée personnelle', async () => {
  at(T0); const a = on(['return']), nb = browser(); push.renew(a.uid, { oldEndpoint: a.b.sub.endpoint, subscription: nb.sub }, ctx(a.sid));
  expedition(a.uid, T0 + H); await tick(T0 + MIN); assert.deepStrictEqual((await tick(T0 + H + MIN)).map(x => x.endpoint), [nb.sub.endpoint]);
  const v = push.adminView(), txt = JSON.stringify(v); assert.strictEqual(v.devices, 1); assert.strictEqual(v.cats.find(x => x.key === 'return').accounts, 1);
  assert.ok(v.cats.find(x => x.key === 'return').stats.delivered >= 1); assert.ok(!/https:\/\/fcm|p209_|endpoint|p256dh/.test(txt)); assert.ok(v.nextWeekly);
  await tick(T0 + 95 * D); assert.strictEqual(n('SELECT COUNT(*) n FROM push_subscriptions'), 0, 'non revu depuis 90 jours');
});

test('textes : 5 langues complètes, courts, nom collectif réglable', () => {
  const kinds = [{ kind: 'stop', heat: true, care: true, building: 1 }, { kind: 'ready', building: 1 }, { kind: 'building', names: { fr: 'Maison' }, level: 2, building: 1 }, { kind: 'forge' }, { kind: 'parcel' }, { kind: 'smelt' }, { kind: 'leather' }, { kind: 'key' }, { kind: 'expedition' }, { kind: 'training' }, { kind: 'crop' }];
  for (const l of X.LANGS) {
    assert.deepStrictEqual(Object.keys(X.TXT[l]), Object.keys(X.TXT.fr), l);
    for (const set of [...kinds.map(k => [k]), ...kinds.map(k => [k, k]), kinds]) { const r = X.render({ id: 1, kind: 'activity' }, set, l); assert.ok(r.t && r.b && r.t.length < 70 && !/undefined|\{|\[object/.test(r.t + r.b), `${l} ${JSON.stringify(r)}`); assert.match(r.u, /^\/\?go=[a-z]+(-\d+)?$/); }
  }
  assert.strictEqual(X.render({ id: 1, kind: 'activity' }, [{ kind: 'expedition' }], 'en', { singular: { fr: 'Bidule', en: 'Thingy' }, plural: {} }).t, 'A Thingy is back from gathering');
  assert.strictEqual(X.lang('de'), 'fr'); assert.strictEqual(X.lang('nl-BE'), 'nl');
});
