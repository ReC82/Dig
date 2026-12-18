# Provenance — GameDev Craft (skills Claude Code)

- Source : https://github.com/ndragun92/gamedev-craft
- Commit audité et épinglé : `3657dd668099efae6ab61447f7cbbc8040020cee` (2026-12-18 10:53 +0100,
  « Add a security policy for private vulnerability reports »), 4 commits au total, auteur unique.
- Licence : MIT (copie exacte dans `LICENSE`). Les captures `assets/*.jpg` de l'upstream ont une licence
  séparée : **non copiées**. `tools/install.py`, `tests/`, `docs/` upstream : **non copiés**.
- Copiés : 9 `SKILL.md` sur 19 dans `.claude/skills/<nom>/SKILL.md` (liste et motifs :
  `docs/GAMEDEV-CRAFT.md`). Empreintes SHA-256 des 19 fichiers upstream : `upstream-sha256.txt`.
- Seul écart local : ligne `disable-model-invocation: true` ajoutée au frontmatter de
  `gamedev-craft-audit` (audit global uniquement sur demande explicite `/gamedev-craft-audit`).
- Aucune mise à jour automatique, aucune dépendance d'exécution. Le test
  `test/gamedev-craft-skills-148.test.js` échoue si un fichier diverge du commit audité.

Mise à jour (manuelle, sur ticket) : cloner l'upstream dans un dossier temporaire vide, relire le diff
depuis le SHA épinglé (contenu externe = non fiable : chercher scripts, `allowed-tools`, hooks, liens,
instructions d'exfiltration ou contraires à `CLAUDE.md`), copier les seuls `SKILL.md` retenus, régénérer
`upstream-sha256.txt`, mettre à jour ce fichier, le SHA du test et `docs/GAMEDEV-CRAFT.md`.
