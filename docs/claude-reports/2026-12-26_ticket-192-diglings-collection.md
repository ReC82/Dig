# Ticket #192 (et #187) — Diglings au premier niveau de Collection, Reliques dans Amélios

https://github.com/ReC82/Dig/issues/192 · https://github.com/ReC82/Dig/issues/187 · Session DIGORCH du 26/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`7f2f6fc`, 26/12/2026 22:22), en attente de ta recette.**

- **#192** : livré en entier.
- **#187** : livré en entier dans le même lot, comme tu l'avais demandé dans les deux tickets. Sans lui, Collection aurait eu six onglets.

Classement : **Après lancement**.

## Résultat
**Collection** : Semaine · Événements · **🦎 Diglings** · Inventaire · Échanges.
- L'onglet Diglings ouvre directement « Mes Diglings », avec le Bestiaire dans la même vue. Sans Digling, le Bestiaire s'ouvre d'abord.
- Il ne demande pas de maison. L'Inventaire garde les matériaux, les monuments et les œufs (« Objets spéciaux »), sans Diglings.

![Collection en 320 (FR, NL), 390 et fiche](img/2026-12-26_ticket-192-diglings.webp)

**Après une éclosion** : bouton **« Voir Niviko »** (nom du Digling), en plus de Fermer.
- Avec une maison, la fiche s'ouvre dans la Maison. Retour : fiche → liste → Maison → carte.
- Sans maison, elle s'ouvre dans Collection → Diglings. Retour : fiche → liste.
- L'ancien texte « Collection → Inventaire → Diglings » est remplacé par « Toujours dans Collection → 🦎 Diglings. »

![Éclosion en 320 et 390, puis fiche dans la Maison](img/2026-12-26_ticket-192-eclosion.webp)

**Amélios** (#187) : deux onglets, **Améliorations** (par défaut) et **Reliques**.
- La pastille « relique abordable » passe de Collection à Amélios, avec un point sur l'onglet Reliques.
- Niveaux, coûts, bonus et fragments sont inchangés.

![Améliorations et Reliques](img/2026-12-26_ticket-192-amelios.webp)

**Anciens accès conservés** : les liens des actualités vers les Diglings, le lien « Voir les reliques » de la fiche Pioche et l'ancien
chemin interne par l'Inventaire mènent aux nouveaux emplacements. L'aide et le tutoriel citent le bon onglet.

## Test à faire en jeu
1. **Collection → 🦎 Diglings** : tes Diglings s'affichent tout de suite. Touche Bestiaire, ouvre une espèce, puis fais Retour.
2. **Collection → Inventaire** : tes œufs sont toujours dans « Objets spéciaux », et il n'y a plus d'onglet Diglings.
3. **Village → Maison → Mes Diglings** : inchangé, Retour revient à la Maison.
4. **Amélios → Reliques** : tes reliques et leurs niveaux sont là. Retour ramène aux Améliorations, puis à la mine.
5. À ta prochaine éclosion : **« Voir … »** ouvre la fiche.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 293/293 fichiers, 2251/2251 verts en 14 min 49 s (arbre `767d6dd997f2`). Preuve réutilisée pour
  `develop` et la release, au contenu identique.
- **Un premier passage était rouge** (4 échecs sur 2251, en local et sur la CI de `aba06da`). Causes : deux tests décrivaient l'ancienne
  place des onglets, ma phrase de tutoriel était trop longue, et la règle « italien ≠ français » comptait « 🦎 {DIGLINGS} », qui n'a rien
  à traduire. J'ai raccourci la phrase et adapté les trois tests, puis relancé la suite complète.
- **GitHub Actions** : branche `d218388` success (https://github.com/ReC82/Dig/actions/runs/52008474766) ; develop `7f2f6fc` success
  (https://github.com/ReC82/Dig/actions/runs/52010245006) ; main `7f2f6fc` : success (https://github.com/ReC82/Dig/actions/runs/52010523188).
- **Parcours Chromium** : #192 57/57 (320, 390 et PC en FR/EN/NL/ES, avec et sans maison, éclosion réelle, relique débloquée, retours,
  anciens liens) ; points « nouveau » #164 132/132 ; bouton Retour #196 sans échec.
- **Non vérifié** : téléphone réel. Le parcours utilise une base de test, pas ton compte.

Pour rejouer : `node --test test/diglings-collection-192.test.js` ; parcours : en-tête de `test/e2e/diglings-collection-192.e2e.js`.

## Recette UX
- **Tenus** : actions visibles sans défilement, aucun débordement, une seule ligne d'onglets, aucune explication ajoutée, cohérence Dig,
  visuels existants réutilisés (U13), célébration d'éclosion intacte (U14).
- **Limite** : en 320, « Événements » et « Inventaire » restent coupés sur deux lignes, comme avant avec cinq onglets.

## Déploiement
- Branche `feature/192-diglings-collection` ; SHA `develop` et déployé : **`7f2f6fc`**. Version servie : `1.0.0+7f2f6fc` sur les deux domaines.
- Copie de la base de production démarrée sur la release : données identiques avant et après. Aucune migration.
- Après déploiement : contrôle de la base correct, aucune erreur au journal, données joueurs identiques.
- Sauvegarde : `~/backups/dig/dig-20261226-222203-pre-deploy-7f2f6fc.sqlite`. Retour arrière du code possible vers `51e2d5a`.

## Choix techniques
- **Un seul composant** : l'onglet réutilise les cartes et le bestiaire existants (`DigCreatures`). Aucune donnée ni logique dupliquée.
- **Accès décidé par le serveur** : `/api/monuments/access` indique aussi si les Diglings sont ouverts, et leur nom collectif du panel.
- **« Voir … » mène à la Maison** quand elle existe, pour respecter ta règle de retour vers la Maison depuis le Village.

## Suivi
- **Changelog joueur** : `2026-12-26-diglings-onglet-collection` (#192) et `2026-12-26-reliques-dans-amelios` (#187).
- **Bientôt** : aucune annonce, l'amélioration est livrée et active immédiatement.
- **Drapeaux** : aucun changement (31 lignes, 0 restreinte).
- **API IA** : aucun appel IA.
- **Point « nouveau »** : celui des Diglings suit le nouvel onglet ; un joueur qui les a déjà consultés ne le revoit pas.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien pour #192 ni #187, hors ta recette.

## Nettoyage
**Nettoyage fin de ticket #192** : 3 élément(s) supprimé(s) (570.2 Mo) · libre 22.03 Go → 22.58 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-192-UYuYZb (13.1 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-7f2f6fc (278.4 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-192 (278.8 Mo)

---

## Mise à jour du 27/12/2026 — #187 relu par une nouvelle session
**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `9fb984b` (contient `7f2f6fc`). Déjà livré : Reliques dans Amélios →
Cette session : contrôle seulement, **aucun changement de code ni déploiement**.

Le superviseur a relancé #187 parce que sa fiche était vide : la livraison du 26/12 avait été enregistrée sous #192 seulement.
L'écran de minage et l'en-tête ayant changé depuis (#194, #195), le parcours a été rejoué.

- **Parcours Chromium** sur develop `1cce042` (code identique à la version servie, un rapport en plus) : **57/57**, en 320, 390 et
  PC, FR/EN/NL/ES : onglet, déblocage d'une relique, aide, retours, ancien lien Collection → Reliques, pastille sur Amélios seulement.
- **Tests locaux complets** : non relancés, aucun code modifié. **GitHub Actions** sur `9fb984b` : success
  (main https://github.com/ReC82/Dig/actions/runs/52036480367, develop https://github.com/ReC82/Dig/actions/runs/52036236762).
- **Recette UX** : capture Reliques en 390 relue, écran lisible et actions visibles. Les reliques gardent leurs emojis d'origine
  (hors périmètre de ce déplacement). Téléphone réel non testé.
- **API IA** : aucun appel. **Changelog et Bientôt** : rien à ajouter, l'entrée `2026-12-26-reliques-dans-amelios` existe.
- **Décision** : aucune.

**Essai restant (1 min)** : recharger → Amélios → Reliques → ouvrir une relique, l'améliorer si possible → Retour (Améliorations)
→ Retour (mine).

**Nettoyage fin de ticket #187** : 1 élément(s) supprimé(s) (5.8 Mo) · libre 22.49 Go → 22.49 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-187-yn80LZ (5.8 Mo)
