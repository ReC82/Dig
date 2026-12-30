/**
 * Parcours réel #270 — compte de recette fictif : la section de Paramètres n'existe que pour lui ; deux appareils ; formulaire (erreurs, puis
 * succès) ; retour à l'écran de départ avec une partie neuve ; l'autre appareil est purgé et ne réinjecte rien. 320 (4 langues), 390 et PC.
 *   RATE_LIMIT=off NODE_ENV=test DB_FILE=test-270.sqlite PORT=3127 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3127 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<node_modules avec playwright-core> node test/e2e/qa-reset-270.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3127', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`, EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
const PASS = 'motdepasse270', NAME = `qa270_${Date.now() % 1000000}`;

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const device = async (tag, w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    // Fenêtres d'accueil masquées : elles couvriraient Paramètres
    await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }'; document.head.appendChild(st); }));
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(`${tag} ${e.message}`)); p.on('dialog', d => d.accept());
    const home = async () => { await p.goto(BASE + '/'); await p.evaluate(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); }); await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); };
    const auth = async (tab, name) => {
      await p.evaluate(() => switchView('settings')); await p.click(`.account-tab[data-tab="${tab}"]`); await p.fill('#acc-username', name);
      if (tab === 'register') await p.fill('#acc-email', `${name}@example.invalid`);
      await p.fill('#acc-password', PASS); await p.click('#btn-account-submit'); await p.waitForFunction(() => typeof _account === 'object' && _account && _cloudReady); if (tab === 'register') await p.waitForFunction(() => !document.getElementById('view-dig').classList.contains('hidden')); await pause(1000);
    };
    const reload = async () => { await p.goto(BASE + '/'); await p.waitForFunction(() => typeof _account === 'object' && _account && _cloudReady); await pause(400); };
    const section = async () => { await p.evaluate(() => { switchView('settings'); document.getElementById('tuto-card')?.style.setProperty('display', 'none', 'important'); }); await pause(500); const s = p.locator('#settings-danger'); await s.scrollIntoViewIfNeeded(); await s.locator('summary').first().click(); await pause(150); };
    const shot = async n => { await p.locator('#settings-danger').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: `${SHOTS}/${n}-${tag}.png` }); };
    const fits = n => p.evaluate(() => { const b = document.getElementById('settings-danger'); const cut = [...b.querySelectorAll('*')].filter(e => e.clientWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.textContent.slice(0, 30)); const low = [...b.querySelectorAll('button, input')].filter(e => e.getClientRects().length && e.offsetHeight < 44).map(e => e.id); return document.documentElement.scrollWidth > innerWidth ? 'déborde' : cut.length ? `coupé ${cut}` : low.length ? `petit ${low}` : ''; }).then(r => check(`${tag} ${n} : tient à l'écran`, !r, r));
    return { ctx, p, home, auth, reload, section, shot, fits };
  };
  const state = p => p.evaluate(() => ({ coins: GameState.coins, depth: GameState.depth, blocks: GameState.stats.blocksDestroyed }));
  try {
    const phone = await device('390', 390, 844, true), pc = await device('pc', 1280, 900, false), small = await device('320', 320, 640, true), other = await device('autre', 390, 844, true);
    // Joueur ordinaire : ni section, ni module
    const asked = []; other.p.on('request', r => { if (/qaReset|qa-reset/.test(r.url())) asked.push(r.url()); });
    await other.home(); await other.auth('register', `o${NAME}`.slice(0, 20)); await other.section();
    check('autre joueur : section inchangée, aucun fichier ni appel du compte de recette', await other.p.locator('#btn-reset').count() === 1 && await other.p.locator('#qa-reset-open').count() === 0 && !asked.length);
    await other.shot('0-autre-joueur');

    await phone.home(); await phone.auth('register', NAME);
    const u = db.prepare('SELECT * FROM users WHERE username = ?').get(NAME);
    db.prepare('INSERT INTO qa_accounts (user_id, identity) VALUES (?, ?)').run(u.id, crypto.createHash('sha256').update(`${u.id}|${u.username}|${u.created_at}`).digest('hex'));
    await phone.reload();
    // Partie avancée jouée ici, puis reprise sur PC (l'ancien appareil garde sa copie locale)
    await phone.p.evaluate(async () => { GameState.coins = 12345; GameState.depth = 33; GameState.stats.blocksDestroyed = 210; GameState.pickaxeLevel = 5; localStorage.setItem('dig_shop_tab', 'runes'); Save.save(); await _syncToCloud(); });
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 50)").run(u.id);
    await pc.home(); await pc.auth('login', NAME);
    check('PC : partie avancée reprise', (await state(pc.p)).depth === 33);
    await small.home(); await small.auth('login', NAME); await small.section();
    for (const l of ['fr', 'en', 'nl', 'es']) {
      await small.p.evaluate(x => { I18n.setLang(x); renderSettings(); }, l); await pause(500);
      await small.p.locator('#settings-danger > summary').click(); await small.p.waitForSelector('#qa-reset-open'); await small.fits(`${l} fermé`);
      if (l === 'fr') await small.shot('1-section');
      await small.p.click('.qa-about > summary'); await small.p.click('#qa-reset-open'); await small.fits(`${l} formulaire`); await small.shot(`2-formulaire-${l}`);
    }
    // PC : reprend la main, erreurs puis succès au clavier
    await pc.reload(); await pc.section(); await pc.shot('1-section'); await pc.p.click('#qa-reset-open'); await pc.fits('formulaire');
    const go = () => pc.p.locator('#qa-reset-go');
    check('bouton éteint sans pseudo exact', await go().isDisabled()); await pc.p.fill('#qa-reset-name', NAME.toUpperCase()); await pc.p.fill('#qa-reset-pass', 'faux'); check('majuscules : toujours éteint', await go().isDisabled());
    await pc.p.fill('#qa-reset-name', NAME); await pc.shot('3-pret'); await go().click(); await pc.p.waitForFunction(() => /incorrect/.test(document.querySelector('.qa-msg').textContent));
    check('mauvais mot de passe : message, partie intacte et toujours jouable', (await state(pc.p)).depth === 33 && await pc.p.evaluate(() => !Save.disabled)); await pc.shot('4-erreur');
    await pc.p.route('**/api/me/qa-reset', r => r.abort()); await pc.p.fill('#qa-reset-pass', PASS); await go().click(); await pc.p.waitForFunction(() => /rien n'a été effacé/.test(document.querySelector('.qa-msg').textContent)); await pc.p.unroute('**/api/me/qa-reset');
    check('hors ligne : message, rien d\'effacé', db.prepare('SELECT COUNT(*) n FROM player_test_runs WHERE user_id = ?').get(u.id).n === 0);
    await Promise.all([pc.p.waitForNavigation(), pc.p.press('#qa-reset-pass', 'Enter')]); await pc.p.waitForFunction(() => typeof _account === 'object' && _account && _cloudReady); await pause(1500);
    const s = await state(pc.p); check('succès : écran de départ, partie neuve', s.depth === 1 && s.coins === 0 && s.blocks === 0 && await pc.p.evaluate(() => !document.getElementById('view-dig').classList.contains('hidden')), JSON.stringify(s));
    check('toujours connecté, tutoriel proposé à nouveau', await pc.p.evaluate(() => _account.username) === NAME && await pc.p.evaluate(() => DigTutorial && [...document.querySelectorAll('[id^="tuto"], [class*="tuto"]')].some(e => e.getClientRects().length)));
    await pc.p.screenshot({ path: `${SHOTS}/5-nouvelle-partie-pc.png` });
    check('inventaire effacé, instantané archivé', !db.prepare('SELECT 1 FROM inventory_stock WHERE user_id = ?').get(u.id) && db.prepare('SELECT COUNT(*) n FROM player_test_runs WHERE user_id = ?').get(u.id).n === 1);
    // Le téléphone, resté sur l'ancienne partie, revient
    await phone.p.goto(BASE + '/'); await phone.p.waitForFunction(() => typeof _account === 'object' && _account && _cloudReady).catch(() => {}); await pause(1500);
    const t = await state(phone.p); check('autre appareil : ancienne copie purgée, rien de réinjecté', t.depth === 1 && t.coins === 0 && await phone.p.evaluate(() => !localStorage.getItem('dig_shop_tab')) && JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(u.id).data).depth === 1, JSON.stringify(t));
    await phone.p.screenshot({ path: `${SHOTS}/5-nouvelle-partie-390.png` });
    await phone.section(); await phone.shot('1-section'); await phone.p.click('#qa-reset-open'); await phone.fits('formulaire'); await phone.shot('2-formulaire');
    // Page restée ouverte pendant une remise à zéro faite ailleurs : verrou avec le bon message
    await pc.reload(); await pc.section(); await pc.p.click('#qa-reset-open'); await pc.p.fill('#qa-reset-name', NAME); await pc.p.fill('#qa-reset-pass', PASS); await phone.p.evaluate(() => { Save.disabled = false; });
    await Promise.all([pc.p.waitForNavigation(), pc.p.click('#qa-reset-go')]);
    await phone.p.evaluate(() => { document.getElementById('tab-inactive-modal').hidden = true; _lockedReason = null; return _syncToCloud(); }); await pause(600);
    check('page ancienne : aucune écriture acceptée', JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(u.id).data).depth === 1 && await phone.p.evaluate(() => Save.disabled && !document.getElementById('tab-inactive-modal').hidden), await phone.p.innerText('#tab-inactive-title'));
    await phone.p.screenshot({ path: `${SHOTS}/6-autre-page-390.png` });
    check('deuxième remise à zéro archivée à part', db.prepare('SELECT COUNT(*) n FROM player_test_runs WHERE user_id = ?').get(u.id).n === 2);
  } catch (e) { check('parcours', false, e.message.slice(0, 900)); for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${SHOTS}/echec-${i}.png` }).catch(() => {}); }
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
