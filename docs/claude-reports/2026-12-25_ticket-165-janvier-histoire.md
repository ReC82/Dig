# Ticket #165 — « Janvier, la mine remonte le temps » : 31 souvenirs historiques

Lien : https://github.com/ReC82/Dig/issues/165 — session DIGORCH du 24–25/12/2026 (nuit, Bruxelles).


## Mise à jour du 25/12/2026 (soir) — GO PUBLICATION JANVIER appliqué

**Déployé en production (SHA `e73ccf0`) — événement PLANIFIÉ, actif automatiquement le 01/01/2027 à 00:01 (Bruxelles). En attente de recette.**

Le propriétaire a donné son GO écrit le 25/12 (issuecomment-8067061297). Il demande de publier et planifier
l'événement tel qu'il a été préparé, sans aucune modification.

**Ce qui a été fait**
- `server/monthlyEvents.js` : nouvelle décision écrite unique `issue165-janvier-histoire-2027-planifie` dans `OWNER_DECISIONS`, avec le même mécanisme que novembre et Noël (#56).
  - Elle n'est appliquée que si la fiche est encore le brouillon public de révision 32 (celui relu en production), et elle passe les contrôles du bouton « Planifier ».
  - Elle est journalisée et appliquée une seule fois (`monthly_event_meta`). Elle n'est jamais rejouée, même après un « Repasser en brouillon » fait dans le panel.
  - Nouvelle option `publishImages: true` : la décision publie aussi les 31 illustrations retenues, comme le demande le GO. Les décisions précédentes, qui n'ont pas cette option, ne changent pas.
- Catalogue, textes, euro du 01/01, fiche du 13/01, barème de novembre et règles de bonus : **inchangés** (c'est testé). Aucune image n'a été générée.
- `server/content/changelog/2027-01-01-janvier-remonte-le-temps.json` : annonce joueur ✨ (`major`, lien Collection), avec `availableAt` = 31/12/2026 23:01 UTC (soit le 01/01 00:01 à Bruxelles). Elle n'est donc jamais publiée avant le début de l'événement. Pas d'annonce Bientôt : il n'en existait aucune pour janvier, et l'événement n'est pas un chantier en cours.
- `test/january-publish-165.test.js` (4 tests) :
  - la révision visée est celle d'un import frais (fichier + explications + 31 illustrations) ;
  - la décision est appliquée une seule fois, planifie l'événement et publie 31/31 images, sans changer le barème ;
  - les bascules d'heure sont exactes : Noël seul jusqu'au 31/12 23:59:59, aucun événement à 00:00, janvier du 01/01 00:01 au 31/01 23:59:59, fin le 01/02 à 00:00 ;
  - aucun drop avant 00:01 ; avec un tirage forcé, les 31 souvenirs sortent pendant janvier ; plus rien après la fin ; les souvenirs de décembre et de janvier restent dans l'inventaire.

**Vérifications**
- Tests locaux : `node scripts/validate.js`, profil CRITIQUE, 261/261 fichiers, **1962/1962 verts** (13 min 43 s, HOME isolé), arbre `c6c83d0b8ec5`. Pour develop et la release, la preuve a été réutilisée (arbre identique).
- GitHub Actions : run https://github.com/ReC82/Dig/actions/runs/51844666331 → **success** sur `e73ccf0`.
- Copie de la base de production (release) :
  - démarrage `NODE_ENV=production` sur le port 3122 : `/health` ok, `/api/version` = `1.0.0+e73ccf0` ;
  - la décision est appliquée au démarrage (planifié, rév. 33, 31 images) ;
  - les empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` sont identiques ;
  - la copie a été supprimée ensuite.
- Production après `scripts/deploy.sh` :
  - sauvegarde vérifiée `dig-20261225-214210-pre-deploy-e73ccf0.sqlite` ;
  - les 2 domaines répondent 200, version `1.0.0+e73ccf0` ;
  - journal : « Décision issue165-janvier-histoire-2027-planifie : planifié du 1er janvier 2027 à 00 h 01 au 31 janvier 2027 à 23 h 59, heure de Bruxelles, 31 image(s) publiée(s) » ;
  - `quick_check` ok ; empreintes joueurs identiques à la sauvegarde ;
  - `janvier_histoire_2027` : `scheduled`, 2026-12-31T23:01Z → 2027-01-31T23:00Z ; les 31 images sont publiées et servies (31 × HTTP 200) ;
  - `noel_2026` reste `scheduled` et **actif** jusqu'au 01/01 00:00 ;
  - `/api/events` : `active` = Noël (31 objets) ; janvier n'apparaît que dans `upcoming`, sans objets. Il n'est jamais présenté comme actif ;
  - l'annonce du changelog n'est pas encore visible (normal avant le 01/01 00:01).
- Non fait : nouvelle capture e2e. Aucun écran n'a été modifié : seules les données de l'événement changent, et l'affichage reste celui de novembre et Noël, déjà recetté.

**Retour arrière** : Admin → 🎉 Événements → Janvier → « Repasser en brouillon ». Les drops s'arrêtent aussitôt et les objets déjà trouvés sont conservés ; la décision n'est jamais rejouée. Pour le code : redéployer `9044831`, sans effet sur les données.

**Test fonctionnel à faire par le propriétaire**
1. Dès maintenant : Admin → 🎉 Événements. Janvier doit être affiché « Planifié » du 01/01 00:01 au 31/01 23:59, avec 31 objets et leurs images. Côté joueur, Noël est toujours actif et janvier n'est pas encore actif.
2. Le 01/01 après 00:01 : jouer quelques minutes. Collection → souvenirs du mois : l'événement ⏳ « Janvier, la mine remonte le temps » est affiché. Un souvenir trouvé montre son image et son « Pourquoi cet objet ? ». La cloche affiche la nouveauté. Les souvenirs de Noël sont toujours là.

Classement : **Après lancement** (contenu mensuel, échéance calendaire tenue).

**Décisions demandées au propriétaire** : aucune. Les questions de la session précédente (publication, barème, euro, 13/01) sont tranchées par le GO du 25/12.

**Changelog joueur** : `2027-01-01-janvier-remonte-le-temps` ajouté. **Bientôt** : aucune annonce existante, aucune ajoutée (voir plus haut). **API IA** : aucun appel IA.

---

## 1. État réel

**Déployé en production (SHA `ee27b87`) — événement en BROUILLON, en attente de la recette et de la décision de publication du propriétaire.**

L'événement est créé en **brouillon** dans Admin → 🎉 Événements, avec ses 31 objets complets : textes en 4 langues, « Pourquoi cet objet ? » vérifiés et illustrations IA rangées dans les fiches. **Rien n'est publié ni planifié.** Aucun drop, aucune image visible des joueurs, aucune annonce. Le mois de janvier n'est donc **pas actif** tant que le propriétaire ne l'a pas planifié.

⚠️ **Une action du propriétaire est attendue avant le 31/12 à minuit** pour que janvier ait un événement. Sinon, le 01/01 n'aura aucun événement mensuel : rien n'est planifié automatiquement. Le panel affiche « Brouillon non planifié · J-7 » sur la carte « Mois prochain ». Détails au § 6.

Classement : **Après lancement** (contenu mensuel). C'est une priorité calendaire, pas un bloquant MVP.

## 2. Résultat et changements

**Contenu (31/31)** — `server/content/events/janvier-histoire-2027.json`
- Identifiant stable `janvier_histoire_2027`, icône ⏳, public.
- Période **01/01/2027 00:01 → 01/02/2027 00:00 exclu** (heure de Bruxelles), soit le 31/01 à 23:59 inclus. Ce sont les bornes « mois civil » de #56 : aucun chevauchement avec Noël, qui se termine le 01/01 à 00:00.
- Objectif éditorial : 31.
- Un objet par date. Chaque objet est **trouvable pendant tout le mois** : la date sert d'inspiration, pas de calendrier de drop.
- Raretés **11 communs / 10 peu communs / 5 rares / 3 épiques / 2 légendaires**, la répartition indiquée par le ticket.
- **Barème de novembre (déjà publié), inchangé** : commun 0,25 %, peu commun 0,15 %, rare 0,08 %, épique 0,05 % dès 10 m, légendaire 0,03 % dès 20 m, par bloc validé, sur tous les blocs.
- Pour chaque objet : nom, description humoristique en FR/EN/NL/ES (tutoiement), date de référence, inspiration (visible en admin seulement) et consigne d'image (sans texte, emblème ni personne réelle).
- Les 3 exemples du propriétaire sont repris pour le 10/01 et le 24/01. **Le 01/01 (Cérès) a été remplacé** : Cérès, Luna 1 et Tolkien sont déjà les objets du 01 au 03/01 de la collection hebdomadaire « passage à 2027 » (W53), et le ticket demande d'éviter les doublons. Le 01/01 devient « L'euro tout neuf » (euro fiduciaire, Belgique comprise).
- Aucun fait ni aucune source ne reprend novembre, Noël ou le candidat Nobel (c'est testé).

**« Pourquoi cet objet ? » (31/31 vérifiés)** — `server/content/event-lore/janvier_histoire_2027.json`
- Chaque explication contient 1 à 3 phrases factuelles, avec le jour, le mois et l'année exacts, dans les 4 langues.
- Chaque source est une **URL https directe** (jamais une page de recherche), avec son titre.
- **Vérification effective le 24/12** : chaque page a été téléchargée, et un script a contrôlé qu'elle contient la date ET les termes cités (noms, lieux, nombres).
- Les sites qui refusent les clients automatiques ont été remplacés par une source lisible qui confirme le même fait : London Transport Museum, Smithsonian, History Today, britishmuseum.org, US Navy History (certificat), olympics.com (délai).
- Les faits non confirmés par la page ont été retirés du texte : date d'ouverture du Golden Gate, « ceintures de Van Allen », ville du brevet Benz.
- Les explications sont importées au démarrage seulement pour les objets qui n'en ont pas : une saisie admin n'est jamais écrasée.
- Joueur : visible seulement **après découverte**. Un objet « ? » ne montre que sa rareté (règle du 05/12).

**Illustrations IA (31/31)** — `art/events/janvier_histoire_2027/`
- Même pipeline que l'atelier du panel (prompt objet, référence « pierre », contrôles `process.js`, contrôle IA du sujet, WebP 256), exécuté sur une base de travail par le nouvel outil `tools/events/generate-item-image.js`. Une image par appel.
- Provenance et coûts dans `provenance.json`, y compris les 2 essais refusés par les contrôles.
- Au démarrage, `monthlyEvents.importPreparedImages()` traite chaque image :
  - il vérifie son empreinte, la range dans l'atelier (`event:janvier_histoire_2027/<objet>`, coût journalisé) et la place dans la **FICHE** de l'objet ;
  - l'image n'est **jamais publiée** à cette étape : les joueurs la voient à la planification (ou via « Publier les images ») ;
  - l'import n'a lieu qu'une seule fois. Il n'écrase jamais une image déjà choisie et ne remet jamais une image retirée dans le panel.

**Bonus (#81)** — aucun nouveau barème
- Le moteur existant attribue automatiquement à chaque souvenir son effet figé selon sa rareté (barème v1 + second effet v2 pour rare et plus), comme pour novembre et Noël. Tableau au § 7.
- Un double ne donne pas de second bonus.
- Effet en jeu seulement pour un souvenir réellement possédé, donc rien avant publication.

**Correction d'affichage (joueur)** — `public/js/main.js`
- La fiche d'un souvenir affichait la borne exclue (« Jusqu'au **1 février** 2027 ») au lieu du dernier jour inclus (« Jusqu'au 31 janvier 2027 »). L'en-tête de la collection, lui, était déjà correct.
- Le même défaut touche aujourd'hui Noël en production (« 1 janvier »).
- Correction : la fin exclue moins 1 ms, la même règle que l'en-tête. Changement de 3 lignes, testé.

**Fichiers**
- Moteur : `server/monthlyEvents.js` (importPreparedImages), `server/index.js` (appel au démarrage).
- Contenu : les 2 JSON ci-dessus et `art/events/…`.
- Outils : `tools/events/generate-item-image.js` ; `tools/balance/january-event-sim.js` (le simulateur de novembre accepte maintenant un nombre de jours, 30 par défaut).
- Tests : `test/january-event-165.test.js` (10 tests), `test/e2e/january-event-165.e2e.js` ; `test/monthly-events-proposals.test.js` est adapté (janvier = brouillon préparé, et non plus « absent »).

## 3. Catalogue (31 objets, 31 sources confirmées)

| Date | Souvenir | Rareté | Fait historique (jour/mois/année) | Source vérifiée |
|---|---|---|---|---|
| 01/01 | 💶 L'euro tout neuf | Peu commun | 01/01/2002 — entrée en circulation des billets et pièces en euro, dont en Belgique | [Banque centrale européenne — Introduction of the euro](https://www.ecb.europa.eu/euro/intro/html/index.en.html) |
| 02/01 | 🌠 Le flacon de poussière de comète | Peu commun | 02/01/2004 — la sonde Stardust passe au plus près de la comète Wild 2 et capture sa poussière | [NASA — Stardust](https://science.nasa.gov/mission/stardust/) |
| 03/01 | 🥤 La paille de secours | Commun | 03/01/1888 — Marvin C. Stone obtient le brevet de la paille artificielle en papier | [Google Patents — US 375 962, Artificial straw (M. C. Stone)](https://patents.google.com/patent/US375962A/en) |
| 04/01 | 🖐️ La tablette à six points | Commun | 04/01/1809 — naissance de Louis Braille à Coupvray | [Wikipedia (EN) — Louis Braille](https://en.wikipedia.org/wiki/Louis_Braille) |
| 05/01 | 🌉 Le rivet du pont doré | Peu commun | 05/01/1933 — début de la construction du Golden Gate Bridge | [Golden Gate Bridge District — Construction](https://www.goldengate.org/bridge/history-research/bridge-construction/construction/) |
| 06/01 | 🧩 Le puzzle des continents | Épique | 06/01/1912 — Alfred Wegener présente pour la première fois la dérive des continents | [Wikipedia (EN) — Alfred Wegener](https://en.wikipedia.org/wiki/Alfred_Wegener) |
| 07/01 | 🔭 Les quatre billes de Galilée | Rare | 07/01/1610 — Galilée observe pour la première fois les lunes de Jupiter | [NASA — 415 Years Ago: Astronomer Galileo Discovers Jupiter’s Moons](https://www.nasa.gov/general/415-years-ago-astronomer-galileo-discovers-jupiters-moons/) |
| 08/01 | 🗂️ La carte perforée du recensement | Peu commun | 08/01/1889 — brevet d'Herman Hollerith pour compiler des statistiques avec des cartes perforées | [Google Patents — US 395 782, Art of compiling statistics (H. Hollerith)](https://patents.google.com/patent/US395782A/en) |
| 09/01 | 🪔 La lampe de Davy | Épique | 09/01/1816 — premier essai de la lampe de sûreté de Davy dans une mine, à Hebburn | [Wikipedia (EN) — Davy lamp](https://en.wikipedia.org/wiki/Davy_lamp) |
| 10/01 | 🎫 Le ticket du métro souterrain | Rare | 10/01/1863 — ouverture au public du Metropolitan Railway, premier chemin de fer souterrain, à Londres | [Wikipedia (EN) — Metropolitan Railway](https://en.wikipedia.org/wiki/Metropolitan_Railway) |
| 11/01 | 🧪 Le flacon de Toronto | Peu commun | 11/01/1922 — premier essai d'extrait pancréatique (future insuline) chez Leonard Thompson à Toronto | [University of Toronto Libraries — Insulin 100 : Leonard Thompson](https://fisherdigitus.library.utoronto.ca/exhibits/show/insulin100/early-patients/leonard-thompson) |
| 12/01 | 🪨 Les cailloux du Petit Poucet | Commun | 12/01/1628 — naissance de Charles Perrault, auteur des Contes | [Wikipedia (EN) — Charles Perrault](https://en.wikipedia.org/wiki/Charles_Perrault) |
| 13/01 | 🖋️ La plume de L'Aurore | Commun | 13/01/1898 — « J'accuse…! » d'Émile Zola à la une de L'Aurore | [Wikipédia — J'accuse…!](https://fr.wikipedia.org/wiki/J%27accuse%E2%80%A6!) |
| 14/01 | 🪐 Le galet de Titan | Épique | 14/01/2005 — la sonde européenne Huygens se pose sur Titan, lune de Saturne | [ESA — The Huygens landing, one year on](https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/The_Huygens_landing_br_one_year_on) |
| 15/01 | 🖼️ La vitrine du premier musée | Peu commun | 15/01/1759 — le British Museum ouvre au public à Montagu House | [Wikipedia (EN) — British Museum](https://en.wikipedia.org/wiki/British_Museum) |
| 16/01 | 🌬️ Le moulin à vent de poche | Peu commun | 16/01/1605 — parution de la première partie de Don Quichotte de Cervantès, à Madrid | [Wikipedia (EN) — Don Quixote](https://en.wikipedia.org/wiki/Don_Quixote) |
| 17/01 | 🧊 Le glaçon du cercle polaire | Peu commun | 17/01/1773 — le HMS Resolution de James Cook franchit le premier le cercle polaire antarctique | [Wikipedia (EN) — HMS Resolution (1771)](https://en.wikipedia.org/wiki/HMS_Resolution_(1771)) |
| 18/01 | 🍯 Le pot de miel oublié | Commun | 18/01/1882 — naissance d'A. A. Milne, auteur de Winnie-the-Pooh | [Wikipedia (EN) — A. A. Milne](https://en.wikipedia.org/wiki/A._A._Milne) |
| 19/01 | ♨️ La bouilloire de Watt | Rare | 19/01/1736 — naissance de James Watt, qui perfectionne la machine à vapeur | [Wikipedia (EN) — James Watt](https://en.wikipedia.org/wiki/James_Watt) |
| 20/01 | 🎢 Le wagonnet des montagnes russes | Rare | 20/01/1885 — LaMarcus A. Thompson obtient un brevet de « roller coasting structure » | [Google Patents — US 310 966, Roller coasting structure (L. A. Thompson)](https://patents.google.com/patent/US310966A/en) |
| 21/01 | ✈️ La valise supersonique | Commun | 21/01/1976 — premiers vols commerciaux du Concorde | [Wikipedia (EN) — Concorde](https://en.wikipedia.org/wiki/Concorde) |
| 22/01 | ✒️ Le stylo de l'amitié | Commun | 22/01/1963 — signature du traité de l'Élysée entre la France et l'Allemagne de l'Ouest | [Wikipedia (EN) — Élysée Treaty](https://en.wikipedia.org/wiki/%C3%89lys%C3%A9e_Treaty) |
| 23/01 | 🌊 Le hublot du Trieste | Légendaire | 23/01/1960 — le bathyscaphe Trieste atteint le fond de la fosse Challenger | [US Office of Naval Research — 60th anniversary of the deepest ocean dive](https://www.onr.navy.mil/media-center/news-releases/lucky-day-navy-celebrates-60th-anniversary-deepest-ocean-dive) |
| 24/01 | 🟡 La pépite de Marshall | Légendaire | 24/01/1848 — James Marshall découvre de l'or au moulin de Sutter, en Californie | [National Park Service — The California Gold Rush](https://www.nps.gov/cali/learn/historyculture/california-gold-rush.htm) |
| 25/01 | ⛸️ Le patin de Chamonix | Commun | 25/01/1924 — ouverture à Chamonix de la Semaine internationale des sports d'hiver, futurs premiers Jeux olympiques d'hiver | [Wikipedia (EN) — 1924 Winter Olympics](https://en.wikipedia.org/wiki/1924_Winter_Olympics) |
| 26/01 | 📺 L'écran qui grésille | Peu commun | 26/01/1926 — John Logie Baird fait la démonstration publique de sa télévision mécanique à Londres | [Wikipedia (EN) — John Logie Baird](https://en.wikipedia.org/wiki/John_Logie_Baird) |
| 27/01 | 💡 L'ampoule d'Edison | Rare | 27/01/1880 — brevet d'Edison pour la lampe électrique à filament de carbone | [Google Patents — US 223 898, Electric-Lamp (T. A. Edison)](https://patents.google.com/patent/US223898A/en) |
| 28/01 | 🫖 La tasse de thé de l'orgueil | Commun | 28/01/1813 — publication d'Orgueil et Préjugés de Jane Austen | [Wikipedia (EN) — Pride and Prejudice](https://en.wikipedia.org/wiki/Pride_and_Prejudice) |
| 29/01 | 🚗 La manivelle de la première auto | Peu commun | 29/01/1886 — Carl Benz dépose le brevet de son véhicule à moteur à gaz | [Mercedes-Benz Group — Company history 1885–1886](https://group.mercedes-benz.com/company/tradition/company-history/1885-1886.html) |
| 30/01 | 🎤 Le micro du toit | Commun | 30/01/1969 — concert des Beatles sur le toit d'Apple Corps à Londres | [Wikipedia (EN) — The Beatles' rooftop concert](https://en.wikipedia.org/wiki/Rooftop_concert) |
| 31/01 | 🛰️ L'antenne d'Explorer 1 | Commun | 31/01/1958 — lancement d'Explorer 1, premier satellite des États-Unis | [NASA — Explorer 1](https://science.nasa.gov/mission/explorer-1/) |

Traductions EN/NL/ES rédigées à la main (sans IA payante). Pas d'italien : les contenus d'événement exigent FR/EN/NL/ES (`CONTENT_LANGS`), le pilote IT ne s'applique pas aux contenus saisis.

## 4. SHA, branche, procédure de test

- Branche `feature/165-janvier-histoire`, commit `93fd4ae`. **SHA sur develop : `ee27b87`** (merge `--no-ff`).
- `node --test test/january-event-165.test.js` → 10/10. Le fichier couvre :
  - le contenu, les 4 langues, la répartition, le barème et la période ;
  - les explications : date = date de référence, jour/mois/année cités dans les 4 langues, 1 à 3 phrases, https direct, aucun doublon de source ni de fait (Cérès, Luna 1, Tolkien) ;
  - l'import unique sans écrasement ;
  - le brouillon : aucun drop même avec un tirage forcé, aucune fuite de la date de référence ni de l'inspiration ;
  - les images préparées : placées dans la fiche et non publiées, idempotentes, jamais par-dessus une image, jamais remises après un retrait, empreinte falsifiée refusée ;
  - les fichiers livrés : WebP valides, empreintes, coûts ;
  - le simulateur ;
  - la date de fin de la fiche.
- `npm test` complet : **1889/1889** sur la branche. Sur develop : **1889/1889** sur develop `ee27b87` (lancé sans fichier de clé IA, `HOME` temporaire) et **1889/1889** sur la release `ee27b87`. GitHub Actions : run [51690133247](https://github.com/ReC82/Dig/actions/runs/51690133247) **success** sur `ee27b87`.
- Simulation : `node tools/balance/january-event-sim.js --runs 1000` (≈ 15 min), ou `--bonus` pour les effets seuls.
- Essai navigateur joueur (`test/e2e/january-event-165.e2e.js`) en **320×640, 390×844 et 1280×900**. La réponse `/api/events` est celle du vrai `publicView`, calculée sur une copie jetable où l'événement est planifié avec 6 souvenirs trouvés. Résultats :
  - 31 cartes, dont 6 illustrées ;
  - fiche « La pépite de Marshall » : image, histoire, « Pourquoi cet objet ? », « 24 janvier 1848 », lien NPS dans un nouvel onglet (`noopener`), « Jusqu'au 31 janvier 2027 » ;
  - fiche d'un « ? » sans aucun nom ni source ;
  - aucun débordement horizontal, 0 erreur JS → **OK**.
- Panel admin (390 et 1280, base de test) :
  - « Mois prochain — janvier 2027 : Brouillon non planifié · 31 objet(s) · J-7 » ;
  - fiche de l'événement : 31 lignes, FR/EN/NL/ES verts, colonne « Pourquoi ? » ✅ ;
  - objet « La lampe de Davy » : « Conservée dans le brouillon — pas encore vue des joueurs », source Davy lamp ;
  - 0 erreur JS, 0 boîte native.
- Démarrage sur base neuve : « événement préparé ajouté en brouillon », « 31 explication(s) », « 31 illustration(s) préparée(s) rangée(s) dans les fiches (brouillon, non publiées) ».

## 5. Vérifications, limites, données des joueurs

- **Données des joueurs** : aucune n'est lue ni écrite. Ajouts au démarrage :
  - 1 événement brouillon (31 objets) et 1 révision ;
  - 31 explications ;
  - 31 images dans l'atelier (avec leurs appels et événements) ;
  - quelques lignes `monthly_event_meta` ;
  - 31 + 10 effets de souvenir (`souvenir_effects` / `_extras`, sans effet tant que personne ne les possède).
  
  Aucune migration de schéma. Collections, possessions, Noël et novembre ne sont pas modifiés.
- **« Contenu à compléter »** dans le panel signifie seulement « 31 images conservées dans la fiche mais pas encore publiées ». La planification publie les images d'elle-même (comportement #65), ou le propriétaire peut cliquer « Publier les images » avant.
- Effets #81 : figés à la première attribution selon la rareté du fichier. Si le propriétaire change la rareté d'un objet dans le brouillon, son effet reste celui de la rareté d'origine (règle existante « append-only »).
- La fenêtre de découverte (popup du premier souvenir, #56-L) est le mécanisme existant. Elle n'est pas rejouée ici, faute de drop possible en brouillon.
- Non fait : aucune planification, aucune annonce Bientôt, aucun changelog joueur (voir § 8).

## 6. Déploiement et test du propriétaire

- **SHA déployé : `ee27b87`** (avant : `c8c9b38`). `main` a été avancé en avance rapide. Sauvegarde vérifiée : `~/backups/dig/dig-20261225-011954-pre-deploy-ee27b87.sqlite`.
- Release : `npm ci` puis `npm test` → 1889/1889.
- Copie de production démarrée en mode production (port 3122) :
  - `/health` et `/api/version` OK ;
  - journal : brouillon importé, 31 explications, 31 illustrations rangées ;
  - empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** ;
  - aucune image publiée, `/api/events` sans janvier, `quick_check` ok ;
  - copie supprimée.
- Aucune génération IA n'était en cours en production : dernier appel de l'atelier le 24/12 à 14:07 UTC.
- Après le déploiement :
  - les deux domaines répondent 200 avec `1.0.0+ee27b87` ;
  - le journal contient seulement les 3 lignes d'import ;
  - `quick_check` ok ;
  - empreintes joueurs **identiques** à la sauvegarde pré-déploiement ;
  - événement `draft`, 31/31 images dans les fiches, 0 publiée ;
  - `/api/events` public ne mentionne pas janvier ;
  - Chromium 1280 et 390 sur la production : 0 erreur JS.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep c8c9b38` puis `sudo systemctl restart dig` (lock inchangé). L'ancien code laisse le brouillon et ses images dans la base, sans effet. La fiche joueur afficherait de nouveau la borne exclue.

**Test fonctionnel à faire par le propriétaire (10 min) — puis décision de publication avant le 31/12 à 23:59**
1. Ouvre /admin/ (Ctrl+F5), puis **🎉 Événements**. **Attendu** : la carte « Mois prochain — janvier 2027 » affiche « ⏳ Janvier, la mine remonte le temps · Brouillon non planifié · 31 objet(s) · J-… ».
2. Ouvre l'événement. **Attendu** :
   - 31 objets, de « 01/01 · L'euro tout neuf » à « 31/01 · L'antenne d'Explorer 1 » ;
   - FR/EN/NL/ES verts ;
   - colonne « Pourquoi ? » = ✅ partout ;
   - image dans chaque ligne, état « Conservée dans le brouillon ».
3. Ouvre **09/01 La lampe de Davy** et **24/01 La pépite de Marshall**. Vérifie :
   - rareté, textes et illustration ;
   - « Pourquoi cet objet ? » : date, source, bouton « Ouvrir la source ↗ ».
4. Relis si tu veux les 31 textes et sources (tableau § 3). Tout est modifiable dans la fiche ; chaque enregistrement crée une révision.
5. **Publier** : « 🗓️ Vérifier / Planifier » → étape 1 (récapitulatif) → étape 2 « Publier pour tous ». **Attendu** :
   - statut « Planifié », images publiées ;
   - côté joueur, l'événement apparaît le **01/01 à 00:01** et les drops commencent à ce moment.
   
   Retour arrière possible : « Repasser en brouillon » arrête les futurs drops, les souvenirs trouvés restent acquis.
6. Jeu → Collection → 🎉 Événements avant le 01/01 : janvier n'apparaît pas tant que l'événement est en brouillon. Une fois planifié, il apparaît dans « À venir » dans les jours qui précèdent.

## 7. Simulations

### Drops — 1000 parcours de janvier par profil (barème du fichier préparé)

| Profil | Blocs validés en janvier (médiane) | Jour 1 | Jour 5 | Jour 15 | Jour 22 | Jour 31 | Collection complète | commun | peu-commun | rare | epique | legendaire |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Occasionnel (20 min/j, 4 j/7) | 1690 | 4.8 obj. (0.2 h) | 9.9 obj. (1 h) | 20.3 obj. (2.9 h) | 23.6 obj. (4.2 h) | 26.1 obj. (5.9 h) | **0 %** | 98 % | 92 % | 73 % | 56 % | 38 % |
| Nouveau joueur du 15/01 (1 h/j, 17 jours) | 2893 | 11.3 obj. (1 h) | 20.6 obj. (5 h) | 28.3 obj. (15 h) | — | — | **4 %** | > 99 % | 99 % | 90 % | 75 % | 58 % |
| Régulier (1 h/j) | 5587 | 11.3 obj. (1 h) | 20.6 obj. (5 h) | 28.3 obj. (15 h) | 29.6 obj. (22 h) | 30.4 obj. (31 h) | **50 %** | 100 % | 100 % | 99 % | 94 % | 81 % |
| Assidu (3 h/j + 4 h onglet) | 14261 | 16.4 obj. (3 h) | 26.0 obj. (15 h) | 30.6 obj. (45 h) | 30.9 obj. (66 h) | 31.0 obj. (93 h) | **96 %** | 100 % | 100 % | 100 % | > 99 % | 98 % |
| Auto-Dig (15 min/j + 8 h onglet) | 3916 | 4.6 obj. (0.3 h) | 16.3 obj. (1.3 h) | 26.2 obj. (3.8 h) | 28.4 obj. (5.5 h) | 29.7 obj. (7.8 h) | **24 %** | 100 % | > 99 % | 96 % | 86 % | 69 % |

Cellule « Jour N » : nombre moyen de souvenirs (sur 31) à la fin du N-ième jour de jeu, et heures de jeu actif correspondantes. Colonnes de rareté : part moyenne des joueurs qui ont un objet de cette rareté fin janvier.

### Bonus #81 attribués par le moteur (un par TYPE possédé, doubles sans bonus supplémentaire)

| Date | Souvenir | Rareté | Effet v1 | Effet v2 |
|---|---|---|---|---|
| 01/01 | L'euro tout neuf | peu-commun | +0,3 % de pièces sur tous les blocs | — |
| 02/01 | Le flacon de poussière de comète | peu-commun | +0,01 dégât par coup sur les blocs de la catégorie « Terre » | — |
| 03/01 | La paille de secours | commun | +0,2 % de pièces sur tous les blocs | — |
| 04/01 | La tablette à six points | commun | +0,3 % de pièces sur les blocs de la catégorie « Terre » | — |
| 05/01 | Le rivet du pont doré | peu-commun | +0,6 % de pièces sur tous les blocs — les lundis | — |
| 06/01 | Le puzzle des continents | epique | +0,01 dégât par coup sur tous les blocs | Pioche économe : 1 % des coups à pleine puissance sans consommer de charge |
| 07/01 | Les quatre billes de Galilée | rare | +0,02 dégât par coup sur tous les blocs — les lundis | Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge |
| 08/01 | La carte perforée du recensement | peu-commun | +0,01 dégât par coup sur les blocs de la catégorie « Pierre » | — |
| 09/01 | La lampe de Davy | epique | +0,8 % de pièces sur tous les blocs | Pioche économe : 1 % des coups à pleine puissance sans consommer de charge |
| 10/01 | Le ticket du métro souterrain | rare | +0,5 % de pièces sur tous les blocs | Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge |
| 11/01 | Le flacon de Toronto | peu-commun | +0,5 % de pièces sur les blocs de la catégorie « Minerai » | — |
| 12/01 | Les cailloux du Petit Poucet | commun | +0,3 % de pièces sur les blocs de la catégorie « Pierre » | — |
| 13/01 | La plume de L'Aurore | commun | +0,4 % de pièces sur tous les blocs — les samedis et dimanches | — |
| 14/01 | Le galet de Titan | epique | +0,02 dégât par coup sur tous les blocs — les samedis et dimanches | Pioche économe : 1 % des coups à pleine puissance sans consommer de charge |
| 15/01 | La vitrine du premier musée | peu-commun | +0,6 % de pièces sur tous les blocs — les vendredis | — |
| 16/01 | Le moulin à vent de poche | peu-commun | +0,01 dégât par coup sur les blocs de la catégorie « Minerai » | — |
| 17/01 | Le glaçon du cercle polaire | peu-commun | +0,8 % de pièces sur les blocs de la catégorie « Gemme » | — |
| 18/01 | Le pot de miel oublié | commun | +0,3 % de pièces sur les blocs de la catégorie « Minerai » | — |
| 19/01 | La bouilloire de Watt | rare | +0,02 dégât par coup sur tous les blocs — les mercredis | Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge |
| 20/01 | Le wagonnet des montagnes russes | rare | +0,02 dégât par coup sur tous les blocs — les jeudis | Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge |
| 21/01 | La valise supersonique | commun | +0,5 % de pièces sur les blocs de la catégorie « Coffre » | — |
| 22/01 | Le stylo de l'amitié | commun | +0,5 % de pièces sur tous les blocs — les mercredis | — |
| 23/01 | Le hublot du Trieste | legendaire | +0,02 dégât par coup sur tous les blocs | Pioche économe : 2 % des coups à pleine puissance sans consommer de charge |
| 24/01 | La pépite de Marshall | legendaire | +1 % de pièces sur tous les blocs | Pioche économe : 2 % des coups à pleine puissance sans consommer de charge |
| 25/01 | Le patin de Chamonix | commun | +0,2 % de pièces sur tous les blocs | — |
| 26/01 | L'écran qui grésille | peu-commun | +0,6 % de pièces sur tous les blocs — les mardis | — |
| 27/01 | L'ampoule d'Edison | rare | +1 % de pièces sur tous les blocs — les samedis et dimanches | Pioche économe : 0,5 % des coups à pleine puissance sans consommer de charge |
| 28/01 | La tasse de thé de l'orgueil | commun | +0,3 % de pièces sur les blocs de la catégorie « Terre » | — |
| 29/01 | La manivelle de la première auto | peu-commun | +0,4 % de pièces sur les blocs de la catégorie « Pierre » | — |
| 30/01 | Le micro du toit | commun | +0,3 % de pièces sur les blocs de la catégorie « Pierre » | — |
| 31/01 | L'antenne d'Explorer 1 | commun | +0,4 % de pièces sur tous les blocs — les samedis et dimanches | — |

Collection complète (31/31) : +0,03 dégât permanent sur tous les blocs, +0,11 dégât ciblé ou calendaire (cumul brut), +3 % de pièces permanent, +7,8 % de pièces ciblé ou calendaire (cumul brut), +9,5 % de coups sans charge (pioche économe).

**Lecture**
- Rythme proche de novembre, légèrement plus généreux, parce que la répartition du ticket compte 11 communs (5 en novembre) :
  - un joueur régulier (1 h/j) a ≈ 11 objets après 1 h, 21 après 5 h et 28 après 15 h ; 50 % ont tout fin janvier (40 % en novembre) ;
  - un nouveau joueur du 15/01 finit à ≈ 28/31 ;
  - un joueur occasionnel finit à ≈ 26/31, sans complétion.
- Bonus d'une collection complète : du même ordre qu'un mois de novembre ou de décembre (barème #81 inchangé, sans plafond de cumul depuis la décision du 05/12).

## 8. Choix techniques faits seul

- **Barème** : celui de novembre (publié et validé), et non un nouveau. La répartition 11/10/5/3/2 vient du ticket.
- **01/01 = euro** au lieu de Cérès (doublon W53). Les 3 jours de W53 (Cérès, Luna 1, Tolkien) sont exclus par un test.
- **Sources** : institutions (BCE, NASA, ESA, NPS, Golden Gate District, Université de Toronto, US Office of Naval Research, Mercedes-Benz Group), brevets originaux (Google Patents) et, à défaut, Wikipédia EN/FR, toujours relue. Les pages bloquées pour les robots sont remplacées plutôt que citées sans relecture.
- **Images dans la fiche, pas publiées** : conforme à #65 ; la publication reste l'acte du propriétaire.
- **Changelog joueur : aucun**, car l'événement est un brouillon non trouvable. L'annonce viendra du panel (📰 Actualités) ou d'une entrée au moment de la publication. La correction de date de la fiche est trop mineure pour une annonce.
- **Bientôt : aucune annonce**, car la publication n'est pas encore autorisée. Annoncer un mois de janvier non validé risquerait une fausse promesse.
- **Points rouges #164** : aucun, ce n'est pas une nouvelle zone du jeu.
- **13/01 « J'accuse…! »** : fait culturel majeur, traité sobrement. L'humour porte sur la plume, jamais sur l'affaire Dreyfus.

## 9. API IA

- 34 générations d'image `gpt-image-2.5-sunburst`, **≈ 2,80 USD estimés** :
  - 31 retenues ;
  - 2 refusées par les contrôles locaux (coins non transparents), refaites une fois ;
  - 1 second essai volontaire pour le rivet du 05/01, qui ressemblait à un champignon (consigne précisée).
- 32 contrôles de sujet `gpt-6-luna` (≈ 0,003 USD).
- Une image par appel, au plus 2 essais par objet, aucun refus `insufficient_quota`.
- Journal commun (`node tools/icons/ai-usage.js`) : « 2026-12 : 291 appels (37 échecs), 14.26 USD — aucun garde-fou mensuel local (limite = crédits prépayés) ; aucun refus insufficient_quota ». Avant ce ticket : 11,46 USD.
- Textes : rédigés dans la session (abonnement Claude), aucun appel d'API texte payant.

## 10. Recette UX (U1–U14)

- Tenus :
  - fiche joueur lisible à 320/390/PC sans débordement ;
  - « Pourquoi cet objet ? » court (1 à 3 phrases), source discrète en bas ;
  - rareté seule sur les « ? » ;
  - illustrations IA propres, une par objet, style DA Dig (référence pierre), aucun emoji en rendu final une fois publié (**U13**) ;
  - aucune animation nouvelle : la fenêtre de découverte existante (#56-L) s'applique (**U14**, rien de superflu).
- Placeholders restants : aucun. Les emojis restent le repli tant que les images ne sont pas publiées.
- File graphique : rien.

## 11. Décisions demandées au propriétaire

1. **Publication de janvier (urgent, avant le 31/12 à 23:59)**. Options :
   - (a) cliquer toi-même « Vérifier / Planifier » après ta relecture ;
   - (b) écrire « GO publication janvier » dans le ticket : une session appliquera une décision écrite unique `issue165-janvier-planifie` ;
   - (c) ne pas publier.
   
   *Recommandation : (a), dès ta recette.*
2. **Barème** : garder celui de novembre (proposé) ou le rendre un peu plus rare (× 0,8), pour rester au niveau de complétion de novembre avec 11 communs. *Recommandation : tel quel.*
3. **01/01** : l'euro remplace Cérès (doublon de la collection hebdomadaire du 28/12–03/01). Si tu préfères Cérès malgré le doublon, il suffit de le dire. *Recommandation : l'euro.*
4. **Textes** : relis si besoin les traductions EN/NL/ES et le 13/01 (« J'accuse…! »). Il peut être remplacé par la première émission de radio d'opéra (13/01/1910, Caruso), si tu préfères un sujet plus léger.

## 12. Restant à réaliser

- Planification selon la décision 1 (Après lancement, mais calendaire : avant le 01/01).
- Annonce aux joueurs au moment de la publication (panel 📰 Actualités, ou entrée de changelog `feature` « Nouvel événement de janvier »).
