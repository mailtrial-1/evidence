# Lists Mailtrap inbound inboxes in folder 5098 and their message counts/subjects. Never prints secrets.
import json, os, urllib.request
env = {}
for l in open(os.path.expanduser("~/accept-beeverforge-r1/.env")):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
def get(u):
    r = urllib.request.Request(u, headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"]})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return f.status, json.load(f)
    except urllib.error.HTTPError as e: return e.code, None
st, j = get("https://mailtrap.io/api/inbound/folders/5098/inboxes")
print("inboxes", st)
for ib in ((j or {}).get("data", j) if isinstance(j, dict) else (j or [])):
    s2, m = get(f"https://mailtrap.io/api/inbound/inboxes/{ib['id']}/messages")
    ml = (m or {}).get("data", m) if isinstance(m, dict) else (m or [])
    print(" ", ib.get("id"), ib.get("name"), "messages", s2, len(ml) if isinstance(ml, list) else ml)
    for x in (ml if isinstance(ml, list) else [])[:5]: print("    ", x.get("created_at") or x.get("received_at"), (x.get("subject") or "")[:60])
