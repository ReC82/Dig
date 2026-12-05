# Changelog joueur — « Quoi de neuf ? » (#102)

Chaque livraison qui change **réellement** ce que vivent les joueurs ajoute ici **une entrée par
sujet** : un fichier `<clé>.json` (la clé = le nom du fichier). Au démarrage du serveur, l'entrée
devient une annonce en brouillon ; elle n'est publiée qu'une fois le service en marche depuis
10 minutes (santé confirmée, pas de retour arrière) et pas avant `availableAt`. Ensuite elle
apparaît dans la cloche (section « Quoi de neuf ? ») et dans le récapitulatif unique du retour.

## Quand écrire une entrée

**Oui** : nouvelle fonctionnalité ou mécanique, saison, collection, événement, nouveaux objets,
bonus, changement d'économie ou de règle compétitive (ligues, classement), accessibilité importante,
correction d'un problème que des joueurs ont pu rencontrer.

**Non** (déclarer `Changelog-joueur: aucun (raison)` dans un message de commit) : refactorisation,
tests, migration interne, outil ou page admin, e-mails admin, réglage pas encore activé, contenu en
brouillon, essai non public. **Jamais** d'annonce pour un ticket ouvert, une PR non déployée, un
brouillon admin ou une collection préparée mais pas encore trouvable.

## Format

```json
{
  "key": "2026-12-05-installer-dig",
  "ticket": 96,
  "kind": "feature",
  "importance": "minor",
  "category": "update",
  "icon": "📲",
  "availableAt": "2026-12-05T18:47:00Z",
  "link": "help",
  "audience": "all",
  "titles":    { "fr": "…", "en": "…", "nl": "…", "es": "…" },
  "summaries": { "fr": "…", "en": "…", "nl": "…", "es": "…" }
}
```

- `kind` : **une seule** catégorie principale — `feature` (✨ nouveauté, contenu, règle) ou `fix`
  (🛠️ correction : « Le problème X est corrigé », sans détail technique).
- `importance` : `critical` (règle qui change le résultat d'un joueur, en tête), `major` (ouvre le
  récapitulatif une fois), `minor` (pastille seulement).
- `availableAt` (UTC, facultatif) : mise en service **réelle**. Absent = l'instant de publication
  (cas normal d'une nouvelle livraison). Dans le futur = annonce programmée (ex. début de saison).
- `link` : écran à ouvrir — `dig`, `upgrades`, `collection`, `daily`, `shop`, `season`, `profile`,
  `settings`, `help`, `news`.
- `audience` : `all` ou `registered` (fonction réservée aux comptes).
- `ticket` : interne, jamais affiché.
- Textes : FR obligatoire ; EN/NL/ES attendus (manquants = avertissement, le français est affiché).
  Titre ≤ 90 caractères, résumé 1 à 3 phrases ≤ 280, tutoiement. Interdits (refusés par le
  contrôle) : numéros de ticket, SHA, adresses web ou e-mail, jargon (« commit », « déploiement »,
  « API »…), HTML. Jamais de nom de joueur, de coût interne, de promesse de gain réel.

Corriger une entrée = modifier son fichier (le texte publié est mis à jour, l'état « lu » des
joueurs est conservé). Retirer une annonce erronée = « Dépublier » dans le panel (📰 Actualités).

Contrôle : `node scripts/check-player-changelog.js` (aussi lancé par la CI et `npm test`).
