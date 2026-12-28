'use strict';
/**
 * #217 — missions de la semaine : barème et plafonds, tirage (prérequis, prorata, reproductible), attribution unique et figée,
 * progression par les compteurs du serveur, paiement unique dans une seule transaction, semaine précédente, bascule de saison,
 * décision du propriétaire (brouillon conservé), profondeur des missions du jour au lundi, routes HTTP, textes du jeu.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-weekly-217-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const ROOT = path.join(__dirname, '..');
const ADMIN = crypto.randomBytes(24).toString('hex');
const PORT = 3967, BASE = `http://127.0.0.1:${PORT}`;

const db = require('../server/db');
db.initDb();
for (const m of ['blockCatalog', 'missionCatalog', 'upgradeCatalog', 'previews', 'monuments', 'materialSale', 'runes', 'bombs', 'creatures', 'creatureExplore', 'missionsLive', 'weeklyMissions', 'badges']) require(`../server/${m}`).init();
const catalog = require('../server/missionCatalog'), wc = require('../server/weeklyCatalog');
const live = require('../server/missionsLive'), week = require('../server/weeklyMissions');
const monuments = require('../server/monuments');
const conn = () => db.getDb();
for (const k of ['inventory', 'bombs', 'runes']) require('../server/previews').updateSettings(k, { mode: 'public', go: 'GO', note: 'test 217' });   // comme en production

const DAY = 86_400_000;
const S1 = db.getActiveSeason() ?? db.createSeason('Semaine A', '2026-12-28 00:00:00', '2027-01-03 23:59:59', 'active');
conn().prepare("UPDATE seasons SET start_at = '2026-12-28 00:00:00', end_at = '2027-01-03 23:59:59' WHERE id = ?").run(S1.id);
const MON = Date.parse('2026-12-28T08:00:00Z');
let n = 0;
/** Compte ancien : aucun prorata d'inscription. */
const newUser = () => { const id = db.createUser(`hebdo${++n}`, `hebdo${n}@example.invalid`, 'x').id; conn().prepare("UPDATE users SET created_at = '2026-01-01 00:00:00' WHERE id = ?").run(id); return id; };
const save = (u, extra = {}) => { const d = { coins: 100, gems: 2, relicFragments: 0, depth: 1, pickaxeLevel: 8, upgrades: { luck: 4, bag: 5, autodig: 0 }, stats: { blocksDestroyed: 500, chestsFound: 4 }, ...extra }; db.upsertUserSave(u, JSON.stringify(d)); return d; };
const load = u => JSON.parse(db.getUserSave(u).data);
const setManual = (u, v, season = S1.id) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
  ON CONFLICT DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(season, u, v, v);
const setOres = (u, v) => conn().prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:charbon', ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value").run(u, v);
const openAll = () => live.setSettings({ mode: 'on', note: 'test #217' });
const finish = (u, nowMs) => {   // trois jours de jeu, tous les compteurs au-delà des objectifs
  for (let i = 1; i <= 3; i++) {
    setManual(u, 400 * i); setOres(u, 200 * i);
    const d = load(u); d.stats.chestsFound += 30; db.upsertUserSave(u, JSON.stringify(d));
    week.observeSave(u, d, { nowMs: nowMs + (i - 1) * DAY });
  }
};

test('barème : valide, sans pièce ni œuf, plafonds de gemmes et de fragments appliqués', () => {
  const w = wc.normalize(wc.PROPOSAL);
  const all = [...w.missions.flatMap(m => m.bands.flatMap(b => b.reward)), ...w.completion];
  assert.ok(all.every(r => r.kind !== 'coins'), 'aucune pièce au lancement');
  assert.throws(() => wc.normalize({ ...wc.PROPOSAL, completion: [{ kind: 'fragments', qty: 2 }] }), /entier de 1 à 1/);
  const gem = id => ({ ...wc.PROPOSAL.missions[0], id, always: false, bands: [{ fromDepth: 1, target: 1, reward: [{ kind: 'gems', qty: 2 }] }] });
  assert.throws(() => wc.normalize({ ...wc.PROPOSAL, missions: [gem('aa'), gem('bb')] }), /plafond 3/);
  for (const bad of [{ kind: 'egg', qty: 1 }, { kind: 'material', item: 'diamant', qty: 1 }, { kind: 'material', item: 'oeuf_fossile', qty: 1 }, { kind: 'bomb', item: 'bombe_diamant', qty: 1 }]) {
    assert.throws(() => wc.normalize({ ...wc.PROPOSAL, completion: [bad] }), catalog.CatalogError, JSON.stringify(bad));
  }
  for (const m of w.missions) for (const l of ['fr', 'en', 'nl', 'es']) { assert.ok(m.names[l], `${m.id} ${l}`); assert.match(m.descs[l], /\{t\}/); }
  for (const m of w.missions.filter(x => x.image)) assert.ok(fs.existsSync(path.join(ROOT, 'public', m.image)), m.image);
});

test('tirage : reproductible, jamais une activité inaccessible, objectifs atteignables à 20, 100, 250 et 800 m', () => {
  const w = wc.normalize(wc.PROPOSAL);
  for (const p of wc.PROFILES) {
    for (let i = 0; i < 20; i++) {
      const o = { week: i, playerKey: '7', profile: { depth: 1, ...p } }, { missions } = wc.plan(w, o);
      assert.deepStrictEqual(wc.plan(w, o).missions, missions);
      assert.ok(missions.length >= 4 && missions.length <= 5, `${p.id} : ${missions.length}`);
      assert.strictEqual(new Set(missions.map(m => m.id)).size, missions.length);
      for (const m of missions) {
        assert.ok(m.target <= wc.reachable(m.type, { depth: 1, ...p }, w.refBlocks), `${p.id} ${m.id}`);
        if (m.type === 'expeditions') assert.ok(p.facilities.expeditions);
        if (m.type === 'harvests') assert.ok(p.facilities.seeds >= m.target);
        if (m.type === 'crafts') assert.ok(p.facilities.crafts);
      }
    }
  }
  const half = wc.plan(w, { week: 1, playerKey: '7', profile: { depth: 1, ...wc.PROFILES[0] }, ratio: 0.5, daysLeft: 2 }).missions;
  assert.strictEqual(half.find(m => m.id === 'break_manual').target, 30);
  assert.strictEqual(half.find(m => m.id === 'active_days').target, 2, 'jamais plus de jours qu\'il n\'en reste');
});

test('décision du propriétaire : publiée une fois, brouillon en cours conservé et rebasé', () => {
  assert.deepStrictEqual(week.playerView(newUser(), { nowMs: MON }), { live: false });
  openAll();
  const before = catalog.getPublished(), m0 = before.missions[0];
  const art = '/media/icons/e6ec186d6f372206.webp';
  catalog.upsertDraftMission({ ...m0, image: art });
  const draft = catalog.getDraft();
  assert.deepStrictEqual(week.applyOwnerDecisions(undefined, { nowMs: MON }).map(d => d.outcome), ['applied']);
  const pub = catalog.getPublished();
  assert.strictEqual(pub.version, before.version + 1);
  assert.strictEqual(pub.weekly.enabled, true);
  assert.deepStrictEqual(pub.missions, before.missions, 'missions du jour inchangées');
  assert.strictEqual(catalog.getDraft().basedOn, pub.version);
  assert.deepStrictEqual(catalog.getDraft().missions, draft.missions, 'brouillon gardé, non publié');
  catalog.publishWeekly({ ...pub.weekly, enabled: false }, { note: 'coupé' });
  assert.deepStrictEqual(week.applyOwnerDecisions(undefined, { nowMs: MON }), [], 'jamais rejouée après un arrêt dans le panel');
  catalog.publishWeekly(pub.weekly, { note: 'rouvert' });
  conn().prepare('DELETE FROM mission_live_settings WHERE key = ?').run(week.LAUNCH_KEY);
});

test('attribution unique, progression par le serveur, publication sans effet sur la semaine en cours', () => {
  const u = newUser(); save(u); setManual(u, 1000);
  const v = week.playerView(u, { nowMs: MON });
  assert.strictEqual(v.live, true);
  assert.strictEqual(v.endsAt, Date.parse('2027-01-04T00:00:00Z'), 'même fin que la saison officielle');
  assert.ok(v.missions.every(m => m.progress === 0), 'rien de ce qui précède ne compte');
  const pub = catalog.getPublished();
  catalog.publishWeekly({ ...pub.weekly, missions: pub.weekly.missions.map(m => (m.id === 'break_manual' ? { ...m, bands: [{ fromDepth: 1, target: 5, reward: m.bands[0].reward }] } : m)) }, { note: 'autre barème' });
  setManual(u, 1012);
  week.observeSave(u, load(u), { nowMs: MON + 1000 });
  const again = week.playerView(u, { nowMs: MON + 2000 });
  assert.deepStrictEqual(again.missions.map(m => [m.id, m.target]), v.missions.map(m => [m.id, m.target]));
  assert.strictEqual(again.missions.find(m => m.id === 'break_manual').progress, 12);
  assert.strictEqual(again.missions.find(m => m.id === 'active_days').progress, 1, '10 blocs à la main : un jour');
  setManual(u, 3); week.observeSave(u, load(u), { nowMs: MON + 3000 });
  assert.strictEqual(week.playerView(u, { nowMs: MON + 4000 }).missions.find(m => m.id === 'break_manual').progress, 12, 'une baisse ne retire rien');
  assert.throws(() => conn().prepare("UPDATE weekly_mission_weeks SET missions = '[]' WHERE user_id = ?").run(u), /figée/);
  catalog.publishWeekly(pub.weekly, { note: 'retour' });
});

test('paiement : une fois par mission, récompense finale une fois avec la dernière, refus sans crédit', () => {
  const u = newUser(); save(u); setManual(u, 0);
  const v = week.playerView(u, { nowMs: MON }), sid = v.seasonId;
  assert.throws(() => week.claim(u, { slot: 0, seasonId: sid, nowMs: MON }), e => e.code === 'not_done');
  assert.throws(() => week.claim(u, { slot: 0, seasonId: sid, mayWrite: () => false, nowMs: MON }), e => e.code === 'not_controller');
  assert.throws(() => week.claim(u, { slot: 0, seasonId: sid + 99, nowMs: MON }), e => e.code === 'week_over');
  finish(u, MON);
  const now = MON + 2 * DAY + 1000, before = monuments.stockOf('real', u);
  const wood = v.missions.find(m => m.id === 'active_days');
  let bonus = 0;
  for (const m of v.missions) {
    const r = week.claim(u, { slot: m.slot, seasonId: sid, nowMs: now });
    assert.strictEqual(r.replayed, false);
    bonus += r.bonus.length;
    assert.strictEqual(week.claim(u, { slot: m.slot, seasonId: sid, nowMs: now }).replayed, true);
  }
  assert.strictEqual(bonus, 1, 'récompense finale une seule fois');
  assert.strictEqual(load(u).relicFragments, 1);
  assert.strictEqual(load(u).coins, 100);
  assert.strictEqual((monuments.stockOf('real', u).bois ?? 0) - (before.bois ?? 0), wood.reward[0].qty);
  const end = week.playerView(u, { nowMs: now });
  assert.strictEqual(end.completion.earned, true);
  assert.ok(end.missions.every(m => m.claimed));
  assert.throws(() => conn().prepare('UPDATE weekly_mission_claims SET progress = 0 WHERE user_id = ?').run(u), /ajout seul/);
});

test('bascule : nouvelle semaine avec la nouvelle saison, mission terminée encore réclamable une semaine', () => {
  const u = newUser(); save(u); setManual(u, 0);
  const v = week.playerView(u, { nowMs: MON });
  finish(u, MON);
  week.claim(u, { slot: 0, seasonId: v.seasonId, nowMs: MON + 3 * DAY });
  conn().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(S1.id);
  const s2 = db.createSeason('Semaine B', '2027-01-04 00:00:00', '2027-01-10 23:59:59', 'active');
  const next = Date.parse('2027-01-04T00:00:05Z');
  const w = week.playerView(u, { nowMs: next });
  assert.strictEqual(w.seasonId, s2.id);
  assert.ok(w.missions.every(m => m.progress === 0 && !m.claimed));
  assert.strictEqual(w.previous.seasonId, v.seasonId);
  assert.strictEqual(w.previous.missions.length, v.missions.length - 1);
  assert.deepStrictEqual([w.history[0].claimed, w.history[0].total], [1, v.missions.length]);
  assert.strictEqual(week.claim(u, { slot: 1, seasonId: v.seasonId, nowMs: next }).replayed, false);
  assert.throws(() => week.claim(u, { slot: 2, seasonId: v.seasonId, nowMs: Date.parse('2027-01-11T00:00:05Z') }), e => e.code === 'week_over');
  // Compte créé dans la semaine, le dimanche : objectifs réduits au temps restant
  const late = newUser(); save(late); setManual(late, 0, s2.id);
  conn().prepare("UPDATE users SET created_at = '2027-01-10 09:00:00' WHERE id = ?").run(late);
  const l = week.playerView(late, { nowMs: Date.parse('2027-01-10T10:00:00Z') });
  assert.strictEqual(l.missions.find(m => m.id === 'active_days').target, 1);
  assert.ok(l.missions.find(m => m.id === 'break_manual').target <= 10);
});

test('missions du jour : profondeur de la nouvelle saison, plus celle de la saison terminée (28/12)', () => {
  const s = db.getActiveSeason(), at = Date.parse('2027-01-04T07:04:00Z');
  assert.strictEqual(live.effectiveDepth({ depth: 880, seasonStats: { seasonId: S1.id } }, at), 1, 'sauvegarde pas encore remise à 1 m');
  assert.strictEqual(live.effectiveDepth({ depth: 107, seasonStats: { seasonId: s.id } }, at), 107);
  assert.strictEqual(live.effectiveDepth({ depth: 880, seasonStats: { seasonId: s.id } }, Date.parse('2027-01-10T23:10:00Z')), 1, 'lundi 00:10 à Bruxelles : la saison finit dans la journée');
  assert.strictEqual(live.effectiveDepth({ depth: 880, seasonStats: { seasonId: s.id } }, Date.parse('2027-01-10T12:00:00Z')), 880);
});

test('jeu : textes complets dans chaque langue, nombres lisibles, onglet déclaré', () => {
  const W = require('../public/js/weeklyMissions.js');
  const keys = Object.keys(W.TXT.fr).sort();
  for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(Object.keys(W.TXT[l]).sort(), keys, l);
  const src = fs.readFileSync(path.join(ROOT, 'public/js/dailyMissions.js'), 'utf8');
  const D = new Function('GameState', 'Daily', 't', `${src}; return DailyMissions;`)({ dailyMissions: {} }, {}, k => k);
  assert.strictEqual(D._text({ fr: 'Gagner {t} pièces' }, 1500000).replace(/\s/g, ' '), 'Gagner 1 500 000 pièces');
  assert.match(fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8'), /data-disc-node="nav:daily"/);
});

test('routes : session, main sur la partie, réclamations simultanées payées une fois, admin protégé', async (t) => {
  const httpDb = path.join(dir, 'http.sqlite');
  let log = '';
  const start = async () => {
    const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: httpDb, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), RATE_LIMIT: 'off' } });
    server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
    t.after(() => server.kill());
    for (let i = 0; i < 150; i++) { try { await fetch(`${BASE}/api/version`); return; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
    assert.fail(`serveur de test non démarré :\n${log}`);
  };
  await start();
  const client = () => { let cookie = ''; return async (method, url, body, admin) => {
    const res = await fetch(BASE + url, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(admin ? { Authorization: `Bearer ${ADMIN}` } : {}) } });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: res.status, body: await res.json().catch(() => null) };
  }; };
  const adm = client(), pc = client();
  for (const [m, u] of [['PUT', '/api/admin/missions/draft/weekly'], ['POST', '/api/admin/missions/weekly/simulate'], ['GET', '/api/admin/missions/weekly/stats']]) assert.strictEqual((await adm(m, u, m === 'GET' ? undefined : {})).status, 401, u);
  assert.strictEqual((await pc('GET', '/api/me/missions/week')).status, 401);
  const reg = await pc('POST', '/api/register', { username: 'hebdohttp', email: 'hebdohttp@example.invalid', password: 'secret123' });
  assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
  assert.deepStrictEqual((await pc('GET', '/api/me/missions/week')).body, { live: false });

  const view = (await adm('GET', '/api/admin/missions', undefined, true)).body;
  assert.strictEqual((await adm('PUT', '/api/admin/missions/draft/weekly', { weekly: { ...view.week.proposal, count: 99 } }, true)).status, 400);
  const sim = await adm('POST', '/api/admin/missions/weekly/simulate', { weekly: view.week.proposal }, true);
  assert.deepStrictEqual(sim.body.profiles.map(p => p.level), [20, 100, 250, 800]);
  assert.strictEqual((await adm('PUT', '/api/admin/missions/draft/weekly', { weekly: view.week.proposal }, true)).status, 200);
  const d = (await adm('GET', '/api/admin/missions', undefined, true)).body.draft;
  assert.ok(d.changes.some(c => c.kind === 'weekly'));
  assert.strictEqual((await adm('POST', '/api/admin/missions/publish', { note: 'test', basedOn: d.basedOn }, true)).status, 200);
  assert.strictEqual((await adm('PUT', '/api/admin/missions/live', { mode: 'pilot', pilots: ['hebdohttp'] }, true)).status, 200);

  for (const k of ['inventory', 'bombs', 'runes']) assert.strictEqual((await adm('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test 217' }, true)).status, 200, k);
  const id = crypto.randomBytes(9).toString('base64url');
  assert.strictEqual((await pc('POST', '/api/me/play/claim', { controllerId: id })).status, 200);
  const data = { coins: 100, gems: 2, depth: 5, pickaxeLevel: 3, upgrades: {}, stats: { blocksDestroyed: 10, chestsFound: 0 }, lastSaveTime: Date.now() };
  const s1 = await pc('POST', '/api/me/save', { data, baseRevision: null, controllerId: id });
  assert.strictEqual(s1.status, 200, JSON.stringify(s1.body));
  const v = (await pc('GET', '/api/me/missions/week')).body;
  assert.strictEqual(v.live, true, log.slice(-800));
  const Database = require('better-sqlite3'), raw = new Database(httpDb);
  const userId = raw.prepare("SELECT id FROM users WHERE username = 'hebdohttp'").get().id;
  raw.prepare("INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, 500, 500) ON CONFLICT DO UPDATE SET manual_blocks = 500, effective_manual_blocks = 500").run(v.seasonId, userId);
  raw.close();
  const slot = v.missions.find(m => m.id === 'break_manual').slot;
  const other = await pc('POST', '/api/me/missions/week/claim', { slot, seasonId: v.seasonId, controllerId: crypto.randomBytes(9).toString('base64url') });
  assert.deepStrictEqual([other.status, other.body.notController], [409, true]);
  const rs = await Promise.all([1, 2, 3].map(() => pc('POST', '/api/me/missions/week/claim', { slot, seasonId: v.seasonId, controllerId: id })));
  assert.ok(rs.every(r => r.status === 200), JSON.stringify(rs));
  assert.strictEqual(rs.filter(r => !r.body.replayed).length, 1);
  assert.deepStrictEqual(rs[0].body.reward.map(r => [r.kind, r.item]), [['material', 'pierre']]);
  const insp = (await adm('GET', '/api/admin/missions/live/player?username=hebdohttp', undefined, true)).body;
  assert.strictEqual(insp.week.missions[slot].claimed, true);
  assert.strictEqual((await adm('GET', '/api/admin/missions/weekly/stats', undefined, true)).body.weeks[0].claimed, 1);
});
