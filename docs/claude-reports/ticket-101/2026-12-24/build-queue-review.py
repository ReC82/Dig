#!/usr/bin/env python3
"""#101 (24/12/2026) — recalcule la revue de file DIGORCH à partir de l'état ACTUEL, en lecture seule.

Remplace l'inventaire figé du 05/12 (queue-review-2026-12-05.json, périmé : ne jamais l'appliquer).
Pour chaque ticket WAITING_OWNER, vérifie dans git que le SHA déclaré est réellement servi en production :
- SHA ancêtre de la version servie                         → WAITING_OWNER, deployed_sha = ce SHA ;
- SHA en avance sur la production mais seulement par docs/ → WAITING_OWNER, deployed_sha = base commune
  (cas normal : commit de rapport intégré après le déploiement) ;
- sinon (code non servi, SHA inconnu)                      → NON inclus : listé « à revoir » (sortie d'erreur),
  aucune décision automatique.
BLOCKED / FAILED sont repris (seul le label change de taxonomie). DONE, READY, RUNNING et
SUSPENDED ne sont jamais inclus (tickets fermés, aucun label à changer, session en cours, ou mis de côté).

Usage : build-queue-review.py --db STATE.db --repo DEPOT_GIT --served SHA [--out FICHIER.json]
N'écrit rien d'autre que --out. N'appelle ni GitHub ni SMTP.
"""
import argparse, json, sqlite3, subprocess, sys


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)


def served_sha_for(repo, sha, served):
    if not sha or git(repo, "cat-file", "-e", f"{sha}^{{commit}}").returncode:
        return None, "SHA inconnu du dépôt"
    if git(repo, "merge-base", "--is-ancestor", sha, served).returncode == 0:
        return sha, "servi"
    base = git(repo, "merge-base", sha, served).stdout.strip()
    if not base:
        return None, "aucune base commune avec la production"
    files = [f for f in git(repo, "diff", "--name-only", base, sha).stdout.split() if f]
    if files and all(f.startswith("docs/") for f in files):
        return base[:7], "servi (seuls des docs/ en plus)"
    return None, f"code non servi ({len(files)} fichier(s) hors production)"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--repo", required=True)
    ap.add_argument("--served", required=True, help="SHA servi (/api/version)")
    ap.add_argument("--out")
    a = ap.parse_args()
    served = a.served.split("+")[-1]
    con = sqlite3.connect(f"file:{a.db}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    cols = {r[1] for r in con.execute("pragma table_info(tasks)")}
    plan, review = {}, []
    for t in con.execute("select * from tasks order by issue"):
        n, st = t["issue"], t["status"]
        if st == "WAITING_OWNER":
            sha = (t["deployed_sha"] if "deployed_sha" in cols and t["deployed_sha"] else t["commit_sha"]) or ""
            got, why = served_sha_for(a.repo, sha.strip()[:40], served)
            if got:
                plan[str(n)] = {"status": "WAITING_OWNER", "deployed_sha": got[:7]}
            else:
                review.append(f"#{n} WAITING_OWNER sha={sha or '∅'} : {why} — à décider (BLOCKED avec owner_action, "
                              f"ou READY) ; non inclus")
        elif st in ("BLOCKED", "FAILED"):
            plan[str(n)] = {"status": "BLOCKED" if st == "FAILED" else st}
    text = json.dumps(plan, ensure_ascii=False, indent=1)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    else:
        print(text)
    counts = {}
    for v in plan.values():
        counts[v["status"]] = counts.get(v["status"], 0) + 1
    print(f"Revue calculée (version servie {served}) : {counts} ; à revoir : {len(review)}", file=sys.stderr)
    for line in review:
        print("  " + line, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
