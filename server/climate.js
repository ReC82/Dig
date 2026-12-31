'use strict';
/**
 * climate.js — Climat du jour, résistance aux maladies et maladies des Diglings (#279, GO du propriétaire du 30/12/2026).
 *
 *   - CLIMAT : une condition mondiale par jour civil de Bruxelles, sans rapport avec la saison de classement. Neuf climats, un par type de Digling. Le calendrier
 *     se CALCULE (cycles de neuf jours mélangés, jamais deux jours de suite le même) : rien à tenir à jour, même réponse partout. Le panel peut imposer un jour À VENIR.
 *   - BIENFAITS (#283) : durées raccourcies du jour, dans server/climateEffects.js ; réglages enregistrés ici.
 *     Esprit (#292), dixième type, reste neutre : jamais fragile, sans jour à lui ; seuls les bienfaits « tous les types » le concernent.
 *   - MALADIE, seul autre effet : un Digling du type fragile risque de rentrer malade d'une récolte ordinaire ou d'une découverte. Ni PV de bloc, ni pièces, ni culture, ni œuf, ni
 *     combat, ni monde exclusif. Butin, XP, graine et énergie de la sortie ne changent jamais.
 *   - RISQUE = `basePct` × (1 − résistance / 100). Climat, chance et durée sont FIGÉS au départ (`params.climate`) ; UN tirage au retour, dans la transaction de
 *     la récupération, inscrit dans `climate_rolls` (une ligne par sortie, unique). Une sortie partie avant cette version, ou sans risque, n'a pas de tirage.
 *   - RÉSISTANCE = profil de l'espèce + écart propre à l'espèce + écart de l'individu + niveau, plafonnée. Les écarts se lisent dans les identifiants : permanents,
 *     identiques pour toujours, sans tirage ni migration. La rareté n'y entre jamais.
 *   - MALADIE : comptée depuis l'heure du RETOUR, pas de la récupération. Elle finit seule après `healMinutes`, hors ligne compris : revenir plus tard ne coûte rien. Un
 *     épisode au plus par Digling et par jour, aucune contagion, rien au repos. Les `newcomerTrips` premières sorties d'un compte sont sans risque.
 *   - MALADE = pas de nouveau départ, combat ni séance au camp. L'énergie remonte normalement. Soin facultatif : server/pharmacy.js.
 *   - ARRÊT : réglage `risk` à faux = plus aucun risque et malades guéris aussitôt ; drapeau `climates` OFF = plus rien d'affiché ni de bloquant. Stocks conservés.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const viewCache = require('./viewCache');
const effects   = require('./climateEffects');   // #283

const conn = () => db.getDb();
const KEY = 'climates', DAY = 86_400_000, MIN = 60_000, TZ = 'Europe/Brussels';
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const IMG = id => `/assets/village/v1/climate-${id}-128.webp`;
const C = (id, type, icon, names, ill, why) => ({ id, type, icon, image: IMG(id), names, ill, why });
/** Un climat = un type fragile (réglable au panel), une maladie, une raison. */
const CLIMATES = [
  C('fournaise', 'glace', '🔥', N('Fournaise du noyau', 'Core furnace', 'Kernoven', 'Horno del núcleo', 'Fornace del nucleo'),
    N('Coup de chaud', 'Heatstroke', 'Hitteslag', 'Golpe de calor', 'Colpo di calore'), N('La chaleur monte du noyau.', 'Heat rises from the core.', 'Hitte stijgt op uit de kern.', 'El calor sube del núcleo.', 'Il calore sale dal nucleo.')),
  C('gel', 'feu', '❄️', N('Gel des cavernes', 'Cavern frost', 'Grottenvorst', 'Helada de las cavernas', 'Gelo delle caverne'),
    N('Braise engourdie', 'Numb ember', 'Verkilde gloed', 'Brasa entumecida', 'Brace intorpidita'), N('Un froid vif endort les flammes.', 'A sharp cold numbs the flames.', 'Bittere kou verdooft de vlammen.', 'Un frío intenso adormece las llamas.', 'Un freddo pungente assopisce le fiamme.')),
  C('cendres', 'nature', '🌫️', N('Cendres du crépuscule', 'Twilight ash', 'Schemeras', 'Cenizas del crepúsculo', 'Ceneri del crepuscolo'),
    N('Feuilles grises', 'Grey leaves', 'Grijze blaadjes', 'Hojas grises', 'Foglie grigie'), N('La cendre étouffe les feuilles.', 'Ash smothers the leaves.', 'As verstikt de bladeren.', 'La ceniza ahoga las hojas.', 'La cenere soffoca le foglie.')),
  C('secheresse', 'eau', '🏜️', N('Sécheresse des filons', 'Lode drought', 'Aderdroogte', 'Sequía de los filones', 'Siccità dei filoni'),
    N('Peau sèche', 'Dry skin', 'Droge huid', 'Piel seca', 'Pelle secca'), N('L\'air manque d\'humidité.', 'The air lacks moisture.', 'De lucht is te droog.', 'Al aire le falta humedad.', 'All\'aria manca umidità.')),
  C('maree', 'terre', '🌊', N('Marée des profondeurs', 'Deep tide', 'Dieptetij', 'Marea de las profundidades', 'Marea degli abissi'),
    N('Pattes boueuses', 'Muddy paws', 'Modderpoten', 'Patas embarradas', 'Zampe fangose'), N('Le sol est gorgé d\'eau.', 'The ground is waterlogged.', 'De grond is doorweekt.', 'El suelo está empapado.', 'Il suolo è zuppo d\'acqua.')),
  C('brumes', 'roche', '🧪', N('Brumes corrosives', 'Corrosive mists', 'Bijtende nevels', 'Brumas corrosivas', 'Nebbie corrosive'),
    N('Croûte friable', 'Crumbling crust', 'Brokkelkorst', 'Costra quebradiza', 'Crosta friabile'), N('La brume ronge la pierre.', 'The mist eats into stone.', 'De nevel vreet aan steen.', 'La bruma corroe la piedra.', 'La nebbia corrode la pietra.')),
  C('calme', 'air', '🫧', N('Calme des abysses', 'Abyssal calm', 'Stilte van de afgrond', 'Calma de los abismos', 'Calma degli abissi'),
    N('Souffle court', 'Short breath', 'Kortademig', 'Falta de aliento', 'Fiato corto'), N('L\'air ne bouge plus.', 'The air stands still.', 'De lucht staat stil.', 'El aire no se mueve.', 'L\'aria è immobile.')),
  C('brouillard', 'foudre', '🌩️', N('Brouillard conducteur', 'Conductive fog', 'Geleidende mist', 'Niebla conductora', 'Nebbia conduttiva'),
    N('Étincelles folles', 'Wild sparks', 'Dolle vonken', 'Chispas locas', 'Scintille impazzite'), N('Les décharges deviennent instables.', 'Discharges become unstable.', 'Ontladingen worden onstabiel.', 'Las descargas se vuelven inestables.', 'Le scariche diventano instabili.')),
  C('fremissement', 'cristal', '💥', N('Frémissement tectonique', 'Tectonic tremor', 'Tektonische trilling', 'Temblor tectónico', 'Tremito tettonico'),
    N('Fêlure vibrante', 'Humming crack', 'Zoemende barst', 'Grieta vibrante', 'Crepa vibrante'), N('Les vibrations troublent les cristaux.', 'Vibrations disturb the crystals.', 'Trillingen verstoren de kristallen.', 'Las vibraciones alteran los cristales.', 'Le vibrazioni turbano i cristalli.')),
];
const BY_ID = new Map(CLIMATES.map(c => [c.id, c])), TYPES = CLIMATES.map(c => c.type), PROFILES = ['equilibre', 'robuste', 'offensif', 'agile'];
/** Barème de départ (tools/balance/climate-279-sim.js), réglable au panel. */
const DEFAULTS = {
  risk: true, basePct: 6, healMinutes: 120, newcomerTrips: 3,
  resist: { profile: { equilibre: 14, robuste: 18, offensif: 11, agile: 9 }, speciesSpread: 6, ownSpread: 3, perLevel: 1, max: 40, species: {} },
  affinity: Object.fromEntries(CLIMATES.map(c => [c.id, c.type])), calendar: {}, ...effects.DEFAULTS,   // #283
};
const LIMITS = { basePct: [0, 25], healMinutes: [5, 720], newcomerTrips: [0, 50], profile: [0, 40], speciesSpread: [0, 20], ownSpread: [0, 10], perLevel: [0, 3], max: [0, 80], species: [0, 80] };

class ClimateError extends Error { constructor(message, code = 'bad_setting', status = 400) { super(message); this.code = code; this.status = status; } }
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };
const _hash = s => crypto.createHash('sha256').update(s).digest();
let _rand = n => crypto.randomInt(0, n);

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS climate_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS climate_rolls (
      exploration_id INTEGER PRIMARY KEY,
      user_id        INTEGER NOT NULL,
      creature_uuid  TEXT    NOT NULL,
      climate        TEXT    NOT NULL,
      chance_bp      INTEGER NOT NULL,
      sick           INTEGER NOT NULL CHECK (sick IN (0, 1)),
      day            TEXT    NOT NULL,
      started_ms     INTEGER NOT NULL,
      until_ms       INTEGER NOT NULL,
      ended_ms       INTEGER,
      ended_by       TEXT CHECK (ended_by IN ('remedy', 'release')),
      remedy         TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_climate_rolls_day ON climate_rolls (creature_uuid, day) WHERE sick = 1;
    CREATE INDEX IF NOT EXISTS idx_climate_rolls_user ON climate_rolls (user_id, exploration_id);
    CREATE TRIGGER IF NOT EXISTS trg_climate_rolls_frozen BEFORE UPDATE OF exploration_id, user_id, creature_uuid, climate, chance_bp, sick, day, started_ms, until_ms ON climate_rolls
      BEGIN SELECT RAISE(ABORT, 'Tirage de climat définitif (#279)'); END;
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Réel pour ce compte (public, ou comptes listés en privé/pilote). */
const open = userId => viewCache.once(`climate.open.${userId}`, () => { try { const a = previews.access(KEY, userId); return a.allowed === true && a.reason !== 'test'; } catch (_) { return false; } });
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };

const settings = () => viewCache.once('climate.settings', () => {
  let r = null;
  try { r = conn().prepare('SELECT * FROM climate_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}), out = structuredClone(DEFAULTS);
  for (const k of ['risk', 'basePct', 'healMinutes', 'newcomerTrips', 'calendar', 'boons', 'banes']) if (d[k] !== undefined) out[k] = d[k];
  out.resist = { ...out.resist, ...d.resist, profile: { ...out.resist.profile, ...d.resist?.profile } };
  out.affinity = { ...out.affinity, ...d.affinity }; out.effects = { ...out.effects, ...d.effects };
  return { ...out, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
});

/**
 * Réglages du panel, pour les départs suivants : une sortie en cours garde son risque. `calendar` : { 'AAAA-MM-JJ': climat | null }, jours à venir seulement.
 * `affinity` : les neuf types doivent rester couverts, une fois chacun. `risk: false` guérit aussitôt tous les malades.
 */
function updateSettings(input = {}, { actor = 'admin', nowMs = Date.now() } = {}) {
  const bad = (m, code) => { throw new ClimateError(m, code); };
  const obj = (v, label) => { if (!v || typeof v !== 'object' || Array.isArray(v)) bad(`${label} : réglages invalides.`); return Object.entries(v); };
  const num = (v, [lo, hi], label, whole = false) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (whole && !Number.isInteger(v))) bad(`${label} : nombre ${whole ? 'entier ' : ''}entre ${lo} et ${hi}.`); return Math.round(v * 100) / 100; };
  obj(input, 'Climats');
  const { version: _v, updatedAt: _a, updatedBy: _b, ...was } = settings(), next = structuredClone(was), today = dayOf(nowMs).key;
  if (input.risk !== undefined) { if (typeof input.risk !== 'boolean') bad('Risque de maladie : vrai ou faux.'); next.risk = input.risk; }
  if (input.basePct !== undefined) next.basePct = num(input.basePct, LIMITS.basePct, 'Risque de base (%)');
  if (input.healMinutes !== undefined) next.healMinutes = num(input.healMinutes, LIMITS.healMinutes, 'Guérison naturelle (minutes)', true);
  if (input.newcomerTrips !== undefined) next.newcomerTrips = num(input.newcomerTrips, LIMITS.newcomerTrips, 'Premières sorties protégées', true);
  if (input.resist !== undefined) for (const [k, v] of obj(input.resist, 'Résistance')) {
    if (k === 'profile') for (const [p, x] of obj(v, 'Résistance par profil')) { if (!PROFILES.includes(p)) bad(`Profil inconnu : ${String(p).slice(0, 40)}.`); next.resist.profile[p] = num(x, LIMITS.profile, `Résistance, ${p}`); }
    else if (k === 'species') for (const [id, x] of obj(v, 'Résistance par espèce')) {
      if (!conn().prepare('SELECT 1 FROM creature_species WHERE id = ?').get(id)) bad(`Espèce inconnue : ${String(id).slice(0, 40)}.`);
      if (x === null) delete next.resist.species[id]; else next.resist.species[id] = num(x, LIMITS.species, `${id}, résistance`);
    } else if (['speciesSpread', 'ownSpread', 'perLevel', 'max'].includes(k)) next.resist[k] = num(v, LIMITS[k], `Résistance, ${k}`, k.endsWith('Spread'));
    else bad(`Réglage inconnu : ${String(k).slice(0, 40)}.`);
  }
  if (input.affinity !== undefined) {
    for (const [id, t] of obj(input.affinity, 'Types fragiles')) { if (!BY_ID.has(id)) bad(`Climat inconnu : ${String(id).slice(0, 40)}.`); next.affinity[id] = t; }
    if (new Set(Object.values(next.affinity)).size !== TYPES.length || !Object.values(next.affinity).every(t => TYPES.includes(t))) bad('Types fragiles : chaque type une fois, et une seule.', 'bad_affinity');
  }
  for (const [k, label] of [['boons', 'Bienfaits'], ['banes', 'Gênes']]) if (input[k] !== undefined) { if (typeof input[k] !== 'boolean') bad(`${label} : vrai ou faux.`); next[k] = input[k]; }   // #283
  if (input.effects !== undefined) for (const [id, list] of obj(input.effects, 'Effets')) { const c = BY_ID.get(id); if (!c) bad(`Climat inconnu : ${String(id).slice(0, 40)}.`); next.effects[id] = effects.checkEffects(list, c.names.fr, TYPES, bad); }
  next.calendar = Object.fromEntries(Object.entries(next.calendar).filter(([k]) => k >= today));   // jours passés : le climat est déjà figé dans les sorties
  if (input.calendar !== undefined) for (const [k, id] of obj(input.calendar, 'Calendrier')) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || new Date(`${k}T00:00:00Z`).toISOString().slice(0, 10) !== k) bad(`Date invalide : ${String(k).slice(0, 40)}.`, 'bad_day');
    if (k <= today) bad('Calendrier : seulement à partir de demain, le climat du jour ne change pas en cours de route.', 'bad_day');
    if (id === null) delete next.calendar[k]; else if (!BY_ID.has(id)) bad(`Climat inconnu : ${String(id).slice(0, 40)}.`); else next.calendar[k] = id;
  }
  if (JSON.stringify(was) === JSON.stringify(next)) return { changed: false };
  let released = 0;
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO climate_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    if (was.risk && !next.risk) released = conn().prepare("UPDATE climate_rolls SET ended_ms = ?, ended_by = 'release' WHERE sick = 1 AND ended_ms IS NULL AND until_ms > ?").run(nowMs, nowMs).changes;
    conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run('climate_settings', JSON.stringify({ from: was, to: next, ...(released ? { released } : {}) }), actor);
  });
  return { changed: true, released };
}

// ── Calendrier (calcul pur) ──────────────────────────────────────────────────────

const _fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const START = Date.UTC(2026, 11, 31) / DAY;
/** Jour civil de Bruxelles : { key: 'AAAA-MM-JJ', n: rang depuis le premier jour }. */
function dayOf(ms) { const key = _fmt.format(new Date(ms)); return { key, n: Date.parse(`${key}T00:00:00Z`) / DAY - START }; }
const _keyOf = n => new Date((n + START) * DAY).toISOString().slice(0, 10);
/** Ordre des neuf climats d'un cycle : mélange propre au cycle ; le premier n'est jamais le dernier du cycle précédent. */
function _raw(cycle) { return CLIMATES.map(c => [_hash(`climat:${cycle}:${c.id}`).toString('hex'), c.id]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(x => x[1]); }
function cycleOf(cycle) { const l = _raw(cycle); if (l[0] === _raw(cycle - 1)[l.length - 1]) [l[0], l[1]] = [l[1], l[0]]; return l; }
/** Climat d'un jour (rang) : imposé au panel, sinon calculé. */
function climateOn(n, s = settings()) { const k = CLIMATES.length, forced = BY_ID.get(s.calendar[_keyOf(n)]); return forced ?? BY_ID.get(cycleOf(Math.floor(n / k))[((n % k) + k) % k]); }
const climateAt = (ms, s = settings()) => climateOn(dayOf(ms).n, s);

// ── Résistance et risque (calcul pur) ────────────────────────────────────────────

const _spread = (key, n) => _hash(key).readUInt32BE(0) % (n + 1);
/** Résistance d'un individu : { value, species, own, level }. `sp` : { id, stats } de son espèce. */
function resistance({ uuid, level = 1, sp }, s = settings()) {
  const st = require('./diglingStats'), profile = st.settings().species[sp.id]?.profile ?? st.profileOf(sp.stats), r = s.resist;
  const species = r.species[sp.id] ?? r.profile[profile] + _spread(`resistance:${sp.id}`, r.speciesSpread), own = uuid ? _spread(`resistance:${uuid}`, 2 * r.ownSpread) - r.ownSpread : 0, lvl = Math.round(r.perLevel * Math.max(0, level - 1) * 100) / 100;
  return { value: Math.round(Math.max(0, Math.min(r.max, species + own + lvl)) * 100) / 100, species, own, level: lvl };
}
/** Chance de maladie en dix-millièmes : l'entier tiré est exactement celui qui est affiché. */
const chanceBp = (resist, s = settings()) => Math.round(s.basePct * (1 - resist / 100) * 100);

const _species = id => require('./creatures').speciesView(id, false);
/** Sorties comptées dans la protection de départ d'un compte, au plus `n`. */
const _trips = (userId, n) => (n > 0 ? conn().prepare("SELECT COUNT(*) n FROM (SELECT 1 FROM creature_explorations WHERE user_id = ? AND test = 0 AND status != 'cancelled' LIMIT ?)").get(userId, n).n : 0);
const newcomerLeft = (userId, s = settings()) => viewCache.once(`climate.new.${userId}`, () => Math.max(0, s.newcomerTrips - _trips(userId, s.newcomerTrips)));
const _hadOn = (uuid, day) => !!conn().prepare('SELECT 1 FROM climate_rolls WHERE creature_uuid = ? AND day = ? AND sick = 1').get(uuid, day);
/**
 * Risque d'un départ maintenant : { climate, bp, resist, fragile, safe } ; `safe` = pourquoi un type fragile ne risque rien : 'new' (premières sorties), 'had'
 * (déjà malade aujourd'hui), 'off'. null = climats fermés à ce compte, ou Digling de recette.
 */
function riskOf(row, nowMs = Date.now(), s = settings()) {
  if (!row || row.test || row.scope !== 'real' || !open(row.owner_id)) return null;
  const sp = _species(row.species_id), climate = climateAt(nowMs, s), resist = resistance({ uuid: row.uuid, level: row.level, sp }, s), fragile = s.affinity[climate.id] === sp.typeId;
  const safe = !fragile ? null : !s.risk ? 'off' : newcomerLeft(row.owner_id, s) > 0 ? 'new' : _hadOn(row.uuid, dayOf(nowMs).key) ? 'had' : null;
  return { climate, resist, fragile, safe, bp: fragile && !safe ? chanceBp(resist.value, s) : 0 };
}
/** Ce qui est figé dans une récolte ordinaire ou une découverte, dans la transaction du départ. {} = climats fermés. */
function freeze(row, nowMs) {
  const r = riskOf(row, nowMs);
  return r ? { climate: { id: r.climate.id, ...(r.bp ? { bp: r.bp, resist: r.resist.value, heal: settings().healMinutes } : {}) } } : {};
}

// ── Retour et maladie ────────────────────────────────────────────────────────────

/** Tirage unique d'une sortie récupérée, dans la transaction de creatureExplore.claim. Rend la maladie (vue du joueur), ou null. */
function onReturn(userId, e, params, nowMs) {
  const c = params?.climate;
  if (e.test || !(c?.bp > 0) || !BY_ID.has(c.id) || !open(userId) || !settings().risk) return null;
  const day = dayOf(e.ends_ms).key;
  if (_hadOn(e.creature_uuid, day)) return null;
  const sick = _rand(10_000) < c.bp;
  conn().prepare('INSERT INTO climate_rolls (exploration_id, user_id, creature_uuid, climate, chance_bp, sick, day, started_ms, until_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(e.id, userId, e.creature_uuid, c.id, c.bp, sick ? 1 : 0, day, e.ends_ms, e.ends_ms + (c.heal ?? DEFAULTS.healMinutes) * MIN);
  return sick ? illness(e.creature_uuid, nowMs) : null;
}
/** Maladie en cours (ligne), ou null. */
function sickRow(uuid, nowMs = Date.now()) {
  const r = conn().prepare('SELECT * FROM climate_rolls WHERE creature_uuid = ? AND sick = 1 AND ended_ms IS NULL AND until_ms > ? ORDER BY until_ms DESC LIMIT 1').get(uuid, nowMs);
  return r && open(r.user_id) ? r : null;
}
/** Temps restant avant la guérison naturelle ; 0 = en forme. */
function sickMs(uuid, nowMs = Date.now()) { const r = sickRow(uuid, nowMs); return r ? r.until_ms - nowMs : 0; }
const _illView = (r, nowMs) => { const c = BY_ID.get(r.climate), on = r.sick === 1 && r.ended_ms == null && r.until_ms > nowMs; return { climate: c.id, names: c.ill, cause: c.names, image: c.image, icon: c.icon, since: r.started_ms, endsAt: r.until_ms, leftMs: on ? r.until_ms - nowMs : 0, ...(r.ended_by ? { by: r.ended_by } : {}), remedy: require('./pharmacy').remedyFor(c.id, on ? r.user_id : null) }; };
function illness(uuid, nowMs = Date.now()) { const r = sickRow(uuid, nowMs); return r && _illView(r, nowMs); }
/** Guérison par un remède, dans la transaction de l'appelant : une seule fois. */
function cure(row, remedy, nowMs) { return conn().prepare("UPDATE climate_rolls SET ended_ms = ?, ended_by = 'remedy', remedy = ? WHERE exploration_id = ? AND ended_ms IS NULL").run(nowMs, remedy, row.exploration_id).changes === 1; }
/** Maladies ramenées par ces sorties : Map(id de sortie → vue). Fiche de retour et historique (#259). */
function illnessesOf(ids, nowMs = Date.now()) {
  if (!ids.length) return new Map();
  return new Map(conn().prepare(`SELECT * FROM climate_rolls WHERE sick = 1 AND exploration_id IN (${ids.map(() => '?').join(',')})`).all(...ids).filter(r => BY_ID.has(r.climate)).map(r => [r.exploration_id, _illView(r, nowMs)]));
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const TYPES_IT = { glace: 'Ghiaccio', feu: 'Fuoco', nature: 'Natura', eau: 'Acqua', terre: 'Terra', roche: 'Roccia', air: 'Aria', foudre: 'Fulmine', cristal: 'Cristallo', esprit: 'Spirito' };   // le catalogue des types n'a que 4 langues
const _type = id => { const t = require('./creatures').types().find(x => x.id === id); return { id, icon: t?.icon ?? null, names: { it: TYPES_IT[id], ...(t?.names ?? { fr: id }) } }; };
const _pub = (c, s) => ({ id: c.id, icon: c.icon, image: c.image, names: c.names, why: c.why, type: _type(s.affinity[c.id]), effects: effects.listOf(c.id, s, _type) });
/** Climat du jour et de demain pour ce joueur ; null = fermé. */
function view(userId, nowMs = Date.now()) {
  if (!open(userId)) return null;
  const s = settings(), n = dayOf(nowMs).n;
  return { key: effects.keyOf(userId, nowMs), today: _pub(climateOn(n, s), s), tomorrow: _pub(climateOn(n + 1, s), s), changesInMs: require('./creatureExplore').brusselsDay(nowMs).resetMs - nowMs,
    risk: s.risk && s.basePct > 0, maxPct: s.basePct, healMinutes: s.healMinutes, newcomerLeft: newcomerLeft(userId, s), pharmacy: require('./pharmacy').summary(userId) };
}
/** Santé d'un Digling pour sa fiche, sa carte et le choix d'un départ. null = climats fermés, ou Digling de recette. */
function health(uuid, nowMs = Date.now()) {
  const r = riskOf(require('./creatureExplore').creatureRow(uuid), nowMs);
  return r && { resist: r.resist, fragile: r.fragile, ...(r.safe ? { safe: r.safe } : {}), pct: r.bp / 100, sick: illness(uuid, nowMs) };
}

/** Panel. Contient des identifiants d'espèces non publiques : jamais envoyé aux joueurs. */
function adminView(nowMs = Date.now()) {
  const s = settings(), c = conn(), n = dayOf(nowMs).n, one = (sql, ...a) => c.prepare(sql).get(...a);
  const rolls = one('SELECT COUNT(*) n, COALESCE(SUM(sick), 0) sick, COALESCE(SUM(chance_bp), 0) bp, COUNT(DISTINCT user_id) players FROM climate_rolls');
  return { feature: previews.settings(KEY).mode, settings: s, defaults: DEFAULTS, limits: LIMITS, climates: CLIMATES.map(x => ({ id: x.id, name: x.names.fr, ill: x.ill.fr, type: s.affinity[x.id] })), types: TYPES, effects: effects.adminView(s),
    days: Array.from({ length: 18 }, (_, i) => ({ day: _keyOf(n + i), climate: climateOn(n + i, s).id, forced: !!s.calendar[_keyOf(n + i)] })),
    stats: { rolls: rolls.n, sick: rolls.sick, expected: Math.round(rolls.bp / 100) / 100, players: rolls.players, now: one('SELECT COUNT(*) n FROM climate_rolls WHERE sick = 1 AND ended_ms IS NULL AND until_ms > ?', nowMs).n,
      remedy: one("SELECT COUNT(*) n FROM climate_rolls WHERE ended_by = 'remedy'").n },
    pharmacy: require('./pharmacy').adminView() };
}

/**
 * Joueur : GET /api/climate → { climate } (null = fermé). Admin : GET et PUT /api/admin/climate { climate?, pharmacy? } — les deux moitiés, ou aucune.
 */
function register(app, { limit, requireAdmin, actorOf }) {
  app.get('/api/climate', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json({ climate: view(req.session.userId) }); } catch (err) { console.error('[GET /api/climate]', err); return res.status(500).json({ error: 'Erreur serveur.' }); }
  });
  const run = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.json(fn(req)); } catch (err) {
      if (err instanceof ClimateError || err instanceof require('./village').VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[/api/admin/climate]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/climate', requireAdmin, run(() => adminView()));
  app.put('/api/admin/climate', requireAdmin, run(req => {
    const actor = actorOf(req), b = req.body ?? {};
    const done = db.runTransaction(() => ({ climate: b.climate === undefined ? null : updateSettings(b.climate, { actor }), pharmacy: b.pharmacy === undefined ? null : require('./pharmacy').updateSettings(b.pharmacy, { actor }) }));
    return { ...done, view: adminView() };
  }));
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue279-climates-beta-public-2026-12-31',
  note: 'GO du propriétaire du 30/12/2026 (#279 : climats quotidiens, résistance, maladies et Pharmacie, « GO réel dès tests verts ») + politique bêta #139 : climats, maladies à guérison gratuite et Pharmacie ouverts ensemble à tous les inscrits' };
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
      if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), fresh ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[climats] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[climats] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, CLIMATES, DEFAULTS, LIMITS, OPENING, ClimateError, init, open, isPublic, settings, updateSettings, dayOf, cycleOf, climateOn, climateAt, resistance, chanceBp, riskOf, freeze, onReturn, sickRow, sickMs, illness, cure, illnessesOf,
  newcomerLeft, view, health, publicOf: (id, s = settings()) => _pub(BY_ID.get(id), s), byId: id => BY_ID.get(id) ?? null, adminView, register, applyOpening, _setRand: fn => { _rand = fn ?? (n => crypto.randomInt(0, n)); } };
