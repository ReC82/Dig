# Ticket #261 — Retirer les trois chantiers de Noël, conserver la Statue du premier mineur

**Ticket** : [#261](https://github.com/ReC82/Dig/issues/261) — [P2][Monuments]

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)** — déployé en production (SHA `ef44cfc`, 31/12/2026 à 04:40). En attente de recette. Classement : **après lancement**.

Déjà livré : trois Pères Noël à dons libres (#132) et la Statue à participations (#210) → Cette session : les trois Pères Noël sont retirés, les
dons réels rendus, la Statue est inchangée.

## Ce que disait la base avant le retrait

Le souvenir « aucune participation » n'était pas exact : il y a eu de vrais dons, **tous faits par un seul compte, le tien**, le 17/12/2026.

| Chantier (identifiant) | Avant | Dons réels | Matériaux donnés | Après |
|---|---|---|---|---|
| Père Noël de pierre (`noel-2026-pere-noel-pierre`, n° 1) | ouvert, 68/290 | 8 | 35 pierre, 22 grès, 11 charbon | archivé |
| Père Noël de fer (`noel-2026-pere-noel-fer`, n° 2) | ouvert, 41/200 | 2 | 19 minerai de fer, 22 granite | archivé |
| Père Noël d'or (`noel-2026-pere-noel-or`, n° 3) | ouvert, 21/140 | 2 | 14 minerai d'or, 7 rubis | archivé |
| **Statue du premier mineur** (`premier-mineur`, n° 454) | ouverte, 4 parts sur 12 | — | — | **inchangée** |

- 12 dons réels, 130 matériaux ; aucun don de test, aucun chantier achevé, aucune récompense ni aucun droit attribué.
- Chaque don a son débit exact dans le journal d'inventaire (même compte, même clé, même matériau, même quantité) : 12 sur 12, aucun cas ambigu.

## Ce qui change

- **Village → Monuments** : seule la Statue reste. Les Pères Noël disparaissent aussi du « ! » de la bulle.
- **Restitution** : les 12 dons sont rendus, soit 130 matériaux, une fois chacun. Le don d'origine reste au journal ; une ligne de restitution le relie à son
  débit et à son crédit.
- **Anciens liens** : don ou consultation refusés (410 `retired`), sans aucun débit. Une page restée ouverte affiche « Ce chantier a été retiré. » (FR/EN/NL/ES)
  et revient à la liste.
- **Conservés** : définitions, recettes, 15 illustrations, dons et journal, lisibles dans le panel (avec le nombre de dons rendus). Un monument achevé n'est
  jamais retiré par ce mécanisme et resterait en galerie.
- **Non touchés** : moteur, recettes, parts, quota du jour, durée et bonus de la Statue ; blocs festifs, Niviko et collection de Noël.

Fichiers : `server/monuments.js`, `public/js/monuments.js`, `public/admin/monuments-admin.js`, `docs/OPERATIONS.md`, `test/monuments-retired-261.test.js`,
`test/e2e/monuments-retired-261.e2e.js`.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 386/386 fichiers, 3090/3090 verts en 20 min 55 s (arbre `6a1a55840315`) ; preuve réutilisée pour `develop` et la release, contenu identique.
- **GitHub Actions** : branche `7684d02` [success](https://github.com/ReC82/Dig/actions/runs/52892676588) · develop `ef44cfc` [success](https://github.com/ReC82/Dig/actions/runs/52895319903) · main `ef44cfc` [success](https://github.com/ReC82/Dig/actions/runs/52895594108).
- **Copie de la base de production** : deux démarrages. Au premier, 12 dons rendus ; au second, aucun crédit de plus. Comptes, sauvegardes, classements,
  saisons, ligues, suivi des clics, participations et dons identiques ; ligne de la Statue identique à l'octet près. Contrôle fait sur le commit précédent de
  la branche ; depuis, seul l'affichage des onglets et le parcours navigateur ont changé, pas le serveur.
- **Navigateur** (Chromium, serveur de test) : 320 FR, 390 NL, 390 EN, 1280 ES ; liste, chantier retiré pendant un don, ancien lien, Retour vers la carte.
- **Production après déploiement** : les deux domaines répondent 200 en `1.0.0+ef44cfc`, base saine, aucune erreur au journal. 12 dons et 130 matériaux rendus, 3 chantiers archivés, ligne et participations de la Statue identiques à l’octet près, comptes, sauvegardes et classements identiques.
- **Non vérifié** : téléphone réel ; affichage italien (repli habituel).

**Refaire le contrôle** : `node --test test/monuments-retired-261.test.js` avec `NODE_ENV=test` ; résultat attendu : 8 tests réussis.

## Déploiement et retour arrière

- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261231-044041-pre-deploy-ef44cfc.sqlite`.
- **Retour arrière** : revenir au SHA `29f8b9e`. La table `monument_refunds` est ignorée et les chantiers restent archivés ; l'ancien code les afficherait
  « Terminé (incomplet) », sans don possible. Les matériaux rendus restent acquis.
- Pour rouvrir un chantier un jour : panel → Monuments → état `active` et nouvelles dates. Les dons rendus ne comptent plus dans sa progression.

## Recette dans le vrai jeu (30 secondes)

1. **Village → bulle Monuments** : une seule tuile, la Statue du premier mineur, avec sa progression habituelle.
2. **Collection → Inventaire** : les matériaux rendus s'ajoutent à ton stock (35 pierre, 22 grès, 11 charbon, 19 fer, 22 granite, 14 or, 7 rubis).

Coût : aucun. La participation du jour à la Statue fonctionne comme avant.

## Choix faits seul

- **Rendre les dons sans te redemander** : le ticket le prévoit quand la trace est fiable, et elle l'est pour les 12.
- **Un don rendu ne compte plus dans la progression** : sinon un chantier rouvert garderait des matériaux déjà rendus.
- **Règle limitée aux chantiers à dons libres** : le moteur de la Statue n'est pas modifié.

## Recette UX

Tenus : U2 et U15 (aucun débordement à 320), U16 (aucun jargon), retour et onglets conservés. U13/U14 : aucun nouvel élément de jeu, donc aucun visuel ni
animation à créer. Défaut trouvé sur capture et corrigé avant livraison : les onglets manquaient sous « Ce chantier a été retiré. ».

## API IA

Aucun appel IA.

## Changelog joueur et Bientôt

- Ajouté : `2026-12-31-chantiers-noel-retires` (publié après 10 min de service confirmé).
- Aucune annonce Bientôt ajoutée : c'est un retrait. **Signalé, non modifié** : l'annonce Bientôt « Des monuments à bâtir petit à petit » (#210) est encore
  affichée alors que la Statue est ouverte depuis le 28/12. Panel → Actualités → « ✅ Livré → Nouveautés » ou « Archiver ».

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien, hors ta recette.

## Nettoyage

Dossier de session, bases de test et worktrees du ticket et de la release supprimés en fin de session ; branche conservée. Aucun autre élément touché.
