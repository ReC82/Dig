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
- `link` : écran à ouvrir — `dig`, `upgrades`, `collection`, `daily`, `shop`, `chests` (Boutique → 📦 Coffres), `season`, `profile`,
  `settings`, `help`, `news`.
- `audience` : `all` ou `registered` (fonction réservée aux comptes).
- `ticket` : interne, jamais affiché.
- Textes : FR obligatoire ; EN/NL/ES attendus (manquants = avertissement, le français est affiché).
  Titre ≤ 90 caractères, résumé 1 à 3 phrases ≤ 280, tutoiement. Interdits (refusés par le
  contrôle) : numéros de ticket, SHA, adresses web ou e-mail, jargon (« commit », « déploiement »,
  « API »…), HTML. Jamais de nom de joueur, de coût interne, de promesse de gain réel.

- `image` (facultatif) : **vignette** de l'annonce dans le fil de la cloche (#121) — chemin d'un fichier du jeu publié
  avec la version (`/assets/….webp|png`, vérifié par le contrôle). Réservée aux annonces **importantes** ou à un thème
  qui a déjà son visuel (village, œuf, runes, bombes, duels, échanges, cartes : `public/assets/news/v1/`,
  `public/assets/village/v1/`). Sans image : pictogramme de l'écran `link`, sinon l'emoji. **Jamais de génération d'image
  pour un microcorrectif** ; un nouveau thème illustré passe par `tools/news/generate-thumb.js` (une image par appel,
  journal de coût) puis `tools/news/process-thumbs.js`. Une image choisie dans le panel n'est pas écrasée si le fichier
  n'en déclare pas.

- `replacesSoon` (facultatif, nouveauté seulement) : clé (ou liste de clés) d'une annonce de l'onglet
  🔜 **Bientôt** que cette nouveauté livre (`soonKey` de `SOON_DECISIONS`, `server/news.js` ; clé inconnue =
  erreur du contrôle). Quand la nouveauté est publiée (service confirmé, `availableAt` atteint), l'annonce
  Bientôt est **archivée automatiquement** : la fonctionnalité passe de « Bientôt » à « Nouveautés » au bon
  moment, jamais avant. Exemple : `"replacesSoon": "runes"`.

## Onglet Bientôt (#121, décision du propriétaire du 17/12/2026)

Une fonctionnalité **autorisée par le propriétaire et en cours de développement** s'annonce dans 🔜 Bientôt :
ajouter une décision à `SOON_DECISIONS` (`server/news.js`) avec une `soonKey`, des textes courts FR/EN/NL/ES
au tutoiement, **sans date promise, montant, nom provisoire ni spoiler** (publiée une seule fois au démarrage).
Clés actuelles : `cartes-collection`, `boutique-ressources`, `runes`, `bombes-specialisees`,
`oeufs-creatures`, `village-evolutions`. À la livraison **réelle** pour les joueurs (pas une avant-première
privée, pas un drapeau OFF), l'entrée du changelog déclare `replacesSoon`. Une fonctionnalité activée plus
tard depuis le panel : « ✅ Livré → Nouveautés » ou « Archiver » sur l'annonce Bientôt. Jamais une
fonctionnalité déjà active dans Bientôt.

## Points « nouveau » et liens directs (#164, GO du propriétaire du 24/12/2026)

- `link` accepte aussi `skills` (Profil → Compétences, #160) et les sous-écrans de Collection : `inventory`, `monuments`, `eggs` (Objets spéciaux), `creatures`
  (Diglings / bestiaire), `trades` (Échanges), `grimoire` (Grimoire). Le bouton « Voir … » du récapitulatif et du fil y mène directement.
- Le récapitulatif « Quoi de neuf ? » met **à la une** la première nouveauté `major`/`critical` qui a une `image` (grande
  vignette + bouton direct) : une nouveauté importante d'un thème illustré gagne à déclarer son `image`.
- Une **nouvelle zone du jeu** (écran, onglet, bâtiment) réellement ouverte à tous reçoit aussi son point rouge « jamais
  consulté » : ajouter sa clé à `FEATURES` (`server/discovery.js` : palier de blocs, porte = accès PUBLIC, preuve en base
  facultative) et son chemin à `NODES` (`public/js/discover.js`), avec `data-disc-node` sur chaque menu parent et
  `DigDiscover.visit('<feuille>')` quand la destination est affichée. Jamais pour une fonction fermée, en test, pilote ou
  admin ; désactivable par fonctionnalité dans 📰 Actualités → 🔴 Points « nouveau ».

Corriger une entrée = modifier son fichier (le texte publié est mis à jour, l'état « lu » des
joueurs est conservé). Retirer une annonce erronée = « Dépublier » dans le panel (📰 Actualités).

Contrôle : `node scripts/check-player-changelog.js` (aussi lancé par la CI et `npm test`).
