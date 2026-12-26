# Ticket #188 — Aventures de découverte

- Ticket : #188 « [P2][Diglings] Aventures de découverte — débloquer de nouveaux lieux d'expédition » — https://github.com/ReC82/Dig/issues/188
- Session DIGORCH du 26/12/2026. Branche `feature/188-aventures-decouverte`.

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous)**, `9912b39`, déployé le 26/12/2026 à 20:26 (Bruxelles). En attente de ta recette. Classement : après lancement.

Tous les inscrits peuvent envoyer un Digling découvrir huit nouveaux lieux, puis y partir en expédition. Rien n'est dépensé ni gagné dans leur partie.

![Départ, découverte, tout découvert, départ à 320 px](ticket-188/apercus.webp)

## 2. Ce qui change

- **Partir à l'aventure** : 2 h, 60 d'énergie, destination inconnue. Au retour, un nouveau lieu est découvert, garanti et sans doublon. Aucune autre récompense.
- **Partir en expédition** : 30 min, 30 d'énergie, dans un lieu connu choisi sur la carte. Les butins possibles sont affichés avant le départ, selon le régime du Digling.
- **Dix lieux** : deux connus au départ (Lisière des bois, Rives du lac), huit à découvrir. Les lieux inconnus sont des « ? » sans indice.
- **La découverte vaut pour tout le compte.** La fenêtre illustrée du retour reste jusqu'à ce qu'elle soit lue, sur n'importe quel appareil.
- **Plus rien à découvrir** : le départ est refusé, sans débit, avec la raison. Un lieu ajouté ou rouvert réactive le bouton tout seul.
- **Une seule sortie à la fois** par Digling d'essai, aventure ou expédition.
- **Accès** : page des Diglings, Maison du village et fiche de chaque Digling.

Les expéditions réelles (2 h), celles de Niviko, les œufs et l'économie ne changent pas.

### Pourquoi un TEST pour tous

Le ticket demandait une recette pour toi seul. Ta règle du 26/12 (#139) interdit les recettes de jeu réservées à un compte, alors j'ai suivi le modèle des grottes : une **copie** du Digling part à sa place, ou un Mousselin prêté. Le vrai Digling n'est ni fatigué ni bloqué. L'ouverture réelle est verrouillée dans le code.

### Les lieux

| Lieu | Butin propre | Graine (5 %) |
|---|---|---|
| Lisière des bois (départ) | bois, baies | roncier |
| Rives du lac (départ) | roseaux, poisson | roseau |
| Vieille carrière, reprise par la nature | fleur de saxifrage | saxifrage |
| Prairie des vents | plume des vents | blé |
| Marais lumineux | algues lumineuses | roseau |
| Forêt des brumes | champignon des brumes | spores des brumes |
| Vallon des lucioles | poudre de luciole | lampiole |
| Verger oublié | pomme sauvage | pépin de pommier |
| Ravin des racines | racine dorée | racine dorée |
| Hautes terres gelées | airelles givrées | airelle |

La Vieille carrière garde son ancien identifiant, sans pierre ni charbon. Les 13 nouvelles ressources n'existent que dans l'essai : ni inventaire réel, ni vente, ni culture. Chaque graine indique déjà la plante et la récolte qu'elle donnerait (même contrat que #170/#171).

### Réglages (panel → 🥚 Diglings → 🧭 Aventures)

| Réglage | Valeur | Origine |
|---|---|---|
| Durée d'une aventure | 2 h | ton ticket |
| Minutes en plus par lieu déjà découvert | 0 | mon choix : prêt pour allonger les aventures avec la progression |
| Énergie d'une aventure | 60 sur 100 | mon choix : 20 min de repos avant la suivante |
| Expédition | 30 min, 30 d'énergie, 2 trouvailles, graine 5 % | barème de recette existant (#158/#170) |
| Énergie rendue | 60 par heure | barème de recette existant |

Chaque lieu peut être fermé puis rouvert sans retirer les découvertes. Un réglage ne change que les départs suivants.

## 3. Test à faire (5 min, puis 2 h d'attente)

1. Jeu (Ctrl+F5) → 📦 Collection → 🎒 Inventaire → 🦎 Diglings → **Aventures**. Attendu : pastille TEST, 2/10 lieux, huit « ? ».
2. Choisir un Digling → bouton « 2 h · ⚡60 ». Attendu : il marche vers l'inconnu, décompte de 2 h.
3. Avec un autre Digling : toucher « Rives du lac » → « 30 min · ⚡30 ».
4. Regarder la fiche du vrai Digling : stamina inchangée, il peut encore partir en vraie expédition.
5. Au retour : fenêtre « Nouveau lieu découvert ! », 3/10, et le lieu est disponible en expédition. Même entrée depuis Village → Maison → Mes Diglings.

Pour aller plus vite : panel → 🧭 Aventures → **Faire rentrer**.

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 290/290 fichiers, 2231/2231 verts en 14 min 51 s (arbre `efc60ee78249`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche `112fa7b`](https://github.com/ReC82/Dig/actions/runs/51994775512) success ; [develop `9912b39`](https://github.com/ReC82/Dig/actions/runs/51996429570) success (4 lots et Verdict CRITIQUE). État de main : voir le commentaire du ticket.
- **Navigateur** : 73/73 à 320, 390 et PC, en quatre langues. Couvre le double clic, le rechargement, Retour, le mouvement réduit, le panel et les tables réelles intactes.
- **Version servie** : `1.0.0+9912b39` sur dig.lodygames.com et dig.lodylands.com. Aucune erreur au journal du service.
- **Drapeaux** (`beta-flags-audit.js`) : `adventures` passe de OFF à TEST GRATUIT (tous). Aucun autre changement.

**Non vérifié** : aucun essai sur un vrai téléphone ; aucune attente réelle de 2 h (horloge avancée dans les tests).

### Recette UX

- Tenus : action principale visible sans défiler à 320, 390 et PC ; aucun débordement ; règles repliées ; boutons d'au moins 40 px ; Retour et Échap ferment la fenêtre ; quatre langues ; mouvement réduit respecté.
- U13 (visuels) : 9 scènes et 13 icônes créées, aucun visuel provisoire.
- U14 (animation) : la brume se dissipe sur le lieu découvert ; le trajet reprend la scène des expéditions, tête vers la destination (#186).

### API IA

22 appels (9 `gpt-image-2.5-flare`, 13 `gpt-image-2.5-sunburst`), environ 1,57 USD, 22 images gardées au premier essai.

### Annonces

- Nouveautés : `2026-12-26-essai-aventures` (nouveauté, majeure). Elle paraît après 10 minutes de service.
- Bientôt : rien, l'essai est ouvert dès la livraison.
- Points rouges « jamais consulté » : aucun, ils sont exclus pour une fonction en TEST.

## 5. Données et retour arrière

- Quatre tables ajoutées (`adventure_*`), aucune table existante modifiée. Joueurs, parties, classements, Diglings, œufs et inventaires sont identiques avant et après, sur copie puis en production.
- Sauvegarde : `~/backups/dig/dig-20261226-202654-pre-deploy-9912b39.sqlite`.
- **Couper l'essai** : panel → drapeau `adventures` sur OFF. Il ne sera pas rouvert au redémarrage.
- **Revenir au code précédent** : `git -C /home/ubuntu/Dig reset --keep 407ddac`, puis `sudo systemctl restart dig`. Les nouvelles tables peuvent rester.

## 6. Limites

- Une copie peut être en aventure et combattre dans l'essai des grottes en même temps : les deux essais sont isolés l'un de l'autre. L'ouverture réelle devra les exclure, comme pour les vraies expéditions.
- Niviko ne part pas dans cet essai ; il garde ses deux destinations d'hiver.
- Un insectivore (Taupyre, Opalisse) ne trouve rien dans les Hautes terres gelées : la fiche le dit et le départ est bloqué.

## 7. Décisions demandées (sans urgence, après ta recette)

1. **Ouverture réelle ?** A : huit lieux réels, aventure 2 h, avec les vrais Diglings. B : garder l'essai. Recommandé : A après quelques jours de retours, sans convertir les découvertes d'essai.
2. **À quoi serviront les nouvelles ressources ?** A : cultures pour les graines, recettes d'alchimie pour le reste. B : objets de collection seulement. Recommandé : A, avant l'ouverture réelle, sinon elles s'accumulent sans usage.

## 8. Reste à faire

Rien pour l'essai. L'ouverture réelle demande tes réponses, puis une livraison.


## 9. Nettoyage

- Supprimés : dossier de session (17,1 Mo), base de test du worktree (6,4 Mo), worktree de release, copies de la base de production.
- Worktree du ticket : retiré après l'intégration de ce rapport.
- Échec : aucun.
