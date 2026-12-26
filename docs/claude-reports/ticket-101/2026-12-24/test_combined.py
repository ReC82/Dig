# #101 (24/12/2026) — contrôle hors ligne du code COMBINÉ #101 + #139 + #154, tel qu'il sera installé.
# Usage : python3 -I test_combined.py <dossier contenant lqorch.py, session_prompt.md, instance.env corrigés>
# Charge lqorch.py avec les VALEURS de l'instance.env corrigé (lues par bash), un état temporaire, un faux
# GitHub et un faux SMTP : aucun e-mail, aucun label réel, rien sous /opt ni dans l'état réel.
import importlib.util, json, os, subprocess, sys, tempfile, urllib.parse

SRC = os.path.abspath(sys.argv[1])
TMP = tempfile.mkdtemp(prefix="dig-session-101-combined-")
env = subprocess.run(["bash", "-c", f'set -a; . "{SRC}/instance.env"; set +a; env -0'],
                     capture_output=True, check=True).stdout.split(b"\0")
for kv in env:
    k, _, v = kv.decode().partition("=")
    if k.startswith("LQ_"):
        os.environ[k] = v
os.environ.update(LQ_STATE_DIR=f"{TMP}/state", LQ_NOTIFY_SMTP_ENV=f"{TMP}/fake-smtp.env", LQ_SHARED_USAGE_DBS="")
os.makedirs(f"{TMP}/state")
open(f"{TMP}/fake-smtp.env", "w").write("# faux\n")
spec = importlib.util.spec_from_file_location("lq", f"{SRC}/lqorch.py")
L = importlib.util.module_from_spec(spec)
spec.loader.exec_module(L)
SENT, LABELS, FAILS, ISSUES, COMMENTS = [], {}, [], [], []
L.send_mail = lambda subject, body, an="", a="": SENT.append(subject)
L.gh_json = lambda path: {"labels": [{"name": x} for x in sorted(LABELS.get(int(path.rsplit("/", 1)[1]), set()))]}


def gh_call(*args):
    method, path = args[1], args[2]
    n = int(path.split("/issues/")[1].split("/")[0])
    if method == "DELETE":
        LABELS.setdefault(n, set()).discard(urllib.parse.unquote(path.rsplit("/", 1)[1]))
    else:
        LABELS.setdefault(n, set()).add(args[-1].split("=", 1)[1])
    return True


L.gh_call = gh_call
L.gh_list = lambda url: (ISSUES if "issues?" in url else COMMENTS if "comments" in url else [])
L.issue_state = lambda n: ("open", "")
L.served_versions = lambda: [(u, "1.0.0+aaaaaaa") for u in L.DEPLOY_CHECK_URLS]


def ok(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond:
        FAILS.append(msg)


def issue(n, labels):
    LABELS[n] = set(labels)
    return {"number": n, "title": f"t{n}", "body": "", "labels": [{"name": x} for x in labels]}


con = L.db()
# Configuration effective
ok("backlog:concept" in L.HOLD_LABELS, "#139 : backlog:concept fait partie des labels de mise de côté")
ok(L.STATUS_LABELS["WAITING_OWNER"] == "statut: déployé — à tester", "#101 : WAITING_OWNER = « déployé — à tester »")
ok(L.STATUS_LABELS["BLOCKED"] == "statut: bloqué — décision propriétaire", "#101 : BLOCKED = « bloqué — décision propriétaire »")
ok(L.STATUS_LABELS["FAILED"] == "statut: bloqué — technique", "24/12 : FAILED = « bloqué — technique » (échecs répétés)")
ok(L.DEPLOY_GATE and L.NOTIFY_START, "#101 : contrôle de livraison et e-mail de prise en charge actifs")
ok("statut: en attente de validation" in L.LEGACY_STATUS_LABELS, "#101 : ancien label reconnu (migration)")

# #139 : concept + labels contradictoires → SUSPENDED, jamais choisi
ISSUES[:] = [issue(200, ["P1", "agent:auto"]),
             issue(159, ["backlog:concept", "agent:auto", "P0", "statut: à faire"]),
             issue(999, ["backlog:concept", "priority:P0", "agent:auto"])]
L.sync_github(con)
st = lambda n: L.task(con, n)["status"]
ok(st(159) == "SUSPENDED" and st(999) == "SUSPENDED", "#139 : concept SUSPENDED malgré agent:auto / P0 / « à faire »")
L.update_task(con, 200, status="WAITING_OWNER", commit_sha="aaaaaaa")
nt = L.next_task(con)
ok(nt is None or nt["issue"] not in (159, 999), "#139 : next_task ne choisit jamais un concept")
mails = len(SENT)
COMMENTS[:] = [{"id": 10, "issue_url": "https://api.github.com/repos/ReC82/Dig/issues/159", "body": "GO ?",
                "author_association": "OWNER", "created_at": "2099-01-01T00:00:00Z", "html_url": "u"}]
L.scan_replies(con)
ok(st(159) == "SUSPENDED", "#139 : un commentaire du propriétaire ne réveille pas un concept")
ok(len(SENT) == mails, "#139/#101 : aucun e-mail pour une mise de côté ni un commentaire sur un concept")
ok(not any(x.startswith("statut: ") and x != "statut: à faire" for x in LABELS[159]),
   "#139 : aucun label de statut DIGORCH ajouté au concept")
ISSUES[:] = [issue(200, ["P1", "agent:auto"]), issue(159, ["P1", "agent:auto"])]
L.sync_github(con)
ok(st(159) == "READY", "#139 : label retiré → READY")

# Revue de file : relabel ne déplace pas gh_since (commentaire récent non perdu) et n'envoie rien
L.update_task(con, 200, status="WAITING_OWNER", gh_since="2026-12-01T00:00:00Z")
plan = f"{TMP}/plan.json"
open(plan, "w").write(json.dumps({"200": {"status": "WAITING_OWNER", "deployed_sha": "aaaaaaa"}}))
mails = len(SENT)
L.cmd_relabel(con, type("A", (), {"file": plan, "apply": True})())
t = L.task(con, 200)
ok(t["gh_since"] == "2026-12-01T00:00:00Z", "24/12 : relabel garde gh_since (commentaire du propriétaire non ignoré)")
ok("statut: déployé — à tester" in LABELS[200], "relabel : label « déployé — à tester » posé")
ok(len(SENT) == mails, "relabel : aucun e-mail")
COMMENTS[:] = [{"id": 11, "issue_url": "https://api.github.com/repos/ReC82/Dig/issues/200", "body": "retour",
                "author_association": "OWNER", "created_at": "2026-12-10T00:00:00Z", "html_url": "u2"}]
L.scan_replies(con)
ok(st(200) == "READY", "commentaire posté avant la revue toujours détecté → READY")

# #197 : un titre renommé suit GitHub sans relance, sans e-mail, sans changer l'ordre ni la date d'attente
L.update_task(con, 200, status="WAITING_OWNER", gh_since="2026-12-11T00:00:00Z")
COMMENTS[:] = []
before, mails = dict(L.task(con, 200)), len(SENT)
renamed = issue(200, ["P1", "agent:auto", "statut: déployé — à tester"])
renamed["title"] = "[P1] Titre du travail actuel"
ISSUES[:] = [renamed, issue(159, ["P1", "agent:auto"])]
L.sync_github(con)
after = dict(L.task(con, 200))
ok(after["title"] == "[P1] Titre du travail actuel", "#197 : le nouveau titre est repris de GitHub")
ok(all(after[k] == before[k] for k in ("status", "priority", "gh_since", "attempts", "commit_sha")) and len(SENT) == mails,
   "#197 : titre changé → aucune relance, aucun e-mail, priorité et date d'attente inchangées")

# #197 : raccord « digorch status » vers la vue du dépôt, sans jamais casser la commande
import pathlib  # noqa: E402
base = pathlib.Path(TMP) / "repo"
(base / "scripts").mkdir(parents=True)
L.LAUNCH_DIR, L.WORKDIR, calls = base, pathlib.Path(TMP) / "none", []
answer = [0, "À ESSAYER : vue du dépôt"]
L.ro_run = lambda args, timeout=5: (calls.append(args), tuple(answer))[1]
L.os.geteuid = lambda: 1000
ok(L.owner_view() == "" and not calls, "#197 : script absent → rien d'affiché, rien lancé")
(base / "scripts" / "owner-status.js").write_text("// faux")
ok(L.owner_view() == answer[1] and calls[-1][-1] == "--embed", "#197 : vue du dépôt affichée")
answer[0] = 1
ok(L.owner_view() == "", "#197 : script en erreur → rien d'affiché")
answer[0], n = 0, len(calls)
L.os.geteuid = lambda: 0
ok(L.owner_view() == "" and len(calls) == n, "#197 : jamais exécuté en root")

# #154 : consigne
p = open(f"{SRC}/session_prompt.md", encoding="utf-8").read()
ok("images payantes hors du cadre #22" not in p, "#154 : ancienne interdiction « cadre #22 » retirée")
ok("cadre #154" in p and "recharge automatique" in p and "achat de crédit" in p,
   "#154 : cadre IA présent, achat de crédit et recharge automatique interdits")
ok("Direction artistique" not in p and "pierre C" in p and "legacy" in p, "#22 : DA pierre C et defaultLibrary legacy conservés")
ok("delivery" in p and "deployed_sha" in p and "en attente de validation" in p, "#101 : consigne de statut #101 présente")

subprocess.run(["rm", "-rf", TMP])
print(f"\n{'ÉCHEC' if FAILS else 'Tous les contrôles passent'} : {len(FAILS)} échec(s).")
sys.exit(1 if FAILS else 0)
