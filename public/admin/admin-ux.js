/**
 * admin-ux.js — Règle de conception commune du panel admin (#76-D, demande du propriétaire du 10/11/2026).
 *
 * Généralise au reste du panel la règle posée dans #39 (sans toucher à l'assistant de publication de #39, ni aux
 * calculs, aux routes ou aux permissions) :
 *   1. Chaque erreur affichée propose une action : « ✎ Corriger : <champ> » (amène au champ exact, section dépliée,
 *      curseur placé) quand le message désigne un champ de la fiche, « ↻ Réessayer » pour un échec de chargement, et
 *      « ❓ Que veut dire … ? » quand le message emploie un mot technique.
 *   2. Aide en français simple : « ⓘ À quoi sert cet écran ? » sous le titre de chaque rubrique (tâche principale +
 *      mots utiles) et un 📖 Lexique (menu) qui explique chaque mot technique avec un exemple.
 * Rien n'est enregistré, publié ni chargé d'autre que ce que l'utilisateur demande : « Corriger » ne fait que
 * placer le curseur ; « Réessayer » relance le chargement de la rubrique (lecture seule).
 * Rendu sûr (#15) : uniquement textContent / propriétés DOM, aucun HTML injecté.
 */
'use strict';

// ── Lexique : mots techniques du panel expliqués simplement ────────────────────────────────────────────────────
// `match` : formes reconnues dans un message d'erreur (minuscules, sans accents, mots entiers).
const ADM_GLOSSARY = [
  { key: 'brouillon', term: 'Brouillon', match: ['brouillon', 'brouillons', 'draft'],
    text: 'Version de travail, invisible pour les joueurs. Vous pouvez la modifier autant que vous voulez : rien ne change dans le jeu tant qu\'elle n\'est pas publiée.' },
  { key: 'publier', term: 'Publier', match: ['publier', 'publication', 'publie', 'publiee', 'publiees', 'publies'],
    text: 'Mettre le brouillon en jeu : les joueurs voient le changement. Toujours demandé par un bouton distinct, avec une confirmation qui résume ce qui va changer.',
    example: 'Enregistrer le brouillon ≠ publier : seul « Publier » change le jeu.' },
  { key: 'drop', term: 'Drop · chance d\'obtention', match: ['drop', 'drops', 'chance d\'obtention', 'taux de drop'],
    text: 'Probabilité qu\'un objet tombe quand un joueur casse un bloc ou ouvre un coffre. « Drop activé » = l\'objet peut réellement être trouvé ; « 0 drop actif » = l\'objet est visible mais introuvable.' },
  { key: 'chance-croissante', term: 'Chance croissante (« pity »)', match: ['pity', 'chance croissante', 'pt/echec'],
    text: 'Après chaque essai sans obtenir l\'objet, sa chance augmente un peu ; elle revient à la valeur de départ quand l\'objet est obtenu. Cela évite qu\'un joueur malchanceux n\'obtienne jamais rien.',
    example: '3 % au premier essai, puis 3,3 % au second (+0,3 point par échec).' },
  { key: 'bareme', term: 'Barème', match: ['bareme', 'baremes'],
    text: 'Ensemble des règles chiffrées d\'un élément : prix, chances, gains. Un barème modifié passe par le brouillon puis la publication.' },
  { key: 'poids', term: 'Poids (d\'apparition)', match: ['poids'],
    text: 'Fréquence relative : plus le poids est grand, plus l\'élément sort souvent par rapport aux autres.',
    example: 'Poids 5 parmi des éléments totalisant 100 → 5 % des tirages.' },
  { key: 'simulation', term: 'Simulation', match: ['simulation', 'simuler', 'simule', 'simulee'],
    text: 'Calcul d\'essai sur des joueurs fictifs : elle ne modifie ni le jeu ni les comptes. Ses chiffres sont des estimations, pas des garanties.' },
  { key: 'saison', basic: true, term: 'Saison', match: ['saison', 'saisons'],
    text: 'Période de compétition avec son classement et ses récompenses. Les dates sont affichées à l\'heure de Bruxelles.' },
  { key: 'serie', basic: true, term: 'Série · collection', match: ['serie', 'series', 'collection', 'collections'],
    text: 'Groupe d\'objets à collectionner, rattaché à une saison. Une série se publie seule, sans toucher aux autres.' },
  { key: 'objet', basic: true, term: 'Objet · souvenir', match: ['objet', 'objets', 'souvenir', 'souvenirs'],
    text: 'Élément qu\'un joueur peut trouver et garder dans sa collection. Les « souvenirs » sont les objets des événements mensuels.' },
  { key: 'evenement', basic: true, term: 'Événement', match: ['evenement', 'evenements'],
    text: 'Période thématique (souvent un mois) avec ses propres souvenirs à découvrir. Distinct de la saison de compétition.' },
  { key: 'ligue', basic: true, term: 'Ligue', match: ['ligue', 'ligues', 'division'],
    text: 'Niveau de classement des joueurs (comme une division sportive), calculé à partir de leurs résultats.' },
  { key: 'blocs-manuels', term: 'Blocs manuels', match: ['blocs manuels', 'bloc manuel', 'manual'],
    text: 'Blocs cassés en cliquant soi-même (sans Auto-Dig). C\'est la base du classement de la saison.' },
  { key: 'pv', term: 'PV (points de vie)', match: ['pv', 'points de vie', 'hp'],
    text: 'Résistance d\'un bloc : chaque coup de pioche en retire ; à 0 PV, le bloc est cassé.' },
  { key: 'auto-dig', term: 'Auto-Dig', match: ['auto-dig', 'autodig'],
    text: 'Minage automatique acheté par le joueur : il casse des blocs sans clic. Ces blocs ne comptent pas comme « manuels ».' },
  { key: 'observation', term: 'Mode observation (« shadow »)', match: ['shadow', 'observation'],
    text: 'La protection mesure et note tout dans le journal, mais ne bloque ni ne sanctionne personne. Sert à vérifier qu\'elle ne se trompe pas avant de l\'appliquer.' },
  { key: 'applique', term: 'Mode appliqué (« enforce »)', match: ['enforce', 'applique', 'appliquee'],
    text: 'La protection agit réellement : défi à résoudre, blocage ou suspension selon les règles affichées.' },
  { key: 'defi', term: 'Défi anti-bot', match: ['defi', 'challenge', 'captcha'],
    text: 'Petite vérification demandée au joueur quand un comportement ressemble à un robot (par exemple des clics trop réguliers).' },
  { key: 'suspension', term: 'Suspension', match: ['suspension', 'suspendu', 'suspendue', 'suspendre'],
    text: 'Interdiction temporaire de jouer ou d\'utiliser une fonction. Toujours tracée avec sa durée et son motif.' },
  { key: 'instantane', term: 'Instantané (« snapshot »)', match: ['snapshot', 'instantane'],
    text: 'Copie de la progression d\'un joueur gardée avant une remise à zéro, pour pouvoir la consulter ou revenir en arrière.' },
  { key: 'revision', term: 'Révision', match: ['revision'],
    text: 'Numéro de version d\'une sauvegarde : il augmente à chaque enregistrement et empêche qu\'une ancienne sauvegarde écrase une plus récente.' },
  { key: 'journalise', basic: true, term: 'Journalisé · motif', match: ['journalise', 'journalisee', 'motif'],
    text: 'L\'action est enregistrée dans un historique avec sa date, son auteur et le motif saisi : on peut toujours savoir qui a fait quoi et pourquoi.' },
  { key: 'retour-arriere', term: 'Retour arrière (« rollback »)', match: ['rollback', 'retour arriere', 'restaurer'],
    text: 'Revenir à la version précédente d\'un réglage ou d\'un catalogue publié.' },
  { key: 'monnaies', basic: true, term: 'Pièces, gemmes, fragments', match: ['gemme', 'gemmes', 'fragment', 'fragments', 'pieces'],
    text: 'Les monnaies du jeu : pièces (gagnées en minant), gemmes (rares, pour la boutique en gemmes), fragments (servent aux reliques et aux coffres).' },
  { key: 'beta', basic: true, term: 'Bêta fermée · testeur', match: ['beta', 'testeur', 'testeurs', 'invitation'],
    text: 'Accès au jeu réservé aux personnes invitées par un lien. Un testeur peut être retiré ou réintégré à tout moment.' },
];
const _admGlFold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '\'');

/** Mot technique du lexique cité le plus tôt dans un texte (mot entier), ou null. */
function admGlossaryFind(text) {
  const t = ` ${_admGlFold(text).replace(/[^a-z0-9'/-]+/g, ' ')} `;
  let best = null, at = Infinity;
  for (const g of ADM_GLOSSARY) {
    if (g.basic) continue;   // mots courants (saison, objet…) : pas de renvoi sous une erreur, seulement dans le lexique
    for (const m of g.match) {
      const i = t.indexOf(` ${_admGlFold(m)} `);
      if (i >= 0 && i < at) { best = g; at = i; }
    }
  }
  return best;
}

// ── À quoi sert chaque rubrique (une tâche principale par écran) ───────────────────────────────────────────────
const ADM_TAB_HELP = {
  'players':         { what: 'Retrouver un joueur et consulter sa fiche (progression, sauvegarde, essais de test).', task: 'Tapez un pseudo, choisissez la suggestion : la fiche s\'ouvre. Les actions sensibles (remise à zéro, suppression d\'un compte de test) demandent toujours une confirmation.', terms: ['instantane', 'revision', 'journalise'] },
  'security':        { what: 'Surveiller les comportements de robot et régler la protection anti-bot.', task: 'Commencez par la vue essentielle ; le diagnostic détaillé reste replié. Le parcours guidé permet de tester la protection sur un compte sans changer le mode global.', terms: ['observation', 'applique', 'defi', 'suspension'] },
  'beta':            { what: 'Inviter des testeurs et lire leurs retours.', task: '« Inviter un testeur » crée un lien seulement après « Créer » ; les retraits restent réversibles.', terms: ['beta'] },
  'blocks':          { what: 'Catalogue des blocs à miner : nom, résistance, profondeur, fréquence.', task: 'Ouvrez un bloc pour le modifier : le changement va dans le brouillon, « Publier » le met en jeu.', terms: ['brouillon', 'publier', 'poids', 'pv'] },
  'rewards':         { what: 'Prix des coffres et ce qu\'ils contiennent.', task: '« Modifier ce coffre » : prix, limite et récompenses vont dans le brouillon, appliqués ensemble à la publication.', terms: ['brouillon', 'publier', 'drop', 'poids'] },
  'upgrades':        { what: 'Améliorations que les joueurs achètent (niveaux, prix, effets).', task: 'Modifier une amélioration, ou la suspendre en urgence avec un motif.', terms: ['bareme', 'suspension', 'journalise'] },
  'pickaxe':         { what: 'Pioche à charges : réserve de coups et vitesse de recharge.', task: 'Régler les charges et les activer ou non pour les joueurs.', terms: ['beta'] },
  'relics':          { what: 'Reliques : objets permanents qui donnent un effet (coût, effet, image).', task: 'Ouvrir une relique pour régler son effet et son coût ; les changements passent par le brouillon.', terms: ['brouillon', 'publier', 'monnaies'] },
  'player-xp':       { what: 'Niveau permanent du joueur (#160) : courbe d\'XP, XP par source et trois compétences. Rien à voir avec l\'XP des Diglings ni avec le classement.', task: 'Régler un effet, mettre une compétence en pause ou rendre ses points à tous les joueurs ; XP et niveaux acquis ne changent pas.', terms: ['bareme', 'journalise'] },
  'missions':        { what: 'Missions quotidiennes proposées aux joueurs selon leur progression.', task: '« Ajouter une mission » ouvre la fiche ; la mise en jeu se fait par la publication.', terms: ['brouillon', 'publier'] },
  'brotherhoods':    { what: 'Confréries (#248) : petits groupes et chantier de la semaine, avec une voie seule équivalente. Les lots sont des matériaux ordinaires.', task: 'Régler les membres, les actions, les plafonds, les paliers et les lots ; simuler une semaine avant d\'enregistrer ; renommer ou dissoudre un groupe. Un chantier déjà lancé garde son barème.', terms: ['journalise'] },
  'friends':         { what: 'Amis, visites de villages et coups de main aux chantiers (#247) : un ami enlève quelques minutes à une construction, une amélioration ou une extension en cours.', task: 'Régler les limites et le gain, mettre visites ou aides en pause, relire les dernières aides et le signal « même adresse ». Le temps déjà gagné n\'est jamais repris.', terms: ['journalise'] },
  'companies':       { what: 'Compagnies : pilote « duos de mineurs » (2 joueurs exactement), score saisonnier = blocs manuels validés pendant l\'appartenance, classement séparé du classement individuel.', task: 'Suivre le classement provisoire, l\'éligibilité au concours privé et les anomalies ; ajuster les paramètres provisoires ; renommer un nom inapproprié ou retirer un membre. Le palmarès est figé à la clôture.', terms: ['journalise'] },
  'pvp':             { what: 'Duels PvP quotidiens asynchrones (manches de 1, 2 et 3 minutes jouées chacune quand le joueur veut, mêmes blocs pour les deux), avec fragments au gagnant.', task: 'OFF par défaut. Pilote = comptes listés ; « Actif pour tous » demande GO et une note (décision du propriétaire). Le barème ne change que les nouveaux défis.', terms: ['bareme', 'beta', 'journalise'] },
  'previews':        { what: 'Avant-premières privées : une fonctionnalité pas encore publique, visible seulement par les comptes listés, avec un bac à sable de test séparé de la vraie partie.', task: 'OFF par défaut. Privé = tes comptes ; pilote = + comptes pilotes ; public demande GO et une note. Injecter des ressources fictives ou réinitialiser ne touche que le bac à sable.', terms: ['beta', 'journalise'] },
  'monuments':       { what: 'Monuments communautaires : les joueurs donnent volontairement des matériaux de leur inventaire pour les construire ensemble.', task: '« Ajouter » ou « Modifier » ouvre la fiche : dates, recette, stades illustrés, visibilité (public demande GO). Image IA unique facultative : une par clic, sans plafond à saisir (plafond ⚙ Config facultatif), puis à valider.', terms: ['journalise'] },
  'village':         { what: 'Mon village : terrain personnel, extensions, catalogue des bâtiments et leurs niveaux (dont la forge).', task: 'Une sous-rubrique à la fois : Terrain & réglages, Bâtiments (« Ajouter un bâtiment »), Niveaux & forge, Journaux. « en jeu » montre ce que voit réellement un joueur.', terms: ['bareme', 'journalise'] },
  'challenges':      { what: 'Parties du jour (une gratuite, puis en gemmes : prix, maximum, journal), Résonance des filons et Les Galeries oubliées (récompenses, solutions), Épreuve des profondeurs (difficulté, paliers, sceaux), Tour des mineurs (objectifs, durées, récompenses, cadence réelle) et salles enfouies (cadence des portes, plafond, coups, types).', task: 'Change les quantités puis « Enregistrer » : le barème s\'applique aux prochaines réussites, jamais aux récompenses déjà données. Les solutions restent dans le panel.', terms: ['bareme'] },
  'creatures':       { what: 'Œufs fossilisés et créatures : tests administrateur, incubation, drop, éditions, espèces, parrainage.', task: 'Commence par 🧪 Tests admin (recette de l\'incubation et de l\'exploration, bac à sable séparé). Toute activation réelle demande GO + note.', terms: ['journalise'] },
  'consumables':     { what: 'Barèmes des articles payés en pièces dans la Boutique : matériaux (revente et stock commun), runes, bombes.', task: 'Une sous-rubrique par article ; chaque barème a son bouton Enregistrer et son journal replié.', terms: ['bareme', 'journalise'] },
  'vip':             { what: 'Pass VIP facultatif (architecture) : registre des droits VIP en jours, cumulables, sans renouvellement automatique. Aucun paiement ni avantage de jeu branché.', task: 'Attribuer ou révoquer des jours (TEST tant que l\'avant-première « vip_pass » est privée), régler la récompense VIP du parrainage (GO), lire l\'aperçu rétroactif et le journal.', terms: ['journalise', 'blocs-manuels'] },
  'economy':         { what: 'Gains, monnaies, boutique en gemmes et règles économiques.', task: 'Une sous-rubrique à la fois (menu de gauche). Les simulations ne changent rien ; seule la publication applique un barème.', terms: ['bareme', 'simulation', 'publier', 'monnaies'] },
  'season-overview': { what: 'Pilotage de la saison en cours : dates, thème, classement, zone critique.', task: 'Vérifier la saison active et, si besoin, changer sa date de fin (journalisé). La clôture est dans la zone critique, avec confirmation.', terms: ['saison', 'ligue', 'journalise'] },
  'seasons':         { what: 'Liste des saisons passées, en cours et à venir.', task: 'Cliquez une ligne pour ouvrir la fiche de la saison.', terms: ['saison'] },
  'leagues':         { what: 'Ligues (niveaux de classement) et leurs seuils.', task: 'Cliquez une ligne pour ouvrir la fiche de la ligue.', terms: ['ligue'] },
  'leaderboard':     { what: 'Classement de la saison choisie.', task: 'Consulter le classement ; « Corriger » une ligne demande un motif journalisé.', terms: ['blocs-manuels', 'journalise'] },
  'points':          { what: 'Points de récompense gagnés au mérite à la fin des saisons.', task: 'Consulter le barème et ajuster les points d\'un joueur (motif obligatoire).', terms: ['bareme', 'journalise'] },
  'shop':            { what: 'Boutique de cadeaux échangés contre des points de récompense.', task: 'Gérer le catalogue et traiter les commandes des joueurs.', terms: [] },
  'contest':         { what: 'Concours au mérite : réglages, gagnants et remise des lots.', task: 'Préparer le concours, simuler l\'attribution, puis attribuer réellement les lots.', terms: ['simulation'] },
  'news':            { what: 'Actualités affichées aux joueurs (cloche).', task: '« Ajouter » ouvre la fiche ; la publication se fait dans la fiche.', terms: ['brouillon', 'publier'] },
  'microbonus':      { what: 'Micro-bonus de dégâts (brouillons, pas encore en jeu).', task: 'Préparer et comparer des réglages ; rien n\'est appliqué aux joueurs depuis cet écran.', terms: ['brouillon', 'pv', 'simulation'] },
  'events':          { what: 'Événements mensuels et leurs souvenirs à découvrir.', task: '« Nouvel événement » ouvre la fiche ; un souvenir s\'ajoute depuis la fiche de l\'événement.', terms: ['evenement', 'objet', 'publier'] },
  'collections':     { what: 'Collections saisonnières : séries d\'objets, images et chances d\'obtention.', task: 'Préparer une série dans le brouillon, puis la publier seule (les autres séries restent inchangées).', terms: ['serie', 'objet', 'drop', 'chance-croissante', 'brouillon', 'publier'] },
  'badges':          { what: 'Badges et succès honorifiques des joueurs.', task: 'Ouvrir un badge pour régler son critère d\'obtention et son image.', terms: ['brouillon', 'publier'] },
  'icons':           { what: 'Images et pictogrammes du jeu (blocs, objets, interface).', task: 'Choisir une cible, comparer les propositions, puis appliquer celle retenue.', terms: [] },
  'ads':             { what: 'Publicité dans le jeu.', task: 'Activer ou non les emplacements publicitaires.', terms: [] },
  'config':          { what: 'Réglages généraux du jeu et budget des images IA.', task: 'Un réglage à la fois, avec enregistrement explicite.', terms: ['observation', 'applique'] },
};

// ── 📖 Lexique (fiche) ─────────────────────────────────────────────────────────────────────────────────────────
function admUxEl(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function admGlossaryBuild() {
  let dlg = document.getElementById('adm-glossary-dialog');
  if (dlg) return dlg;
  dlg = admUxEl('dialog', 'bk-dialog adm-dialog adm-glossary');
  dlg.id = 'adm-glossary-dialog';
  dlg.setAttribute('aria-labelledby', 'adm-glossary-title');
  const head = admUxEl('div', 'section-header bk-dialog-head');
  const h = admUxEl('h3', 'overview-card-title', '📖 Lexique — les mots du panel expliqués simplement');
  h.id = 'adm-glossary-title';
  const close = admUxEl('button', 'btn btn-outline', '✕ Fermer');
  close.type = 'button';
  close.dataset.close = '';
  close.setAttribute('aria-label', 'Fermer le lexique');
  head.append(h, close);
  const intro = admUxEl('p', 'muted adm-glossary-intro', 'Lecture seule : ce lexique ne modifie rien. Le même mot se retrouve dans les aides « ⓘ À quoi sert cet écran ? » et sous les messages d\'erreur.');
  const search = admUxEl('input');
  search.type = 'search';
  search.id = 'adm-glossary-q';
  search.placeholder = 'Chercher un mot (ex. brouillon, drop, shadow)…';
  search.setAttribute('aria-label', 'Chercher un mot du lexique');
  search.autocomplete = 'off';
  const list = admUxEl('dl', 'adm-glossary-list');
  list.id = 'adm-glossary-list';
  for (const g of ADM_GLOSSARY) {
    const dt = admUxEl('dt', 'adm-gl-term', g.term);
    dt.id = `adm-gl-${g.key}`;
    dt.dataset.gl = g.key;
    const dd = admUxEl('dd', 'adm-gl-def', g.text);
    dd.dataset.gl = g.key;
    if (g.example) dd.appendChild(admUxEl('span', 'adm-gl-example', `Exemple : ${g.example}`));
    list.append(dt, dd);
  }
  const empty = admUxEl('p', 'muted hidden', 'Aucun mot ne correspond.');
  empty.id = 'adm-glossary-empty';
  empty.setAttribute('role', 'status');
  dlg.append(head, intro, search, list, empty);
  document.body.appendChild(dlg);
  search.addEventListener('input', () => {
    const f = _admGlFold(search.value.trim());
    let n = 0;
    for (const g of ADM_GLOSSARY) {
      const hit = !f || _admGlFold(`${g.term} ${g.text} ${g.example ?? ''} ${g.match.join(' ')}`).includes(f);
      for (const e of list.querySelectorAll(`[data-gl="${g.key}"]`)) e.classList.toggle('hidden', !hit);
      if (hit) n++;
    }
    empty.classList.toggle('hidden', n > 0);
  });
  admDialogSetup('adm-glossary-dialog', { dirty: () => false });
  return dlg;
}

/** Ouvre le lexique, éventuellement sur un mot (signalé et placé au centre). */
function admGlossaryOpen(opener, key) {
  const dlg = admGlossaryBuild();
  const q = dlg.querySelector('#adm-glossary-q');
  if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); }
  admDialogOpen('adm-glossary-dialog', opener, key ? null : q);
  const dt = key && dlg.querySelector(`#adm-gl-${CSS.escape(key)}`);
  if (dt) admNavPoint(dt);
}

function admGlossaryButton() {
  const plan = document.getElementById('nav-plan-btn');
  if (!plan || document.getElementById('nav-glossary-btn')) return;
  const b = admUxEl('button', 'nav-plan-btn');
  b.type = 'button';
  b.id = 'nav-glossary-btn';
  b.title = 'Lexique : les mots techniques du panel expliqués simplement';
  b.setAttribute('aria-haspopup', 'dialog');
  b.append(admUxEl('span', 'nav-ico', '📖'), admUxEl('span', 'nav-lbl', 'Lexique (mots expliqués)'));
  b.firstChild.setAttribute('aria-hidden', 'true');
  b.addEventListener('click', () => admGlossaryOpen(b));
  plan.after(b);
}

// ── « ⓘ À quoi sert cet écran ? » sous le titre de chaque rubrique ─────────────────────────────────────────────
function admTabHelpBuild() {
  for (const [id, help] of Object.entries(ADM_TAB_HELP)) {
    const sec = document.getElementById(`tab-${id}`);
    const h2 = sec?.querySelector('h2');
    if (!h2 || sec.querySelector('.adm-tabhelp-btn')) continue;
    const panelId = `adm-tabhelp-${id}`;
    const btn = admUxEl('button', 'adm-tabhelp-btn', 'ⓘ À quoi sert cet écran ?');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', panelId);
    const panel = admUxEl('div', 'adm-tabhelp');
    panel.id = panelId;
    panel.hidden = true;
    panel.append(admUxEl('p', 'adm-tabhelp-what', help.what));
    const task = admUxEl('p', 'adm-tabhelp-task');
    task.append(admUxEl('strong', '', 'Tâche principale : '), document.createTextNode(help.task));
    panel.appendChild(task);
    const terms = help.terms.map(k => ADM_GLOSSARY.find(g => g.key === k)).filter(Boolean);
    const words = admUxEl('p', 'adm-tabhelp-terms');
    words.appendChild(admUxEl('span', 'muted', terms.length ? 'Mots utiles : ' : 'Un mot vous échappe ? '));
    for (const g of terms) {
      const w = admUxEl('button', 'adm-gl-chip', g.term);
      w.type = 'button';
      w.title = g.text;
      w.addEventListener('click', () => admGlossaryOpen(w, g.key));
      words.appendChild(w);
    }
    const all = admUxEl('button', 'adm-gl-chip adm-gl-chip--all', '📖 Tout le lexique');
    all.type = 'button';
    all.addEventListener('click', () => admGlossaryOpen(all));
    words.appendChild(all);
    panel.appendChild(words);
    panel.appendChild(admUxEl('p', 'muted adm-tabhelp-note', 'Les tableaux et détails techniques restent repliés (« Comprendre les détails », « Diagnostic ») : ouvrez-les seulement si besoin. Rien ne change pour les joueurs sans un bouton de publication et sa confirmation.'));
    btn.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', String(!panel.hidden));
    });
    // Ligne discrète sous le titre (le bandeau titre + bouton principal reste inchangé)
    const row = admUxEl('div', 'adm-tabhelp-row');
    row.append(btn, panel);
    (h2.closest('.section-header') ?? h2).after(row);
  }
}

// ── Erreurs actionnables : « Corriger », « Réessayer », « Que veut dire … ? » ────────────────────────────────────
const ADM_FIELD_SEL = 'input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea';
const ADM_LOAD_ERR = /chargement|charger|injoignable|reponse inattendue|connexion au serveur|reseau/;

/** Intitulés d'un champ (libellé sans le contenu du champ ni les aides, aria-label, clé, nom, texte indicatif). */
function admFieldNames(f) {
  const names = [];
  const lab = f.labels?.[0];
  if (lab) {
    let t = '';
    for (const n of lab.childNodes) {
      if (n.nodeType === 3) t += n.textContent;
      else if (n.nodeType === 1 && !n.matches('input, select, textarea, small, .bk-hint, .bk-info, button') && !n.contains(f)) t += n.textContent;
    }
    names.push(t);
  }
  names.push(f.getAttribute('aria-label'), f.dataset.key, f.name, f.placeholder);
  const out = [];
  for (const raw of names) {
    const n = _admGlFold(raw).replace(/[*:?ⓘ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (n.length >= 4 && n.length <= 80) {
      out.push(n);
      const bare = n.replace(/\s*\([^)]*\)\s*/g, ' ').trim();   // « profondeur minimale (m) » → « profondeur minimale »
      if (bare !== n && bare.length >= 4) out.push(bare);
    }
  }
  return out;
}

/** Libellé lisible du champ pour le bouton « Corriger : … ». */
function admFieldLabel(f) {
  const lab = f.labels?.[0];
  let t = '';
  if (lab) for (const n of lab.childNodes) {
    if (n.nodeType === 3) t += n.textContent;
    else if (n.nodeType === 1 && !n.matches('input, select, textarea, small, .bk-hint, .bk-info, button') && !n.contains(f)) t += n.textContent;
  }
  t = (t || f.getAttribute('aria-label') || f.placeholder || f.dataset.key || f.name || 'le champ').replace(/[ⓘ:*]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 48 ? `${t.slice(0, 47)}…` : t;
}

/** Champ désigné par un message d'erreur : le plus proche de l'erreur dont l'intitulé est cité, sinon un champ invalide. */
function admErrorField(el, msg) {
  const m = ` ${_admGlFold(msg).replace(/[«»"“”()]/g, ' ').replace(/\s+/g, ' ')} `;
  const stop = el.closest('dialog') ?? el.closest('.tab-content') ?? document.body;
  for (let box = el.parentElement; box; box = box.parentElement) {
    let best = null, bestLen = 0;
    for (const f of box.querySelectorAll(ADM_FIELD_SEL)) {
      if (f.type === 'search' || f.closest('.adm-fixbar')) continue;
      for (const n of admFieldNames(f)) {
        if (n.length > bestLen && m.includes(n)) { best = f; bestLen = n.length; }
      }
    }
    if (best) return best;
    if (box === stop) break;
  }
  // Aucun intitulé cité : premier champ refusé par le navigateur (obligatoire vide, nombre hors bornes…), cherché
  // seulement dans la fiche ou le formulaire de l'erreur (jamais ailleurs dans la rubrique).
  const form = el.closest('dialog, form');
  if (!form) return null;
  const usable = [...form.querySelectorAll(ADM_FIELD_SEL)].filter(f => f.type !== 'search' && !f.disabled && !f.readOnly && f.getClientRects().length);
  const invalid = usable.find(f => f.willValidate && !f.validity.valid);
  if (invalid) return invalid;
  // « Tous les champs sont requis », « … obligatoire », « … manquant » : premier champ encore vide
  if (/requis|obligatoire|manquant|vide|renseigne/.test(m)) return usable.find(f => f.type !== 'checkbox' && f.type !== 'radio' && !String(f.value).trim()) ?? null;
  return null;
}

/** Amène au champ : sections repliées ouvertes, défilement, signal visuel, curseur placé (rien n'est validé). */
function admFixGo(f) {
  for (let p = f.closest('details'); p; p = p.parentElement?.closest('details')) p.open = true;
  admNavPoint(f);
  if (typeof f.select === 'function' && f.matches('input:not([type=checkbox]):not([type=radio]), textarea')) {
    try { f.select(); } catch { /* type sans sélection (nombre, date) */ }
  }
}

/** Relance le chargement de la rubrique qui contient l'erreur (lecture seule). */
function admRetryLoad(el) {
  const id = el.closest('.tab-content')?.id?.slice(4);
  const t = id && typeof admNavItem === 'function' ? admNavItem(id) : null;
  return t?.load ? () => t.load() : null;
}

function admErrorText(el) {
  let t = '';
  for (const n of el.childNodes) if (!(n.nodeType === 1 && n.classList.contains('adm-fixbar'))) t += n.textContent;
  return t.trim();
}

function admErrorEnhance(el) {
  if (!el.isConnected || el.closest('#auth-screen, [data-adm-nofix]')) return;
  const inside = el.tagName === 'TD' || el.tagName === 'LI';
  let bar = inside ? el.querySelector(':scope > .adm-fixbar') : (el.nextElementSibling?.classList.contains('adm-fixbar') ? el.nextElementSibling : null);
  const msg = admErrorText(el);
  const shown = msg && !el.hidden && !el.classList.contains('hidden');
  const key = shown ? msg : '';
  if (el._admFixKey === key && (!key || bar)) return;
  el._admFixKey = key;
  if (bar) bar.remove();
  if (!shown) return;
  const actions = [];
  const fm = _admGlFold(msg);
  const retry = ADM_LOAD_ERR.test(fm) && !el.closest('dialog') ? admRetryLoad(el) : null;
  const field = retry ? null : admErrorField(el, msg);
  if (retry) actions.push(['↻ Réessayer', 'btn-outline', retry, 'Recharger cette rubrique (lecture seule)']);
  else if (field) actions.push(['✎ Corriger : ' + admFieldLabel(field), 'btn-primary', () => admFixGo(field), `Aller au champ « ${admFieldLabel(field)} » (rien n'est enregistré)`]);
  const g = admGlossaryFind(msg);
  if (g) actions.push([`❓ Que veut dire « ${g.term.split(' (')[0].split(' · ')[0]} » ?`, 'btn-link', b => admGlossaryOpen(b, g.key), g.text]);
  if (!actions.length) return;
  bar = admUxEl(inside ? 'span' : 'div', 'adm-fixbar');
  for (const [label, cls, go, title] of actions) {
    const b = admUxEl('button', `btn btn-sm ${cls}`, label);
    b.type = 'button';
    b.title = title;
    b.addEventListener('click', () => go(b));
    bar.appendChild(b);
  }
  if (inside) el.appendChild(bar); else el.after(bar);
}

const _admErrQueue = new Set();
let _admErrTimer = 0;
function admErrorQueue(el) {
  _admErrQueue.add(el);
  if (_admErrTimer) return;
  _admErrTimer = requestAnimationFrame(() => {
    _admErrTimer = 0;
    const list = [..._admErrQueue];
    _admErrQueue.clear();
    for (const e of list) { try { admErrorEnhance(e); } catch (err) { console.error('[#76-D erreurs actionnables]', err); } }
  });
}

function admErrorWatch() {
  for (const e of document.querySelectorAll('.error')) admErrorQueue(e);
  new MutationObserver(muts => {
    for (const mu of muts) {
      const t = mu.target.nodeType === 1 ? mu.target : mu.target.parentElement;
      if (!t || t.closest('.adm-fixbar')) continue;
      const e = t.closest('.error');
      if (e) admErrorQueue(e);
      for (const n of mu.addedNodes) {
        if (n.nodeType !== 1 || n.classList.contains('adm-fixbar')) continue;
        if (n.classList.contains('error')) admErrorQueue(n);
        for (const x of n.querySelectorAll('.error')) admErrorQueue(x);
      }
      // Erreur vidée ou retirée : la barre d'action, placée juste après, disparaît avec elle
      for (const n of mu.removedNodes) {
        if (n.nodeType === 1 && n.classList.contains('error') && !n.isConnected && mu.nextSibling?.classList?.contains('adm-fixbar')) mu.nextSibling.remove();
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
}

admGlossaryButton();
admTabHelpBuild();
admErrorWatch();
