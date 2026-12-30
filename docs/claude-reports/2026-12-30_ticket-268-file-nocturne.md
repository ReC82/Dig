# #268 — File de nuit, limites de sessions et causes réelles d'arrêt de DIGORCH

Ticket : https://github.com/ReC82/Dig/issues/268 · relevé du 30/12/2026, 05:47–06:00 (Bruxelles = UTC+1)

**État réel : diagnostic terminé, file corrigée, signalement intégré dans `develop`. Rien à mettre en ligne, pas de test en jeu.**

## L'essentiel

1. **Aucune limite n'arrête DIGORCH.** Depuis l'installation, aucune session n'a été refusée par le fournisseur, et chaque pause de
   plus de 15 min depuis le 16/12 correspond à une file sans ticket exécutable.
2. **Un vrai défaut faisait ignorer 4 tickets que tu avais relancés** (#204, #217, #227, #233). **Remis en file cette nuit.**
3. **Le seul arrêt anormal long** va du 10/11 16:51 au 04/12 12:44 (24 jours) : disque plein, puis abandon par systemd après 5 relances.
4. **25 tickets exécutables** attendent, soit environ 19 h de travail : de quoi occuper toute la nuit et la journée.

## Limites : valeurs, origine, consommation

| Limite | Valeur | Origine | Consommé | Remise à zéro |
|---|---|---|---|---|
| Sessions par jour | 70 | locale : `cfg.max_sessions_per_day` (base d'état), même valeur dans `/opt/dig-orch/instance.env` | 7, celle-ci comprise ; reste 63 (record : 63 en un jour) | 31/12 00:00 Bruxelles = 30/12 23:00 UTC |
| Fenêtre Claude 5 h | pause à 90 % | seuil local (défaut du code) sur une mesure du fournisseur | 11 % ; maximum récent 34 % | 30/12 08:00 = 07:00 UTC |
| Fenêtre Claude 7 j | pause à 80 % | idem | 28 %, environ +8 points par jour | 02/01 07:00 = 06:00 UTC |
| Dépassement payant Claude | refusé | fournisseur (désactivé au niveau de l'organisation) | – | – |
| Durée d'une session | 2 h | `LQ_SESSION_MAX` | maximum observé 1 h 51 | – |
| Session muette | coupée à 75 min | défaut du code | jamais déclenché | – |
| Écart entre deux départs | 60 s | défaut du code | – | – |
| Échecs sans rapport | 3 par ticket ; pause générale après 4 d'affilée | défaut du code | 0 | `digorch resume` |
| Coût par jour | pas de limite locale active | défaut 0 = désactivé | 48,59 USD théoriques, pas une facture | – |
| Horaires de pause, plafond par nuit, nombre de tickets | pas de limite locale trouvée | – | – | – |

- Le quota Claude est partagé avec les autres superviseurs et ton usage interactif. Au rythme actuel : environ 50 % le 02/01, sous le seuil.
- Les crédits API d'images (#154) sont distincts : leur épuisement n'arrête pas la file. Leur solde n'est pas lisible depuis la machine.
- **Le plafond de 70 est une sécurité, pas un frein** : à 45 min par session, une journée pleine en fait environ 32. Aucun réglage changé.
- Piège : un commentaire de `instance.env` parle encore de 30 sessions. La base d'état prime sur ce fichier : pour changer la valeur,
  `digorch config set max_sessions_per_day <n>`.

## Service

`dig-orch.service` actif depuis le 25/12 06:38, mode RUNNING, disjoncteur à 0, aucun ticket différé ni dépendance en attente. Enchaînement
constaté sans trou depuis le 29/12 12:09. La console tmux `digorch` n'existe plus : simple affichage, sans effet sur la file.

## File effective

Ordre : ticket interrompu d'abord, puis P0 → P3, puis numéro croissant. (R) = reprise, sinon nouveau.

- **5 prochains** : #227 (R), #269, #270, #271, #272.
- **Ensuite (P2)** : #204 (R), #217 (R), #229 (R), #233 (R), #235, #236, #238, #239, #240, #241, #242, #244, #250, #258, #259, #261, #262, #263, #265, #267.
- **#229** : tu demandes de le garder en attente, mais tout commentaire de ta part relance un ticket. Il devrait repartir en attente après
  une session très courte.
- **#265** : étude visuelle seulement ; **#263** : prototype limité, selon leurs descriptions.
- **Exclus** : livrés, en attente de toi (aucune nouvelle demande trouvée) ; bloqués #36 (AWS), #101 et #105 (installation opérateur) ;
  suspendus #27, #53, #54, #55, #58, #112, #124, #140, #142, #160, #161, #237.
- **#219** était réellement en cours lors de ton point du 29/12 (sessions de 18:07 et 18:52). Il est maintenant en attente de ta recette.

**Durée** : sur les 36 dernières sessions, médiane 45 min, 8 sur 10 entre 25 et 72 min. Pour 25 tickets : **environ 19 h, fourchette 15 à
25 h**. Incertain : tickets inégaux, et tes commentaires peuvent en ajouter.

## Le défaut trouvé : tickets relancés mais ignorés

Tu as remis le label « statut: à faire » et ajouté ton GO à la fin de la description. DIGORCH ne relance un ticket livré que sur un
**commentaire** ; label et description modifiés ne comptent pas (`sync_github` et `scan_replies` dans `lqorch.py`).

| Ticket | Relancé par toi | Demande ignorée |
|---|---|---|
| #204 | 28/12 10:48 | rendement réel de la Forge, choix A/A/A |
| #217 | 28/12 11:02 | retirer l'onglet Objectifs |
| #233 | 29/12 17:06 | extensions simultanées selon le niveau de la maison |
| #227 (P1) | 29/12 17:09 | correctif des graines d'expédition |

Conséquence concrète : le 29/12, la file s'est crue vide de 07:59 à 12:09 alors que #204 et #217 attendaient.

`digorch status` et la vue #197 lisent la même base : elles se trompaient ensemble, en les classant « à essayer ».

**Modifications faites**
- `digorch add` sur ces 4 tickets (priorité de leur label, note indiquant de ne traiter que la nouvelle demande). Livraisons conservées.
  Annulation d'un ticket : `digorch set <n> status WAITING_OWNER`.
- `scripts/owner-status.js` affiche désormais « REMIS « À FAIRE » MAIS IGNORÉ PAR LA FILE » avec la façon de relancer.

La cause reste dans `/opt/dig-orch/lqorch.py`, que je n'ai pas modifié. **En attendant : ajoute un commentaire, même « go », quand tu
relances un ticket.**

## Derniers arrêts et motifs

| Pause (Bruxelles) | Durée | Motif |
|---|---|---|
| 29/12 07:59 → 12:09 | 4 h 10 | file crue vide (#204 et #217 ignorés) ; reprise à la découverte de #234 |
| 28/12 10:21 → 10:51 | 30 min | file vide ; reprise sur tes commentaires |
| 28/12 04:12 → 09:13 | 5 h | file vide ; reprise à la découverte de #217 |

Arrêts techniques :
- **10/11 → 04/12** : « No space left on device » à 16:38, erreurs disque du superviseur, 5 relances en moins d'une heure, puis abandon par
  systemd à 16:51. Rien ne l'a relancé ni signalé. Aujourd'hui : 20 Go libres (80 % utilisés).
- **04/11 12:10 → 14:53** : connexion Claude expirée, disjoncteur après 4 échecs, reprise manuelle.
- **17, 24 et 25/12, vers 06:10–06:55** : redémarrages du superviseur pendant les mises à jour automatiques du système, file vide à ces
  moments. Prochaine mise à jour prévue le 30/12 à 06:48 : si une session est coupée, son ticket est repris en premier.

## Réglage opérateur proposé (facultatif, non appliqué)

Pour qu'une panne passagère ne laisse plus DIGORCH éteint : relancer toutes les 15 min au lieu de 2. Avec 4 essais par heure, la limite de
5 n'est plus atteinte et reste en place comme protection. Aucun redémarrage ni session coupée.

```
sudo mkdir -p /etc/systemd/system/dig-orch.service.d
printf '[Service]\nRestartSec=900\n' | sudo tee /etc/systemd/system/dig-orch.service.d/relance.conf
sudo systemctl daemon-reload
systemctl show dig-orch -p RestartUSec -p NRestarts     # contrôle : RestartUSec=15min
```

Retour arrière : `sudo rm /etc/systemd/system/dig-orch.service.d/relance.conf && sudo systemctl daemon-reload`.

Essai à échelle réduite (÷ 300, service factice) : réglage actuel → `failed` après 5 relances ; réglage proposé → toujours en relance.

Console tmux, si tu l'utilises : `sudo systemctl restart dig-orch-console`.

## Vérifications et limites

- Lecture seule : base d'état, journaux de sessions, journal systemd, configuration sans secret, labels et descriptions GitHub.
- Non vérifié : l'état du quota entre deux sessions (il n'est mesuré que pendant une session) et le solde des crédits OpenAI.
- Aucun changement du jeu, des données joueurs, de `/opt`, des labels ou des plafonds.
- Changelog joueur, annonce Bientôt, Recette UX : sans objet (outil interne). API IA : aucun appel.
- Classement : après lancement.

## Choix faits seul

- Remettre les 4 tickets en file sans attendre : ton GO est écrit dans chacun, et la commande est réversible.
- Ne pas relever de plafond : aucun n'est atteint.
- Ne pas déployer : l'outil s'exécute depuis `develop`.

## Décision demandée

Aucune décision utilisateur nécessaire.

## Reste à réaliser

- Faire reconnaître le label « à faire » par DIGORCH lui-même : modification de `/opt`, à joindre à l'installation de #101.
- Alerte externe si le superviseur s'éteint : elle n'existe pas ; ticket à créer si tu la veux.

## Livraison et contrôles

- Branche `fix/268-file-nocturne`, SHA sur `develop` : `8a88a57`. Non déployé : aucun fichier du jeu ne change.
- Tests locaux : profil STANDARD, 7/363 fichiers, 71/71 verts en 25 s, exécutés une fois puis preuve réutilisée (arbre `3997f82c4b76`).
- GitHub Actions : success sur la branche (https://github.com/ReC82/Dig/actions/runs/52682606596) et sur develop (https://github.com/ReC82/Dig/actions/runs/52682613095).
- Version servie, inchangée : `58d5122`.
- Procédure de test : `node scripts/owner-status.js` ; un ticket livré qui porte encore « statut: à faire » apparaît dans la ligne « IGNORÉ PAR LA FILE ».

Nettoyage :

**Nettoyage fin de ticket #268** : 1 élément(s) supprimé(s) (352.8 Mo) · libre 19.41 Go → 19.75 Go · conservés 0 · échecs 0
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-268 (352.8 Mo)
