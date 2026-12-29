'use strict';
/**
 * creatureWorlds.js — MONDES EXCLUSIFS des Diglings événementiels (#229, GO du propriétaire du 28/12/2026).
 *
 * Un Digling événementiel est un Digling comme les autres (niveau, XP, stamina, sacoche, camp, grottes, aventures, expéditions ordinaires) ; il a
 * EN PLUS un monde à lui : des destinations et des ressources que sa seule espèce atteint, avec un quota par compte et par jour de Bruxelles,
 * toutes destinations et tous individus confondus. Le moteur (creatureExplore.js) ne connaît que cette liste, jamais une espèce par son nom.
 *
 * Ajouter un monde = une entrée ici (réglages au panel sous la clé `id`, écrite dans `params.mode` de chaque sortie : ne jamais la renommer) :
 *   - `speciesId` : espèce autorisée ; `zones` : identifiants uniques, jamais ceux d'un lieu ordinaire ; `resources` : ni minables ni vendables ;
 *   - `defaults` : réglages d'usine, fermé par défaut ; `woodKey` : bois garanti en plus (réglages `harvest`, #205) ; `xpKey` : XP du retour (training.js).
 * Ses matériaux ne sont jamais amplifiés : ni niveau, ni sacoche, ni graine, ni matériau de construction dans ces sorties. Aucune recette
 * essentielle ne doit les exiger (un compte arrivé après l'événement ne peut pas en obtenir).
 */
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

const WORLDS = [
  // #168 — Niviko (Noël 2026) : barème validé par le propriétaire, 15 min, ⚡30, 1 unité, 2 sorties par jour ; reste ouvert après les fêtes
  { id: 'givre', speciesId: 'givrelutin', icon: '❄️', names: N('Monde de Niviko', 'Niviko\'s world', 'Wereld van Niviko', 'Mundo de Niviko'),
    defaults: { enabled: false, durationMinutes: 15, staminaCost: 30, dailyMax: 2 }, woodKey: 'givreWood', xpKey: 'event', resourceSource: 'givrelutin',
    resources: [
      { id: 'glace_antique', icon: '🧊', rarity: 'epique', color: '#6fc6ee', category: 'creature', image: '/assets/creatures/resources/v1/glace_antique-128.webp',
        names: N('Glace antique', 'Ancient ice', 'Oeroud ijs', 'Hielo antiguo'),
        descriptions: N('Fragment translucide de glace millénaire aux reflets bleus, rapporté par Niviko.', 'A translucent shard of millennia-old ice with blue glints, brought back by Niviko.',
          'Doorschijnend scherf van duizenden jaren oud ijs met blauwe glans, meegebracht door Niviko.', 'Fragmento translúcido de hielo milenario con reflejos azules, traído por Niviko.') },
      { id: 'eclat_etoile_noel', icon: '🌟', rarity: 'epique', color: '#f2c14e', category: 'creature', image: '/assets/creatures/resources/v1/eclat_etoile_noel-128.webp',
        names: N('Éclat d\'étoile de Noël', 'Christmas star shard', 'Kerstster-scherf', 'Esquirla de estrella de Navidad'),
        descriptions: N('Pierre cristalline dorée aux reflets irisés, tombée d\'une étoile la nuit de Noël.', 'A golden crystalline stone with iridescent glints, fallen from a star on Christmas night.',
          'Gouden kristallijne steen met iriserende glans, op kerstnacht van een ster gevallen.', 'Piedra cristalina dorada con reflejos irisados, caída de una estrella la noche de Navidad.') },
    ],
    zones: [
      { id: 'grotte_givre', status: 'active', order: 1, icon: '🧊', image: '/assets/creatures/zones/v1/grotte_givre-640.webp', thumb: '/assets/creatures/zones/v1/grotte_givre-320.webp',
        names: N('Grotte du givre', 'Frost cave', 'Rijpgrot', 'Cueva de escarcha'),
        descriptions: N('Une caverne de glace où dort la glace millénaire.', 'An ice cavern where millennia-old ice sleeps.', 'Een ijsgrot waar duizenden jaren oud ijs slaapt.', 'Una caverna de hielo donde duerme el hielo milenario.'),
        rewards: [{ item: 'glace_antique', min: 1, max: 1 }] },
      { id: 'clairiere_etoiles', status: 'active', order: 2, icon: '🌟', image: '/assets/creatures/zones/v1/clairiere_etoiles-640.webp', thumb: '/assets/creatures/zones/v1/clairiere_etoiles-320.webp',
        names: N('Clairière des étoiles', 'Starlit clearing', 'Sterrenopen plek', 'Claro de las estrellas'),
        descriptions: N('Une clairière enneigée où brillent des éclats tombés des étoiles.', 'A snowy clearing where shards fallen from the stars glitter.', 'Een besneeuwde open plek waar scherven van sterren glinsteren.', 'Un claro nevado donde brillan esquirlas caídas de las estrellas.'),
        rewards: [{ item: 'eclat_etoile_noel', min: 1, max: 1 }] },
    ] },
];

const byId = id => WORLDS.find(w => w.id === id) ?? null;
const ofSpecies = speciesId => WORLDS.find(w => w.speciesId === speciesId) ?? null;
/** Ressources réservées à un monde : jamais dans un lieu ordinaire. */
const RESOURCE_IDS = new Set(WORLDS.flatMap(w => w.resources.map(r => r.id)));

module.exports = { WORLDS, byId, ofSpecies, RESOURCE_IDS };
