/**
 * trialHub.js — « Essais rapides » (#269) : le seul accès aux essais isolés, dans Paramètres → Bêta (aussi depuis l'explication du bandeau).
 * Aucun écran de jeu ne propose d'essai. GET /api/quick-trials dit lesquels sont ouverts à ce compte ; chaque essai garde sa propre fenêtre,
 * ses règles et son état isolé. Nouvel essai : une ligne dans ITEMS (clé = drapeau de server/previews.js) et son nom dans TXT.
 */
const DigTrialHub = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Essais rapides', intro: 'Découvre une activité en accéléré. Ta partie ne change pas.', guest: 'Crée un compte pour ouvrir les essais rapides.', none: 'Aucun essai ouvert pour le moment.', about: '≈ {t}', item: '{n}, environ {t}',
      g_village: 'Village', g_diglings: '{DIGLINGS}', g_challenges: 'Épreuves', g_together: 'Entre amis', g_mine: 'Mine',
      forge_power: 'Forge : +1 dégât', forge_yield: 'Forge : rendement', foundry: 'Fonderie', satchel_trial: 'Sacoche', bags_trial: 'Deux sacoches', cart_trial: 'Carriole et récolte longue', crops_trial: 'Puits et cultures', well_trial: 'Puits amélioré', farm_trial: 'Ferme', compost_trial: 'Composteur', climate_trial: 'Climats et Pharmacie', orchard_trial: 'Verger', parcels_trial: 'Plusieurs extensions', potion_trial: 'Potions de Rage', force_trial: 'Potion de Force', dexterity_trial: 'Potion de Dextérité',
      hunt_trial: 'Carnivore', grimoire_trial: 'Grimoire', hidden_trial: 'Œuf caché', world_trial: 'Monde de Noël', adventure_trial: 'Découverte de lieux', places_trial: 'Destinations', seeds_trial: 'Graine garantie', camp_trial: 'Camp d\'entraî\u00adnement', stats_trial: 'Statistiques', skills_trial: 'Compétences', seals_trial: 'Sceaux', anim: '{DIGLING} animé',
      survival_trial: 'Survie', tower_trial: 'Tour des mineurs', galleries_trial: 'Galeries oubliées', buried_rooms_trial: 'Salles enfouies', plays_trial: 'Parties du jour', friends_trial: 'Coups de main', brotherhoods_trial: 'Semaine de confrérie', magic_trial: 'Magie du mineur', chests_trial: 'Coffres de la mine', mining_trial: 'Minage profond' },
    en: { title: 'Quick trials', intro: 'Discover an activity in fast-forward. Your game stays the same.', guest: 'Create an account to open the quick trials.', none: 'No trial is open right now.', about: '≈ {t}', item: '{n}, about {t}',
      g_village: 'Village', g_diglings: '{DIGLINGS}', g_challenges: 'Challenges', g_together: 'With friends', g_mine: 'Mine',
      forge_power: 'Forge: +1 damage', forge_yield: 'Forge: yield', foundry: 'Foundry', satchel_trial: 'Satchel', bags_trial: 'Two satchels', cart_trial: 'Cart and long gathering', crops_trial: 'Well and crops', well_trial: 'Upgraded well', farm_trial: 'Farm', compost_trial: 'Compost bin', climate_trial: 'Climates and Pharmacy', orchard_trial: 'Orchard', parcels_trial: 'Several extensions', potion_trial: 'Rage potions', force_trial: 'Strength Potion', dexterity_trial: 'Dexterity Potion',
      hunt_trial: 'Carnivore', grimoire_trial: 'Grimoire', hidden_trial: 'Hidden egg', world_trial: 'Christmas world', adventure_trial: 'Place discovery', places_trial: 'Destinations', seeds_trial: 'Guaranteed seed', camp_trial: 'Training camp', stats_trial: 'Stats', skills_trial: 'Skills', seals_trial: 'Seals', anim: 'Animated {DIGLING}',
      survival_trial: 'Survival', tower_trial: 'Miners\' Tower', galleries_trial: 'Forgotten Galleries', buried_rooms_trial: 'Buried rooms', plays_trial: 'Daily games', friends_trial: 'Helping hands', brotherhoods_trial: 'Fellowship week', magic_trial: 'Miner\'s magic', chests_trial: 'Mine chests', mining_trial: 'Deep mining' },
    nl: { title: 'Snel uitproberen', intro: 'Ontdek een activiteit in versneld tempo. Je spel verandert niet.', guest: 'Maak een account om activiteiten snel uit te proberen.', none: 'Er is nu niets om uit te proberen.', about: '≈ {t}', item: '{n}, ongeveer {t}',
      g_village: 'Dorp', g_diglings: '{DIGLINGS}', g_challenges: 'Uitdagingen', g_together: 'Met vrienden', g_mine: 'Mijn',
      forge_power: 'Smederij: +1 schade', forge_yield: 'Smederij: opbrengst', foundry: 'Gieterij', satchel_trial: 'Tas', bags_trial: 'Twee tassen', cart_trial: 'Kar en lange tocht', crops_trial: 'Put en gewassen', well_trial: 'Verbeterde put', farm_trial: 'Boerderij', compost_trial: 'Compostbak', climate_trial: 'Klimaten en Apotheek', orchard_trial: 'Boomgaard', parcels_trial: 'Meerdere uit\u00adbreidingen', potion_trial: 'Woede\u00addranken', force_trial: 'Krachtdrank', dexterity_trial: 'Behendig\u00adheidsdrank',
      hunt_trial: 'Carnivoor', grimoire_trial: 'Grimoire', hidden_trial: 'Verborgen ei', world_trial: 'Kerstwereld', adventure_trial: 'Plekken ontdekken', places_trial: 'Bestem\u00admingen', seeds_trial: 'Zeker zaadje', camp_trial: 'Trainings\u00adkamp', stats_trial: 'Statis\u00adtieken', skills_trial: 'Vaardig\u00adheden', seals_trial: 'Zegels', anim: 'Bewegende {DIGLING}',
      survival_trial: 'Overleven', tower_trial: 'Mijnwerkers\u00adtoren', galleries_trial: 'Vergeten Gangen', buried_rooms_trial: 'Begraven zalen', plays_trial: 'Spellen van de dag', friends_trial: 'Helpende handen', brotherhoods_trial: 'Week genootschap', magic_trial: 'Mijnwerkers\u00admagie', chests_trial: 'Mijn\u00adkisten', mining_trial: 'Diep graven' },
    es: { title: 'Pruebas rápidas', intro: 'Descubre una actividad acelerada. Tu partida no cambia.', guest: 'Crea una cuenta para abrir las pruebas rápidas.', none: 'No hay pruebas abiertas por ahora.', about: '≈ {t}', item: '{n}, unos {t}',
      g_village: 'Aldea', g_diglings: '{DIGLINGS}', g_challenges: 'Desafíos', g_together: 'Con amigos', g_mine: 'Mina',
      forge_power: 'Forja: +1 de daño', forge_yield: 'Forja: rendimiento', foundry: 'Fundición', satchel_trial: 'Zurrón', bags_trial: 'Dos zurrones', cart_trial: 'Carreta y recolección larga', crops_trial: 'Pozo y cultivos', well_trial: 'Pozo mejorado', farm_trial: 'Granja', compost_trial: 'Compostera', climate_trial: 'Climas y Farmacia', orchard_trial: 'Huerto de frutales', parcels_trial: 'Varias ampliaciones', potion_trial: 'Pociones de Furia', force_trial: 'Poción de Fuerza', dexterity_trial: 'Poción de Destreza',
      hunt_trial: 'Carnívoro', grimoire_trial: 'Grimorio', hidden_trial: 'Huevo oculto', world_trial: 'Mundo de Navidad', adventure_trial: 'Descubrir lugares', places_trial: 'Destinos', seeds_trial: 'Semilla garantizada', camp_trial: 'Campo de entrena\u00admiento', stats_trial: 'Estadísticas', skills_trial: 'Habilidades', seals_trial: 'Sellos', anim: '{DIGLING} animado',
      survival_trial: 'Super\u00advivencia', tower_trial: 'Torre de los mineros', galleries_trial: 'Galerías olvidadas', buried_rooms_trial: 'Salas enterradas', plays_trial: 'Partidas del día', friends_trial: 'Ayudas', brotherhoods_trial: 'Semana de hermandad', magic_trial: 'Magia del minero', chests_trial: 'Cofres de la mina', mining_trial: 'Minería profunda' },
    it: { title: 'Prove rapide', intro: 'Scopri un\'attività accelerata. La tua partita non cambia.', guest: 'Crea un account per aprire le prove rapide.', none: 'Nessuna prova aperta al momento.', about: '≈ {t}', item: '{n}, circa {t}',
      g_village: 'Villaggio', g_diglings: '{DIGLINGS}', g_challenges: 'Sfide', g_together: 'Con gli amici', g_mine: 'Miniera',
      forge_power: 'Forgia: +1 danno', forge_yield: 'Forgia: resa', foundry: 'Fonderia', satchel_trial: 'Borsa', bags_trial: 'Due borse', cart_trial: 'Carretto e raccolta lunga', crops_trial: 'Pozzo e colture', well_trial: 'Pozzo migliorato', farm_trial: 'Fattoria', compost_trial: 'Compostiera', climate_trial: 'Climi e Farmacia', orchard_trial: 'Frutteto', parcels_trial: 'Più ampliamenti', potion_trial: 'Pozioni di Furia', force_trial: 'Pozione di Forza', dexterity_trial: 'Pozione di Destrezza',
      hunt_trial: 'Carnivoro', grimoire_trial: 'Grimorio', hidden_trial: 'Uovo nascosto', world_trial: 'Mondo di Natale', adventure_trial: 'Scoperta di luoghi', places_trial: 'Destina\u00adzioni', seeds_trial: 'Seme garantito', camp_trial: 'Campo di addestra\u00admento', stats_trial: 'Statistiche', skills_trial: 'Abilità', seals_trial: 'Sigilli', anim: '{DIGLING} animato',
      survival_trial: 'Soprav\u00advivenza', tower_trial: 'Torre dei minatori', galleries_trial: 'Gallerie dimen\u00adticate', buried_rooms_trial: 'Sale sepolte', plays_trial: 'Partite del giorno', friends_trial: 'Aiuti', brotherhoods_trial: 'Settimana di confra\u00adternita', magic_trial: 'Magia del minatore', chests_trial: 'Forzieri della miniera', mining_trial: 'Miniera profonda' },
  };
  const raw = Q.translator(TXT);
  /** Nom des créatures réglé dans le panel, comme partout ailleurs. */
  const tr = (k, v) => { const s = raw(k, { DIGLING: '{DIGLING}', DIGLINGS: '{DIGLINGS}', ...v }); try { return DigNaming.apply(s, I18n.getCurrent()); } catch (_) { return s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling'); } };
  const act = k => () => DigActivityTrials.open(k);
  /** [clé = drapeau, groupe, pictogramme, durée en secondes (mesurée par le parcours de chaque essai), ouverture]. */
  const ITEMS = [
    ['forge_power', 'village', '🔨', 30, () => DigForgePower.open()], ['forge_yield', 'village', '⚒️', 60, () => DigYield.open()], ['foundry', 'village', '🔥', 30, () => DigFoundry.open()],
    ['satchel_trial', 'village', '👝', 15, act('satchel')], ['bags_trial', 'village', '👜', 30, () => DigBagsTrial.open()], ['cart_trial', 'village', '🛒', 60, () => DigCartTrial.open()], ['potion_trial', 'village', '🧪', 15, act('potion')], ['force_trial', 'village', '💪', 60, () => DigForceTrial.open()], ['dexterity_trial', 'village', '🪶', 60, () => DigDexterityTrial.open()],
    ['crops_trial', 'village', '🌾', 30, act('crops')], ['well_trial', 'village', '🪣', 60, act('well')], ['farm_trial', 'village', '🚜', 30, act('farm')], ['compost_trial', 'village', '🌱', 45, act('compost')], ['orchard_trial', 'village', '🌳', 90, act('orchard')], ['parcels_trial', 'village', '🏗️', 90, act('parcels')],
    ['hunt_trial', 'diglings', '🍖', 20, act('hunt')], ['hidden_trial', 'diglings', '🥚', 60, act('hidden')], ['world_trial', 'diglings', '❄️', 15, act('world')], ['grimoire_trial', 'diglings', '📖', 30, () => DigGrimoire.openTrial()],
    ['adventure_trial', 'diglings', '🗺️', 15, act('adventure')], ['places_trial', 'diglings', '🧺', 60, act('places')], ['seeds_trial', 'diglings', '🌱', 15, act('seeds')],
    ['climate_trial', 'diglings', '🌡️', 40, act('climate')], ['camp_trial', 'diglings', '🎯', 15, act('camp')], ['stats_trial', 'diglings', '📈', 60, () => DigStatsTrial.open()], ['skills_trial', 'diglings', '⚔️', 30, () => DigSkillTrial.open()],
    ['seals_trial', 'diglings', '🔰', 60, () => DigSealTrial.open()], ['anim', 'diglings', '▶️', 20, () => anim.open()],
    ['survival_trial', 'challenges', '🌊', 120, () => DigSurvival.openTrial()], ['tower_trial', 'challenges', '🗼', 40, () => DigTower.openTrial()], ['galleries_trial', 'challenges', '🧭', 60, () => DigGalleries.openTrial()],
    ['buried_rooms_trial', 'challenges', '🚪', 60, () => DigRooms.openTrial()], ['plays_trial', 'challenges', '🎟️', 30, () => DigPlays.openTrial()],
    ['friends_trial', 'together', '🤝', 120, () => DigFriends.openTrial()], ['brotherhoods_trial', 'together', '🏮', 60, () => DigBrotherhood.openTrial()],
    ['mining_trial', 'mine', '⛏️', 120, () => DigMiningTrial.open()],
    ['magic_trial', 'mine', '✨', 60, () => DigMagic.openTrial()],
    ['chests_trial', 'mine', '📦', 60, () => DigChestTrial.open()],
  ].map(([key, group, icon, sec, open]) => ({ key, group, icon, sec, open }));

  function draw(ui) {
    const { el } = ui, on = ITEMS.filter(i => ui.data.open.includes(i.key));
    ui.body.appendChild(el('p', 'fyd-note', tr(on.length ? 'intro' : 'none')));
    for (const g of new Set(on.map(i => i.group))) {
      const s = el('section', 'th-group'), list = el('div', 'th-list'), h = el('h3', null, tr(`g_${g}`)); h.id = `th-${g}`; s.setAttribute('aria-labelledby', h.id);
      for (const i of on.filter(x => x.group === g)) {
        const t = ui.dur(i.sec * 1000), b = ui.btn('th-item', null, i.open, i.key), ico = el('span', 'th-ico', i.icon), txt = el('span', 'th-txt'); ico.setAttribute('aria-hidden', 'true');
        b.id = `btn-trial-${i.key}`; b.setAttribute('aria-label', tr('item', { n: tr(i.key), t })); txt.append(el('b', null, tr(i.key)), el('small', null, tr('about', { t }))); b.append(ico, txt); list.appendChild(b);
      }
      s.append(h, list); ui.body.appendChild(s);
    }
  }
  const API = '/api/quick-trials';
  const hub = Q.create({ id: 'trial-hub-modal', api: API, title: () => tr('title'), draw });
  /** Digling animé (#185) : démonstration visuelle, sans état ni action. */
  const anim = Q.create({ id: 'trial-anim-modal', api: API, title: () => tr('anim'), read: d => d.anim, draw: ui => ui.body.appendChild(DigCreatures.animDemo(ui.data)) });

  /** Entrée unique ; invité : une phrase, l'API demande un compte. */
  function entry(loggedIn) {
    if (!loggedIn) return Q.el('p', 'beta-text', tr('guest'));
    const b = Q.btn('beta-ghost-btn', `🧪 ${tr('title')}`, () => hub.open()); b.id = 'btn-trial-hub'; b.setAttribute('aria-haspopup', 'dialog');
    return b;
  }
  return { open: hub.open, close: hub.close, isOpen: hub.isOpen, entry, tr, ITEMS, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigTrialHub;
