# Ticket #300 — Brèche tellurique : dégâts en % des PV max, sorts répétés tant qu'il reste du mana

[P1][Minage/Magie] — https://github.com/ReC82/Dig/issues/300

## État réel

**EN LIGNE — prototype réel limité aux comptes autorisés (`lody`)**, comme demandé par le ticket (« pas élargir l'accès général #263 »). SHA servi : `ee62e1e`. En attente de recette. Classement : après lancement.

Déjà livré : le Z tracé sur le bloc (#263, #291) → Cette session : il retire une part des PV max du bloc et se relance tant qu'il reste du mana.

## Test à faire dans le vrai jeu

1. **Village → Atelier des arcanes** : fabrique du mana (500 pièces, 3 charbon, 1 minerai de fer, 15 min pour 5 mana). La réserve contient 20 mana, soit quatre sorts. Il te reste 5 mana : un premier sort est possible tout de suite.
2. **Dig**, sur un gros bloc ordinaire : trace un Z. Le bloc perd 23,5 % de ses PV max (ton niveau de joueur est 15) et 5 mana partent.
3. Retrace un Z aussitôt **sur le même bloc** : il part sans attente, même si ce bloc avait déjà reçu un sort avant la mise à jour.
4. Continue jusqu'à moins de 5 mana : « Pas assez de mana », rien n'est dépensé.
5. Touche la fiole de mana à droite du bloc : la fenêtre annonce les dégâts exacts avant le sort.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → Magie du mineur (deux sorts de suite sur un bloc prêté).

## Ce qui change

- **Dégâts** : PV max × part, au plus les PV restants. Rien ne passe au bloc suivant. Ni la pioche, ni la Rage, ni une potion n'y changent rien.
- **Niveau du joueur (#160, déjà en ligne)** : 20 % au niveau 1, +0,25 point par niveau, 25 % au plus (niveau 21). Si les niveaux sont fermés, le sort vaut 20 %.
- **Relance** : plus de recharge de 45 s ni de limite par bloc. Un Z complet = un sort payé. Un Z tracé pendant l'envoi du précédent part juste après lui.
- **Aperçu** : dégâts exacts et part des PV max ; « finit le bloc » quand il reste moins de PV que la puissance du sort. Textes revus en FR, EN, NL, ES et IT.
- **Panel → 🏡 Mon village → ⚗️ Alchimie → ✨ Magie du mineur** : valeur du niveau 1, supplément par niveau, maximum et coût en mana se règlent séparément.
- **Inchangé** : recette du mana, blocs protégés, et un bloc touché par un sort n'est toujours ni classé ni source d'œuf, graine, sceau ou XP.

Fichiers principaux : `server/magic.js`, `server/magicTrial.js`, `public/js/spellGesture.js`, `public/js/magic.js`, `public/js/main.js`.

## Mesures (5 coups par seconde, `node tools/balance/magic-263-sim.js`)

Cas de ta recette, grès de 36 377 PV, pioche 23,56, pour 5 mana :

| | Dégâts | Coups épargnés | Temps épargné |
|---|---|---|---|
| Avant | 460 | 20 | 4 s |
| Niveau 1 (20 %) | 7 275,4 | 309 | 62 s |
| Niveau 10 (22,25 %) | 8 093,88 | 344 | 69 s |
| Niveau 15 (23,5 %) | 8 548,59 | 363 | 73 s |
| Niveau 21 et plus (25 %) | 9 094,25 | 386 | 77 s |

Temps épargné par sort au niveau 1, avec les PV d'aujourd'hui puis ceux du 04/01 (#266) :

| Profondeur, pioche | Bloc moyen, aujourd'hui | Bloc le plus dur, aujourd'hui | Bloc moyen, 04/01 | Bloc le plus dur, 04/01 | Ancien sort, bloc moyen, 04/01 |
|---|---|---|---|---|---|
| 150 m, 11 | 2,2 s | 24 s | 2,2 s | 16 s | 2,3 s |
| 250 m, 13 | 3 s | 33 s | 3 s | 8 s | 3,4 s |
| 500 m, 15 | 5,1 s | 57 s | 4,3 s | 12 s | 3,9 s |
| 955 m, 23,56 | 6,2 s | 69 s | 4,7 s | 13 s | 4 s |
| 1000 m, 23,56 | 6,5 s | 72 s | 4,9 s | 14 s | 4 s |
| 1500 m, 23,56 | 9,7 s | 107 s | 7 s | 20 s | 4 s |

**À savoir avant le 04/01** : le sort est très fort sur les blocs les plus durs, et ce sont eux que la nouvelle courbe adoucit le plus. À 955 m, le bloc le plus dur passe d'environ 40 400 à 7 800 PV. Le gain maximal d'un sort tombera donc d'environ 69 s à 13 s. Sur un bloc moyen, il reste proche de l'ancien sort. Un lot de 500 pièces vaut moins de 15 s de minage à toutes ces profondeurs.

## Données et retour arrière

- L'index qui interdisait un deuxième sort par bloc est remplacé par un index ordinaire du même nom, et deux colonnes sont ajoutées à `spell_casts` (part et niveau). C'est un `DROP INDEX` : aucune ligne n'est supprimée ni réécrite.
- **Arrêt immédiat** : panel → 🧪 Avant-premières → `mining_magic` OFF (mana et atelier conservés).
- **Retour au code précédent** possible : un test vérifie que l'ancienne commande de création de l'index passe même avec plusieurs sorts sur un bloc.

## Déploiement

- **Tests locaux** : profil CRITIQUE, 412/412 fichiers, 3 323 tests verts en 23 min 24 s (arbre `fe05985a63ea`). Preuve réutilisée pour develop et la release, contenu identique.
- **GitHub Actions** : vert sur `ee62e1e`, https://github.com/ReC82/Dig/actions/runs/53342953806.
- **Version servie** : `1.0.0+ee62e1e` sur les deux domaines, `quick_check` ok.
- **Données** : sauvegarde vérifiée `dig-20270102-200057-pre-deploy-ee62e1e.sqlite`. Sur une copie de la vraie base puis en production, les 12 tables contrôlées (comptes, parties, classements, mana, sorts…) ont les mêmes empreintes avant et après.
- **Retour arrière essayé** : l'ancien serveur a démarré sur une copie migrée contenant deux sorts sur un même bloc.

## Vérifications

- Tests automatiques ajoutés : cas réel, quatre sorts puis refus du cinquième, bloc touché avant la mise à jour, sort mortel, niveaux 1 / 2 / 10 / 15 / 21 / 60 et niveaux fermés, requête rejouée, sort précédent pas encore arrivé, crédit anti-triche limité aux PV du bloc.
- Chromium réel, doigt (320, 390, 430) et souris (PC) : Z enchaînés, clavier par 4 points, réponse perdue, réseau coupé, réponse lente, F5, blocs protégés, sort mortel, compte non autorisé. Tout est vert. Entre le doigt levé et les dégâts : 252 ms sur un serveur local.
- **Non vérifié** : ton téléphone et le réseau mobile réel.

## Recette UX

Tenus sur captures 320 / 390 / PC : U2, U15, U16 (essentiel visible, pas de défilement horizontal, portrait), U13 et U14 (images et éclair existants réutilisés). Pas de fenêtre après un sort. Aucun placeholder restant.

## Choix faits seul

- **Taux du ticket gardés** (20 %, +0,25, 25 %, 5 mana), malgré l'effet du 04/01 décrit plus haut, parce qu'ils se changent au panel sans mise en ligne.
- **Verrou technique** : une relance est refusée sans débit tant que la sauvegarde ne montre pas le sort précédent. C'est ce qui évite un double paiement avec deux envois simultanés ou une réponse perdue.
- **Essai gratuit** aligné : deux sorts sur le même bloc prêté, puissance du niveau 1.

## Décision demandée

1. Après le 04/01, veux-tu un sort plus fort ? Options : garder 20 → 25 %, ou passer par exemple à 30 → 35 % au panel. **Recommandation** : garder, jouer quelques blocs après le reset, puis ajuster.

## Divers

- API IA : aucun appel.
- Changelog joueur : aucun (prototype limité aux comptes autorisés ; l'essai gratuit est déjà annoncé). Annonce Bientôt « La magie du mineur » : conservée, la magie n'est pas ouverte à tous.
- Drapeaux : aucun changement.
- Reste à faire : rien dans ce ticket. Les autres sorts sont dans #301.

## Nettoyage

**Nettoyage fin de ticket #300** : 3 élément(s) supprimé(s) (468.2 Mo) · libre 16.80 Go → 17.25 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-300-NGz5dh (23.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-300/server/data/test-trial-hub-269-1628163.sqlite (968 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-300 (443.9 Mo)
