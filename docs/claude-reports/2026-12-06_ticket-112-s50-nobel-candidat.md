# Ticket #112 — [P0][S50] « L'Or des Premiers Nobel »

## Mise à jour du 06/12/2026, 18 h 45 — Nobel reporté, S50 « Grottes et dés » conservée

**État réel : candidat Nobel mis en attente sur décision du propriétaire, rien n'est publié, rien n'est généré.
Production inchangée (`1.0.0+a8c7206`). Aucun déploiement dans cette session.**

Le propriétaire a d'abord donné un feu vert complet (commentaire du 06/12 à 16:09), puis a changé de plan
(commentaire du 06/12 à 17:13) : garder « Grottes et dés » pour la S50 avec son calendrier, reporter les
Nobel à une saison ultérieure sans date, suspendre les générations et la publication, et vérifier que la
rotation S50 est intacte. La décision la plus récente s'applique. Cette session n'a donc rien généré ni publié.

**Vérification en lecture seule de la production (06/12, 18 h 40, Bruxelles)**
- Saison en cours : id 12 « Saison 49-2026 », `active`, fin `2026-12-06 23:59:59` UTC, soit lundi 07/12 à 00:59:59 à Bruxelles.
- Thème S50 : `season_themes` id 6, semaine `2026-W50`, début prévu `2026-12-07 00:00:00` UTC, série
  `grottes_et_des`, statut `prepared`. La rotation le passera en `active`.
- Catalogue publié v12 : la série `grottes_et_des` est présente avec ses 7 objets. Les seules mentions de
  « Nobel » viennent de l'objet `meche_nobel` (« La mèche du prix Nobel »), qui appartient à Grottes. Aucun objet
  du candidat Nobel n'est dans le catalogue publié. Il n'y aura donc jamais 14 cartes en S50.
- Le pack candidat `server/content/weekly-candidates/2026-w50-or-premiers-nobel.json` n'est lu par aucune
  publication automatique (celle-ci ne lit que `server/content/weekly-collections/`).
- Événement `candidat_s50_nobel` : `draft`, public `test`, sans testeur. Ses 8 objets sont désactivés
  (0 sur 8) et personne n'en a trouvé (0 trouvaille). Il est invisible pour les joueurs.
- Atelier d'icônes : aucun appel de génération depuis 12:07 le 06/12. **Aucune image Nobel n'a été générée,
  aucune dépense n'a été engagée.**
- Sauvegarde quotidienne `dig-backup.timer` : prochain passage lundi 07/12 à 03:30.

**Choix faits par la session** : le candidat (pack, brouillon inerte, 8 consignes d'image, fiche « Le Souvenir de
Solferino » et trophée « La Première Médaille d'Or », validés le 06/12 à 16:09) est **conservé tel quel** pour une
future saison. Il ne coûte rien, ne s'affiche nulle part, et le supprimer ferait perdre le travail validé. Aucun code
n'a été modifié et aucune entrée de changelog joueur n'est ajoutée, car rien n'a changé pour les joueurs
(`Changelog-joueur: aucun (rapport seul)`).

**Test à faire par le propriétaire** : lundi 07/12 après 01:00, ouvrir le jeu, puis l'onglet Saison/Collection.
Résultat attendu : la saison S50 s'appelle « Grottes et dés » et propose 7 cartes « ? » (pas 14), sans aucune
carte Nobel en dehors de « La mèche du prix Nobel ».

**Décisions demandées** : aucune pour la S50. Quand tu voudras programmer les Nobel, indique la semaine visée.
La suite se fera alors en trois étapes : générer les 8 images (≈ 0,66 USD, autorisation du 06/12 à reconfirmer à
ce moment-là), copier le pack dans `weekly-collections/` pour la semaine choisie, puis publier.

**Classement** : après lancement (contenu, ne bloque pas le MVP).

---

# Ticket #112 — [P0][S50] « L'Or des Premiers Nobel » : 7 objets + 8 images IA, trophée secret, validation AVANT publication

Ticket : https://github.com/ReC82/Dig/issues/112 — rapport du 06/12/2026 (session DIGORCH autonome).

## 1. État réel

**Candidat préparé et déployé en brouillon (SHA 4769c5f) — AUCUNE publication.** La S50 publiée reste
« Grottes et dés » : rotation inchangée lundi 07/12 à 01:00 (Bruxelles). Les textes et les sources des 8 fiches
sont prêts. Les **8 images ne sont pas générées** : une génération payante dans l'atelier de production demande
une connexion admin et une dépense que cette session autonome n'a pas le droit de faire. Le ticket prévoit ce cas :
les 8 consignes sont prêtes, et le propriétaire génère chaque image en **un clic** dans l'atelier (voir §6).
**Statut : bloqué — validation du propriétaire nécessaire (images + textes).**

## 2. Audit S50 en production (lecture seule, 06/12 ~16:30)

- Catalogue publié : la série `grottes_et_des` (« Le Butin des Grottes et des Dés », 🎲) est rattachée à la
  semaine `2026-W50` (`seasonId` nul tant que la saison n'existe pas). Elle a été publiée par la décision
  `issue39-s50-grottes-des-publish-2026-12-04` (catalogue v7 → v8). Le catalogue en vigueur est en v12.
- Les 7 objets n'ont **pas d'image** (emoji seul). Ils sont tous `active`, avec le barème « chance croissante » :
  - légendaire : gemme, ≥ 100 m, 3 % + 0,3 pt ;
  - rare : minerai, ≥ 40 m, 2 % + 0,1 pt ;
  - peu communs : pierre/minerai, ≥ 20 m, 2 % ;
  - communs : terre/pierre, ≥ 5 m, 4 %.
- Comme la saison 13 n'est pas encore créée, **personne ne peut encore détenir ces objets**.
- Thème #48 : la ligne `season_themes` n°6 (`2026-W50`, « Grottes et dés », source `fallback`, statut `prepared`)
  est liée à `grottes_et_des`. Saison active : n°12 « Saison 49-2026 », jusqu'au 06/12 23:59:59 UTC. La saison 13
  sera créée le 07/12 à 00:00 UTC, soit 01:00 à Bruxelles.
- Trophée #100 : il est déjà actif. Son nom est généré à partir de la série (« Trophée « <nom de la série> » »),
  avec l'icône 🏆 et sans image. La récompense v1 est +1 % de pièces permanent (`coins_pct`) et 1 fragment, une seule fois.
- Coût réel des dernières images de l'atelier (même modèle, 06/12) : **0,0822 USD par image** et 0,0005 à 0,0008 USD
  par contrôle du sujet, soit **≈ 0,083 USD par objet et ≈ 0,66 USD pour les 8**.

## 3. Ce qui a été livré

| Fichier | Rôle |
|---|---|
| `server/content/weekly-candidates/2026-w50-or-premiers-nobel.json` | Pack candidat **conforme au gabarit #48** : 7 objets lun → dim, FR/EN/NL/ES, sources NobelPrize.org, raretés identiques à la S50 publiée, plus la fiche du trophée. Ce dossier **n'est jamais lu** par la publication automatique. |
| `server/content/events/candidat-s50-nobel-2026.json` | Événement **brouillon TEST sans testeur**, objets désactivés. Son seul rôle : faire apparaître les **8 cibles** `event:candidat_s50_nobel/<id>` dans l'Atelier d'icônes, chacune avec sa consigne d'image. Il est importé une seule fois au démarrage, en ajout seul. |
| `server/content/event-lore/candidat_s50_nobel.json` | Explications et sources, consultables dans la fiche admin de l'événement. |
| `test/s50-nobel-candidate-112.test.js` | 4 tests (voir §5). |

Pourquoi passer par un événement brouillon : les cibles `item:` de l'atelier viennent du **brouillon du catalogue
des collections**. Y ajouter 7 objets aurait mis en danger la S50 publiée, car une « Publication » du brouillon
aurait tout emporté. Les cibles `event:` utilisent **le même gabarit d'image** (`PROMPT_OBJECT` + référence pierre,
`server/iconStudio.js` `buildPrompt`), la même chaîne une image par clic (#40/#65/#110), le même contrôle du sujet,
le même stockage en ajout seul et le même journal des coûts. Cet événement ne peut **pas** être planifié : un
événement TEST sans testeur est refusé. Il est invisible des joueurs et ne déclenche aucun drop (vérifié par les tests).

## 4. Les 8 fiches (galerie de recette)

| # | Jour | Objet | Rareté | ID candidat | Remplacerait (même place, même barème) | Source vérifiée le 06/12 |
|---|---|---|---|---|---|---|
| 1 | lun. 07/12 | 📜 **Le Testament d'Alfred** | Légendaire | `nobel_testament_alfred` | `caillou_lunaire_egare` (Le caillou lunaire égaré) | [NobelPrize.org — The will (Alfred Nobel)](https://www.nobelprize.org/alfred-nobel/alfred-nobels-will/) |
| 2 | mar. 08/12 | 🩻 **La Plaque aux Rayons X** | Commun | `nobel_plaque_rayons_x` | `lumignon_tombe` (Le lumignon tombé de la fenêtre) | [NobelPrize.org — Wilhelm Conrad Röntgen, Facts](https://www.nobelprize.org/prizes/physics/1901/rontgen/facts/) |
| 3 | mer. 09/12 | 🧪 **La Fiole d'Osmose** | Peu commun | `nobel_fiole_osmose` | `de_bugge` (Le dé buggé) | [NobelPrize.org — Jacobus H. van 't Hoff, Facts](https://www.nobelprize.org/prizes/chemistry/1901/hoff/facts/) |
| 4 | jeu. 10/12 | 💉 **L'Ampoule du Sérum** | Rare | `nobel_ampoule_serum` | `meche_nobel` (La mèche du prix Nobel) | [NobelPrize.org — Emil von Behring, Facts](https://www.nobelprize.org/prizes/medicine/1901/behring/facts/) |
| 5 | ven. 11/12 | 🪶 **Le Manuscrit du Poète** | Commun | `nobel_manuscrit_poete` | `chauve_souris_alpiniste` (La chauve-souris alpiniste) | [NobelPrize.org — Sully Prudhomme, Facts](https://www.nobelprize.org/prizes/literature/1901/prudhomme/facts/) |
| 6 | sam. 12/12 | ⛑️ **L'Insigne de la Croix-Rouge** | Peu commun | `nobel_insigne_croix_rouge` | `de_morse` (Le dé en morse) | [NobelPrize.org — Henry Dunant, Facts](https://www.nobelprize.org/prizes/peace/1901/dunant/facts/) |
| 7 | dim. 13/12 | 🫒 **Le Rameau de la Paix** | Peu commun | `nobel_rameau_paix` | `couronne_lucia` (La couronne de bougies de Lucie) | [NobelPrize.org — Frédéric Passy, Facts](https://www.nobelprize.org/prizes/peace/1901/passy/facts/) |
| 8 | 7/7 | 🏅 **La Première Médaille d'Or** | Trophée (non minable) | `nobel_premiere_medaille` | — (moteur #100) | [NobelPrize.org — Nobel Prize facts](https://www.nobelprize.org/prizes/facts/nobel-prize-facts/) |

Règles éditoriales respectées :
- Le **seul fait daté de la semaine est le 10 décembre 1901**. Pour les objets 2 à 8, le contexte commence par
  « 10 décembre 1901 : … ». L'objet 1 part du testament de 1895 et mène explicitement aux prix de 1901.
- Le jour de référence (lun → dim) n'est que la place de l'objet dans la semaine, aucun autre événement n'est inventé.
- Aucun prix d'économie (il n'existe que depuis 1969).
- La paix est présentée comme **partagée** : « une moitié » pour Dunant, « l'autre moitié » pour Passy.
- Le rameau d'olivier est présenté comme un symbole. La médaille est déclarée imaginaire, « pas une vraie médaille
  Nobel », sans reproduction de la médaille officielle.

Les faits ont été relus sur les pages NobelPrize.org elles-mêmes (toutes chargées le 06/12 avec un code 200) :
- motivations des prix ;
- testament signé le 27/11/1895 au Club suédo-norvégien de Paris ;
- mort de Nobel le 10/12/1896 à Sanremo (https://www.nobelprize.org/alfred-nobel/biographical-information/) ;
- premières remises le 10/12/1901 à Stockholm et à Christiania.

Attention : l'URL de Sully Prudhomme est `…/literature/1901/prudhomme/facts/`. La variante `sully-prudhomme` renvoie 404.

### Fiches complètes (FR, noms EN/NL/ES, consigne d'image)

Les textes complets en 4 langues sont dans le pack candidat (`stories` et `context`).

#### 📜 Le Testament d'Alfred — `nobel_testament_alfred`

- **EN** Alfred's Will · **NL** Het testament van Alfred · **ES** El testamento de Alfred
- **Histoire (FR)** : Plié avec soin et scellé de cire rouge, ce testament a changé l'histoire des sciences. Celui-ci n'est qu'une copie tombée dans ta mine : l'original est bien à l'abri. Et non, il ne lègue rien aux mineurs. On a relu deux fois.
- **Contexte (FR)** : 27 novembre 1895 : Alfred Nobel signe à Paris son dernier testament et lègue l'essentiel de sa fortune à cinq prix (physique, chimie, physiologie ou médecine, littérature, paix). Il meurt le 10 décembre 1896 ; les premiers prix sont remis le 10 décembre 1901.
- **Source** : https://www.nobelprize.org/alfred-nobel/alfred-nobels-will/
- **Consigne d'image (atelier)** : A folded antique handwritten paper document, slightly yellowed, tied with a thin dark-red ribbon and closed by a round red wax seal; the handwriting is only suggested by fine illegible wavy ink lines (no readable text, no letters, no signature); a stylised facsimile, not a real document.

#### 🩻 La Plaque aux Rayons X — `nobel_plaque_rayons_x`

- **EN** The X-Ray Plate · **NL** De röntgenplaat · **ES** La placa de rayos X
- **Histoire (FR)** : Une vieille plaque qui montre l'intérieur de tout ce qu'on pose dessus. Les mineurs s'en servent pour voir à travers les rochers. Résultat le plus fréquent : encore du rocher. Mais du rocher vu de l'intérieur, c'est quand même la classe.
- **Contexte (FR)** : 10 décembre 1901 : premier prix Nobel de physique pour l'Allemand Wilhelm Conrad Röntgen, récompensé pour la découverte des rayons qui portent son nom. Les rayons X deviennent vite un outil pour examiner l'intérieur du corps.
- **Source** : https://www.nobelprize.org/prizes/physics/1901/rontgen/facts/
- **Consigne d'image (atelier)** : An old rectangular glass photographic plate in a thin dark wooden frame, showing a pale glowing bluish-white silhouette of the bones of a human hand on a dark background; one slightly chipped corner; no text.

#### 🧪 La Fiole d'Osmose — `nobel_fiole_osmose`

- **EN** The Osmosis Vial · **NL** Het osmoseflesje · **ES** El frasco de ósmosis
- **Histoire (FR)** : Dans cette fiole, l'eau traverse toute seule une fine membrane. Personne ne la pousse : elle file simplement là où c'est plus salé. Un peu comme toi devant un paquet de chips.
- **Contexte (FR)** : 10 décembre 1901 : premier prix Nobel de chimie pour le Néerlandais Jacobus H. van 't Hoff, récompensé pour la découverte des lois de la dynamique chimique et de la pression osmotique dans les solutions.
- **Source** : https://www.nobelprize.org/prizes/chemistry/1901/hoff/facts/
- **Consigne d'image (atelier)** : A small round-bottomed laboratory glass vial with a cork stopper, filled with clear pale-blue liquid at two different levels separated by a thin vertical membrane, a few tiny bubbles; early 1900s laboratory glassware; no label, no text.

#### 💉 L'Ampoule du Sérum — `nobel_ampoule_serum`

- **EN** The Serum Ampoule · **NL** De serumampul · **ES** La ampolla de suero
- **Histoire (FR)** : Une petite ampoule de verre, étiquetée à la main. Elle a l'air fragile, mais elle a sauvé plus de monde qu'une armée de pioches. Ne la secoue pas : elle déteste les mineurs pressés.
- **Contexte (FR)** : 10 décembre 1901 : premier prix Nobel de physiologie ou médecine pour l'Allemand Emil von Behring, pour ses travaux sur la sérothérapie, en particulier contre la diphtérie : « une arme victorieuse contre la maladie et la mort ».
- **Source** : https://www.nobelprize.org/prizes/medicine/1901/behring/facts/
- **Consigne d'image (atelier)** : A small sealed old glass ampoule with a pointed glass tip, containing amber-golden serum, with a blank yellowed paper tag tied around its neck by a thin string; early 1900s pharmacy look; no readable text.

#### 🪶 Le Manuscrit du Poète — `nobel_manuscrit_poete`

- **EN** The Poet's Manuscript · **NL** Het manuscript van de dichter · **ES** El manuscrito del poeta
- **Histoire (FR)** : Un feuillet couvert de vers, de ratures et d'une tache d'encre en forme de cœur. Le poète a cherché la rime parfaite pendant des heures. Il l'a trouvée au fond d'une mine : elle rimait avec « pioche ». Et avec « brioche », pour le goûter.
- **Contexte (FR)** : 10 décembre 1901 : premier prix Nobel de littérature pour le poète français Sully Prudhomme, salué pour une poésie « d'un idéalisme élevé » et d'une « perfection artistique », alliant le cœur et l'intelligence.
- **Source** : https://www.nobelprize.org/prizes/literature/1901/prudhomme/facts/
- **Consigne d'image (atelier)** : A single sheet of old cream paper, slightly curled at the corners, covered with neat lines of verse suggested only by fine illegible ink strokes, a few crossed-out words and a small heart-shaped ink blot; no readable text.

#### ⛑️ L'Insigne de la Croix-Rouge — `nobel_insigne_croix_rouge`

- **EN** The Red Cross Badge · **NL** Het Rode Kruis-insigne · **ES** La insignia de la Cruz Roja
- **Histoire (FR)** : Un vieil insigne rouge et blanc, un peu cabossé, qui a dû voir passer beaucoup de monde. Dans la mine, il a gardé ses bonnes habitudes : il aide tout le monde, sans demander de quel côté du filon on creuse.
- **Contexte (FR)** : 10 décembre 1901 : le premier prix Nobel de la paix est partagé. Une moitié revient au Suisse Henry Dunant, fondateur du Comité international de la Croix-Rouge, après avoir vu les blessés de la bataille de Solferino en 1859.
- **Source** : https://www.nobelprize.org/prizes/peace/1901/dunant/facts/
- **Consigne d'image (atelier)** : A round vintage enamel lapel pin, white enamel field with a bold red cross shape, thin polished brass rim, slightly worn and dented; stylised, no text.

#### 🫒 Le Rameau de la Paix — `nobel_rameau_paix`

- **EN** The Olive Branch of Peace · **NL** De olijftak van de vrede · **ES** La rama de olivo de la paz
- **Histoire (FR)** : Un rameau d'olivier, symbole de paix depuis l'Antiquité. Il apparaît chaque fois que deux mineurs se disputent le même filon. On le pose entre eux, et tout le monde partage. Enfin, presque.
- **Contexte (FR)** : 10 décembre 1901 : l'autre moitié du premier prix Nobel de la paix va au Français Frédéric Passy, pour une vie consacrée aux conférences de paix, à la diplomatie et à l'arbitrage. Le rameau n'est ici qu'un symbole de son combat.
- **Source** : https://www.nobelprize.org/prizes/peace/1901/passy/facts/
- **Consigne d'image (atelier)** : A single small olive branch with slender silver-green leaves and three small green olives, its stem tied with a thin white ribbon bow; symbolic and elegant; no text.

#### 🏅 La Première Médaille d'Or — `nobel_premiere_medaille`

- **EN** The First Gold Medal · **NL** De eerste gouden medaille · **ES** La primera medalla de oro
- **Histoire (FR)** : Une grande médaille dorée imaginée par les mineurs en hommage aux tout premiers lauréats. Ce n'est pas une vraie médaille Nobel : celles-là ne se trouvent pas au fond d'une mine. Mais celle-ci, tu l'as gagnée en réunissant les sept objets.
- **Contexte (FR)** : Le 10 décembre 1901, les premiers prix Nobel sont remis à Stockholm et à Christiania (aujourd'hui Oslo), cinq ans jour pour jour après la mort d'Alfred Nobel.
- **Source** : https://www.nobelprize.org/prizes/facts/nobel-prize-facts/
- **Consigne d'image (atelier)** : A large round shiny gold medal with a raised laurel-wreath border and an abstract stylised human profile in the centre (imaginary design, not a copy of any real official medal), hanging from a short blue-and-gold ribbon; no text, no letters, no numbers.

## 5. Consignes d'image exactes (chaîne réelle de l'atelier)

Les prompts ci-dessous sont produits par `iconStudio.getTarget()` sur une base de test. Ce sont **exactement**
ceux qui partiront au clic « Générer », la référence pierre étant jointe automatiquement. Il y a une consigne
distincte et une silhouette différente par objet. Aucun texte lisible n'est demandé.

- `event:candidat_s50_nobel/nobel_testament_alfred` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "Alfred's Will" (French name: "Le Testament d'Alfred"); the icon shows this exact object and nothing else. Visual description: A single alfred's will, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A folded antique handwritten paper document, slightly yellowed, tied with a thin dark-red ribbon and closed by a round red wax seal; the handwriting is only suggested by fine illegible wavy ink lines (no readable text, no letters, no signature); a stylised facsimile, not a real document.
- `event:candidat_s50_nobel/nobel_plaque_rayons_x` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The X-Ray Plate" (French name: "La Plaque aux Rayons X"); the icon shows this exact object and nothing else. Visual description: A single the x-ray plate, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. An old rectangular glass photographic plate in a thin dark wooden frame, showing a pale glowing bluish-white silhouette of the bones of a human hand on a dark background; one slightly chipped corner; no text.
- `event:candidat_s50_nobel/nobel_fiole_osmose` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The Osmosis Vial" (French name: "La Fiole d'Osmose"); the icon shows this exact object and nothing else. Visual description: A single the osmosis vial, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A small round-bottomed laboratory glass vial with a cork stopper, filled with clear pale-blue liquid at two different levels separated by a thin vertical membrane, a few tiny bubbles; early 1900s laboratory glassware; no label, no text.
- `event:candidat_s50_nobel/nobel_ampoule_serum` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The Serum Ampoule" (French name: "L'Ampoule du Sérum"); the icon shows this exact object and nothing else. Visual description: A single the serum ampoule, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A small sealed old glass ampoule with a pointed glass tip, containing amber-golden serum, with a blank yellowed paper tag tied around its neck by a thin string; early 1900s pharmacy look; no readable text.
- `event:candidat_s50_nobel/nobel_manuscrit_poete` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The Poet's Manuscript" (French name: "Le Manuscrit du Poète"); the icon shows this exact object and nothing else. Visual description: A single the poet's manuscript, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A single sheet of old cream paper, slightly curled at the corners, covered with neat lines of verse suggested only by fine illegible ink strokes, a few crossed-out words and a small heart-shaped ink blot; no readable text.
- `event:candidat_s50_nobel/nobel_insigne_croix_rouge` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The Red Cross Badge" (French name: "L'Insigne de la Croix-Rouge"); the icon shows this exact object and nothing else. Visual description: A single the red cross badge, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A round vintage enamel lapel pin, white enamel field with a bold red cross shape, thin polished brass rim, slightly worn and dented; stylised, no text.
- `event:candidat_s50_nobel/nobel_rameau_paix` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The Olive Branch of Peace" (French name: "Le Rameau de la Paix"); the icon shows this exact object and nothing else. Visual description: A single the olive branch of peace, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A single small olive branch with slender silver-green leaves and three small green olives, its stem tied with a thin white ribbon bow; symbolic and elegant; no text.
- `event:candidat_s50_nobel/nobel_premiere_medaille` — début exact du prompt (le reste = gabarit commun PROMPT_OBJECT identique pour les 8) :
  > Object to depict: "The First Gold Medal" (French name: "La Première Médaille d'Or"); the icon shows this exact object and nothing else. Visual description: A single the first gold medal, a collectible souvenir of the "The Gold of the First Nobels" event, premium stylized 3D low-poly game collectible item icon. A large round shiny gold medal with a raised laurel-wreath border and an abstract stylised human profile in the centre (imaginary design, not a copy of any real official medal), hanging from a short blue-and-gold ribbon; no text, no letters, no numbers.

Gabarit commun (identique aux 8, `tools/icons/prompt-master.md` PROMPT_OBJECT + référence pierre) :

> Keep the real-world silhouette, shape and proportions of this object so it is recognised at first glance; the low-poly facets only describe its surface finish and must never turn it into a rock, crystal or nugget unless it is one. Softly illuminated by a warm golden-white key light from the upper left, delicate highlights along a few facet edges, darker lower faces, soft ambient occlusion between facets. Slight three-quarter view, centered, visually substantial and readable at small sizes on a dark interface. Modern polished fantasy mining game aesthetic, sophisticated but not photorealistic, neither cartoon emoji nor flat vector art. One isolated object only. No text, no letters, no border, no UI card, no pedestal, no scenery, no floor, no cast shadow outside the object. True transparent alpha background. Square 1024x1024 canvas, object occupying approximately 75 percent of canvas, consistent margins. Match exactly the rendering style, lighting direction, facet density, camera angle, margins and material finish of the provided reference icon; the subject is a different object, so keep only its visual style, never its shape.


## 6. SHA, branche, tests, déploiement

- Branche : `feature/112-s50-nobel-candidat` (commit `0fde59a`). SHA sur `develop` : **`4769c5f`**.
- Tests locaux :
  - `npm test` dans le worktree du ticket : **1323/1323**. Le même résultat est obtenu sans fichier de clé IA (`HOME=$(mktemp -d) npm test`).
  - `npm test` dans la release `4769c5f` : **1323/1323**.
  - `node scripts/check-player-changelog.js` : OK.
- Le nouveau test `test/s50-nobel-candidate-112.test.js` vérifie quatre points :
  1. Le pack est conforme à `checkPack` #48, avec les raretés de la S50 publiée, des sources NobelPrize.org et le 10/12/1901 comme seul fait daté.
  2. La publication automatique ne voit **que** `2026-w50-grottes-des.json`.
  3. L'événement est un brouillon TEST sans testeur, avec les objets désactivés. L'import est unique, la planification est refusée, et ni `activeFor` ni `publicView` ne le montrent.
  4. Les 8 cibles sont bien dans l'atelier avec le gabarit commun. Avec le transport factice, 8 clics produisent exactement 8 images, aucune consigne n'est refusée pour conflit, et rien n'est généré sans clic.
- GitHub Actions : run `develop` 4769c5f **success** (https://github.com/ReC82/Dig/actions/runs/47668507298) ; run `main` 4769c5f **success** (https://github.com/ReC82/Dig/actions/runs/47669707146). Version réellement servie : `/api/version` = `1.0.0+4769c5f` sur dig.lodygames.com et dig.lodylands.com (lien avec #111 : ici, la preuve verte est distante, pas seulement locale).
- Déploiement : **déployé en production `4769c5f`** le 06/12/2026 à 16:53 (Bruxelles), depuis `20de8eb`. Sauvegarde vérifiée : `~/backups/dig/dig-20261206-165351-pre-deploy-4769c5f.sqlite`. Démarrage préalable sur une copie de la base de production : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant et après ; catalogue toujours en v12 ; thème S50 inchangé. Après le déploiement : HTTP 200 sur les deux domaines, `quick_check` ok, empreintes identiques à la sauvegarde, journal sans erreur (« événement préparé « candidat_s50_nobel » ajouté en brouillon », « 8 explications »). Retour arrière : `git reset --keep 20de8eb` + redémarrage. L'événement brouillon resterait alors en base, sans effet.
- Impact sur les données des joueurs : **aucun**. L'import ajoute seulement 1 événement brouillon, ses 8 objets et
  8 explications (tables `monthly_events*`). Aucune modification du catalogue des collections, des saisons, des
  thèmes, des comptes, des inventaires ni des classements.
- Rotation de cette nuit : **inchangée**. La S50 démarre avec « Grottes et dés » le 07/12 à 01:00 (Bruxelles).

## 7. Test à faire par le propriétaire (recette créative, 5 minutes, ≈ 0,66 USD)

1. Panel admin → **Atelier d'icônes** → filtre par événement → **🏅 L'Or des Premiers Nobel**. On voit 8 cibles
   « Objet d'événement », marquées « (TEST, brouillon) ».
2. Pour chaque cible, **dans l'ordre 1 → 8**, ouvre la fiche et relis la consigne (sujet + détails). Clique ensuite
   **une fois** sur « Générer » et attends l'image (≈ 1 min). Coût affiché : ≈ 0,083 USD, dont 0,082 pour l'image
   et ≈ 0,001 pour le contrôle du sujet. Ne clique pas sur « Générer les N images manquantes » : le lot reste
   refusé sans plafond, et c'est voulu.
3. **N'applique rien** et ne planifie pas l'événement. Tu peux marquer une image « validée » si elle te plaît.
4. Si une image ne convient pas, réponds sur le ticket par exemple « régénère #3 : fiole plus grande ». Cela ne
   relance que la cible n°3. L'ancienne image est conservée (atelier en ajout seul).
5. Relis les textes FR et le tableau du §4, puis réponds aux questions du §9.

Résultat attendu : 8 images distinctes, dans le style low-poly du jeu (même lumière et même cadrage que les objets
de Noël), sans texte lisible, et le coût de chacune visible dans le journal de l'atelier.

Classement : **Après lancement** (contenu saisonnier ; la S50 a déjà une collection valide, « Grottes et dés »).

## 8. Stratégie de remplacement de la S50 (proposée, NON exécutée)

Elle sera livrée dans une session suivante, **uniquement après ta validation écrite** des images et des textes :

1. **Décision écrite idempotente** `issue112-s50-nobel-replace-<date>` (même mécanisme que
   `collectionDecisions.OWNER_DECISIONS`, appliquée une seule fois et jamais rejouée). En **une seule transaction**,
   elle publie une nouvelle version du catalogue (ajout seul) :
   - série `or_premiers_nobel` rattachée à la saison S50, avec les 7 nouveaux identifiants du §4 ;
   - **même barème** que l'objet de « Grottes et dés » à la même place (aucune chance inventée) ;
   - images = les URL immuables `/media/icons/<sha>.webp` que tu auras validées dans l'atelier ;
   - `grottes_et_des` passe à `active: false`. Rien n'est supprimé.
2. **Objets déjà trouvés** (si le remplacement a lieu après lundi) : ils restent dans les inventaires en archives
   (règle #39). Aucun objet Grottes n'est converti en objet Nobel, et aucun 7/7 n'est attribué artificiellement. Les
   deux thèmes ne sont jamais tirables en même temps : la série désactivée ne tombe plus.
3. **Trophée** : même moteur #100, même récompense (+1 % de pièces permanent + 1 fragment, une fois par compte,
   secret avant 7/7). Seul ajout prévu : un **nom et une image facultatifs par série** (« La Première Médaille d'Or »
   + image validée). Sans eux, le moteur garde aujourd'hui « Trophée « <série> » » et 🏆. Ce n'est qu'un changement
   d'affichage : aucune règle de récompense ne change.
4. **Thème de saison** : nom affiché « L'Or des Premiers Nobel ». La ligne `season_themes` de la S50 est mise à jour
   en ajout ou modification de texte seulement, et la décision #48 reste cohérente : la S50 a une série publiée, elle n'est jamais doublée.
5. **Retour arrière** : « Revenir à vN » dans le catalogue (versions en ajout seul) réactive « Grottes et dés ». Les
   objets Nobel trouvés restent acquis.
6. **Changelog #102** : une entrée `feature` n'est ajoutée **qu'au moment** de l'activation vérifiée, jamais avant.

## 9. Choix techniques faits seul

- **Aucune image générée par la session.** Les règles DIGORCH interdisent les images payantes hors du cadre #22
  (matériaux de blocs). L'atelier de production exige en plus une connexion admin. Le ticket prévoit ce cas :
  « préparer les 8 prompts et signaler le blocage, pas de bricolage ».
- **Événement brouillon TEST plutôt que le brouillon du catalogue des collections.** Ce choix protège la S50 publiée
  d'une publication accidentelle (voir §3).
- **Pack candidat hors du dossier de publication automatique**, mais conforme au gabarit #48, pour que le remplacement
  ne soit qu'une décision écrite.
- **Raretés** : chaque place garde la rareté de la S50 publiée, comme le demande la commande (« barème S50 publié »).
- **Consigne de la Croix-Rouge** : la version demandée est conservée (insigne rouge sur blanc), mais avec la
  réserve de la question 2.

## 10. Décisions demandées au propriétaire

1. **Images** : génère les 8 images toi-même dans l'atelier (§7, ≈ 0,66 USD), puis réponds « images OK » ou
   « régénère #n : … ». Recommandation : générer dans l'ordre 1 → 8 et valider sur place.
2. **Emblème de la Croix-Rouge** : la croix rouge sur fond blanc est un **emblème protégé** par les Conventions de
   Genève (la page NobelPrize.org rappelle qu'il protège le personnel médical). Son usage décoratif dans un jeu est
   juridiquement risqué. Options :
   - (a) garder l'insigne (consigne actuelle) ;
   - (b) **recommandé** : le remplacer par « Le Souvenir de Solferino », le livre de Dunant cité par NobelPrize.org. Consigne prête à coller dans l'atelier : *« A small old hardcover book with a plain dark-green cloth cover, slightly worn corners and a faded red ribbon bookmark; no title, no text, no symbol. »* Noms : « Le Souvenir de Solferino » / « A Memory of Solferino » / « Een herinnering aan Solferino » / « Un recuerdo de Solferino ».
3. **Calendrier** : la S50 démarre cette nuit avec « Grottes et dés ». Options :
   - (a) **recommandé si tu valides au plus tard mardi 08/12** : remplacement en cours de semaine, avant le 10/12, selon le §8 ;
   - (b) garder « Grottes et dés » pour toute la S50 et reporter « L'Or des Premiers Nobel » à une semaine ultérieure, sans annonce avant activation.
4. **Trophée nommé et illustré** : d'accord pour ajouter un nom et une image facultatifs par série au moteur #100
   (affichage seulement, récompense inchangée) ? Recommandation : oui.

## 11. Reste à faire

- Après tes réponses : décision de remplacement (§8), affichage du trophée nommé, changelog au moment de
  l'activation, puis déploiement et vérification en jeu.
- L'événement candidat reste en brouillon pour toujours. Il ne sera ni supprimé ni planifié.
