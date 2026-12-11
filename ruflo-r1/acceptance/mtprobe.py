# Read-only Mailtrap probe: inbound folders/inboxes/messages and webhooks. Prints ids, names, subjects, statuses only.
import json, sys, urllib.request, urllib.error
env = {}
for l in open(sys.argv[1]):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
B = f"https://mailtrap.io/api/accounts/{env['MAILTRAP_ACCOUNT_ID']}"
def get(p):
    r = urllib.request.Request((p if p.startswith("http") else B + p), headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"], "Accept": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return f.status, json.load(f)
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace")
SAFE = ("id","name","email","email_address","address","subject","from","from_email","to_email","created_at","sent_at","status","url","webhook_type","active","is_active","events","inbox_id","message_id","last_delivery","state")
def show(x, d=0):
    if isinstance(x, dict): return {k: (show(v, d+1) if isinstance(v,(dict,list)) else v) for k, v in x.items() if k in SAFE or isinstance(v,(dict,list)) and k in ("data","inboxes","webhooks","messages","webhook")}
    if isinstance(x, list): return [show(i, d+1) for i in x[:10]]
    return x
for p in sys.argv[2:]:
    s, j = get(p); print(p, s, json.dumps(show(j) if not isinstance(j, str) else j)[:1500])
