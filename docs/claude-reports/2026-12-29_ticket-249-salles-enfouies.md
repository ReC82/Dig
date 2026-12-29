# Ticket #249 — [P1][Minage/Épreuves] Salles enfouies

https://github.com/ReC82/Dig/issues/249

**EN LIGNE — BÊTA RÉELLE (tous)**, essai **EN LIGNE — TEST GRATUIT (tous)** — SHA servi `bd2f969`.

Déjà livré : trois épreuves ouvertes par le bouton Épreuves (#159, #245, #246) → Cette session : des portes trouvées en minant, à dégager en quelques coups, qui mènent à ces épreuves.

## 1. État réel

Déployé en production (SHA `bd2f9692c17bfde763cb07b44877b66c8e3471cb`), en attente de recette. Classement : **après lancement**.

## 2. Ce que voit le joueur

- En cassant un bloc ordinaire à la main, une porte peut apparaître. Un repère s'affiche sous le bloc : « Une salle enfouie ! Dégager l'entrée ». Le ✕ (« Continuer à miner ») le réduit. Sur téléphone court, c'est une icône « Porte » à côté du bloc, avec une annonce brève. Aucune fenêtre ne s'ouvre seule, et pendant une Rage le repère attend la fin.
- Six coups dégagent la porte. Aucun coût, aucun gain. On peut partir et revenir, même sur un autre appareil.
- Une fois ouverte, la porte montre la salle, l'épreuve et le gain, puis « Entrer ».
- La page Épreuves liste les portes à dégager et les « Salles découvertes », rejouables d'un toucher. L'accès direct aux épreuves ne change pas.

| Salle | Épreuve | Condition |
|---|---|---|
| Sanctuaire des filons | Résonance des filons (#159) | aucune |
| Galerie des échos | Tour des mineurs (#246) | aucune |
| Arène des profondeurs | Épreuve des profondeurs (#245) | un Digling prêt à combattre, et les deux autres salles déjà trouvées |

## 3. Chiffres retenus (réglables : panel → 🧩 Épreuves → Salles enfouies)

| Réglage | Valeur |
|---|---|
| Première porte | entre 10 et 20 blocs admissibles, comptes existants compris |
| Ensuite | 1 chance sur 100 par bloc, garantie au 150e |
| Plafond | 3 portes par jour (Bruxelles) |
| Coups pour dégager | 6 (3 à 10), figés à la découverte |
| Portes fermées en attente | une par type au plus |

Ces valeurs sont celles proposées par le ticket. En simulation, elles donnent environ une porte pour 78 blocs. Les joueurs actuels valident de 60 à 430 blocs par semaine, soit environ 1 à 5 portes par semaine. Le deuxième type de salle est toujours différent du premier. Quand tous les types attendent déjà ou que le plafond est atteint, le compteur est en pause.

## 4. Technique

- `server/rooms.js` : registre des salles, réglages, découverte, coups, entrée, panel. Tables ajoutées : `buried_settings`, `buried_cursors`, `buried_doors`, `buried_visits`. Aucune table existante modifiée.
- Découverte : même preuve de bloc que les sceaux (#232), avec un curseur propre. Auto-Dig, bombes, runes et blocs légendaires exclus. Le bloc suivant et les autres tirages ne sont ni lus ni modifiés.
- Entrer appelle l'épreuve existante : une seule progression et une seule récompense, par la porte ou en accès direct.
- `server/roomsTrial.js` : essai isolé. `public/js/rooms.js`, `public/css/rooms.css` : écrans. Langues : FR, EN, NL, ES, IT.
- Nouveau mini-jeu plus tard : inscrire son mode dans `server/challenges.js`, puis une ligne dans `ROOMS` et deux textes.
- #260 (parties payantes) : rien à refaire ici, le comptage se fera dans les épreuves, communes aux deux entrées.

## 5. Vérifications

- **Vérifié automatiquement** : 12 tests de règles et 1 test HTTP (`test/rooms-249.test.js`, `test/rooms-http-249.test.js`) : première porte, garantie, plafond, Auto-Dig exclu, coups en double, autre compte, deux appareils, mode fermé ou en panne, récompense unique, base entière comparée avant et après l'essai.
- **Navigateur réel (Chromium)** : `test/e2e/rooms-249.e2e.js`, 83 contrôles sur 83 en 320 FR, 390 NL et PC EN. Porte trouvée en minant vraiment, dégagement interrompu, rechargement, réseau coupé, entrée dans la vraie épreuve, retour au même bloc. Pour ce parcours, la première porte était réglée à 1 bloc.
- **Rage** : simulée dans le navigateur, pas jouée en entier.
- **Tests locaux** : profil CRITIQUE, suite complète 2791/2791 (354 fichiers sur 354, 18 min 28 s, HOME isolé, arbre `f40fcdb82608`), exécutée une fois sur la branche ; preuve réutilisée pour `develop` et la release (même arbre).
- **GitHub Actions** : branche `a0a16ea` : success, suite complète en 4 parts ([run](https://github.com/ReC82/Dig/actions/runs/52601247413)). `develop` `bd2f969` ([run](https://github.com/ReC82/Dig/actions/runs/52604544958)) et `main` `bd2f969` ([run](https://github.com/ReC82/Dig/actions/runs/52605109901)) : Verdict success, preuve de `a0a16ea` réutilisée.
- **Version servie** : `1.0.0+bd2f969` sur les deux domaines, page d'accueil 200.
- **Non vérifié** : téléphone réel ; arène avec un vrai Digling dans le navigateur (couverte par test serveur) ; fréquence ressentie sur plusieurs jours.

Deux défauts vus sur les captures et corrigés avant livraison : repère caché derrière la barre du bas sur téléphone court, nombre de coups restants périmé sur le repère réduit.

## 6. Déploiement

Mis en service le 29/12/2026 à 21:16 (Bruxelles) par `scripts/deploy.sh`, depuis `81b0e9c`. Essai préalable sur une copie de la base réelle : démarrage sain, empreintes des 6 tables joueurs identiques. Sauvegarde vérifiée avant mise en service : `dig-20261229-211635-pre-deploy-bd2f969.sqlite`. Après : empreintes identiques à la sauvegarde, `quick_check` ok, aucune erreur au journal. Les deux ouvertures (`issue249-…`) sont appliquées une seule fois ; un OFF du panel ne sera pas rejoué.

Retour arrière : panel → 🧪 Accès aux fonctions → `buried_rooms` sur OFF (tout est conservé), puis si besoin code précédent `81b0e9c`. L'ancien code ignore les nouvelles tables.

Drapeaux : `buried_rooms` absent → public ; `buried_rooms_trial` absent → test. Audit : 66 lignes, 0 restreinte, 0 à examiner.

## 7. Essai à faire (environ 1 min)

1. Recharger → Profil → Paramètres → Bêta → « Essayer les salles enfouies ».
2. Casser 3 blocs, toucher la porte 6 fois, « Entrer » : l'essai de la Tour des mineurs s'ouvre. Rien n'est gagné ni dépensé.

En vrai, à l'usage : la première porte arrive après 10 à 20 blocs cassés à la main. Attendu : même bloc au retour, salle listée dans Épreuves.

## 8. Recette UX

U2, U13, U14, U15, U16, U17 tenus : pas de mot « bêta » dans les écrans, porte illustrée, retour visuel à chaque coup (réduit si demandé par l'appareil), pas de défilement horizontal, porte et boutons visibles sans défiler en 320 × 640, essai sous 3 min. Entrée de l'essai dans Paramètres → Bêta seulement. Aucun placeholder restant. Captures : `docs/claude-reports/ticket-249/`.

## 9. API IA

3 images créées (porte ensevelie, dégagée, ouverte), 4 appels `gpt-image-2.5-flare` et `gpt-image-2.5-sunburst`, 0,23 USD ; un appel a échoué sur une panne passagère d'OpenAI (520), relancé une fois. Images des épreuves réutilisées pour les salles.

## 10. Annonces

- Changelog : `2026-12-29-salles-enfouies` (nouveauté).
- Bientôt : aucune annonce n'existait, livraison directe.
- Point « nouveau » (#164) : aucun ajouté, la porte a son propre repère et la page Épreuves a déjà le sien.

## 11. Choix faits seul

- Type de salle caché jusqu'à l'ouverture, pour garder la surprise.
- Une porte ne donne rien elle-même, donc aucun intérêt à en accumuler.
- L'arène n'arrive qu'en troisième : la première porte mène toujours à une épreuve jouable sans prérequis.

## 12. Décisions demandées

Aucune décision utilisateur nécessaire.

## 13. Reste

Observer la fréquence après une à deux semaines de jeu (mesures dans le panel). Parties payantes : #260.

## 14. Nettoyage

**Nettoyage fin de ticket #249** : 2 élément(s) supprimé(s) (355.2 Mo) · libre 19.54 Go → 19.89 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-249-wBdfCl (12.2 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-bd2f969 (343.0 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-249 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré juste après l'intégration de ce rapport.
