# #278 — Partager une invitation avec un message prêt à envoyer

Ticket : [#278 — [P1][Parrainage/UX] Partager une invitation DIG! avec message prêt à envoyer (WhatsApp, Discord, partage natif)](https://github.com/ReC82/Dig/issues/278)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous), `108ca92`.** En attente de ta recette.

Déjà livré : un lien personnel à copier (#99) → Cette session : un message complet prêt à partir, avec WhatsApp, le partage du téléphone et la copie.

- SHA sur `develop` et `main` : `108ca92402fe46685f528bd9b95dab4469bd0242`
- Branche : `feature/278-partage-invitation`
- Classement : **Après lancement**

## À essayer dans le vrai jeu (30 secondes)

**Profil → Compte → Inviter des amis → « WhatsApp »** (ou « Partager mon invitation »). C'est gratuit et immédiat.

Tu dois voir le message complet avec ton lien, déjà écrit dans WhatsApp. Tu choisis la conversation, puis tu envoies ou tu reviens en arrière. Rien ne part sans toi.

Pour Discord : « Copier le message », puis coller dans un salon. L'aperçu avec le logo DIG! doit apparaître sous le lien.

## Ce qui change pour le joueur

- **Partager mon invitation** : ouvre la feuille de partage du téléphone. Le bouton n'apparaît que si l'appareil la propose ; sinon « Copier le message » prend la première place.
- **WhatsApp** : ouvre le lien officiel `wa.me`, sans destinataire.
- **Copier le message** et **Copier le lien** : deux boutons distincts.
- **Le message est visible à l'écran**, dans la langue du joueur (FR, EN, NL, ES, IT). Il se modifie dans l'application où on le colle.
- **Discord** : aucun partage direct n'est annoncé, car Discord n'en propose pas depuis un site. Une ligne explique de copier puis coller.
- Les règles détaillées sont repliées derrière « ⓘ Règles du parrainage ». La récompense reste visible.
- Un lien DIG! partagé affiche désormais le logo, un titre et une description.

Message français :

> Salut ! Je joue à DIG! ⛏️ Un jeu gratuit où tu creuses ta mine, construis ton village, découvres des Diglings et relèves des défis. Viens explorer les profondeurs avec moi !
> 👉 [lien personnel]
> (Jeu en bêta : il évolue régulièrement.)

## Ce qui ne change pas

Code et lien de chaque joueur, rattachement des inscrits, +1 fragment, plafond, œuf de parrainage, mode d'inscription. Aucune donnée joueur modifiée, aucune migration.

**LODYNOOB** : son lien n'inscrivait déjà personne depuis #270, mais le Profil l'affichait encore. Il voit maintenant « Le parrainage n'est pas disponible pour ce compte ».

## Vérifications

| Contrôle | Résultat |
|---|---|
| Tests locaux | Profil CRITIQUE : 3007/3007 verts, 378/378 fichiers, 20 min 13 s (arbre `2ef703220901`) ; preuve réutilisée pour `develop` et la release, au contenu identique |
| GitHub Actions | Tout vert : [branche](https://github.com/ReC82/Dig/actions/runs/52823522917), [develop](https://github.com/ReC82/Dig/actions/runs/52827435121), [main](https://github.com/ReC82/Dig/actions/runs/52827803317) |
| Version servie | `1.0.0+108ca92` sur les deux domaines, image d'aperçu servie, aucune erreur au journal |
| Copie de la base de production | Empreintes de 8 tables (comptes, sauvegardes, classements, parrainage…) identiques avant et après démarrage, puis en production après déploiement ; `quick_check` ok |
| Sauvegarde avant déploiement | Vérifiée : `dig-20261230-205311-pre-deploy-108ca92.sqlite` |
| Parcours navigateur (serveur de test) | Tout réussi en 390, 320 (NL et IT) et PC |

Le parcours navigateur couvre : lien identique au code du compte, message et lien copiés, texte WhatsApp identique après décodage, partage complet, annulation sans effet, partage refusé remplacé par la copie, copie impossible (le texte est alors sélectionné), code inchangé, puis ouverture du lien par un ami, rechargement et inscription rattachée une seule fois.

**Simulé ou non vérifié** : le partage natif est simulé dans le navigateur de test et WhatsApp est intercepté. Je n'ai essayé ni un vrai Android, ni un vrai iPhone, ni l'aperçu réel dans WhatsApp et Discord.

**Limites**
- Sur iPhone, l'application installée ne partage pas ses données avec Safari. Un ami qui ouvre le lien dans Safari doit s'inscrire dans Safari pour être rattaché (limite connue depuis #99).
- L'aperçu du lien est en français pour tout le monde.
- WhatsApp et Discord gardent un ancien aperçu en mémoire un certain temps pour un lien déjà partagé.

## Recette UX

Captures revues en 320, 390 et PC : les boutons sont visibles sans défiler, font au moins 44 px, aucun texte n'est coupé et rien ne défile horizontalement (U2, U15, U16). Le détail des règles est à un toucher. U13 : le logo validé (#264) est réutilisé. U14 : la confirmation s'affiche sous les boutons, sans fenêtre ni animation superflue.

## API IA

Aucun appel IA. L'image d'aperçu est composée à partir du logo existant.

## Changelog et Bientôt

- Changelog : `2026-12-30-partager-invitation` (nouveauté mineure, inscrits).
- Bientôt : aucune annonce, la fonction est livrée dans la même session.
- Points « nouveau » : aucun, l'écran existait déjà.

## Choix faits seul

- **Le lien est dans le texte partagé**, pas dans un champ séparé : certaines applications ne gardent que l'un des deux ou écrivent le lien deux fois.
- **Les boutons passent avant l'aperçu du message**, sinon ils sortaient du premier écran à 320 px.
- **Aucun script de WhatsApp, Discord ou autre** n'est chargé.

Fichiers : `public/js/referral.js`, `public/js/main.js`, `public/css/style.css`, `public/index.html`, `public/assets/social/apercu-lien-1200x630.jpg`, `public/js/i18n.js`, `i18n/it.json`, `server/referral.js` (affichage pour LODYNOOB). Tests : `test/invite-share-278.test.js`, `test/e2e/invite-share-278.e2e.js`.

## Retour arrière

Revenir à `788e31b` (code seulement, aucune donnée concernée).

## Remarqué hors du ticket (#270)

Pendant la fenêtre de Noël, jusqu'au 31/12, LODYNOOB ne reçoit pas de nouveau l'œuf de Noël après une remise à zéro si le serveur n'a pas redémarré entre-temps : le serveur garde en mémoire qu'il l'a déjà donné. Aucun autre joueur n'est touché. Le test de #270 ne le voit pas dans la suite officielle, il échoue seulement lancé seul sans `NODE_ENV=test`. Je ne l'ai pas corrigé ici.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Nettoyage du stockage

**Nettoyage fin de ticket #278** : 3 élément(s) supprimé(s) (10.9 Mo) · libre 18.80 Go → 18.81 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-278-3WIiiG (464 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-278/server/data/test-278.sqlite (9.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-278/server/data/test-trial-hub-269-4128330.sqlite (912 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-278 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- le worktree du ticket est retiré après l'intégration de ce rapport
