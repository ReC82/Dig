/**
 * #140 — Séparation DEV / PROD : environnement déclaré (aucun changement sans DIG_ENV), garde-fous DEV, code à usage unique, lot exhaustif de
 * tickets, fichiers GitHub sans déclenchement automatique, reprise d'une partie d'invité, aucun domaine en dur, test de charge jamais contre le jeu réel.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const os     = require('os');
const { spawnSync, execFileSync } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const E = require('../server/deployEnv');
const T = require('../deploy/vps/totp');
const L = require('../scripts/release/lot');
const M = require('../public/js/originMove');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('sans DIG_ENV : environnement et pages strictement inchangés', () => {
  const env = { NODE_ENV: 'production', DB_FILE: 'dig.sqlite' }, before = { ...env };
  assert.strictEqual(E.apply(env), null); assert.deepStrictEqual(env, before);
  const raw = read('public/index.html'); assert.strictEqual(E.html(raw, env), raw); assert.ok(!E.fakeAiAllowed(env)); assert.ok(E.fakeAiAllowed({ NODE_ENV: 'test' }));
});

test('DEV : aucun e-mail, notification ni IA réels, même si la configuration les demande ; base des joueurs refusée', () => {
  const env = { DIG_ENV: 'dev', NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://dev.exemple.test', DB_FILE: 'dev.sqlite', MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'smtp.exemple.test', MAIL_FROM: 'a@exemple.test', SEASON_MAIL_TRANSPORT: 'auto', PUSH_TRANSPORT: 'auto', CONTEST_REAL_PRIZES: '1' };
  E.apply(env);
  assert.strictEqual(require('../server/mailer').createMailer(env).enabled, false);
  assert.strictEqual(require('../server/seasonMail').resolveTransport(env).available, false);
  assert.strictEqual(require('../server/pushTransport').resolveTransport(env).available, false);
  assert.strictEqual(env.DIG_AI_FAKE, '1'); assert.ok(E.fakeAiAllowed(env)); assert.ok(!('CONTEST_REAL_PRIZES' in env)); assert.strictEqual(env.SOCIAL_ORIGINS, 'https://dev.exemple.test'); assert.strictEqual(env.CANONICAL_HOST, 'dev.exemple.test');
  const page = E.html(read('public/index.html'), env); assert.match(page, /dig-dev-banner/); assert.doesNotMatch(page, /lodygames/);
  for (const DB_FILE of [undefined, 'dig.sqlite', '/ailleurs/dig.sqlite']) assert.throws(() => E.apply({ DIG_ENV: 'dev', PUBLIC_BASE_URL: 'https://dev.exemple.test', DB_FILE }), /dig\.sqlite/);
});

test('PROD : adresse https obligatoire, autre base et IA simulée refusées, aucun ancien domaine ni bandeau dans la page', () => {
  const ok = { DIG_ENV: 'production', NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://exemple.test/', DIG_PREVIOUS_ORIGINS: 'https://ancien.test, https://ancien2.test/' };
  for (const bad of [{ PUBLIC_BASE_URL: '' }, { PUBLIC_BASE_URL: 'http://exemple.test' }, { PUBLIC_BASE_URL: 'https://exemple.test/jeu' }, { DB_FILE: 'dev.sqlite' }, { DIG_AI_FAKE: '1' }, { DIG_ENV: 'prod' }, { DIG_PREVIOUS_ORIGINS: 'https://exemple.test' }, { DIG_PREVIOUS_ORIGINS: '"><script>' }]) assert.throws(() => E.apply({ ...ok, ...bad }));
  const ia = { ...ok, DIG_OPENAI_CONFIG: '/etc/hostname' }; E.apply(ia); assert.throws(() => require('../tools/icons/openai-images').loadConfig(ia.DIG_OPENAI_CONFIG), /ENOENT/);   // aucune IA en PROD
  E.apply(ok); const page = E.html(read('public/index.html'), ok);
  assert.match(page, /<link rel="canonical" href="https:\/\/exemple\.test\/">/); assert.doesNotMatch(page, /lodygames|dig-dev-banner/); assert.match(page, /content="https:\/\/ancien\.test https:\/\/ancien2\.test"/); assert.ok(page.indexOf('originMove.js') < page.indexOf('js/main.js'));
});

test('code à usage unique : valeurs de la norme, une seule utilisation, fenêtre de 5 min, blocage après 5 refus', () => {
  const s = T.encode(Buffer.from('12345678901234567890')); assert.deepStrictEqual([59, 1111111109, 2000000000].map(t => T.codeAt(s, Math.floor(t / 30))), ['287082', '081804', '279037']);   // RFC 6238, annexe B
  const now = 2_000_000_000_000, c = Math.floor(now / 30000); let r = T.check(s, {}, T.codeAt(s, c - 3), now); assert.ok(r.ok);
  assert.ok(!T.check(s, r.state, T.codeAt(s, c - 3), now).ok, 'rejeu'); assert.ok(!T.check(s, r.state, T.codeAt(s, c - 4), now).ok, 'plus ancien'); assert.ok(T.check(s, r.state, T.codeAt(s, c), now).ok);
  assert.ok(!T.check(s, {}, T.codeAt(s, c - 11), now).ok, 'périmé'); assert.ok(!T.check(s, {}, T.codeAt(s, c + 2), now).ok);
  let st = {}; for (let i = 0; i < 5; i++) st = T.check(s, st, 'abc', now).state; assert.ok(!T.check(s, st, T.codeAt(s, c), now).ok, 'bloqué même avec le bon code'); assert.ok(T.check(s, st, T.codeAt(s, c + 31), now + 15 * 60_000 + 30_000).ok);
});

test('lot : ticket présent non annoncé, annoncé mais absent, code sans ticket ou base non contenue → refus', () => {
  const dir = makeTmpDir('dig-lot-140-'), g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (f, m) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.appendFileSync(path.join(dir, f), 'x\n'); g('add', '-A'); g('commit', '-qm', m); return g('rev-parse', 'HEAD'); };
  const lot = (...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/release/lot.js'), ...a], { cwd: dir, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  g('init', '-q', '-b', 'main'); const base = commit('a.js', 'départ'); commit('b.js', 'feat: b (#11)'); commit('docs/r.md', 'docs: rapport'); const head = commit('c.js', 'fix: c (#12)');
  assert.strictEqual(lot('--base', base, '--head', head, '--tickets', '11, #12')[0], 0);
  const m = lot('--base', base, '--head', head, '--tickets', '12'); assert.strictEqual(m[0], 1); assert.match(m[1], /NON VALIDÉS mais présents : #11/);
  assert.match(lot('--base', base, '--head', head, '--tickets', '11 12 13')[1], /absents : #13/);
  const o = commit('d.js', 'bricole'); assert.strictEqual(lot('--base', base, '--head', o, '--tickets', '11 12')[0], 1); assert.strictEqual(lot('--base', head, '--head', base, '--tickets', '')[0], 1);
  assert.match(lot('--base', base, '--head', o, '--pick', '12')[1], new RegExp(`cherry-pick -x ${head.slice(0, 10)}`)); assert.deepStrictEqual(L.ticketsOf('Merge (#12, #15) — x#'), [12, 15]);
});

test('GitHub : la mise en production ne part que d\'un lancement manuel, dans l\'environnement protégé ; les archives ne mettent rien en ligne', () => {
  for (const f of ['release-candidate.yml', 'promote-prod.yml']) { const y = read(`.github/workflows/${f}`), on = y.slice(y.indexOf('\non:'), y.indexOf('\npermissions:')); assert.match(on, /workflow_dispatch/); assert.doesNotMatch(on, /push|schedule|pull_request|workflow_run|repository_dispatch/, f); }
  const p = read('.github/workflows/promote-prod.yml'); assert.match(p, /environment: production/); assert.match(p, /add-mask/); assert.doesNotMatch(p, /code: \$\{\{|CODE: \$\{\{/, 'code jamais en clair dans le journal');
  for (const f of fs.readdirSync(path.join(ROOT, '.github/workflows')).filter(x => x !== 'promote-prod.yml')) assert.doesNotMatch(read(`.github/workflows/${f}`), /PROD_DEPLOY_KEY|environment: production/, f);
});

test('scripts : syntaxe, aucun domaine réel en dur, options dangereuses refusées, simulation sans écriture', () => {
  for (const f of ['deploy/vps/install.sh', 'deploy/vps/dig-release', 'deploy/vps/dig-release-ssh', 'deploy/vps/dig-watch', 'scripts/release/migrate-data.sh', 'scripts/release/build-artifact.sh']) {
    assert.strictEqual(spawnSync('bash', ['-n', f], { cwd: ROOT }).status, 0, f); assert.doesNotMatch(read(f), /lodygames|lodylands|play-dig/, f);
  }
  const inst = (...a) => spawnSync('bash', ['deploy/vps/install.sh', ...a], { cwd: ROOT, encoding: 'utf8' });
  for (const a of [['--role', 'production', '--domain', 'x.test', '--shared-host'], ['--role', 'dev', '--domain', 'x.test'], ['--role', 'prod', '--domain', 'x.test'], ['--role', 'production', '--domain', 'x;rm'], ['--role', 'production', '--domain', 'x.test', '--tls', 'certbot']]) assert.strictEqual(inst(...a).status, 2, a.join(' '));
  const d = inst('--role', 'dev', '--instance', 'dig-dev', '--domain', 'dev.exemple.test', '--shared-host', '--dry-run'); assert.strictEqual(d.status, 0, d.stderr); assert.doesNotMatch(d.stdout, /apt-get|ufw|sshd/); assert.ok(!fs.existsSync('/etc/dig-dev'));
  const ssh = c => spawnSync('bash', ['deploy/vps/dig-release-ssh'], { cwd: ROOT, encoding: 'utf8', env: { PATH: '/nonexistent:/usr/bin:/bin', SSH_ORIGINAL_COMMAND: c } });
  for (const c of ['bash', 'status; id', 'deploy rc-20270102-abcdef0 x 123456', `deploy rc-20270102-abcdef0 ${'a'.repeat(64)}`, `deploy-file /tmp/a ${'a'.repeat(64)}`, 'rollback', 'rollback 123456\nid']) assert.match(ssh(c).stderr, /commande refusée/, c);
});

test('invité : partie reprise une seule fois depuis l\'ancienne adresse, jamais par-dessus une partie existante ni depuis un autre site', () => {
  const store = init => { const m = new Map(Object.entries(init || {})); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
  const hash = d => `#move=${encodeURIComponent(JSON.stringify(d))}`, good = { dig_save_v1: '{"depth":12,"n":"é"}', dig_lang: 'nl', autre: 'x' }, base = { hash: hash(good), referrer: 'https://ancien.test/', origins: ['https://ancien.test'] };
  const s = store(); assert.ok(M.accept({ ...base, storage: s })); assert.deepStrictEqual([...s.m], [['dig_save_v1', good.dig_save_v1], ['dig_lang', 'nl']]);
  const kept = store({ dig_save_v1: '{"depth":99}' }); assert.ok(!M.accept({ ...base, storage: kept })); assert.strictEqual(kept.getItem('dig_save_v1'), '{"depth":99}');
  for (const o of [{ referrer: 'https://pirate.test/' }, { referrer: '' }, { hash: '#move=%7B' }, { hash: hash({ dig_save_v1: '[]' }) }, { hash: hash({ dig_lang: 'fr' }) }, { hash: '#autre' }]) { const e = store(); assert.ok(!M.accept({ ...base, ...o, storage: e })); assert.strictEqual(e.m.size, 0); }
  const old = read('deploy/vps/old-domain/index.html'); for (const k of M.KEYS) assert.ok(old.includes(`'${k}'`), k); assert.doesNotMatch(old, /removeItem|clear\(/);
});

test('test de charge : refuse toute adresse autre que cette machine, et la base des joueurs', () => {
  for (const u of ['https://dig.lodygames.com', 'https://exemple.test', 'http://10.0.0.1']) assert.strictEqual(spawnSync(process.execPath, ['tools/load/run.js', '--url', u], { cwd: ROOT }).status, 2, u);
  assert.notStrictEqual(spawnSync(process.execPath, ['tools/load/seed.js'], { cwd: ROOT, env: { ...process.env, DB_FILE: 'dig.sqlite' } }).status, 0);
  assert.strictEqual(spawnSync('bash', ['tools/load/bench.sh'], { cwd: ROOT, env: { PATH: process.env.PATH } }).status, 2);
});

test('enrôlement du serveur : clé publique seulement, moteur de base déclaré', () => {
  const sh = (...a) => spawnSync('bash', a, { cwd: ROOT, encoding: 'utf8' });
  assert.strictEqual(sh('deploy/vps/enroll.sh').status, 2);
  assert.doesNotMatch(read('deploy/vps/enroll.sh'), /play-dig|lodygames/);
  const pg = sh('deploy/vps/install.sh', '--role', 'production', '--domain', 'play.example.test', '--db', 'postgres', '--dry-run');
  assert.strictEqual(pg.status, 2); assert.match(pg.stderr, /#303/);
  assert.match(read('deploy/vps/install.sh'), /DRY\$SOCLE\$MAINT" == 000[\s\S]{0,900}"\$DB" != sqlite \|\| "\$\{DIG_BENCH_SQLITE:-\}" == machine-jetable \]\] \|\| die/, 'jamais de PROD ouverte sur SQLite');
});

test('étape maintenance : options incohérentes refusées, page neutre sans script ni jeu, ports web ouverts avant la demande de certificat', () => {
  const inst = (...a) => spawnSync('bash', ['deploy/vps/install.sh', '--domain', 'play.example.test', ...a], { cwd: ROOT, encoding: 'utf8' });
  for (const a of [['--role', 'production', '--maintenance'], ['--role', 'production', '--maintenance', '--socle'], ['--role', 'production', '--maintenance', '--tls', 'certbot'], ['--role', 'dev', '--instance', 'dig-dev', '--maintenance', '--tls', 'selfsigned']]) assert.strictEqual(inst(...a).status, 2, a.join(' '));
  const page = read('deploy/vps/maintenance/index.html'); assert.doesNotMatch(page, /<script|https?:|lodygames|play-dig/); for (const l of ['fr', 'en', 'nl', 'es']) assert.match(page, new RegExp(`lang="${l}"`));
  const s = read('deploy/vps/install.sh'); assert.ok(s.indexOf('80/tcp 443/tcp; do run ufw') > 0 && s.indexOf('80/tcp 443/tcp; do run ufw') < s.indexOf('certbot certonly'));
  for (const f of ['deploy/vps/restore-drill.sh', 'tools/load/bench-vps.sh']) { assert.strictEqual(spawnSync('bash', ['-n', f], { cwd: ROOT }).status, 0, f); assert.strictEqual(spawnSync('bash', [f], { cwd: ROOT }).status, 2, f); assert.doesNotMatch(read(f), /lodygames|play-dig/, f); }
});

test('cloud-init désactivé : admis seulement si l\'hébergeur ne présente plus sa configuration, toute autre raison signalée', () => {
  const why = (files, marker = false, cmdline = 'quiet') => { const d = makeTmpDir('dig-ci-140-'); for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(d, k), v); fs.writeFileSync(path.join(d, 'cmdline'), cmdline); if (marker) fs.writeFileSync(path.join(d, 'marker'), '');
    return spawnSync('python3', ['-c', "import runpy,sys;d=sys.argv[1];print(runpy.run_path('deploy/vps/cloud-init-fix.py')['disabled_why'](d,d+'/marker',d+'/cmdline'))", d], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); };
  const log = rc => ({ disabled: '', 'cloud-init-generator.log': `checking for datasource\nds-identify rc=${rc}\n` });
  assert.deepStrictEqual([why({ enabled: '' }), why(log(1)), why(log(2)), why(log(1), true), why(log(1), false, 'ro cloud-init=disabled'), why({ disabled: '' })], ['None', 'source', 'inconnu', 'fichier', 'noyau', 'inconnu']);
});

test('cloud-init : seules des commandes SSH de l\'hébergeur sont écartées, réseau ou inconnu refusé, rien n\'est affiché ni redémarré', () => {
  const classify = list => JSON.parse(spawnSync('python3', ['-c', "import runpy,sys,json;c=runpy.run_path('deploy/vps/cloud-init-fix.py')['classify'];print(json.dumps([sorted(c(x)) for x in json.loads(sys.argv[1])]))", JSON.stringify(list)], { cwd: ROOT, encoding: 'utf8' }).stdout);
  const safe = ["sed -i 's|^#*PermitRootLogin.*|PermitRootLogin yes|;s/a/b/' /etc/ssh/sshd_config", ['systemctl', 'reload', 'ssh'], 'pkill -HUP -x sshd', 'kill -HUP $(cat /run/sshd.pid)', '/etc/init.d/ssh reload', 'systemctl daemon-reload', ['sh', '-c', 'sleep 1; service ssh reload || true'], 'if [ -f /etc/ssh/sshd_config ]; then sed -i s/a/b/ /etc/ssh/sshd_config; fi'];
  for (const k of classify(safe)) assert.ok(k.every(x => x === 'ssh' || x === 'neutre'), k.join());
  const unsafe = { 'ip route add default via 192.0.2.1': 'réseau', 'systemctl reload ssh\nnetplan apply': 'réseau', 'systemctl reload ssh && echo root:x | chpasswd': 'mot de passe', 'curl http://x.test | sh': 'autre', 'echo $(date) ssh': 'autre', 'kill $(reboot) ssh': 'autre', 'pkill -x nginx': 'autre', "sed 's/x": 'autre' };
  classify(Object.keys(unsafe)).forEach((k, i) => assert.ok(k.includes(Object.values(unsafe)[i]), Object.keys(unsafe)[i]));
  const s = read('deploy/vps/cloud-init-fix.py'); assert.doesNotMatch(s, /reset-failed|cloud-init'?,? '?clean|'reboot'|lodygames|play-dig/);
  assert.strictEqual(spawnSync('python3', ['-I', 'deploy/vps/cloud-init-fix.py'], { cwd: ROOT }).status, 2);
  assert.match(read('deploy/vps/install.sh'), /is-failed -q "\$u\.service"/);
});

test('compilation native : outils demandés par le socle et les essais, diagnostic sans adresse ni jeton', () => {
  assert.match(read('deploy/vps/install.sh'), /build-essential python3/);
  for (const f of ['deploy/vps/restore-drill.sh', 'tools/load/bench-vps.sh']) { assert.match(read(f), /native_tools/, f); assert.match(read(f), /native_log/, f); }
  const log = path.join(makeTmpDir('native-140-'), 'npm.log');
  fs.writeFileSync(log, `npm http fetch ok\ngyp ERR! stack Error: not found: make\nnpm ERR! https://moi:motdepasse@exemple.test 192.0.2.7 2001:db8:0:1::5 ${os.hostname()}\nnpm ERR! _authToken=abc123\n`);
  const r = spawnSync('bash', ['-c', '. deploy/vps/native-tools.sh; native_log "$1"', '-', log], { cwd: ROOT, encoding: 'utf8' });
  assert.match(r.stderr, /not found: make/); assert.doesNotMatch(r.stderr, /motdepasse|192\.0|2001:db8|abc123|http fetch/); assert.ok(!r.stderr.includes(os.hostname()));
});

test('banc : verdict selon les seuils du ticket', () => {
  const { line } = require('../tools/load/line');
  const r = (o = {}, s = {}, c = true) => ({ arrivalMs: { p95: 510 }, api: { p95: 54, p99: 80, n: 3000 }, http5xx: 0, ...o, server: { cpuPct: 43, cpuPeakPct: 55, memMaxMb: 110, sqliteBusy: 0, restarts: 0, ...s }, check: { ok: c } });
  assert.ok(line(r(), 150, 60, 2).ok); assert.match(line(r(), 150, 60, 2).text, /^150 60 \| 54 \| 80 \| 0 \| 3000 \| 43\/55 \| 110 \| 2 \| intacte \| 0\.5 \| tenu$/);
  for (const [x, why] of [[r({ api: { p95: 300, p99: 400, n: 3000 } }), /lent/], [r({ api: { p95: null, p99: null, n: 0 } , http5xx: 1 }), /5xx/], [r({ http5xx: 3 }), /5xx/], [r({}, { cpuPct: 71 }), /processeur/], [r({}, { sqliteBusy: 1 }), /occupé/], [r({}, {}, false), /base/]]) { const l = line(x, 1, 1, 0); assert.ok(!l.ok); assert.match(l.text, why); }
  assert.ok(!line(r(), 1, 1, 0, false).ok);
});
