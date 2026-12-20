/**
 * microBonus.js — Micro-bonus de dégâts fractionnaires (#81, étape C : BROUILLONS seulement).
 * Partagé par le jeu (navigateur) et le serveur (validation, aperçu admin) : aucune dépendance.
 *
 * Modèle déclaratif (un bonus = une ligne de configuration, jamais du code par objet) :
 *   { kind: 'damage_flat', value: 0,01–1 (au centième),
 *     target:   { type: 'all' } | { type: 'category', id: 'pierre' } | { type: 'block', id: 'pierre' },
 *     schedule: { from?: 'AAAA-MM-JJ', to?: 'AAAA-MM-JJ', months?: [1–12], weekdays?: [1–7 (lundi = 1)],
 *                 monthDays?: [1–31] (jours du mois, ex. 1–7 = première semaine de chaque mois, #86) },
 *     source?:  { eventId, itemId } }   // souvenir d'événement qui porterait l'effet (lien seul)
 * Toutes les conditions du calendrier se combinent (ET), évaluées sur la date civile de
 * Europe/Brussels ; calendrier vide = toujours. L'effet s'ajoute aux dégâts d'un COUP MANUEL
 * (pas à l'Auto-Dig, pas à la pioche émoussée #71) ; plusieurs bonus actifs s'additionnent (brouillons :
 * total plafonné à STACK_CAP ; souvenirs : sans plafond de collection). Posséder l'objet est permanent ; seule la période d'ACTIVITÉ de l'effet varie.
 *
 * Les brouillons de l'admin (✨ Micro-bonus) ne sont JAMAIS transmis au jeu. Seuls les bonus des
 * souvenirs d'événements possédés (server/souvenirEffects.js, décision du propriétaire du 04/12/2026)
 * arrivent dans GameState.eventBonuses, un par TYPE de souvenir, SANS plafond de cumul (décision du
 * propriétaire du 05/12/2026, issuecomment-7445082106) : seules les bornes techniques SAFETY_BOUNDS
 * (inatteignables) protègent contre les valeurs absurdes.
 */
(function (root) {
  'use strict';

  const TZ = 'Europe/Brussels';
  /**
   * Effets connus. `damage_flat` : dégâts ajoutés à un COUP MANUEL (valeur en dégâts, au centième).
   * `coins_pct` : pièces des blocs détruits, en POURCENT (0,3 = +0,3 %), au centième (#81, 04/12).
   * `charge_save_pct` : « pioche économe » (#81 v2, demande du propriétaire du 05/12) — part des coups
   * MANUELS à pleine puissance qui ne consomment pas de charge (#71), en POURCENT (1 = 1 coup sur 100),
   * déterministe (report de fraction sauvegardé, jamais de hasard) ; sans effet si la pioche à charges
   * est inactive ou émoussée ; jamais de charge ajoutée ni de recharge accélérée.
   */
  const KINDS = ['damage_flat', 'coins_pct', 'charge_save_pct'];
  /** Bornes par effet : [min, max d'un bonus, plafond absolu du cumul]. */
  const BOUNDS = { damage_flat: [0.01, 1, 1], coins_pct: [0.05, 5, 5], charge_save_pct: [0.1, 5, 5] };
  /**
   * Plafonds de CUMUL des bonus de souvenirs d'événements : AUCUN (décision du propriétaire du 05/12/2026,
   * issuecomment-7445082106, qui remplace les plafonds +0,02 dégât / +2 % de pièces / 3 % de charges du
   * 04–05/12). Chaque TYPE distinct possédé donne la totalité de son effet, à vie, et les types distincts
   * s'additionnent mois après mois. `null` = pas de plafond (l'aide #56-Q masque alors sa ligne).
   */
  const SOUVENIR_CAPS = Object.freeze({ damage: null, coinsPct: null, chargeSavePct: null });
  /**
   * Bornes TECHNIQUES de sécurité (pas des plafonds de collection) : valeurs finies, sans débordement,
   * inatteignables par une collection réelle (+10 000 dégâts = 500 000 souvenirs à +0,02). La pioche
   * économe est bornée à 100 % parce qu'un coup ne peut pas être « plus que gratuit » : au-delà, chaque
   * coup à pleine puissance est gratuit et rien n'est retiré à la collection (voir chargeSaveStep).
   */
  const SAFETY_BOUNDS = Object.freeze({ damage: 10000, coinsPct: 1000000, chargeSavePct: 100 });
  const CATEGORIES = ['terre', 'pierre', 'minerai', 'coffre', 'gemme'];
  /** Bornes d'un bonus et du cumul (dégâts par coup). */
  const VALUE_MIN = 0.01;
  const VALUE_MAX = 1;
  const STACK_CAP = 1;
  /**
   * Sources STRUCTURELLES (#136, Forge du village) : un niveau de forge vaut +1 à +N dégâts entiers, au-delà de la
   * borne d'un micro-bonus (1). Reconnues par `source.forge` ; mêmes règles sinon (coup manuel, cible, pas d'émoussé).
   */
  const STRUCT_MAX = Object.freeze({ damage_flat: 20 });
  const isStructural = b => !!(b && b.source && typeof b.source === 'object' && b.source.forge);
  const _vMax = (b, kind) => (isStructural(b) && STRUCT_MAX[kind] ? STRUCT_MAX[kind] : BOUNDS[kind][1]);
  const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const cents = v => Math.round(Number(v) * 100);
  const _SAFE_KEY = { damage_flat: 'damage', coins_pct: 'coinsPct', charge_save_pct: 'chargeSavePct' };

  class MicroBonusError extends Error {
    constructor(message) { super(message); this.status = 400; }
  }

  function _date(v, label) {
    if (v == null || v === '') return null;
    const s = String(v);
    const d = new Date(`${s}T00:00:00Z`);
    if (!DATE_RE.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
      throw new MicroBonusError(`${label} : date AAAA-MM-JJ attendue.`);
    }
    return s;
  }

  function _ints(list, min, max, label) {
    if (list == null || list === '') return null;
    // Saisie texte : « 1-7 » ou « 1, 15 » (plages inclusives, #86)
    const words = Array.isArray(list) ? list : String(list).split(/[;,\s]+/).filter(Boolean);
    const arr = [];
    for (const w of words) {
      const m = typeof w === 'string' && /^(\d+)\s*[-–]\s*(\d+)$/.exec(w);
      if (m && Number(m[2]) >= Number(m[1]) && Number(m[2]) - Number(m[1]) < 31) for (let n = Number(m[1]); n <= Number(m[2]); n++) arr.push(n);
      else arr.push(Number(w));
    }
    if (!arr.length) return null;
    if (arr.some(n => !Number.isInteger(n) || n < min || n > max)) throw new MicroBonusError(`${label} : entiers de ${min} à ${max}.`);
    return [...new Set(arr)].sort((a, b) => a - b);
  }

  /**
   * Bonus saisi → bonus normalisé (lève MicroBonusError si invalide).
   * La valeur est ramenée au centième ; une valeur hors bornes est refusée (jamais tronquée en silence).
   */
  function normalize(input) {
    const b = input && typeof input === 'object' ? input : {};
    const kind = b.kind ?? 'damage_flat';
    if (!KINDS.includes(kind)) throw new MicroBonusError('Type d\'effet inconnu (« dégâts par coup », « % de pièces » ou « % de charges économisées »).');
    const vMin = BOUNDS[kind][0], vMax = _vMax(b, kind);
    const raw = Number(b.value);
    if (!Number.isFinite(raw)) throw new MicroBonusError('Intensité : nombre attendu.');
    const c = cents(raw);
    if (Math.abs(raw * 100 - c) > 1e-6) throw new MicroBonusError('Intensité : au plus 2 décimales (ex. 0,25).');
    if (c < cents(vMin) || c > cents(vMax)) {
      throw new MicroBonusError(kind === 'coins_pct' ? `Intensité : de ${vMin} à ${vMax} % de pièces.`
        : kind === 'charge_save_pct' ? `Intensité : de ${vMin} à ${vMax} % de charges économisées.` : `Intensité : de ${vMin} à ${vMax} dégât par coup.`);
    }

    const t = b.target && typeof b.target === 'object' ? b.target : { type: 'all' };
    let target;
    if (!t.type || t.type === 'all') target = { type: 'all' };
    else if (t.type === 'category') {
      if (!CATEGORIES.includes(t.id)) throw new MicroBonusError('Cible : catégorie de blocs inconnue.');
      target = { type: 'category', id: t.id };
    } else if (t.type === 'block') {
      if (typeof t.id !== 'string' || !ID_RE.test(t.id)) throw new MicroBonusError('Cible : identifiant de bloc invalide.');
      target = { type: 'block', id: t.id };
    } else throw new MicroBonusError('Cible : tous les blocs, une catégorie ou un bloc.');

    const s = b.schedule && typeof b.schedule === 'object' ? b.schedule : {};
    const schedule = {};
    const from = _date(s.from, 'Début'), to = _date(s.to, 'Fin');
    if (from) schedule.from = from;
    if (to) schedule.to = to;
    if (from && to && to < from) throw new MicroBonusError('Fin avant le début.');
    const months = _ints(s.months, 1, 12, 'Mois');
    const weekdays = _ints(s.weekdays, 1, 7, 'Jours de la semaine');
    if (months) schedule.months = months;
    if (weekdays) schedule.weekdays = weekdays;
    const monthDays = _ints(s.monthDays, 1, 31, 'Jours du mois');
    if (monthDays) schedule.monthDays = monthDays;

    const out = { kind, value: c / 100, target, schedule };
    if (b.source && typeof b.source === 'object' && (b.source.eventId || b.source.itemId)) {
      const { eventId, itemId } = b.source;
      if (!ID_RE.test(String(eventId ?? '')) || !ID_RE.test(String(itemId ?? ''))) {
        throw new MicroBonusError('Souvenir lié : identifiants d\'événement et d\'objet attendus.');
      }
      out.source = { eventId, itemId };
    } else if (isStructural(b)) {
      if (!ID_RE.test(String(b.source.forge))) throw new MicroBonusError('Forge : branche invalide.');
      out.source = { forge: b.source.forge, ...(Number.isSafeInteger(b.source.level) ? { level: b.source.level } : {}) };
    }
    return out;
  }

  /** Date civile à Bruxelles : { ymd: 'AAAA-MM-JJ', month: 1–12, weekday: 1–7 (lundi = 1) }. */
  let _fmt = null;   // formateur créé une fois (coûteux) : appelé à chaque coup et dans les simulations
  function brusselsDay(nowMs) {
    const parts = {};
    _fmt ??= new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    for (const p of _fmt.formatToParts(new Date(nowMs))) parts[p.type] = p.value;
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) + 1;
    return { ymd: `${parts.year}-${parts.month}-${parts.day}`, month: Number(parts.month), day: Number(parts.day), weekday };
  }

  /** Le calendrier du bonus est-il ouvert à cet instant (heure de Bruxelles) ? */
  function isActiveAt(bonus, nowMs) {
    const s = bonus.schedule || {};
    const d = brusselsDay(nowMs);
    if (s.from && d.ymd < s.from) return false;
    if (s.to && d.ymd > s.to) return false;
    if (s.months && !s.months.includes(d.month)) return false;
    if (s.weekdays && !s.weekdays.includes(d.weekday)) return false;
    if (s.monthDays && !s.monthDays.includes(d.day)) return false;
    return true;
  }

  /** Le bonus vise-t-il ce type de bloc ({ id | name, category }) ? */
  function appliesTo(bonus, blockType) {
    const t = bonus.target || { type: 'all' };
    if (t.type === 'all') return true;
    if (!blockType) return false;
    if (t.type === 'category') return blockType.category === t.id;
    const id = blockType.id || String(blockType.name || '').replace(/^block\./, '');
    return id === t.id;
  }

  /**
   * Bonus total (au centième, calcul exact en centièmes entiers) des bonus actifs d'un effet (`kind`,
   * dégâts par défaut) pour ce bloc à cet instant. `cap` : borne du cumul. Sans `cap` : plafond des
   * BROUILLONS admin (BOUNDS[kind][2]). Les souvenirs passent SAFETY_BOUNDS (aucun plafond de collection).
   */
  function total(bonuses, { block, nowMs = Date.now(), kind = 'damage_flat', cap = null } = {}) {
    if (!Array.isArray(bonuses) || !bonuses.length || !BOUNDS[kind]) return 0;
    const hard = BOUNDS[kind][2];
    const capC = cap == null || !(Number(cap) >= 0) ? cents(hard) : Math.min(cents(cap), cents(SAFETY_BOUNDS[_SAFE_KEY[kind]]));
    let sum = 0;
    for (const b of bonuses) {
      if (!b || b.kind !== kind || !(b.value > 0)) continue;
      if (appliesTo(b, block) && isActiveAt(b, nowMs)) sum += Math.min(cents(b.value), cents(_vMax(b, kind)));
    }
    return Math.min(sum, capC) / 100;
  }

  /** Dégâts d'un coup manuel à pleine puissance : base + bonus actifs, au centième. */
  function clickDamage(base, bonuses, ctx) {
    return Math.max(0, cents(base) + cents(total(bonuses, { ...(ctx || {}), kind: 'damage_flat' }))) / 100;
  }

  /** Pourcentage de pièces en plus (borné par `cap`) pour ce bloc à cet instant. */
  function coinsPct(bonuses, ctx) {
    return total(bonuses, { ...(ctx || {}), kind: 'coins_pct' });
  }

  /** Pourcentage de coups à pleine puissance sans consommation de charge (borné par `cap`) pour ce bloc à cet instant. */
  function chargeSavePct(bonuses, ctx) {
    return total(bonuses, { ...(ctx || {}), kind: 'charge_save_pct' });
  }

  /**
   * Pioche économe (#81 v2) : avance le report de `pct` % et dit si CE coup est gratuit. Déterministe :
   * 2 % = exactement 1 coup sur 50, 5 % = 1 sur 20, jamais de tirage. `carry` ∈ [0, 1) est sauvegardé
   * (F5, autre appareil). Sans plafond de collection (05/12) : le cumul n'est borné qu'à 100 % — à
   * 100 % ou plus, CHAQUE coup à pleine puissance est gratuit (la pioche ne s'use plus) ; une
   * probabilité > 100 % n'a pas de sens et aucun coup ne peut rendre plus d'une charge.
   * @returns {{ free: boolean, carry: number }}
   */
  function chargeSaveStep(carry, pct) {
    const c0 = Number.isFinite(carry) && carry >= 0 && carry < 1 ? carry : 0;
    if (!(pct > 0)) return { free: false, carry: c0 };
    const c = c0 + Math.min(Number(pct), SAFETY_BOUNDS.chargeSavePct) / 100;
    if (c >= 1 - 1e-9) return { free: true, carry: Math.max(0, c - 1) };
    return { free: false, carry: c };
  }

  // ── Textes (aperçu admin ; fiche objet du joueur le jour où un effet sera activé) ──────────────

  const TXT = {
    fr: {
      catNames: { terre: 'Terre', pierre: 'Pierre', minerai: 'Minerai', coffre: 'Coffre', gemme: 'Gemme' },
      gain: (v, n) => `+${v} dégât${n < 2 ? '' : 's'} par coup`, coins: v => `+${v} % de pièces`,
      save: v => `Pioche économe : ${v} % des coups à pleine puissance sans consommer de charge`,
      all: 'sur tous les blocs', cat: n => `sur les blocs de la catégorie « ${n} »`, block: n => `sur le bloc « ${n} »`,
      always: 'toujours', from: d => `à partir du ${d}`, to: d => `jusqu'au ${d}`, range: (a, b) => `du ${a} au ${b}`,
      months: m => `en ${m}`, weekdays: w => `les ${w}`,
      dayRange: (a, b) => `du ${a === 1 ? '1er' : a} au ${b} de chaque mois`, days: l => `le${l.includes(',') || l.includes(' et ') ? 's' : ''} ${l} de chaque mois`,
      next: d => `prochain créneau le ${d}`, until: d => `jusqu'au ${d} inclus`,
      and: ' et ', active: 'Actif actuellement', inactive: w => `Inactif — actif ${w}`, ended: d => `Terminé le ${d}`, soon: d => `Commence le ${d}`,
      monthNames: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
      dayNames: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
    },
    en: {
      catNames: { terre: 'Dirt', pierre: 'Stone', minerai: 'Ore', coffre: 'Chest', gemme: 'Gem' },
      gain: v => `+${v} damage per hit`, coins: v => `+${v}% coins`,
      save: v => `Thrifty pickaxe: ${v}% of full-power hits use no charge`,
      all: 'on every block', cat: n => `on “${n}” blocks`, block: n => `on “${n}”`,
      always: 'always', from: d => `from ${d}`, to: d => `until ${d}`, range: (a, b) => `from ${a} to ${b}`,
      months: m => `in ${m}`, weekdays: w => `on ${w}`,
      dayRange: (a, b) => `on days ${a}–${b} of each month`, days: l => `on day${l.includes(',') || l.includes(' and ') ? 's' : ''} ${l} of each month`,
      next: d => `next window on ${d}`, until: d => `until ${d} included`,
      and: ' and ', active: 'Active now', inactive: w => `Inactive — active ${w}`, ended: d => `Ended on ${d}`, soon: d => `Starts on ${d}`,
      monthNames: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      dayNames: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    },
    nl: {
      catNames: { terre: 'Aarde', pierre: 'Steen', minerai: 'Erts', coffre: 'Kist', gemme: 'Edelsteen' },
      gain: v => `+${v} schade per slag`, coins: v => `+${v}% munten`,
      save: v => `Zuinig houweel: ${v}% van de slagen op volle kracht kost geen lading`,
      all: 'op alle blokken', cat: n => `op blokken van het type „${n}”`, block: n => `op het blok „${n}”`,
      always: 'altijd', from: d => `vanaf ${d}`, to: d => `tot ${d}`, range: (a, b) => `van ${a} tot ${b}`,
      months: m => `in ${m}`, weekdays: w => `op ${w}`,
      dayRange: (a, b) => `van de ${a}e tot de ${b}e van elke maand`, days: l => `op dag ${l} van elke maand`,
      next: d => `volgende periode op ${d}`, until: d => `tot en met ${d}`,
      and: ' en ', active: 'Nu actief', inactive: w => `Inactief — actief ${w}`, ended: d => `Beëindigd op ${d}`, soon: d => `Begint op ${d}`,
      monthNames: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
      dayNames: ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'], plural: 'en',
    },
    es: {
      catNames: { terre: 'Tierra', pierre: 'Piedra', minerai: 'Mineral', coffre: 'Cofre', gemme: 'Gema' },
      gain: v => `+${v} de daño por golpe`, coins: v => `+${v} % de monedas`,
      save: v => `Pico ahorrador: el ${v} % de los golpes a plena potencia no gasta carga`,
      all: 'en todos los bloques', cat: n => `en los bloques de tipo «${n}»`, block: n => `en el bloque «${n}»`,
      always: 'siempre', from: d => `desde el ${d}`, to: d => `hasta el ${d}`, range: (a, b) => `del ${a} al ${b}`,
      months: m => `en ${m}`, weekdays: w => `los ${w}`,
      dayRange: (a, b) => `del ${a} al ${b} de cada mes`, days: l => `el día ${l} de cada mes`,
      next: d => `próximo periodo el ${d}`, until: d => `hasta el ${d} incluido`,
      and: ' y ', active: 'Activo ahora', inactive: w => `Inactivo — activo ${w}`, ended: d => `Terminado el ${d}`, soon: d => `Empieza el ${d}`,
      monthNames: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
      dayNames: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'], plural: '',
    },
  };

  function _num(v, lang) {
    try { return Number(v).toLocaleString(lang, { maximumFractionDigits: 2, useGrouping: false }); }
    catch (_) { return String(v); }
  }

  function _list(items, x) {
    if (items.length < 2) return items.join('');
    return `${items.slice(0, -1).join(', ')}${x.and}${items[items.length - 1]}`;
  }

  function _day(ymd, lang) {
    const [y, m, d] = ymd.split('-');
    return lang === 'en' ? `${y}-${m}-${d}` : `${d}/${m}/${y}`;   // nl, es : JJ/MM/AAAA
  }

  /** Période d'activité lisible (« les lundis en novembre », « du 01/11/2026 au 30/11/2026 »…). */
  function describeSchedule(schedule = {}, lang = 'fr') {
    const x = TXT[lang] || TXT.en;
    const bits = [];
    if (schedule.weekdays) {
      const pl = x.plural ?? 's';
      bits.push(x.weekdays(_list(schedule.weekdays.map(n => `${x.dayNames[n - 1]}${x.dayNames[n - 1].endsWith('s') ? '' : pl}`), x)));
    }
    if (schedule.monthDays) {
      const m = schedule.monthDays;
      const contiguous = m.length > 2 && m[m.length - 1] - m[0] === m.length - 1;
      bits.push(contiguous ? x.dayRange(m[0], m[m.length - 1]) : x.days(_list(m.map(String), x)));
    }
    if (schedule.months) bits.push(x.months(_list(schedule.months.map(n => x.monthNames[n - 1]), x)));
    if (schedule.from && schedule.to) bits.push(x.range(_day(schedule.from, lang), _day(schedule.to, lang)));
    else if (schedule.from) bits.push(x.from(_day(schedule.from, lang)));
    else if (schedule.to) bits.push(x.to(_day(schedule.to, lang)));
    return bits.length ? bits.join(' ') : x.always;
  }

  /**
   * Texte d'effet : « +0,25 dégât par coup sur le bloc « Pierre » — les lundis ».
   * @param {object} names  { blocks: { id: nom }, categories: { id: nom } } (facultatif)
   */
  function describe(bonus, lang = 'fr', names = {}) {
    const x = TXT[lang] || TXT.en;
    const t = bonus.target || { type: 'all' };
    const where = t.type === 'category' ? x.cat(names.categories?.[t.id] || x.catNames?.[t.id] || t.id)
      : t.type === 'block' ? x.block(names.blocks?.[t.id] || t.id) : x.all;
    const when = describeSchedule(bonus.schedule, lang);
    const extras = Array.isArray(bonus.extras) ? bonus.extras.filter(e => e && KINDS.includes(e.kind)) : [];
    const more = extras.length ? ` + ${extras.map(e => describe({ ...e, extras: null }, lang, names)).join(' + ')}` : '';
    if (bonus.kind === 'charge_save_pct') {   // vaut pour tous les blocs : pas de « sur tous les blocs »
      return `${x.save(_num(bonus.value, lang))}${t.type === 'all' ? '' : ` ${where}`}${when === x.always ? '' : ` — ${when}`}${more}`;
    }
    const gain = bonus.kind === 'coins_pct' ? x.coins(_num(bonus.value, lang)) : x.gain(_num(bonus.value, lang), bonus.value);
    return `${gain} ${where}${when === x.always ? '' : ` — ${when}`}${more}`;
  }

  /** Nom court de la cible (« Pierre », « blocs Minerai »…) ; '' pour tous les blocs (#114, résumé compact). */
  function targetLabel(target, lang = 'fr', names = {}) {
    const x = TXT[lang] || TXT.en;
    const t = target || { type: 'all' };
    if (t.type === 'category') return names.categories?.[t.id] || x.catNames?.[t.id] || t.id;
    if (t.type === 'block') return names.blocks?.[t.id] || t.id;
    return '';
  }

  /**
   * Effet + état de CHAQUE effet (05/12) : « +0,02 dégât … — les lundis (Inactif — actif les lundis) + Pioche
   * économe : 0,5 % … (Actif actuellement) ». Le second effet v2 a son propre état : jamais celui du principal.
   */
  function describeWithState(bonus, lang = 'fr', nowMs = Date.now(), names = {}) {
    const one = e => `${describe({ ...e, extras: null }, lang, names)} (${stateAt(e, nowMs, lang).text})`;
    const extras = Array.isArray(bonus.extras) ? bonus.extras.filter(e => e && KINDS.includes(e.kind)) : [];
    return [bonus, ...extras].map(one).join(' + ');
  }

  /** État à cet instant : { code: active | inactive | ended | upcoming, text }. */
  function stateAt(bonus, nowMs = Date.now(), lang = 'fr') {
    const x = TXT[lang] || TXT.en;
    const s = bonus.schedule || {};
    const d = brusselsDay(nowMs);
    if (s.to && d.ymd > s.to) return { code: 'ended', text: x.ended(_day(s.to, lang)) };
    if (s.from && d.ymd < s.from) return { code: 'upcoming', text: x.soon(_day(s.from, lang)) };
    if (isActiveAt(bonus, nowMs)) return { code: 'active', text: x.active };
    return { code: 'inactive', text: x.inactive(describeSchedule(s, lang)) };
  }

  /**
   * Prochaine bascule du calendrier (#86, « actif actuellement / prochain créneau ») : jour civil de
   * Bruxelles où l'état change. Actif → dernier jour actif (`until`) ; inactif → premier jour actif
   * (`next`). null si l'état ne change plus (toujours actif, ou plus jamais actif). Le calcul avance
   * de jour civil en jour civil (midi UTC) : indépendant des changements d'heure.
   */
  function nextChange(bonus, nowMs = Date.now(), { maxDays = 800 } = {}) {
    const today = brusselsDay(nowMs).ymd;
    const noon = ymd => Date.parse(`${ymd}T12:00:00Z`);
    const was = isActiveAt(bonus, noon(today));
    let prev = today;
    for (let k = 1; k <= maxDays; k++) {
      const ymd = new Date(noon(today) + k * 86_400_000).toISOString().slice(0, 10);
      if (isActiveAt(bonus, noon(ymd)) !== was) return was ? { code: 'until', ymd: prev } : { code: 'next', ymd };
      prev = ymd;
    }
    return null;
  }

  /** Texte « prochain créneau le 03/12/2026 » / « jusqu'au 07/12/2026 inclus » ('' si aucun changement). */
  function describeNext(bonus, nowMs = Date.now(), lang = 'fr') {
    const x = TXT[lang] || TXT.en;
    const n = nextChange(bonus, nowMs);
    return n ? x[n.code](_day(n.ymd, lang)) : '';
  }

  const MicroBonus = {
    TZ, KINDS, BOUNDS, CATEGORIES, VALUE_MIN, VALUE_MAX, STACK_CAP, SOUVENIR_CAPS, SAFETY_BOUNDS, MicroBonusError,
    normalize, brusselsDay, isActiveAt, appliesTo, total, clickDamage, coinsPct, chargeSavePct, chargeSaveStep, describe, describeWithState, targetLabel, describeSchedule, stateAt, nextChange, describeNext,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MicroBonus;
  else root.MicroBonus = MicroBonus;
})(typeof globalThis !== 'undefined' ? globalThis : this);
