# Événements mensuels 2027 — estimation et maquette du workflow IA (#56-O)

> Réponse à la [proposition du propriétaire du 04/12/2026](https://github.com/ReC82/Dig/issues/56#issuecomment-7415328976).
> **Document de cadrage uniquement** : aucun appel IA, aucune génération, aucune donnée modifiée.
> Rien ne sera construit ni dépensé avant l'accord écrit du propriétaire sur le **budget**, le **plafond** et l'**étendue** (questions en fin de document).
>
> **Mise à jour #154 (19/12/2026)** : la question du budget IA est remplacée par la politique permanente (`docs/AI-API-POLICY.md` : appels autorisés pour une tâche approuvée, dans les crédits disponibles, avec garde-fou mensuel). Le chantier 2027 attend toujours son GO d'étendue et de publication.

## 1. Règles retenues (rappel des décisions du propriétaire)

| Règle | Source | Déjà vrai dans le code ? |
|---|---|---|
| 1 souvenir original par jour civil (28/29/30/31) | Novembre, Noël, commentaire du 04/12 | Oui pour Novembre (30) et Noël (31) ; `itemTarget` = nombre de jours |
| Chaque souvenir est **trouvable tout le mois**, quelle que soit sa date de référence | recette du 04/12 (7415237969) | **Oui, vérifié** : le tirage (`processSave`) ne filtre que `enabled`, `proposal`, `minDepth` et `dropFrom`. `ref_date` n'est qu'affichée dans « Pourquoi cet objet ? » |
| Mois civil entier, 00:01 (Bruxelles) → 1er du mois suivant 00:00 | décisions du 08/11 | Oui (`monthBounds`, `activeFor`) |
| Référence réelle précisément datée, texte amusant, « Pourquoi cet objet ? » 1-3 phrases, source HTTPS fiable, traductions | modèle de Novembre | Oui (fiches + `event-lore`, `safeSourceUrl`) |
| Ne jamais révéler les objets inconnus | #56-M | Oui (`publicView` masque nom, image, rareté) |
| Ne jamais toucher aux drops/possessions d'un événement actif sans approbation | 04/12 | Oui pour la publication (`publishProposals` exige `confirmRates`, refusé pour un objet trouvé) ; à garder pour « Régénérer » |
| Calendrier mensuel ≠ saison hebdomadaire (#48, 7 souvenirs lundi→dimanche) | 04/12 | Tables et contenus séparés ; contrôle de redondance éditoriale **à ajouter** |
| « Régénérer » au lieu de « Reset » | 04/12 | Aucun bouton « Reset » côté événements aujourd'hui |
| Images : facultatives, manuelles, depuis l'Atelier ; emoji en attendant | 04/12 | Oui (emoji par défaut, « Publier les images » = clic admin) |

## 2. Ce qui existe déjà et sera réutilisé

- **Calendrier annuel** (`proposeCalendar`) : fête du mois comme inspiration, échéance J-14, annonce J-7, état de chaque mois.
- **Propositions** (`proposal = 1`) : visibles dans l'admin, jamais tirées ni montrées aux joueurs ; `publishProposals` / `unpublishProposals`.
- **Révisions** (`monthly_event_revisions`) : chaque écriture crée une révision restaurable → base des « versions comparables » et de la « conservation de l'ancienne proposition ».
- **Explications** (`event-lore`, `contentChecks`, `loreReadiness`) : contrôle des 1-3 phrases, de la date et de la source HTTPS.
- **Appels IA texte** (`blockAi`/`badgeAi`) : modèle `gpt-5-mini`, coût calculé sur l'usage réel, journal `block_ai_calls`, plafond de dépense du panel (`aiSpendCap`), appel asynchrone avec état (contrainte nginx 60 s).

## 3. Calendrier 2027 à couvrir (12 mois, 365 souvenirs)

| Mois | Jours | Échéance J-14 | Inspiration détectée par le jeu (`holidays`/`IDEAS`) |
|---|---|---|---|
| Janvier | 31 | **18/12/2026** | Nouvel An |
| Février | 28 | 18/01 | Nouvel An chinois, Carnaval, Saint-Valentin |
| Mars | 31 | 15/02 | Pâques (28/03) |
| Avril | 30 | 18/03 | Poisson d'avril |
| Mai | 31 | 17/04 | Idées : fossiles, jardin souterrain |
| Juin | 30 | 18/05 | Fête de la musique |
| Juillet | 31 | 17/06 | Fête nationale belge |
| Août | 31 | 18/07 | Idées : Perséides, trésor des pirates |
| Septembre | 30 | 18/08 | Rentrée |
| Octobre | 31 | 17/09 | Halloween |
| Novembre | 30 | 18/10 | Idées : brouillard et lanternes (Novembre 2026 = « déterre l'Histoire ») |
| Décembre | 31 | 17/11 | Saint-Nicolas, Noël |

Décembre 2026 (Noël, 31/31) est **acquis et non concerné**.

## 4. Maquette du workflow (admin → 🎉 Événements → « Calendrier 2027 »)

### 4.1 Vue d'ensemble

```
┌ Calendrier des événements 2027 ─────────────────────────────────────────────────┐
│ Budget IA de ce chantier : 1,20 $ / 10,00 $ autorisés   Plafond du panel : actif │
│                                                                                  │
│ Mois      Thème (version)              Objets  Vérif.   État          Action     │
│ Janvier   🎆 Les vœux de la mine  (v2)  31/31   ✅ 31    Proposé       [Ouvrir]   │
│ Février   🏮 Lanternes & masques  (v1)  28/28   ⚠ 2      Proposé       [Ouvrir]   │
│ Mars      —                             0/31    —        À générer     [Préparer] │
│ …                                                                                │
│ ⚠ Mois manquant à moins de 14 jours : aucun (sinon bandeau rouge + rappel)      │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Fiche d'un mois — trois étapes, chacune validée par un humain

```
Janvier 2027 — 31 jours — début 01/01 00:01 (Bruxelles)

① Thème            🎆 Les vœux de la mine            v2 (v1 conservée)  [Comparer v1/v2]
                   Consigne libre : [ moins de fêtes, plus d'inventions datées … ]
                   [Régénérer le thème]   (≈ 0,01 $)

② Collection       31 souvenirs (1 par jour) · barème de novembre appliqué
   01-01  🎆 Bouchon du réveillon perdu   commun     Source ✅  Doublon ✅  Chronologie ✅
   01-07  📜 …                            rare       Source ⚠ lien mort          [☐]
   …
   [Régénérer la collection]  [Régénérer les objets cochés]   (≈ 0,15 $ / ≈ 0,01 $ l'objet)
   Consigne libre : [ … ]                Versions : v1 · v2 (actuelle)  [Comparer]

③ Simulation       Barème de novembre (30 j) : 5 commun 0,25 % · 9 peu-commun 0,15 %
                   · 9 rare 0,08 % · 5 épique 0,05 % dès 10 m · 2 légendaire 0,03 % dès 20 m
                   Joueur moyen (300 blocs/j, 50 m) : ≈ 8 souvenirs le 1er mois …
                   [Planifier pour le 01/01 00:01]  ← refusé tant qu'un ⚠ reste ouvert
```

- **Régénérer** crée une **nouvelle version candidate** ; l'ancienne reste consultable et restaurable. Rien n'est publié par une génération.
- **Événement actif ou déjà planifié** : « Régénérer » ne touche qu'à des **propositions** ; remplacer un objet publié, ses chances ou ses possessions reste interdit sans décision écrite du propriétaire (même règle que #56-N).
- **Planifier** = le bouton existant (`scheduleEvent` avec `confirmRates`), donc les mêmes contrôles.

### 4.3 Contrôles automatiques avant validation (sans IA, coût 0)

1. **Structure** : exactement 1 objet par jour du mois, dates `MM-JJ` toutes distinctes et valides (29/02 refusé en 2027).
2. **Sources** : URL HTTPS d'un domaine de la liste blanche (Wikipédia, Britannica, musées, archives, sites institutionnels), **vérifiée en ligne** (HTTP 200) par le serveur. Lien mort ou domaine inconnu → ⚠, publication bloquée.
3. **Chronologie** : la date citée dans « Pourquoi cet objet ? » doit correspondre au `ref_date` ; un événement postérieur à aujourd'hui est refusé.
4. **Doublons** : noms et références comparés à **tous** les objets existants (événements 2026, autres mois 2027, saisons hebdomadaires #48, Collection des origines) ; même référence ou nom trop proche → ⚠.
5. **Traductions** : FR/EN/NL/ES présentes (IT pilote via l'outil existant), longueurs maximales respectées.
6. **Contenu douteux** : tout objet que l'IA marque « incertain » ou dont la source ne mentionne pas la date reste en ⚠ ; **jamais publié automatiquement**.
7. **Redondance avec la saison hebdomadaire** : avertissement si le thème du mois reprend celui d'une saison de la même période.

### 4.4 Surveillance

- Bandeau admin et rappels existants (J-14, J-7, J-1) si un mois n'est pas planifié.
- Génération **asynchrone** avec état (« en cours », « terminée », « échec — relancer ») : un redémarrage ou un déploiement ne perd rien et ne facture rien deux fois (même mécanisme que `badgeAi`).
- Échec ou réponse invalide → nouvelle tentative manuelle, jamais de relance automatique en boucle.
- Aucune publication automatique : un mois non validé reste « sans événement » (le jeu reste jouable).

## 5. Estimation des coûts

Base de mesure : appels texte réels de la production (`gpt-5-mini`, 0,25 $/M jetons en entrée, 2 $/M en sortie, tarifs configurés) : 0,003 à 0,012 $ par appel. Une fiche mensuelle complète (31 objets FR/EN/NL/ES + explications) pèse environ 65 Ko de JSON, soit **≈ 25 000 jetons de sortie**, plus le raisonnement du modèle.

| Poste | Hypothèse | Coût estimé |
|---|---|---|
| Thème d'un mois | 1 appel, 3 propositions | ≈ 0,01 $ |
| Collection d'un mois | 4 appels de ~8 objets (fiche + explication + 4 langues) | ≈ 0,15 à 0,30 $ |
| Relecture IA facultative (chronologie/doublons) | 1 appel par mois | ≈ 0,05 $ |
| **12 mois de 2027, une passe** | | **≈ 2,50 à 4,50 $** |
| Régénérations (marge ×2) | | **≈ 5 à 9 $** |
| Vérification des liens | requêtes HTTP du serveur | 0 $ |
| **Images (facultatives, manuelles)** | 0,082 $ mesuré par image (Atelier) × 365 | ≈ 30 $ si tout est illustré — **hors de ce chantier** |

**Plafond proposé : 10 $ pour les textes de 2027**, plafond du panel activé pendant le chantier, aucune image.

**Alternative à 0 $ d'API** : comme pour Novembre et Noël, les sessions de développement rédigent les fiches dans des fichiers (`server/content/events/`, `event-lore/`, `event-proposals/`), importées en **propositions** au démarrage. Les mêmes contrôles de la section 4.3 s'appliquent. Inconvénient : pas de bouton « Régénérer » avec consigne libre dans l'admin ; chaque correction passe par une session.

## 6. Découpage proposé (après accord)

| Lot | Contenu | Coût IA | Classement |
|---|---|---|---|
| O1 | Contrôles automatiques 4.3 + vue « Calendrier 2027 » (sans IA) | 0 $ | Après lancement |
| O2 | Janvier 2027 en **propositions** (urgent : échéance 18/12), par l'alternative à 0 $ ou par O3 | 0 $ ou ≈ 0,30 $ | Après lancement, mais à J-14 |
| O3 | Génération dans l'admin : thème / collection / objets cochés, consigne libre, versions comparables | ≈ 5-9 $ pour 2027 | Après lancement |
| O4 | Février → décembre 2027 générés en propositions, validés mois par mois | inclus O3 | Après lancement |

Aucun de ces lots ne bloque le MVP public : sans événement planifié, le jeu reste jouable.

## 7. Décisions demandées au propriétaire

1. **Budget et plafond** : autorisez-vous **10 $** de génération de textes pour tout 2027 (plafond du panel actif, aucune image) ? Recommandé : oui.
2. **Mode** : (a) génération dans l'admin avec « Régénérer » (O3), (b) fichiers rédigés par les sessions, à 0 $ (comme Novembre/Noël), ou (c) **b pour janvier tout de suite, puis a**. Recommandé : **c**.
3. **Étendue** : générer d'un coup les 12 mois en propositions, ou au plus 2-3 mois d'avance ? Recommandé : tous les **thèmes** maintenant, les **collections** 2 mois à l'avance (chaque mois relu à son échéance J-14).
4. **Barème** selon la longueur du mois : partir de celui de novembre (30 objets : 5 commun 0,25 %, 9 peu-commun 0,15 %, 9 rare 0,08 %, 5 épique 0,05 % dès 10 m, 2 légendaire 0,03 % dès 20 m), **+1 commun** pour 31 jours, **−2 communs** pour 28 jours ? Recommandé : oui (épiques et légendaires identiques chaque mois).
5. **Thème de janvier 2027** (échéance 18/12) : proposition « 🎆 Les vœux de la mine — inventions, premières et serments du mois de janvier » ; à remplacer librement.
