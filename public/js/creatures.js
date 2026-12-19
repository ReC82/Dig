/**
 * creatures.js — Œufs fossilisés, incubation interactive et créatures (#135). Dessine deux onglets de l'inventaire
 * (Collection → 🎒 Inventaire) : « 🥚 Objets spéciaux » (œufs, incubation) et « 🦎 Créatures ». Tout vient du serveur
 * (GET /api/creatures) : un compte sans accès reçoit un 404 et ces onglets n'apparaissent pas.
 *
 * Incubation calculée par le serveur (hors ligne) : charbon consommé selon le temps réellement chauffé, caresse au
 * moins tous les X jours (sinon ralenti ou pause), l'œuf n'est jamais perdu. Chaque action porte une clé de requête
 * unique, réutilisée si le réseau coupe : rien n'est compté deux fois. Aucun visuel généré : œuf et réactions en CSS.
 */
const DigCreatures = (() => {
  'use strict';

  const TXT = {
    fr: {
      tab_special: '🥚 Objets spéciaux', tab_creatures: '🦎 Créatures', sandbox: 'Avant-première : œufs et charbon de TEST, horloge accélérée (×{k}). Rien ne touche ta vraie partie.',
      egg: 'Œuf fossilisé', serial: 'n° {n} / {c}', serial_test: 'n° {n} (TEST)', found: 'Trouvé le {d}', edition: '{e}',
      no_special: 'Aucun objet spécial pour l\'instant. Les œufs fossilisés sont extrêmement rares : continue de miner !',
      talent_soon: 'bientôt actif',
      hunt: 'Sous {d} m, un bloc de {m} cassé à la main peut cacher un œuf fossilisé de l\'{e} : encore {r} / {c} à découvrir, 1 par joueur. Ni l\'Auto-Dig, ni les bombes, ni les runes ne comptent.',
      no_creatures: 'Aucune créature pour l\'instant. Fais éclore un œuf fossilisé dans ton incubateur.',
      st_stored: 'Conservé dans ton inventaire', incubate: '🪺 Mettre en incubation', need_incubator: 'Construis d\'abord un incubateur dans 🏡 Mon village (après la maison).',
      incubator_busy: 'Ton incubateur est occupé par un autre œuf.',
      warm: '🔥 Au chaud', cold: '🥶 Froid : ajoute du charbon', slowed: '😴 Ralenti ({p} %) : caresse-le !', paused: '⏸️ En pause : caresse-le !', ready: '🐣 Prêt à éclore !',
      progress: 'Incubation : {p} %', fuel: 'Charbon : {f} / {m}', fuel_left: '≈ {t} de chaleur', care_last: 'Dernière caresse : il y a {t}', care_due: 'Prochaine caresse avant : {d}',
      care_late: 'Caresse en retard depuis {t}', eta: 'Éclosion estimée (au chaud et caressé) : dans {t}',
      add_fuel: '🔥 Ajouter', fuel_qty: 'Charbon à ajouter', stock: 'Ton stock : {n}', pet: '🤲 Caresser', hatch: '🐣 Faire éclore',
      rules: 'Garde l\'œuf au chaud ({f} charbon par heure, réserve max {m}) et caresse-le au moins toutes les {c} h. Sans charbon ou sans caresse, il attend : il n\'est jamais perdu. Durée : {d}.',
      petted: 'Tu caresses l\'œuf… il frémit doucement. 💛', fueled: '{q} charbon ajouté.', hatched: 'L\'œuf a éclos : voici {n} ! 🎉', incubated: 'Œuf placé dans l\'incubateur.',
      found_toast: 'Incroyable ! Tu as trouvé un œuf fossilisé (n° {n}) ! 🥚', err: 'Action impossible.', e_net: 'Réseau indisponible : réessaie, rien ne sera compté deux fois.',
      e_missing: 'Pas assez de charbon dans ton inventaire.', e_reserve_full: 'La réserve est trop pleine pour cette quantité (place : {room}).', e_not_ready: 'Pas encore prêt.',
      male: '♂ Mâle', female: '♀ Femelle', level: 'Niveau {n}', stamina: 'Stamina {a} / {b}', variant: 'Variante : {v}', born: 'Éclos le {d}', from_egg: 'Né de l\'œuf n° {n}, trouvé le {d}',
      stats: 'Statistiques', s_hp: 'PV', s_atk: 'Attaque', s_def: 'Défense', s_shield: 'Bouclier', s_speed: 'Vitesse', skills: 'Compétences', active: 'Active', passive: 'Passive',
      cost_cd: 'coût {c} · recharge {s} s', test: 'TEST', soon_note: 'Bientôt : niveaux, expéditions et plus encore. Pour l\'instant, ta créature est une pièce unique de ta collection.',
      disc_title: 'Œuf fossilisé découvert !', disc_story: 'Une forme ovale et lourde, fissurée d\'ambre, s\'est détachée de la roche. Quelque chose dort à l\'intérieur depuis des millénaires…',
      disc_note: 'Il est rangé dans Collection → 🎒 Inventaire → 🥚 Objets spéciaux. Son numéro est unique et le restera.', disc_edition: '{e} · n° {n} / {c}',
      incubation_soon: 'Garde-le précieusement : l\'incubation arrive bientôt.',
      loading: 'Chargement…', d: 'j', h: 'h', m: 'min',
    },
    en: {
      tab_special: '🥚 Special items', tab_creatures: '🦎 Creatures', sandbox: 'Preview: TEST eggs and coal, accelerated clock (×{k}). Nothing touches your real game.',
      egg: 'Fossil egg', serial: 'No. {n} / {c}', serial_test: 'No. {n} (TEST)', found: 'Found on {d}', edition: '{e}',
      no_special: 'No special items yet. Fossil eggs are extremely rare: keep digging!',
      talent_soon: 'active soon',
      hunt: 'Below {d} m, a {m} block broken by hand may hide a fossil egg from the {e}: {r} / {c} still to find, 1 per player. Auto-Dig, bombs and runes never count.',
      no_creatures: 'No creatures yet. Hatch a fossil egg in your incubator.',
      st_stored: 'Kept in your inventory', incubate: '🪺 Place in incubator', need_incubator: 'First build an incubator in 🏡 My village (after the house).',
      incubator_busy: 'Your incubator is busy with another egg.',
      warm: '🔥 Warm', cold: '🥶 Cold: add coal', slowed: '😴 Slowed down ({p}%): pet it!', paused: '⏸️ Paused: pet it!', ready: '🐣 Ready to hatch!',
      progress: 'Incubation: {p}%', fuel: 'Coal: {f} / {m}', fuel_left: '≈ {t} of heat', care_last: 'Last petted: {t} ago', care_due: 'Pet it again before: {d}',
      care_late: 'Petting overdue for {t}', eta: 'Estimated hatching (kept warm and petted): in {t}',
      add_fuel: '🔥 Add', fuel_qty: 'Coal to add', stock: 'Your stock: {n}', pet: '🤲 Pet', hatch: '🐣 Hatch',
      rules: 'Keep the egg warm ({f} coal per hour, max reserve {m}) and pet it at least every {c} h. Without coal or petting it just waits: it is never lost. Duration: {d}.',
      petted: 'You pet the egg… it gently quivers. 💛', fueled: '{q} coal added.', hatched: 'The egg hatched: meet {n}! 🎉', incubated: 'Egg placed in the incubator.',
      found_toast: 'Amazing! You found a fossil egg (No. {n})! 🥚', err: 'Action not possible.', e_net: 'Network unavailable: try again, nothing will be counted twice.',
      e_missing: 'Not enough coal in your inventory.', e_reserve_full: 'The reserve is too full for that amount (room: {room}).', e_not_ready: 'Not ready yet.',
      male: '♂ Male', female: '♀ Female', level: 'Level {n}', stamina: 'Stamina {a} / {b}', variant: 'Variant: {v}', born: 'Hatched on {d}', from_egg: 'Born from egg No. {n}, found on {d}',
      stats: 'Stats', s_hp: 'HP', s_atk: 'Attack', s_def: 'Defense', s_shield: 'Shield', s_speed: 'Speed', skills: 'Skills', active: 'Active', passive: 'Passive',
      cost_cd: 'cost {c} · cooldown {s} s', test: 'TEST', soon_note: 'Coming soon: levels, expeditions and more. For now, your creature is a unique piece of your collection.',
      disc_title: 'Fossil egg discovered!', disc_story: 'A heavy oval shape, cracked with amber, came loose from the rock. Something has been sleeping inside for millennia…',
      disc_note: 'It is stored in Collection → 🎒 Inventory → 🥚 Special items. Its number is unique and will stay that way.', disc_edition: '{e} · No. {n} / {c}',
      incubation_soon: 'Keep it safe: incubation is coming soon.',
      loading: 'Loading…', d: 'd', h: 'h', m: 'min',
    },
    nl: {
      tab_special: '🥚 Speciale voorwerpen', tab_creatures: '🦎 Wezens', sandbox: 'Voorproef: TEST-eieren en -steenkool, versnelde klok (×{k}). Niets raakt je echte spel.',
      egg: 'Fossiel ei', serial: 'nr. {n} / {c}', serial_test: 'nr. {n} (TEST)', found: 'Gevonden op {d}', edition: '{e}',
      no_special: 'Nog geen speciale voorwerpen. Fossiele eieren zijn uiterst zeldzaam: blijf graven!',
      talent_soon: 'binnenkort actief',
      hunt: 'Onder {d} m kan een met de hand gebroken blok {m} een fossiel ei van de {e} verbergen: nog {r} / {c} te vinden, 1 per speler. Auto-Dig, bommen en runen tellen nooit mee.',
      no_creatures: 'Nog geen wezens. Laat een fossiel ei uitkomen in je broedmachine.',
      st_stored: 'Bewaard in je inventaris', incubate: '🪺 In de broedmachine leggen', need_incubator: 'Bouw eerst een broedmachine in 🏡 Mijn dorp (na het huis).',
      incubator_busy: 'Je broedmachine is bezet door een ander ei.',
      warm: '🔥 Warm', cold: '🥶 Koud: voeg steenkool toe', slowed: '😴 Vertraagd ({p} %): aai het!', paused: '⏸️ Gepauzeerd: aai het!', ready: '🐣 Klaar om uit te komen!',
      progress: 'Broeden: {p} %', fuel: 'Steenkool: {f} / {m}', fuel_left: '≈ {t} warmte', care_last: 'Laatst geaaid: {t} geleden', care_due: 'Opnieuw aaien vóór: {d}',
      care_late: 'Aaien {t} te laat', eta: 'Verwacht uitkomen (warm gehouden en geaaid): over {t}',
      add_fuel: '🔥 Toevoegen', fuel_qty: 'Steenkool toevoegen', stock: 'Je voorraad: {n}', pet: '🤲 Aaien', hatch: '🐣 Laten uitkomen',
      rules: 'Houd het ei warm ({f} steenkool per uur, max. reserve {m}) en aai het minstens om de {c} u. Zonder steenkool of aaien wacht het gewoon: het gaat nooit verloren. Duur: {d}.',
      petted: 'Je aait het ei… het trilt zachtjes. 💛', fueled: '{q} steenkool toegevoegd.', hatched: 'Het ei is uitgekomen: maak kennis met {n}! 🎉', incubated: 'Ei in de broedmachine gelegd.',
      found_toast: 'Ongelooflijk! Je vond een fossiel ei (nr. {n})! 🥚', err: 'Actie niet mogelijk.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets wordt dubbel geteld.',
      e_missing: 'Niet genoeg steenkool in je inventaris.', e_reserve_full: 'De reserve is te vol voor deze hoeveelheid (ruimte: {room}).', e_not_ready: 'Nog niet klaar.',
      male: '♂ Mannetje', female: '♀ Vrouwtje', level: 'Niveau {n}', stamina: 'Uithouding {a} / {b}', variant: 'Variant: {v}', born: 'Uitgekomen op {d}', from_egg: 'Geboren uit ei nr. {n}, gevonden op {d}',
      stats: 'Statistieken', s_hp: 'LP', s_atk: 'Aanval', s_def: 'Verdediging', s_shield: 'Schild', s_speed: 'Snelheid', skills: 'Vaardigheden', active: 'Actief', passive: 'Passief',
      cost_cd: 'kost {c} · herlaad {s} s', test: 'TEST', soon_note: 'Binnenkort: niveaus, expedities en meer. Voorlopig is je wezen een uniek stuk van je collectie.',
      disc_title: 'Fossiel ei ontdekt!', disc_story: 'Een zware ovale vorm vol barnsteenbarsten kwam los uit de rots. Er slaapt al millennia iets in…',
      disc_note: 'Het ligt in Collectie → 🎒 Inventaris → 🥚 Speciale voorwerpen. Het nummer is uniek en blijft dat ook.', disc_edition: '{e} · nr. {n} / {c}',
      incubation_soon: 'Bewaar het goed: broeden komt binnenkort.',
      loading: 'Laden…', d: 'd', h: 'u', m: 'min',
    },
    es: {
      tab_special: '🥚 Objetos especiales', tab_creatures: '🦎 Criaturas', sandbox: 'Vista previa: huevos y carbón de PRUEBA, reloj acelerado (×{k}). Nada toca tu partida real.',
      egg: 'Huevo fósil', serial: 'n.º {n} / {c}', serial_test: 'n.º {n} (PRUEBA)', found: 'Encontrado el {d}', edition: '{e}',
      no_special: 'Aún no tienes objetos especiales. Los huevos fósiles son extremadamente raros: ¡sigue cavando!',
      talent_soon: 'pronto activo',
      hunt: 'Por debajo de {d} m, un bloque de {m} roto a mano puede esconder un huevo fósil de la {e}: quedan {r} / {c} por descubrir, 1 por jugador. Ni el Auto-Dig, ni las bombas, ni las runas cuentan.',
      no_creatures: 'Aún no tienes criaturas. Haz eclosionar un huevo fósil en tu incubadora.',
      st_stored: 'Guardado en tu inventario', incubate: '🪺 Poner en la incubadora', need_incubator: 'Primero construye una incubadora en 🏡 Mi aldea (después de la casa).',
      incubator_busy: 'Tu incubadora está ocupada por otro huevo.',
      warm: '🔥 Caliente', cold: '🥶 Frío: añade carbón', slowed: '😴 Ralentizado ({p} %): ¡acarícialo!', paused: '⏸️ En pausa: ¡acarícialo!', ready: '🐣 ¡Listo para eclosionar!',
      progress: 'Incubación: {p} %', fuel: 'Carbón: {f} / {m}', fuel_left: '≈ {t} de calor', care_last: 'Última caricia: hace {t}', care_due: 'Próxima caricia antes de: {d}',
      care_late: 'Caricia atrasada desde hace {t}', eta: 'Eclosión estimada (caliente y acariciado): en {t}',
      add_fuel: '🔥 Añadir', fuel_qty: 'Carbón a añadir', stock: 'Tu reserva: {n}', pet: '🤲 Acariciar', hatch: '🐣 Eclosionar',
      rules: 'Mantén el huevo caliente ({f} carbón por hora, reserva máx. {m}) y acarícialo al menos cada {c} h. Sin carbón o sin caricias, simplemente espera: nunca se pierde. Duración: {d}.',
      petted: 'Acaricias el huevo… tiembla suavemente. 💛', fueled: '{q} de carbón añadido.', hatched: 'El huevo ha eclosionado: ¡te presentamos a {n}! 🎉', incubated: 'Huevo colocado en la incubadora.',
      found_toast: '¡Increíble! ¡Has encontrado un huevo fósil (n.º {n})! 🥚', err: 'Acción imposible.', e_net: 'Red no disponible: vuelve a intentarlo, nada contará dos veces.',
      e_missing: 'No tienes suficiente carbón en tu inventario.', e_reserve_full: 'La reserva está demasiado llena para esa cantidad (espacio: {room}).', e_not_ready: 'Aún no está listo.',
      male: '♂ Macho', female: '♀ Hembra', level: 'Nivel {n}', stamina: 'Energía {a} / {b}', variant: 'Variante: {v}', born: 'Eclosionó el {d}', from_egg: 'Nacido del huevo n.º {n}, encontrado el {d}',
      stats: 'Estadísticas', s_hp: 'PV', s_atk: 'Ataque', s_def: 'Defensa', s_shield: 'Escudo', s_speed: 'Velocidad', skills: 'Habilidades', active: 'Activa', passive: 'Pasiva',
      cost_cd: 'coste {c} · recarga {s} s', test: 'PRUEBA', soon_note: 'Próximamente: niveles, expediciones y más. Por ahora, tu criatura es una pieza única de tu colección.',
      disc_title: '¡Huevo fósil descubierto!', disc_story: 'Una forma ovalada y pesada, agrietada de ámbar, se ha desprendido de la roca. Algo duerme dentro desde hace milenios…',
      disc_note: 'Está guardado en Colección → 🎒 Inventario → 🥚 Objetos especiales. Su número es único y lo seguirá siendo.', disc_edition: '{e} · n.º {n} / {c}',
      incubation_soon: 'Guárdalo bien: la incubación llegará pronto.',
      loading: 'Cargando…', d: 'd', h: 'h', m: 'min',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = o => (o && (o[_lang()] || o.fr || o.en)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const num = (n, d = 0) => Number(n || 0).toLocaleString(_lang(), { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const _date = iso => { try { return new Date(String(iso).includes('T') ? iso : `${String(iso).replace(' ', 'T')}Z`); } catch (_) { return null; } };
  const day = iso => { const d = _date(iso); return d ? d.toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }) : ''; };
  const when = iso => { const d = _date(iso); return d ? d.toLocaleString(_lang(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
  /** Durée courte localisée : « 4 j 3 h », « 3 h 12 min », « 12 min ». */
  function dur(ms) {
    const m = Math.max(1, Math.round(Number(ms || 0) / 60000));
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
    if (d) return `${d} ${tr('d')}${h ? ` ${h} ${tr('h')}` : ''}`;
    if (h) return `${h} ${tr('h')}${mi ? ` ${mi} ${tr('m')}` : ''}`;
    return `${mi} ${tr('m')}`;
  }
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  let api = null, data = null, flash = null, busy = false, redraw = null;
  // Clé de requête conservée par action tant qu'elle n'a pas abouti (renvoi après coupure réseau = même clé)
  const pendingKeys = new Map();

  async function load(apiFn) {
    api = apiFn || api;
    if (!api) return null;
    try { const r = await api('GET', '/api/creatures'); data = r.ok ? r.data : null; } catch (_) { data = null; }
    return data;
  }
  const available = () => !!data;
  const sandbox = () => !!(data && data.sandbox);

  async function _act(kind, egg, extra = {}) {
    if (busy || !api) return;
    const k = `${kind}:${egg.uuid}:${JSON.stringify(extra)}`;
    if (!pendingKeys.has(k)) pendingKeys.set(k, _reqId());
    busy = true; flash = null;
    let r = null;
    try { r = await api('POST', `/api/creatures/${kind}`, { eggUuid: egg.uuid, requestId: pendingKeys.get(k), ...extra }); }
    catch (_) { r = null; }
    busy = false;
    if (!r) { flash = { ok: false, text: tr('e_net') }; _redraw(); return; }
    pendingKeys.delete(k);
    if (r.data && r.data.creatures) data = r.data.creatures;
    if (!r.ok) {
      const c = r.data && r.data.code;
      const key = `e_${c}`;
      flash = { ok: false, text: TXT.fr[key] ? tr(key, { room: r.data.room ?? '' }) : (r.data && r.data.error) || tr('err') };
    } else if (kind === 'care') flash = { ok: true, text: tr('petted'), pet: egg.uuid };
    else if (kind === 'fuel') flash = { ok: true, text: tr('fueled', { q: num(extra.qty) }) };
    else if (kind === 'incubate') flash = { ok: true, text: tr('incubated') };
    else if (kind === 'hatch') {
      const cr = r.data.result && r.data.result.creature;
      const sp = cr && data && data.creatures.find(x => x.uuid === cr.uuid);
      const name = sp ? loc(sp.species.names) : '';
      flash = { ok: true, text: tr('hatched', { n: name }) };
      try { if (typeof showAchievement === 'function') showAchievement('🐣', tr('hatched', { n: name }), 'success', { key: `creature-hatch:${egg.uuid}` }); } catch (_) {}
    }
    _redraw();
  }
  function _redraw() { if (typeof redraw === 'function') redraw(); }

  // ── Œufs ───────────────────────────────────────────────────────────────────────

  function _eggArt(e) {
    const inc = e.incubation;
    const cls = ['cr-egg'];
    if (inc) {
      cls.push(inc.ready ? 'is-ready' : inc.heating ? 'is-warm' : 'is-cold');
      if (inc.progress >= 0.5) cls.push('crack-1');
      if (inc.progress >= 0.85) cls.push('crack-2');
    }
    if (flash && flash.pet === e.uuid) cls.push('is-petted');
    const a = el('div', cls.join(' '));
    a.setAttribute('aria-hidden', 'true');
    if (e.eggImage) {   // visuel validé et publié (atelier d'icônes) ; repli : œuf dessiné en CSS
      cls.push('has-img'); a.className = cls.join(' ');
      const img = document.createElement('img'); img.src = e.eggImage; img.alt = ''; img.loading = 'lazy';
      img.onerror = () => { img.remove(); a.classList.remove('has-img'); };
      a.appendChild(img);
    }
    a.appendChild(el('span', 'cr-egg-shine'));
    return a;
  }

  function _eggCard(e) {
    const card = el('article', `cr-card cr-egg-card${e.synthetic ? ' is-test' : ''}`);
    const head = el('div', 'cr-head');
    head.appendChild(_eggArt(e));
    const t = el('div', 'cr-title');
    t.appendChild(el('strong', null, tr('egg')));
    t.appendChild(el('span', 'cr-serial', e.synthetic ? tr('serial_test', { n: e.serial }) : tr('serial', { n: e.serial, c: e.edition.cap ?? '?' })));
    t.appendChild(el('span', 'cr-sub muted', `${loc(e.edition.names)} · ${tr('found', { d: day(e.foundAt) })}`));
    head.appendChild(t);
    card.appendChild(head);
    const inc = e.incubation;
    if (!inc) {
      card.appendChild(el('p', 'cr-line muted', tr('st_stored')));
      if (!e.canIncubate) { card.appendChild(el('p', 'cr-line cr-hint', tr('incubation_soon'))); return card; }
      const free = (data.incubators || []).find(i => !i.busy);
      if (!data.incubators.length) card.appendChild(el('p', 'cr-line cr-hint', tr('need_incubator')));
      else if (!free) card.appendChild(el('p', 'cr-line cr-hint', tr('incubator_busy')));
      const b = el('button', 'btn btn-primary cr-btn', tr('incubate')); b.type = 'button'; b.disabled = busy || !free;
      b.addEventListener('click', () => _act('incubate', e, free ? { incubatorId: free.id } : {}));
      card.appendChild(b);
      return card;
    }
    const pct = Math.floor(inc.progress * 1000) / 10;
    const state = inc.ready ? tr('ready') : inc.cold ? tr('cold') : inc.careExpired ? (inc.speed > 0 ? tr('slowed', { p: inc.slowPct }) : tr('paused')) : tr('warm');
    card.appendChild(el('p', `cr-state${inc.ready ? ' is-ready' : inc.cold || inc.careExpired ? ' is-warn' : ''}`, state));
    const bar = el('div', 'cr-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-valuenow', String(Math.floor(pct)));
    const fill = el('span'); fill.style.width = `${Math.min(100, pct)}%`; bar.appendChild(fill);
    card.appendChild(el('p', 'cr-line', tr('progress', { p: num(pct, 1) })));
    card.appendChild(bar);
    if (!inc.ready) {
      const fuelTxt = `${tr('fuel', { f: num(inc.fuel, 1), m: num(inc.fuelMax) })}${inc.fuelRealMsLeft != null && inc.fuel > 0 ? ` · ${tr('fuel_left', { t: dur(inc.fuelRealMsLeft) })}` : ''}`;
      card.appendChild(el('p', 'cr-line', fuelTxt));
      const lastMs = (data.nowMs || Date.now()) - Date.parse(inc.lastCareAt);
      card.appendChild(el('p', 'cr-line', tr('care_last', { t: dur(lastMs) })));
      const dueMs = Date.parse(inc.careDueAt) - (data.nowMs || Date.now());
      card.appendChild(el('p', `cr-line${dueMs <= 0 ? ' is-warn' : ''}`, dueMs > 0 ? tr('care_due', { d: when(inc.careDueAt) }) : tr('care_late', { t: dur(-dueMs) })));
      card.appendChild(el('p', 'cr-line muted', tr('eta', { t: dur(inc.etaMs) })));
      const acts = el('div', 'cr-actions');
      const room = Math.max(0, Math.floor(inc.fuelMax - inc.fuel));
      const def = Math.min(room, data.fuelStock || 0);
      const q = el('input', 'cr-qty'); q.type = 'number'; q.min = '1'; q.max = String(Math.max(1, room)); q.step = '1'; q.inputMode = 'numeric'; q.value = String(Math.max(1, def));
      q.setAttribute('aria-label', tr('fuel_qty'));
      const fb = el('button', 'btn cr-btn', tr('add_fuel')); fb.type = 'button'; fb.disabled = busy || room < 1 || !(data.fuelStock > 0);
      fb.addEventListener('click', () => { const n = Math.floor(Number(q.value)); if (n >= 1) _act('fuel', e, { qty: n }); });
      const pb = el('button', 'btn cr-btn', tr('pet')); pb.type = 'button'; pb.disabled = busy;
      pb.addEventListener('click', () => _act('care', e));
      acts.append(q, fb, pb);
      card.appendChild(acts);
      card.appendChild(el('p', 'cr-line muted cr-stock', tr('stock', { n: num(data.fuelStock) })));
    } else {
      const hb = el('button', 'btn btn-primary cr-btn cr-hatch', tr('hatch')); hb.type = 'button'; hb.disabled = busy;
      hb.addEventListener('click', () => _act('hatch', e));
      card.appendChild(hb);
    }
    return card;
  }

  function paneSpecial() {
    const box = el('div', 'mon-pane cr-pane');
    if (!data) { box.appendChild(el('p', 'mon-note', tr('loading'))); return box; }
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sandbox', { k: data.rules.timeScale })));
    if (flash) box.appendChild(el('p', `mon-msg${flash.ok ? '' : ' is-error'}`, flash.text));
    if (!data.eggs.length) box.appendChild(el('p', 'mon-note muted', tr('no_special')));
    const dsc = data.discovery;
    if (dsc && dsc.live && dsc.materialId && dsc.edition) {   // règle de la chasse (#153) : palier, matériau, œufs restants
      box.appendChild(el('p', 'mon-note cr-hunt', tr('hunt', { d: num(dsc.minDepth), m: `${dsc.materialIcon ? dsc.materialIcon + ' ' : ''}${loc(dsc.materialNames) || dsc.materialId}`,
        e: loc(dsc.edition.names), r: num(dsc.edition.remaining), c: num(dsc.edition.cap) })));
    }
    for (const e of data.eggs) box.appendChild(_eggCard(e));
    // Bac à sable : durées affichées en temps RÉEL (horloge accélérée ×k)
    const r = data.rules, k = r.timeScale || 1;
    box.appendChild(el('p', 'mon-note muted cr-rules', tr('rules', { f: num(r.fuelPerHour * k, 2), m: num(r.reserveMax), c: num(r.careIntervalHours / k, 2), d: dur((r.durationHours * 3_600_000) / k) })));
    return box;
  }

  // ── Créatures ──────────────────────────────────────────────────────────────────

  function _creatureCard(c) {
    const card = el('article', `cr-card cr-creature rar-${c.rarity || 'commun'}${c.synthetic ? ' is-test' : ''}`);
    const head = el('div', 'cr-head');
    const ico = el('div', `cr-portrait variant-${c.variant}`, c.species.image ? null : (c.species.icon || '🦎'));
    if (c.species.image) { const img = document.createElement('img'); img.src = c.species.image; img.alt = ''; img.loading = 'lazy'; ico.appendChild(img); }
    ico.style.setProperty('--cr-color', c.species.color || '#d98a1f');
    ico.setAttribute('aria-hidden', 'true');
    head.appendChild(ico);
    const t = el('div', 'cr-title');
    t.appendChild(el('strong', null, c.nickname || loc(c.species.names)));
    t.appendChild(el('span', 'cr-serial', c.synthetic ? tr('serial_test', { n: c.serial }) : tr('serial', { n: c.serial, c: c.edition.cap ?? '?' })));
    t.appendChild(el('span', 'cr-sub', `${c.sex === 'm' ? tr('male') : tr('female')} · ${tr('level', { n: c.level })}${c.variant !== 'normal' ? ` · ${tr('variant', { v: loc(c.variantNames) })}` : ''}`));
    head.appendChild(t);
    card.appendChild(head);
    const sb = el('div', 'cr-bar cr-stamina'); const f = el('span'); f.style.width = `${Math.round((c.stamina / Math.max(1, c.staminaMax)) * 100)}%`; sb.appendChild(f);
    card.appendChild(el('p', 'cr-line', tr('stamina', { a: num(c.stamina), b: num(c.staminaMax) })));
    card.appendChild(sb);
    const det = el('details', 'cr-details');
    det.appendChild(el('summary', null, `${tr('stats')} · ${tr('skills')}`));
    const grid = el('dl', 'cr-stats');
    for (const k of ['hp', 'atk', 'def', 'shield', 'speed']) { grid.appendChild(el('dt', null, tr(`s_${k}`))); grid.appendChild(el('dd', null, num(c.stats[k]))); }
    det.appendChild(grid);
    const ul = el('ul', 'cr-skills');
    for (const s of c.skills.active) ul.appendChild(el('li', null, `⚡ ${loc(s.names)} — ${tr('active')}${s.cost != null ? ` (${tr('cost_cd', { c: s.cost, s: s.cooldownS ?? 0 })})` : ''}`));
    for (const s of c.skills.passive) ul.appendChild(el('li', null, `🛡️ ${loc(s.names)} — ${tr('passive')}`));
    // Talents (#153) : préparés, actifs seulement quand le moteur des créatures écloses sera branché (« bientôt »)
    const tl = c.species.talents || {};
    for (const [k, ico] of [['production', '🟠'], ['mining', '⛏️']]) {
      const x = tl[k];
      if (x && x.names) ul.appendChild(el('li', null, `${ico} ${loc(x.names)} — ${loc(x.descriptions)}${x.active ? '' : ` (${tr('talent_soon')})`}`));
    }
    det.appendChild(ul);
    if (c.species.descriptions) det.appendChild(el('p', 'cr-line muted', loc(c.species.descriptions)));
    det.appendChild(el('p', 'cr-line muted', `${tr('born', { d: day(c.hatchedAt) })} · ${loc(c.edition.names)}`));
    card.appendChild(det);
    return card;
  }

  function paneCreatures() {
    const box = el('div', 'mon-pane cr-pane');
    if (!data) { box.appendChild(el('p', 'mon-note', tr('loading'))); return box; }
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sandbox', { k: data.rules.timeScale })));
    if (flash && flash.ok && /🎉/.test(flash.text)) box.appendChild(el('p', 'mon-msg', flash.text));
    if (!data.creatures.length) box.appendChild(el('p', 'mon-note muted', tr('no_creatures')));
    for (const c of data.creatures) box.appendChild(_creatureCard(c));
    if (data.creatures.length) box.appendChild(el('p', 'mon-note muted', tr('soon_note')));
    return box;
  }

  /** Fiche de la fenêtre de découverte (main.js → _openItemSheet) : l'espèce reste secrète jusqu'à l'éclosion. */
  function discoverySheet(e) {
    return { found: true, image: e.eggImage || null, icon: '🥚', title: tr('disc_title'), rarity: null,
      context: tr('disc_edition', { e: loc(e.edition && e.edition.names), n: e.serial, c: (e.edition && e.edition.cap) ?? '?' }),
      foundText: tr('found', { d: day(e.foundAt) }), story: tr('disc_story'), extra: [{ note: true, text: tr('disc_note') }] };
  }

  /** Le module qui héberge les onglets (inventaire) fournit sa fonction de redessin. */
  function setRedraw(fn) { redraw = typeof fn === 'function' ? fn : null; }
  function clearFlash() { flash = null; }

  return { load, available, sandbox, paneSpecial, paneCreatures, discoverySheet, setRedraw, clearFlash, tr, dur, _txt: TXT, _set: d => { data = d; } };
})();
if (typeof module !== 'undefined') module.exports = DigCreatures;
