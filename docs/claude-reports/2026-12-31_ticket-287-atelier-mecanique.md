# #287 — Atelier de mécanique et Fonderie multi-métaux

Ticket : [#287 — [P2][Village/Artisanat] Atelier de mécanique — engrenages, ressorts et fonte multi-métaux](https://github.com/ReC82/Dig/issues/287)

**EN LIGNE — BÊTA RÉELLE (tous)**. Version servie : `1.0.0+545bd41`, 20:16 le 31/12/2026. En attente de ta recette.

Déjà livré : Fonderie au fer seul (#181, #203) → Cette session : or, argent et platine dans la Fonderie, et un Atelier de mécanique qui fabrique engrenages, ressorts et axes.

![Atelier, platine verrouillé, stock mélangé, fabrication](ticket-287/atelier.jpg)

## 1. À essayer dans le vrai jeu

1. **Village → Fonderie** : quatre lingots s'affichent. Choisis l'**or**, puis **Fondre** : 4 minerais d'or + 1 charbon, 15 min. Le **platine** montre sa recette et demande la Fonderie niveau 2.
2. **Village → Construire → Artisanat → Atelier de mécanique** : 3 000 pièces, 15 grès, 4 bois, 3 minerais d'or. Construction immédiate, sur 2×1 cases.
3. Après 15 min : **Fonderie → Récupérer**.
4. **Atelier de mécanique → Engrenage → Fabriquer** : 500 pièces, 1 lingot de fer, 1 lingot d'or, 10 min. Récupère-le, puis regarde **Collection → Inventaire** : il est marqué « Fabrication ».

Si un lingot manque, l'atelier propose un bouton qui ouvre la Fonderie sur le bon métal.

## 2. À quoi servent ces pièces

- **Aujourd'hui : à rien.** L'écran le dit : « Pour de futurs mécanismes : aucun usage pour l'instant ». Aucune recette existante ne les demande et elles ne se vendent pas.
- **Exemple pour plus tard, non décidé** : engrenage + ressort + axe → un mécanisme de puisage.
- Rien n'a été fait pour #237 (suspendu) : ni automatisation, ni changement du puits, de la citerne ou de la météo.

## 3. Métaux retenus

| Métal | Minerai trouvé dès | Recette d'un lingot | Durée | Fonderie |
|---|---|---|---|---|
| Fer (inchangé) | 20 m | 3 minerais + 1 charbon | 15 min | niveau 1 |
| Or | 40 m | 4 minerais + 1 charbon | 15 min | niveau 1 |
| Argent | 260 m | 4 minerais + 1 charbon | 15 min | niveau 1 |
| Platine | 420 m | 4 minerais + 1 charbon | 20 min | niveau 2 |

Durées au niveau 1, sauf le platine : une Fonderie améliorée les raccourcit selon son barème actuel.

- **Cuivre : non ouvert**, la mine n'en contient pas. **Fer météorique : reporté**, trop rare et sans usage. Aucune gemme ni pierre ne devient un métal.
- Le passage de la Fonderie au niveau 2 coûte 20 000 pièces, 10 granites et 15 charbons, 30 min de travaux (prix déjà en place).

| Pièce fabriquée | Lingots | Monnaie | Durée |
|---|---|---|---|
| Engrenage | 1 fer + 1 or | 500 | 10 min |
| Ressort | 1 fer + 1 argent | 500 | 8 min |
| Axe mécanique | 1 fer + 1 platine | 1 000 | 12 min |

**Pourquoi ces valeurs** : l'or, l'argent et le platine s'accumulent sans servir, alors que le fer et le charbon manquent (#288). Chaque pièce ne prend donc qu'un lingot de fer. Lingots et pièces ne se vendent pas : aucun gain de monnaie possible.

## 4. Règles

- **Fonderie** : un lot à la fois, un lingot déposé à chaque intervalle, stock prêt limité à 5 au niveau 1. Si plusieurs métaux sont prêts, « Récupérer » les range ensemble.
- **Atelier** : une fabrication à la fois, 5 pièces au plus par lot. Tout est payé au lancement. Le résultat attend que tu viennes le prendre.
- Les lots de fer déjà lancés gardent leur coût et leur durée.
- Deux appareils ou un double appui : un seul débit, une seule récupération.
- Aucune recette n'a quitté la Forge, la Scierie, l'Artisanat ou la Maroquinerie.

## 5. Régler ou arrêter

- Panel → **Mon village** → **Fonte** : ingrédients, durée, niveau et ouverture de chaque métal. **Atelier de mécanique** : prix, durée et ouverture de chaque pièce.
- **Arrêter l'atelier** : drapeau `mechanics` sur OFF. Bâtiments, lots et pièces restent conservés.
- **Retour au code précédent** (`fee25ce`) : ferme d'abord les trois nouveaux métaux et l'atelier, puis attends que leurs lots soient récupérés. Détails dans `docs/OPERATIONS.md`.

## 6. Contrôles

- **Tests locaux** : profil CRITIQUE, 402 fichiers sur 402, 3231/3231 verts en 22 min 43 s (arbre `c3f3cac96d6e`) ; preuve réutilisée pour `develop` et la mise en ligne. 9 tests nouveaux : fonte de chaque métal, récupération unitaire et mélangée, double envoi, lots en cours, réglages, arrêt.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/53022987123), [`develop`](https://github.com/ReC82/Dig/actions/runs/53022993728) et [`main`](https://github.com/ReC82/Dig/actions/runs/53023799532).
- **Navigateur réel** : 82 contrôles sur 82 (320, 390, 1280 px, panel compris), avec des lots avancés dans la base d'essai pour ne pas attendre. Le premier passage avait 9 échecs et le deuxième 11 : textes coupés, corrigés ; vérifications trop hâtives du script, corrigées aussi.
- **Tests existants modifiés** : quatre tests de #181 comparaient la liste exacte des matériaux de la Fonderie et utilisaient `lingot_or` comme exemple de recette inconnue. Adaptés, sans retirer de contrôle.
- **Version servie** : `1.0.0+545bd41` sur les deux adresses. Page chargée à 390 et 1280 px sans erreur, sans connexion à un compte.
- **Données** : comptes, parties, classements, stocks, bâtiments, Diglings et lots de fonte identiques avant et après, aussi sur une copie de la base (deux démarrages). Sauvegarde vérifiée : `dig-20261231-201627-pre-deploy-545bd41.sqlite`.

## 7. Recette UX

- Captures relues à 320, 390 et 1280 px, en français, espagnol, anglais et néerlandais. Bouton principal visible sans défiler, aucun défilement horizontal, cibles d'au moins 44 px.
- Corrigé pendant la session : titre « Atelier de mécanique » coupé, noms de matériaux coupés à 320 px dans l'amélioration de la Fonderie, recette du platine cachée tant qu'il est verrouillé.
- U13 (illustrations) et U14 (retour visuel) tenus : le bâtiment, trois pièces et trois lingots illustrés, animation à la récupération. Aucun placeholder pour ces objets.
- Pas essayé sur un vrai téléphone.

## 8. API IA

7 images, 7 réussies au premier essai, environ 0,54 USD (`gpt-image-2.5-sunburst` et `gpt-image-2.5-flare`). Journal propre au lot, plafond de 3 USD inchangé. Aucun texte généré par IA.

## 9. Annonces et drapeaux

- **Changelog joueur** : `2026-12-31-atelier-mecanique`, publié après confirmation de la mise en service.
- **Onglet Bientôt** : aucune entrée, la fonction est livrée active.
- **Drapeau** : `mechanics` absent → public. Audit : 95 lignes, une seule restriction, inchangée ; seule la ligne `mechanics` a changé.
- **Point « nouveau »** : ajouté sur l'atelier.

## 10. Choix faits seul

- Prix, durées et niveau du platine (section 3), tous réglables.
- Atelier sans niveau d'amélioration : trois pièces ne le justifient pas encore.
- Pas d'essai rapide : l'attente la plus longue est de 20 min, le vrai jeu suffit.

## 11. Nettoyage

Simulation faite en fin de session, puis nettoyage : dossier de session, bases de test, worktree de release et worktree du ticket. Le bilan exact est dans le commentaire du ticket.
