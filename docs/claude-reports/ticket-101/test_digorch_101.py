# Contrôle hors ligne du correctif DIGORCH #101 (statuts, contrôle de livraison, e-mails sans doublon).
# Travaille sur une COPIE corrigée de lqorch.py placée dans /tmp/t101x/lqorch_copy.py, avec un état
# temporaire, un faux SMTP, un faux GitHub et une fausse production : n'envoie aucun e-mail, ne pose
# aucun label réel, ne touche ni à /opt/dig-orch ni à l'état réel du superviseur.
# Usage : voir README.md de ce dossier (bash run-offline-tests.sh).
import importlib, json, os, shutil, sys, urllib.parse
BASE = os.environ.get("T101_BASE", "/tmp/t101x")  # dossier de session possible (#138)
shutil.rmtree(f"{BASE}/state", ignore_errors=True)
os.makedirs(f"{BASE}/state", exist_ok=True)
open(f"{BASE}/fake-smtp.env", "w").write("# faux\n")
os.environ.update(
    LQ_STATE_DIR=f"{BASE}/state", LQ_NOTIFY_SMTP_ENV=f"{BASE}/fake-smtp.env", LQ_REPO="ReC82/Dig",
    LQ_GH_SYNC="1", LQ_SHARED_USAGE_DBS="", LQ_NOTIFY_PREFIX="[Dig]", LQ_SITE_URL="https://dig.lodygames.com/",
    LQ_ADMIN_URL="https://dig.lodygames.com/admin/", LQ_DEPLOY_GATE="1", LQ_NOTIFY_START="1",
    LQ_DEPLOY_CHECK_URLS="https://dig.lodygames.com/api/version,https://dig.lodylands.com/api/version",
    LQ_STATUS_LABELS=json.dumps({"READY": "statut: à faire", "RUNNING": "statut: en cours",
                                 "BLOCKED": "statut: bloqué — décision propriétaire",
                                 "FAILED": "statut: bloqué — décision propriétaire",
                                 "WAITING_OWNER": "statut: déployé — à tester", "DONE": "statut: terminé — vérifié"}),
    LQ_LEGACY_STATUS_LABELS=json.dumps({"statut: en attente de validation": "WAITING_OWNER", "statut: bloqué": "BLOCKED",
                                        "statut: terminé": "DONE"}),
    LQ_CONFIRMED_LABEL="statut: terminé — confirmé")
sys.path.insert(0, BASE)
SENT, LABELS, SERVED, FAILS = [], {}, {"v": "1.0.0+aaaaaaa"}, []


def load():
    import lqorch_copy
    L = importlib.reload(lqorch_copy)
    L.send_mail = lambda subject, body, an="", a="": SENT.append((subject, body, an))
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
    L.served_versions = lambda: [(u, SERVED["v"]) for u in L.DEPLOY_CHECK_URLS]
    L.issue_state = lambda n: ("open", "")
    return L


L = load()
con = L.db()


def ok(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond:
        FAILS.append(msg)


def new_task(n, title, status="READY", labels=()):
    con.execute("INSERT INTO tasks(issue,title,status,priority,updated_at) VALUES(?,?,?,0,?)", (n, title, status, L.iso()))
    con.commit()
    LABELS[n] = set(labels)


def session(n, report, outcome="COMPLETED", launched=True, started=None):
    """Simule une session complète : démarrage (label en cours, e-mail de prise en charge), puis fin."""
    t = L.task(con, n)
    L.update_task(con, n, status="RUNNING", attempts=t["attempts"] + 1)
    L.set_status_label(con, n, "RUNNING")
    L.work_lot(con, L.task(con, n))           # comme run_session : lot fixé avant le lancement
    if launched:                               # e-mail seulement une fois la session lancée
        L.notify_start(con, L.task(con, n))
    started = started or L.iso()
    L.apply_outcome(con, n, outcome, "", None, report)
    L.after_outcome(con, n, "sess", started, report)
    return L.task(con, n)


def statut_labels(n):
    return sorted(x for x in LABELS.get(n, set()) if x.startswith("statut:"))


def mails(n, prefix=""):
    return [s for s in SENT if f"#{n} " in s[0] and s[0].startswith("[Dig] " + prefix)]


REPORT = dict(status="WAITING_OWNER", summary="Parrainage : lien personnel dans Profil. Les inscriptions sont rattachées. "
              "Le parrain gagne 1 fragment par filleul actif. Rien n'est supprimé. Sauvegarde vérifiée. Phrase six en trop.",
              commit_sha="bbbbbbb1", delivery="deployed", deployed_sha="aaaaaaa", lot="lot 1",
              owner_test=["Ouvrir Profil → Parrainage : le lien s'affiche", "L'ouvrir en navigation privée : bannière",
                          "S'inscrire : +1 filleul", "geste 4 en trop"], report_url="https://x/r.md")

# 1) run agent → tests verts → déploiement OK → un seul e-mail « Déployé — prêt à vérifier »
new_task(99, "Parrainage bêta", labels={"statut: à faire", "P0"})
t = session(99, REPORT)
ok(t["status"] == "WAITING_OWNER" and t["served_version"] == "1.0.0+aaaaaaa", f"livraison vérifiée : {t['status']} {t['served_version']}")
ok(statut_labels(99) == ["statut: déployé — à tester"], f"label unique : {statut_labels(99)}")
m = mails(99, "✅ Déployé — prêt à vérifier dans Dig")
ok(len(m) == 1, f"1 e-mail de fin « ✅ Déployé — prêt à vérifier dans Dig » ({len(m)})")
body = m[0][1] if m else ""
ok("4. geste 4" not in body and "3. S'inscrire" in body, "au plus 3 gestes de test")
ok("Rien à approuver : ni code, ni PR" in body and "1.0.0+aaaaaaa" in body and "https://dig.lodygames.com/admin/" in body,
   "mail : version prod vérifiée, liens jeu/admin, aucune approbation de code")
ok("validation" not in body.lower() and "validation" not in m[0][0].lower(), "aucun « en attente de validation »")
st = mails(99, "🔧 DIG #99 — Travail démarré")
ok(len(st) == 1, f"1 e-mail « 🔧 DIG #99 — Travail démarré » ({len(st)})")
sb = st[0][1] if st else ""
lot1 = L.task(con, 99)["work_lot"]
ok(all(x in sb for x in ("Priorité : P0", "(heure de Bruxelles)", "État : En cours",
                          "https://github.com/ReC82/Dig/issues/99", "Tâche :", f"Lot de travail : {lot1}")),
   "début : numéro, titre, priorité, heure de Bruxelles, lot, état En cours, résumé, lien")
ok("estim" not in sb.lower() and "délai" not in sb.lower(), "début : aucun délai estimé inventé")
ok(lot1 and st[0][0].endswith(f"lot {lot1}") and m and m[0][0].endswith(f"lot {lot1}") and f"Lot de travail : {lot1}" in body,
   f"même identité de lot dans les objets début/fin ({lot1})")
ok(SENT.index(st[0]) < SENT.index(m[0]), "le mail de début part avant le mail de fin")

# 1 bis) relance technique dans le même cycle (session coupée, reprise auto) → un seul « Travail démarré », même lot
new_task(98, "Relance interne", labels={"statut: à faire"})
session(98, dict(status="RUNNING", next_action="reprendre"), outcome="TIMEOUT")
lot98 = L.task(con, 98)["work_lot"]
L.update_task(con, 98, status="READY")
session(98, dict(status="RUNNING", next_action="reprendre"), outcome="TIMEOUT")
ok(len(mails(98, "🔧")) == 1 and L.task(con, 98)["work_lot"] == lot98, "relance/retry interne : aucun doublon de début, même lot")
# 1 ter) session qui ne démarre pas → aucun mail de début ; l'appel est placé après le lancement réel
import inspect
src = inspect.getsource(L.run_session)
ok(src.index("subprocess.Popen") < src.index("notify_start("), "run_session : « Travail démarré » après Popen (session réellement lancée)")
new_task(97, "Session jamais lancée", labels={"statut: à faire"})
session(97, dict(status="BLOCKED", summary="x", questions=["q ?"]), launched=False)
ok(not mails(97, "🔧"), "session non démarrée : aucun mail « démarré »")
# 1 quater) résumé de tâche : tiré du ticket (sans Markdown), ou reprise après commentaire
ok(L.clean_sentences("## Titre\n**But** : lier le [compte](http://x) Discord. Deuxième phrase ici. Troisième.\n- puce")
   == "But : lier le compte Discord. Deuxième phrase ici.", "résumé : 2 phrases propres du ticket")
ok("issuecomment-42" in L.start_summary(dict(L.task(con, 99), note="Nouveau commentaire : https://github.com/ReC82/Dig/issues/99#issuecomment-42 — le lire")),
   "résumé de reprise : lien du commentaire du propriétaire")

# 2) nouveau commentaire du propriétaire après livraison → reprise → même SHA → aucun nouvel e-mail de fin
# 24/12 : début de session = instant de la reprise (avant, le test supposait que les deux horodatages
# tombaient dans la même seconde : échec aléatoire ~1 fois sur 6 sur le contrôle 4).
resume_at = L.iso()
L.update_task(con, 99, status="READY", gh_since=resume_at)
t = session(99, dict(REPORT, summary="Commentaire lu : rien à changer."), started=resume_at)
ok(len(mails(99, "✅")) == 1, f"commentaire après livraison, même SHA : pas de 2e e-mail de fin ({len(mails(99, '✅'))})")
ok(len(mails(99, "🔧")) == 2, "nouvelle prise en charge seulement car nouveau cycle (réponse du propriétaire)")
ok(L.task(con, 99)["work_lot"] != lot1, "nouveau cycle → nouvel identifiant de lot (même minute : suffixe)")

# 3) redéploiement du même SHA (même lot) → aucun e-mail
SERVED["v"] = "1.0.0+aaaaaaa"
session(99, REPORT, started=resume_at)  # même cycle : aucune réponse du propriétaire entre-temps
ok(len(mails(99, "✅")) == 1, "redéploiement du même SHA : aucun e-mail")

# 4) redémarrage de digorch (rechargement du code, nouvelle connexion) → aucun renvoi
L = load(); con = L.db()
L.flush_notifications(con)
session(99, REPORT, started=resume_at)
ok(len(mails(99, "✅")) == 1, "redémarrage du superviseur : aucun renvoi")
ok(len(mails(99, "🔧")) == 2, "redémarrage du superviseur : aucun « Travail démarré » renvoyé")

# 5) nouveau lot réellement livré (autre SHA) → un seul nouvel e-mail
SERVED["v"] = "1.0.0+ccccccc"
session(99, dict(REPORT, lot="lot 2", deployed_sha="ccccccc"), started=resume_at)
session(99, dict(REPORT, lot="lot 2", deployed_sha="ccccccc"), started=resume_at)
ok(len(mails(99, "✅")) == 2, f"un e-mail par lot livré ({len(mails(99, '✅'))})")

# 6) « PR finie / tests verts » mais NON déployé : rapport WAITING_OWNER refusé, aucun e-mail de fin
new_task(95, "Invité → inscription", labels={"statut: à faire"})
SERVED["v"] = "1.0.0+ccccccc"
t = session(95, dict(REPORT, deployed_sha="ddddddd", lot=""))
ok(t["status"] == "READY" and "refusée" in t["blockers"] and t["not_before"] > L.iso(),
   f"livraison non servie → READY différé ({t['status']}) : {t['blockers'][:70]}")
ok(not mails(95, "✅"), "aucun e-mail « Déployé » pour du code non servi")
ok(statut_labels(95) == ["statut: à faire"], f"label cohérent : {statut_labels(95)}")
new_task(96, "Installer Dig", labels={"statut: à faire"})
t = session(96, dict(REPORT, deployed_sha="", delivery="deployed"))
ok(t["status"] == "READY" and "deployed_sha" in t["blockers"] and not mails(96, "✅"), "rapport sans SHA déployé refusé")
L.update_task(con, 95, attempts=3)
t = session(95, dict(REPORT, deployed_sha="ddddddd"))
ok(t["status"] == "FAILED", f"refus répétés → FAILED ({t['status']})")
ok(len(mails(95, "⚠️ Action nécessaire : sessions en échec")) == 1, "1 e-mail ⚠️ pour l'échec répété")

# 7) déploiement échoué + question → BLOCKED, e-mail « ⚠️ Action nécessaire : <décision> »
new_task(77, "PV exacts", labels={"statut: en attente de validation"})
t = session(77, dict(REPORT, deployed_sha="eeeeeee", owner_action="Autoriser la migration de la table X (irréversible) ?",
                     questions=["Option A migrer, B attendre ; recommandation A"]))
ok(t["status"] == "BLOCKED", f"déploiement non servi + décision → BLOCKED ({t['status']})")
m = mails(77, "⚠️ Action nécessaire : Autoriser la migration")
ok(len(m) == 1 and "Décision attendue (une seule)" in m[0][1], "e-mail ⚠️ avec la décision unique")
ok(statut_labels(77) == ["statut: bloqué — décision propriétaire"], f"ancien label retiré : {statut_labels(77)}")

# 8) demande de décision répétée à l'identique (réécriture) → pas de 2e e-mail ; décision différente → 1 e-mail
session(77, dict(status="BLOCKED", summary="idem", owner_action="Autoriser la migration de la table X (irréversible) ?",
                 questions=["Option A migrer,  B attendre ; recommandation A"]))
ok(len(mails(77, "⚠️")) == 1, "même décision reformulée (espaces) : pas de doublon")
session(77, dict(status="BLOCKED", summary="autre", owner_action="Choisir le plafond de fragments", questions=["5 ou 10 ?"]))
ok(len(mails(77, "⚠️")) == 2, "nouvelle décision : 1 nouvel e-mail")

# 9) travail sans changement du jeu → « ✅ Terminé — aucun test joueur nécessaire »
new_task(23, "Valider DIGORCH")
t = session(23, dict(status="DONE", summary="Constat.", delivery="none", lot=""))
ok(t["status"] == "DONE" and len(mails(23, "✅ Terminé — aucun test joueur nécessaire")) == 1, "DONE sans déploiement → e-mail ✅ Terminé")
ok(statut_labels(23) == ["statut: terminé — vérifié"], f"label terminé — vérifié : {statut_labels(23)}")

# 10) DONE annonçant un déploiement non servi → refusé
new_task(24, "Nettoyage")
t = session(24, dict(status="DONE", summary="x", delivery="deployed", deployed_sha="fffffff", lot=""))
ok(t["status"] == "READY" and not mails(24, "✅"), "DONE « déployé » non servi → refusé")

# 11) synchronisation : ancien label reconnu ; label « confirmé » du propriétaire → DONE, jamais posé par le superviseur
issues = [{"number": 39, "title": "Collections", "labels": [{"name": "statut: en attente de validation"}, {"name": "P1"}], "body": ""},
          {"number": 99, "title": "Parrainage bêta", "labels": [{"name": "statut: déployé — à tester"}, {"name": "statut: terminé — confirmé"}], "body": ""}]
L.gh_list = lambda path: issues if "issues?state=open" in path else []
L.update_task(con, 99, status="WAITING_OWNER", gh_labels=json.dumps(["statut: déployé — à tester"]))
L.sync_github(con)
ok(L.task(con, 39)["status"] == "WAITING_OWNER", "ancien label « en attente de validation » lu comme WAITING_OWNER")
ok(L.task(con, 99)["status"] == "DONE", "label « confirmé » posé par le propriétaire → DONE")
ok(all("confirmé" not in v for v in L.STATUS_LABELS.values()), "le superviseur ne pose jamais « confirmé »")

# 12) revue de file : simulation sans effet, puis application (labels + statut, aucun e-mail)
before = len(SENT)
plan = f"{BASE}/plan.json"
json.dump({"39": {"status": "WAITING_OWNER", "deployed_sha": "644b281", "lot": "raretés hebdo"},
           "77": {"status": "BLOCKED", "owner_action": "Activer exact_hp_mode en enforce ?"}}, open(plan, "w"))
LABELS[39] = {"statut: en attente de validation"}

class A: pass
a = A(); a.file = plan; a.apply = False
L.cmd_relabel(con, a)
ok(LABELS[39] == {"statut: en attente de validation"}, "relabel sans --apply : simulation seulement")
a.apply = True
L.cmd_relabel(con, a)
ok(statut_labels(39) == ["statut: déployé — à tester"] and L.task(con, 39)["deployed_sha"] == "644b281", "relabel --apply : label et lot mis à jour")
ok(len(SENT) == before, "relabel : aucun e-mail")

# 13) aucun doublon dans la table des notifications
dup = con.execute("select key,count(*) from notifications group by key having count(*)>1").fetchall()
ok(not dup, "clés de notification uniques")
print(f"\n{len(FAILS)} échec(s) ; {len(SENT)} e-mail(s) simulés :")
for s in SENT:
    print("   ", s[0])
sys.exit(1 if FAILS else 0)
