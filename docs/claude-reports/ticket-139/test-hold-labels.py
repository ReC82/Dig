import sys, importlib.util, json
path = sys.argv[1]
spec = importlib.util.spec_from_file_location("lq", path); lq = importlib.util.module_from_spec(spec); spec.loader.exec_module(lq)
calls = []
lq.set_status_label = lambda con, n, s: calls.append((n, s))
lq.gh_call = lambda *a, **k: True
lq.issue_state = lambda n: ("open", "")
lq.scan_replies = lambda con: None
lq.session_running = lambda con, n: False
def issues(labels159):
    out = []
    for n in (139, 154, 157, 158):
        out.append({"number": n, "title": f"t{n}", "body": "", "labels": [{"name": "P1"}, {"name": "agent:auto"}]})
    for n in (159, 160, 161):
        out.append({"number": n, "title": f"concept {n}", "body": "", "labels": [{"name": l} for l in labels159]})
    out.append({"number": 999, "title": "new concept", "body": "", "labels": [{"name": "backlog:concept"}, {"name": "agent:auto"}, {"name": "P0"}]})
    return out
con = lq.db()
def st(): return {r["issue"]: r["status"] for r in con.execute("select issue,status from tasks where issue in (154,159,160,161,999)")}
# 1) concept + contradictory labels (agent:auto, P0, statut: à faire)
lq.gh_list = lambda url: issues(["backlog:concept", "agent:auto", "P0", "statut: à faire"]) if "issues?" in url else []
lq.sync_github(con); print("after sync with label:", st())
for n in (139,154,157,158): con.execute("update tasks set status='WAITING_OWNER' where issue=?", (n,))
con.commit()
nt = lq.next_task(con); print("next_task:", nt["issue"] if nt else None)
# 2) owner removes label
lq.gh_list = lambda url: issues(["statut: à faire"]) if "issues?" in url else []
lq.sync_github(con); print("after label removed:", st())
print("HOLD_LABELS:", sorted(lq.HOLD_LABELS))
