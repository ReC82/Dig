#!/usr/bin/env node
'use strict';
/**
 * Hygiène du stockage Dig (#138) — audit en lecture seule, nettoyage sûr, bilan de fin de ticket.
 *
 *   node scripts/storage-hygiene.js audit [--json]           inventaire, rien n'est modifié
 *   node scripts/storage-hygiene.js clean [--apply]          résidus Dig de /tmp + worktrees intégrés
 *                                                            (sans --apply : simulation, rien n'est supprimé)
 *   node scripts/storage-hygiene.js scratch <ticket>         crée et affiche un dossier temporaire de session
 *                                                            ($TMP_ROOT/dig-session-<ticket>-XXXXXX)
 *   node scripts/storage-hygiene.js end-ticket <ticket> [--apply] [--remove-worktree]
 *                                                            étape obligatoire de fin de ticket : supprime les
 *                                                            dossiers de session du ticket, les bases de test du
 *                                                            worktree, les worktrees de release intégrés, et
 *                                                            (option) le worktree du ticket s'il est intégré ;
 *                                                            affiche un bilan compact à copier dans le rapport.
 *
 * Options : --min-age-hours N (défaut 24) · --tmp-root DIR (défaut /tmp) · --projects-dir DIR
 *           (transcriptions Claude, défaut ~/.claude/projects) · --repo DIR (défaut /home/ubuntu/Dig)
 *           · --worktrees DIR (défaut ~/dig-worktrees) · --recent-use-days N (défaut 7) · --json
 *           · --ignore-session ID (session dont les commandes ne comptent pas comme « usage récent » ;
 *             défaut : $CLAUDE_CODE_SESSION_ID, la session qui lance l'audit)
 *
 * Règles de sécurité (ticket #138) — on ne supprime que ce dont la PROPRIÉTÉ et l'INUTILITÉ sont établies :
 *  - seulement des enfants DIRECTS de la racine temporaire, appartenant à l'utilisateur courant ;
 *    jamais un lien symbolique (ni suivi, ni supprimé), jamais un nom caché ou de la liste protégée
 *    (verrou de déploiement, cache Claude, tmux, systemd…) ;
 *  - propriété Dig : nom `dig…` (hors `digorch…`), OU chemin écrit dans une commande d'une session
 *    Claude Dig, jamais cité par un autre projet, et modifié après cette première commande ;
 *  - inutilité : rien modifié depuis --min-age-hours, plus cité par une session Dig depuis
 *    --recent-use-days (outils partagés comme une copie de playwright-core), aucun processus n'y a de fichier ouvert ni
 *    de répertoire courant ;
 *  - worktrees : jamais la production ni `develop`, jamais un worktree verrouillé, modifié, avec des
 *    fichiers non suivis ou des commits non poussés/non intégrés ; suppression par
 *    `git worktree remove` SANS --force (git refuse lui-même tout worktree non propre) ;
 *  - aucune commande git destructive globale (clean, reset), aucun joker shell, aucune suppression
 *    de branche, de sauvegarde, de rapport, de configuration ou de donnée de production.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOME = os.homedir();
const DEFAULTS = {
  tmpRoot: '/tmp',
  projectsDir: path.join(HOME, '.claude', 'projects'),
  repo: '/home/ubuntu/Dig',
  worktrees: path.join(HOME, 'dig-worktrees'),
  backups: path.join(HOME, 'backups', 'dig'),
  orchState: path.join(HOME, '.local', 'state', 'dig-orch'),
  minAgeHours: 24,
  recentUseDays: 7,
  ignoreSession: process.env.CLAUDE_CODE_SESSION_ID || null,
};
/** Dossiers de transcriptions des sessions Dig (cwd /home/ubuntu/Dig ou un worktree Dig). */
const DIG_PROJECT_RE = /^-home-ubuntu-(?:Dig|dig-worktrees-.*)$/;
/** Noms de /tmp qui ne sont jamais à nous ou jamais à supprimer. */
const PROTECTED_RE = /^(?:\..*|claude-\d+|node-compile-cache|gh-cli-cache|tmux-\d+|hsperfdata_.*|snap-private-tmp|systemd-private-.*|dig-deploy\.lock|digorch.*|v8-compile-cache.*)$/i;
const DIG_NAME_RE = /^dig(?:[-_.]|\d)/i;
const SESSION_PREFIX = 'dig-session-';
const TMP_MENTION_RE = /\/tmp\/([A-Za-z0-9._+-]+)/g;
const MENTION_SLACK_MS = 120 * 1000;

// ---------------------------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------------------------

function fmtBytes(n) {
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(2) + ' Go';
  if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + ' Mo';
  if (n >= 1024) return (n / 1024).toFixed(0) + ' Ko';
  return n + ' o';
}

/** Taille (blocs réels) et date de modification la plus récente d'un arbre, sans suivre de lien. */
function treeStats(p) {
  let bytes = 0, maxMtime = 0, files = 0;
  const stack = [p];
  while (stack.length) {
    const cur = stack.pop();
    let st;
    try { st = fs.lstatSync(cur); } catch { continue; }
    bytes += (st.blocks != null ? st.blocks * 512 : st.size);
    if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
    if (st.isDirectory()) {
      let names = [];
      try { names = fs.readdirSync(cur); } catch { continue; }
      for (const n of names) stack.push(path.join(cur, n));
    } else files++;
  }
  return { bytes, maxMtime, files };
}

function diskFree(p) {
  try { const s = fs.statfsSync(p); return s.bavail * s.bsize; } catch { return null; }
}

/** Chemins ouverts (fd) ou répertoires courants des processus lisibles. */
function pathsInUse() {
  const used = [];
  let pids = [];
  try { pids = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)); } catch { return used; }
  for (const pid of pids) {
    if (Number(pid) === process.pid) continue;
    try { used.push(fs.readlinkSync(`/proc/${pid}/cwd`)); } catch { /* autre utilisateur */ }
    let fds = [];
    try { fds = fs.readdirSync(`/proc/${pid}/fd`); } catch { continue; }
    for (const fd of fds) {
      try {
        const t = fs.readlinkSync(`/proc/${pid}/fd/${fd}`);
        if (t.startsWith('/')) used.push(t.replace(/ \(deleted\)$/, ''));
      } catch { /* fermé entre-temps */ }
    }
  }
  return used;
}
function isInUse(p, used) {
  const pre = p.endsWith('/') ? p : p + '/';
  return used.some((u) => u === p || u.startsWith(pre));
}

function git(repo, args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

/** Garde-fou de chemin : la racine temporaire doit être un vrai dossier, ni /, ni HOME, ni le dépôt. */
function checkTmpRoot(root, repo) {
  if (!path.isAbsolute(root)) throw new Error(`racine temporaire non absolue : ${root}`);
  const st = fs.lstatSync(root);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`racine temporaire invalide (lien ou non-dossier) : ${root}`);
  const real = fs.realpathSync(root);
  const forbidden = ['/', HOME, '/home', '/srv', '/opt', '/etc', '/var', '/usr'];
  if (forbidden.includes(real)) throw new Error(`racine temporaire interdite : ${real}`);
  if (repo) {
    let realRepo = null;
    try { realRepo = fs.realpathSync(repo); } catch { /* absent (tests) */ }
    if (realRepo && (real === realRepo || real.startsWith(realRepo + '/') || realRepo.startsWith(real + '/'))) {
      throw new Error(`racine temporaire chevauchant le dépôt : ${real}`);
    }
  }
  return real;
}

// ---------------------------------------------------------------------------------------------
// Attribution par les transcriptions des sessions Claude
// ---------------------------------------------------------------------------------------------

function listJsonl(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let ents = [];
    try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile() && e.name.endsWith('.jsonl')) out.push(p);
    }
  }
  return out;
}

/**
 * digFirst : nom → première date (ms) où une COMMANDE d'une session Dig cite /tmp/<nom>.
 * others   : noms cités n'importe où (commandes ou résultats) par les sessions d'un autre projet.
 */
function scanTranscripts(projectsDir, ignoreSession = null) {
  const digFirst = new Map();
  const digLast = new Map();
  const others = new Set();
  let projects = [];
  try { projects = fs.readdirSync(projectsDir, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch { return { digFirst, digLast, others, available: false }; }
  for (const proj of projects) {
    const isDig = DIG_PROJECT_RE.test(proj.name);
    for (const file of listJsonl(path.join(projectsDir, proj.name))) {
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
      if (!text.includes('/tmp/')) continue;
      const current = !!ignoreSession && path.basename(file, '.jsonl') === ignoreSession;
      if (!isDig) {
        for (const m of text.matchAll(TMP_MENTION_RE)) others.add(m[1]);
        continue;
      }
      for (const line of text.split('\n')) {
        if (!line.includes('/tmp/') || !line.includes('"tool_use"')) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        const ts = Date.parse(obj.timestamp || '') || null;
        const content = obj && obj.message && Array.isArray(obj.message.content) ? obj.message.content : [];
        for (const item of content) {
          if (!item || item.type !== 'tool_use') continue;
          const s = JSON.stringify(item.input || {});
          for (const m of s.matchAll(TMP_MENTION_RE)) {
            const prev = digFirst.get(m[1]);
            const t = ts == null ? 0 : ts;
            if (prev == null || t < prev) digFirst.set(m[1], t);
            // « Utilisé récemment » : la session courante (celle qui fait l'audit) ne compte pas.
            if (!current && t > (digLast.get(m[1]) || 0)) digLast.set(m[1], t);
          }
        }
      }
    }
  }
  return { digFirst, digLast, others, available: true };
}

// ---------------------------------------------------------------------------------------------
// Inventaire de la racine temporaire
// ---------------------------------------------------------------------------------------------

/**
 * Classe chaque enfant direct de tmpRoot :
 *  protected (jamais touché) · foreign (autre utilisateur) · symlink · unknown (propriété non établie)
 *  · recent / in-use (à nous mais encore utile) · residue (supprimable).
 */
function classifyTmp(opts, transcripts, used) {
  const now = opts.now || Date.now();
  const uid = process.getuid ? process.getuid() : null;
  const minAgeMs = opts.minAgeHours * 3600 * 1000;
  const out = [];
  let names = [];
  try { names = fs.readdirSync(opts.tmpRoot); } catch { return out; }
  for (const name of names.sort()) {
    const p = path.join(opts.tmpRoot, name);
    let st;
    try { st = fs.lstatSync(p); } catch { continue; }
    const e = { name, path: p, kind: st.isDirectory() ? 'dir' : 'file', bytes: 0, maxMtime: st.mtimeMs, owner: null, status: null, reason: '' };
    if (uid != null && st.uid !== uid) { e.status = 'foreign'; e.reason = 'autre utilisateur'; out.push(e); continue; }
    if (st.isSymbolicLink()) { e.status = 'symlink'; e.reason = 'lien symbolique : jamais suivi ni supprimé'; out.push(e); continue; }
    if (PROTECTED_RE.test(name)) { e.status = 'protected'; e.reason = 'nom protégé (verrou, cache partagé, système)'; out.push(e); continue; }
    const ts = treeStats(p);
    e.bytes = ts.bytes; e.maxMtime = ts.maxMtime;
    if (DIG_NAME_RE.test(name)) e.owner = 'nom dig…';
    else if (transcripts && transcripts.digFirst.has(name) && !transcripts.others.has(name)) {
      const first = transcripts.digFirst.get(name);
      if (ts.maxMtime >= first - MENTION_SLACK_MS) e.owner = 'commande de session Dig';
      else e.reason = 'cité par Dig mais antérieur à la commande (simple lecture ?)';
    } else if (transcripts && transcripts.digFirst.has(name)) e.reason = 'cité aussi par un autre projet';
    if (!e.owner) { e.status = 'unknown'; e.reason = e.reason || 'propriété non établie'; out.push(e); continue; }
    const lastUse = transcripts && transcripts.digLast ? transcripts.digLast.get(name) : null;
    if (lastUse && now - lastUse < opts.recentUseDays * 86400 * 1000) { e.status = 'recent-use'; e.reason = `utilisé par une session Dig il y a moins de ${opts.recentUseDays} j (outil partagé ?)`; out.push(e); continue; }
    if (now - ts.maxMtime < minAgeMs) { e.status = 'recent'; e.reason = `modifié il y a moins de ${opts.minAgeHours} h`; out.push(e); continue; }
    if (isInUse(p, used)) { e.status = 'in-use'; e.reason = 'ouvert ou répertoire courant d\'un processus'; out.push(e); continue; }
    e.status = 'residue';
    out.push(e);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Worktrees
// ---------------------------------------------------------------------------------------------

function listWorktrees(repo) {
  const r = git(repo, ['worktree', 'list', '--porcelain']);
  if (!r.ok) return [];
  const list = [];
  let cur = null;
  for (const line of r.out.split('\n')) {
    if (line.startsWith('worktree ')) { cur = { path: line.slice(9), branch: null, head: null, locked: false, detached: false }; list.push(cur); }
    else if (!cur) continue;
    else if (line.startsWith('HEAD ')) cur.head = line.slice(5);
    else if (line.startsWith('branch ')) cur.branch = line.slice(7).replace(/^refs\/heads\//, '');
    else if (line === 'detached') cur.detached = true;
    else if (line.startsWith('locked')) cur.locked = true;
  }
  return list;
}

/** Une ligne par worktree : supprimable seulement s'il est propre, poussé et intégré. */
function assessWorktree(wt, opts, used) {
  const res = { ...wt, removable: false, reason: '', bytes: 0 };
  const real = (() => { try { return fs.realpathSync(wt.path); } catch { return wt.path; } })();
  const realRepo = (() => { try { return fs.realpathSync(opts.repo); } catch { return opts.repo; } })();
  const wtRoot = (() => { try { return fs.realpathSync(opts.worktrees); } catch { return opts.worktrees; } })();
  if (real === realRepo) { res.reason = 'production'; return res; }
  if (!real.startsWith(wtRoot + '/')) { res.reason = 'hors du dossier des worktrees Dig'; return res; }
  res.bytes = treeStats(wt.path).bytes;
  const base = path.basename(wt.path);
  if (base === 'develop' || wt.branch === 'develop' || wt.branch === 'main') { res.reason = 'worktree d\'intégration conservé'; return res; }
  if (wt.locked) { res.reason = 'verrouillé'; return res; }
  if (!fs.existsSync(wt.path)) { res.reason = 'dossier absent (git worktree prune suffira)'; return res; }
  const st = git(wt.path, ['status', '--porcelain']);
  if (!st.ok) { res.reason = 'état git illisible'; return res; }
  if (st.out) { res.reason = `modifications ou fichiers non suivis (${st.out.split('\n').length})`; return res; }
  const remoteRef = /^release-/.test(base) ? 'origin/main' : 'origin/develop';
  const anc = git(wt.path, ['merge-base', '--is-ancestor', 'HEAD', remoteRef]);
  const anc2 = anc.ok ? anc : git(wt.path, ['merge-base', '--is-ancestor', 'HEAD', 'origin/develop']);
  if (!anc2.ok) { res.reason = 'commits non intégrés dans develop/main'; return res; }
  if (isInUse(real, used)) { res.reason = 'utilisé par un processus (serveur de test, session)'; return res; }
  res.removable = true;
  res.reason = 'propre, intégré';
  return res;
}

// ---------------------------------------------------------------------------------------------
// Audits complémentaires (lecture seule)
// ---------------------------------------------------------------------------------------------

function auditBackups(dir) {
  const r = { dir, count: 0, bytes: 0, oldest: null, newest: null, outsideRetention: [] };
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  const re = /^dig-(\d{8}-\d{6})(?:-[a-z0-9_-]+)?\.sqlite$/;
  for (const n of names) {
    const p = path.join(dir, n);
    const s = treeStats(p);
    r.bytes += s.bytes;
    const m = re.exec(n);
    if (m) {
      r.count++;
      if (!r.oldest || m[1] < r.oldest) r.oldest = m[1];
      if (!r.newest || m[1] > r.newest) r.newest = m[1];
    } else if (!/\.json$/.test(n) && !/\.log$/.test(n)) {
      r.outsideRetention.push({ name: n, bytes: s.bytes });
    }
  }
  return r;
}

function auditProdData(repo) {
  const dir = path.join(repo, 'server', 'data');
  const expected = new Set(['dig.sqlite', 'dig.sqlite-wal', 'dig.sqlite-shm', 'sessions', '.gitkeep']);
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  return names.filter((n) => !expected.has(n)).map((n) => ({ name: n, bytes: treeStats(path.join(dir, n)).bytes }));
}

function sizeOf(p) { return fs.existsSync(p) ? treeStats(p).bytes : null; }

// ---------------------------------------------------------------------------------------------
// Suppression contrôlée
// ---------------------------------------------------------------------------------------------

let stopRequested = false;
function installStopHandlers() {
  const h = (sig) => { if (stopRequested) process.exit(sig === 'SIGINT' ? 130 : 143); stopRequested = sig; };
  process.on('SIGINT', () => h('SIGINT'));
  process.on('SIGTERM', () => h('SIGTERM'));
  process.on('SIGHUP', () => h('SIGHUP'));
}

/** Supprime un enfant direct de la racine, après revérification (même inode, pas un lien). */
function removeTmpEntry(e, root) {
  if (path.dirname(e.path) !== root) throw new Error('hors racine');
  const st = fs.lstatSync(e.path);
  if (st.isSymbolicLink()) throw new Error('devenu un lien symbolique');
  fs.rmSync(e.path, { recursive: true, force: false, maxRetries: 0 });
}

// ---------------------------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------------------------

function summarize(entries) {
  const by = {};
  for (const e of entries) {
    by[e.status] = by[e.status] || { count: 0, bytes: 0 };
    by[e.status].count++; by[e.status].bytes += e.bytes;
  }
  return by;
}

function audit(opts) {
  const root = checkTmpRoot(opts.tmpRoot, opts.repo);
  opts = { ...opts, tmpRoot: root };
  const transcripts = scanTranscripts(opts.projectsDir, opts.ignoreSession);
  const used = pathsInUse();
  const tmp = classifyTmp(opts, transcripts, used);
  const worktrees = listWorktrees(opts.repo).map((w) => assessWorktree(w, opts, used));
  let mergedBranches = null;
  const mb = git(opts.repo, ['branch', '--merged', 'origin/develop', '--format=%(refname:short)']);
  if (mb.ok) mergedBranches = mb.out.split('\n').filter((b) => b && b !== 'main' && b !== 'develop').length;
  return {
    at: new Date().toISOString(),
    tmpRoot: root,
    diskFree: diskFree(root),
    transcriptsAvailable: transcripts.available,
    tmp,
    tmpSummary: summarize(tmp),
    worktrees,
    mergedLocalBranches: mergedBranches,
    backups: auditBackups(opts.backups),
    prodDataExtras: auditProdData(opts.repo),
    orchStateBytes: sizeOf(opts.orchState),
    playwrightCacheBytes: sizeOf(path.join(HOME, '.cache', 'ms-playwright')),
  };
}

function printAudit(a) {
  const L = [];
  L.push(`Audit stockage Dig — ${a.at} — racine ${a.tmpRoot}, libre ${a.diskFree != null ? fmtBytes(a.diskFree) : '?'}`);
  if (!a.transcriptsAvailable) L.push('  (transcriptions Claude introuvables : attribution par nom dig… seulement)');
  L.push('Racine temporaire :');
  const labels = { residue: 'résidus Dig supprimables', recent: 'Dig récents (conservés)', 'recent-use': 'Dig utilisés depuis moins de 7 j (conservés)', 'in-use': 'Dig en cours d\'utilisation', unknown: 'propriété non établie (non touchés)', protected: 'protégés', foreign: 'autres utilisateurs', symlink: 'liens symboliques' };
  for (const [k, lab] of Object.entries(labels)) {
    const s = a.tmpSummary[k];
    if (s) L.push(`  - ${lab} : ${s.count} (${fmtBytes(s.bytes)})`);
  }
  L.push('Worktrees :');
  for (const w of a.worktrees) L.push(`  - ${w.path} [${w.branch || (w.detached ? 'détaché' : '?')}] ${fmtBytes(w.bytes)} — ${w.removable ? 'SUPPRIMABLE' : 'conservé'} : ${w.reason}`);
  if (a.mergedLocalBranches != null) L.push(`Branches locales déjà intégrées dans develop : ${a.mergedLocalBranches} (conservées ; références sans poids notable)`);
  if (a.backups) L.push(`Sauvegardes ${a.backups.dir} : ${a.backups.count} bases, ${fmtBytes(a.backups.bytes)}, ${a.backups.oldest} → ${a.backups.newest}; hors rétention automatique : ${a.backups.outsideRetention.map((o) => o.name).join(', ') || 'aucun'}`);
  if (a.prodDataExtras) L.push(`server/data de production — fichiers inattendus : ${a.prodDataExtras.map((x) => `${x.name} (${fmtBytes(x.bytes)})`).join(', ') || 'aucun'} (signalés, jamais supprimés par ce script)`);
  if (a.orchStateBytes != null) L.push(`État du superviseur digorch : ${fmtBytes(a.orchStateBytes)} (signalé seulement)`);
  if (a.playwrightCacheBytes != null) L.push(`Cache Playwright (navigateurs des tests e2e, partagé) : ${fmtBytes(a.playwrightCacheBytes)} (conservé)`);
  return L.join('\n');
}

async function clean(opts) {
  const a = audit(opts);
  const before = diskFree(a.tmpRoot);
  const result = { apply: !!opts.apply, removed: [], failed: [], kept: [], interrupted: false, bytesFreed: 0 };
  if (opts.apply) installStopHandlers();
  for (const e of a.tmp.filter((x) => x.status === 'residue')) {
    await new Promise((res) => setImmediate(res)); // laisse passer un signal entre deux éléments
    if (stopRequested) { result.interrupted = stopRequested; break; }
    if (!opts.apply) { result.removed.push({ path: e.path, bytes: e.bytes, owner: e.owner, dryRun: true }); continue; }
    try { removeTmpEntry(e, a.tmpRoot); result.removed.push({ path: e.path, bytes: e.bytes, owner: e.owner }); result.bytesFreed += e.bytes; }
    catch (err) { result.failed.push({ path: e.path, error: err.message }); }
  }
  for (const w of a.worktrees) {
    if (!w.removable) { if (w.reason !== 'production') result.kept.push({ path: w.path, reason: w.reason }); continue; }
    await new Promise((res) => setImmediate(res));
    if (stopRequested) { result.interrupted = stopRequested; break; }
    if (!opts.apply) { result.removed.push({ path: w.path, bytes: w.bytes, owner: 'worktree intégré', dryRun: true }); continue; }
    const r = git(opts.repo, ['worktree', 'remove', w.path]);
    if (r.ok) { result.removed.push({ path: w.path, bytes: w.bytes, owner: 'worktree intégré' }); result.bytesFreed += w.bytes; }
    else result.failed.push({ path: w.path, error: r.err || 'git worktree remove a refusé' });
  }
  for (const e of a.tmp.filter((x) => ['recent', 'in-use', 'recent-use'].includes(x.status))) result.kept.push({ path: e.path, reason: e.reason });
  result.unknown = a.tmpSummary.unknown || { count: 0, bytes: 0 };
  result.diskFreeBefore = before;
  result.diskFreeAfter = diskFree(a.tmpRoot);
  result.audit = a;
  return result;
}

function printClean(r) {
  const L = [];
  const sum = r.removed.reduce((s, x) => s + x.bytes, 0);
  L.push(r.apply ? `Nettoyage effectué : ${r.removed.length} éléments supprimés (${fmtBytes(r.bytesFreed)})` : `SIMULATION (ajouter --apply) : ${r.removed.length} éléments seraient supprimés (${fmtBytes(sum)})`);
  if (r.diskFreeBefore != null) L.push(`Espace libre : avant ${fmtBytes(r.diskFreeBefore)} → après ${fmtBytes(r.diskFreeAfter)}`);
  for (const x of r.removed.slice(0, 400)) L.push(`  ${r.apply ? '-' : '~'} ${x.path} (${fmtBytes(x.bytes)}, ${x.owner})`);
  if (r.kept.length) { L.push(`Conservés (${r.kept.length}) :`); for (const k of r.kept) L.push(`  = ${k.path} — ${k.reason}`); }
  if (r.unknown.count) L.push(`Non touchés, propriété non établie : ${r.unknown.count} (${fmtBytes(r.unknown.bytes)}) — voir « audit --json »`);
  if (r.failed.length) { L.push(`ÉCHECS (${r.failed.length}) :`); for (const f of r.failed) L.push(`  ! ${f.path} — ${f.error}`); }
  if (r.interrupted) L.push(`INTERROMPU (${r.interrupted}) : relancer la même commande termine le travail (idempotent).`);
  return L.join('\n');
}

function scratch(ticket, opts) {
  if (!/^\d+$/.test(String(ticket || ''))) throw new Error('numéro de ticket attendu');
  const root = checkTmpRoot(opts.tmpRoot, opts.repo);
  return fs.mkdtempSync(path.join(root, `${SESSION_PREFIX}${ticket}-`));
}

/** Étape obligatoire de fin de ticket : ne touche qu'aux éléments de CE ticket et aux releases intégrées. */
function endTicket(ticket, opts) {
  if (!/^\d+$/.test(String(ticket || ''))) throw new Error('numéro de ticket attendu');
  const root = checkTmpRoot(opts.tmpRoot, opts.repo);
  const used = pathsInUse();
  const r = { ticket: Number(ticket), apply: !!opts.apply, removed: [], kept: [], failed: [], diskFreeBefore: diskFree(root) };
  const doRemove = (p, bytes, what, fn) => {
    if (!opts.apply) { r.removed.push({ path: p, bytes, what, dryRun: true }); return; }
    try { fn(); r.removed.push({ path: p, bytes, what }); } catch (err) { r.failed.push({ path: p, error: err.message }); }
  };
  // 1. Dossiers de session du ticket (créés par « scratch »).
  const prefix = `${SESSION_PREFIX}${ticket}-`;
  for (const name of fs.readdirSync(root).filter((n) => n.startsWith(prefix)).sort()) {
    const p = path.join(root, name);
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink() || !st.isDirectory()) { r.kept.push({ path: p, reason: 'pas un dossier ordinaire' }); continue; }
    if (isInUse(p, used)) { r.kept.push({ path: p, reason: 'encore utilisé par un processus' }); continue; }
    doRemove(p, treeStats(p).bytes, 'dossier de session', () => removeTmpEntry({ path: p }, root));
  }
  // 2. Worktree du ticket : bases de test dans server/data (jamais la production).
  const wtPath = path.join(opts.worktrees, `ticket-${ticket}`);
  const realRepo = (() => { try { return fs.realpathSync(opts.repo); } catch { return null; } })();
  if (fs.existsSync(wtPath)) {
    const realWt = fs.realpathSync(wtPath);
    if (realRepo && realWt === realRepo) throw new Error('le worktree du ticket est la production : arrêt');
    const dataDir = path.join(wtPath, 'server', 'data');
    let names = [];
    try { names = fs.readdirSync(dataDir); } catch { /* pas de données */ }
    for (const n of names.filter((x) => /\.(sqlite|db)(-wal|-shm|-journal)?$/.test(x)).sort()) {
      const p = path.join(dataDir, n);
      const st = fs.lstatSync(p);
      if (!st.isFile()) { r.kept.push({ path: p, reason: 'pas un fichier ordinaire' }); continue; }
      if (isInUse(p, used)) { r.kept.push({ path: p, reason: 'base ouverte (serveur de test encore lancé ?)' }); continue; }
      doRemove(p, st.blocks * 512, 'base de test du worktree', () => fs.unlinkSync(p));
    }
  }
  // 3. Worktrees : releases intégrées, et le worktree du ticket si demandé.
  for (const w of listWorktrees(opts.repo)) {
    const base = path.basename(w.path);
    const mine = base === `ticket-${ticket}`;
    if (!(/^release-/.test(base) || (mine && opts.removeWorktree))) {
      if (mine) r.kept.push({ path: w.path, reason: 'worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)' });
      continue;
    }
    const a = assessWorktree(w, opts, used);
    if (!a.removable) { r.kept.push({ path: w.path, reason: a.reason }); continue; }
    doRemove(w.path, a.bytes, mine ? 'worktree du ticket' : 'worktree de release', () => {
      const g = git(opts.repo, ['worktree', 'remove', w.path]);
      if (!g.ok) throw new Error(g.err || 'git worktree remove a refusé');
    });
  }
  // 4. Serveurs de test encore à l'écoute (signalés, jamais tués ici).
  const ss = spawnSync('ss', ['-ltnpH'], { encoding: 'utf8' });
  r.listeners = (ss.stdout || '').split('\n').filter((l) => /:(3[1-9]\d\d)\s/.test(l) && /node/.test(l)).map((l) => l.trim().replace(/\s+/g, ' '));
  r.diskFreeAfter = diskFree(root);
  return r;
}

function printEndTicket(r) {
  const sum = r.removed.reduce((s, x) => s + x.bytes, 0);
  const L = [];
  L.push(`**Nettoyage fin de ticket #${r.ticket}** ${r.apply ? '' : '(SIMULATION) '}: ${r.removed.length} élément(s) ${r.apply ? 'supprimé(s)' : 'à supprimer'} (${fmtBytes(sum)})` +
    `${r.diskFreeBefore != null ? ` · libre ${fmtBytes(r.diskFreeBefore)} → ${fmtBytes(r.diskFreeAfter)}` : ''}` +
    ` · conservés ${r.kept.length} · échecs ${r.failed.length}${r.listeners.length ? ` · serveurs de test encore lancés ${r.listeners.length}` : ''}`);
  for (const x of r.removed) L.push(`- ${r.apply ? 'supprimé' : 'à supprimer'} : ${x.what} ${x.path} (${fmtBytes(x.bytes)})`);
  for (const k of r.kept) L.push(`- conservé : ${k.path} — ${k.reason}`);
  for (const f of r.failed) L.push(`- ÉCHEC : ${f.path} — ${f.error}`);
  for (const l of r.listeners) L.push(`- serveur encore à l'écoute : ${l}`);
  return L.join('\n');
}

function parseArgs(argv) {
  const opts = { ...DEFAULTS, apply: false, json: false, removeWorktree: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v == null) throw new Error(`valeur manquante pour ${a}`); return v; };
    if (a === '--apply') opts.apply = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--remove-worktree') opts.removeWorktree = true;
    else if (a === '--min-age-hours') { opts.minAgeHours = Number(val()); if (!(opts.minAgeHours >= 1)) throw new Error('--min-age-hours ≥ 1'); }
    else if (a === '--recent-use-days') { opts.recentUseDays = Number(val()); if (!(opts.recentUseDays >= 0)) throw new Error('--recent-use-days ≥ 0'); }
    else if (a === '--ignore-session') opts.ignoreSession = val();
    else if (a === '--tmp-root') opts.tmpRoot = path.resolve(val());
    else if (a === '--projects-dir') opts.projectsDir = path.resolve(val());
    else if (a === '--repo') opts.repo = path.resolve(val());
    else if (a === '--worktrees') opts.worktrees = path.resolve(val());
    else if (a === '--backups') opts.backups = path.resolve(val());
    else if (a.startsWith('--')) throw new Error(`option inconnue : ${a}`);
    else pos.push(a);
  }
  return { cmd: pos[0], args: pos.slice(1), opts };
}

async function main(argv) {
  const { cmd, args, opts } = parseArgs(argv);
  const out = (human, data) => console.log(opts.json ? JSON.stringify(data, null, 2) : human);
  switch (cmd) {
    case 'audit': { const a = audit(opts); out(printAudit(a), a); return 0; }
    case 'clean': { const r = await clean(opts); const { audit: _a, ...data } = r; out(printClean(r), data); return r.failed.length ? 1 : (r.interrupted ? 2 : 0); }
    case 'scratch': { console.log(scratch(args[0], opts)); return 0; }
    case 'end-ticket': { const r = endTicket(args[0], opts); out(printEndTicket(r), r); return r.failed.length ? 1 : 0; }
    default:
      console.error('usage : storage-hygiene.js audit|clean|scratch <ticket>|end-ticket <ticket> [--apply] [--remove-worktree] [--json]');
      return 64;
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; })
    .catch((err) => { console.error(`storage-hygiene : ${err.message}`); process.exitCode = 2; });
}

module.exports = { main, parseArgs, audit, clean, scratch, endTicket, classifyTmp, scanTranscripts, checkTmpRoot, assessWorktree, PROTECTED_RE, DIG_NAME_RE, DEFAULTS };
