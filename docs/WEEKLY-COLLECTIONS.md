# Collections de la semaine — préparation anticipée et autonomie (#48)

Décisions du propriétaire : GO permanent de publication automatique (05/12/2026, issuecomment-7437490317) ;
autonomie complète et horizon glissant (25/12/2026, issuecomment-8067443497). Ne jamais redemander une
autorisation par semaine. Ce GO couvre les collections **hebdomadaires** seulement (pas les événements mensuels #56).

## Chaîne (rien à cliquer)

1. **Contenu** : `server/content/weekly-collections/<année>-w<NN>-<sujet>.json` (7 objets) +
   `server/content/seasons/<année>-w<NN>-<sujet>.json` (nom et accroche du thème, `preferredWeek`).
2. **Illustrations IA** (#154, crédits disponibles, une image par appel, ≤ 2 essais par objet) :
   `DB_FILE=$D/travail.sqlite node tools/collections/generate-weekly-image.js <pack.json>` →
   `art/collections/weekly/<semaine>/<objet>-<sha>.webp` + `provenance.json` (coût, modèle, contrôles). Arrêt du lot sur
   crédits épuisés / 401 / 403 / 429 (code 4) : garder l'emoji, signaler une fois, reprendre plus tard. Jamais de
   semaine bloquée faute d'image.
3. **Serveur** (`server/weeklyCollectionsAuto.js`, passe au démarrage puis toutes les 10 min) : contrôle du pack,
   publication ciblée à J-21 avec ses images, rattachement à la semaine ISO (visible à la rotation du lundi 00:00 UTC),
   archives ensuite. Une série déjà publiée sans image reçoit l'image appliquée au brouillon dans le panel ou préparée
   hors ligne (publication « image seule », une fois par image ; un retour à l'emoji n'est jamais annulé ; un brouillon
   modifié autrement reste au propriétaire). Retrait / retour arrière dans le panel : jamais rejoué.
4. **Horizon** : `node tools/collections/check-weekly-packs.js` (contrôles + horizon). Objectif : au moins **4** semaines
   suivantes prêtes ; sous **6**, la tâche planifiée `.github/workflows/weekly-collections-horizon.yml` (chaque jour, sur
   `main`) ouvre un ticket `[P1][Auto] Collections de la semaine …` (`agent:auto`, `P1`, `priority:P1`,
   `statut: à faire`) pour DIGORCH, un seul à la fois (`tools/collections/horizon-ticket.sh`). Premier déclenchement
   attendu avec les packs actuels (W08 au plus loin) : **18/01/2027** (horizon 5). Contrôle sans ticket : Actions →
   « Horizon des collections de la semaine » → Run workflow avec une date simulée (simulation forcée, rien n'est créé).
   Prise en file vérifiée sur le superviseur installé et la version préparée #101 (rapport #48-J).
   Le calendrier admin (Ligues & Saisons → 📅) affiche la même ligne « Horizon ».

## Règles de contenu

- Un objet par jour, du lundi au dimanche ; chacun inspiré d'**un événement historique réel à la date exacte**
  (jour + mois, toute année), fait documenté et consensuel (sciences, exploration, inventions, culture, sport, nature,
  espace ; ni guerre, ni catastrophe, ni sujet clivant).
- Ton humoristique, tutoiement, clin d'œil à la mine (`stories`) ; contexte strictement factuel commençant par la date
  (`context`) ; FR/EN/NL/ES ; aucune balise.
- Source HTTPS directe **vérifiée** (code 200 et date présente sur la page), `sourceTitle` « Wikipedia — … ».
- Gabarit : 1 légendaire, 1 rare, 0 épique, au moins 2 communs et 2 peu communs ; barème « chance croissante »
  appliqué par le serveur (ne rien inventer) ; récompenses, classement, ligues et points inchangés ; tous les objets
  trouvables toute la semaine.
- Aucun doublon : identifiants, sources, thèmes, séries ; pas le même événement / la même personne qu'un souvenir
  mensuel (`server/content/events/`) ou qu'une autre semaine. Noms de thème inédits (clé de nom `seasonThemes.nameKey`).
- Ne jamais republier un contenu retiré ni activer un pack non conforme (refusé et signalé ⛔ dans le calendrier).

## Préparer les semaines suivantes (ticket automatique)

1. `node tools/collections/check-weekly-packs.js` → semaines manquantes.
2. Rédiger au moins 8 semaines (packs + thèmes), vérifier chaque source, relancer le contrôle (code 0).
3. Générer les illustrations (étape 2), les vérifier à taille réelle.
4. `npm test`, livraison et déploiement ordinaires (#139) ; la publication suit seule à J-21.
