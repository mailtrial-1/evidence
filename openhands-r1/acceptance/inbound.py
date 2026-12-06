# Does Mailtrap hold messages for the app's inbound inboxes? Prints subjects/counts only.
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
def get(url):
    r = urllib.request.Request(url, headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"]})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return f.status, json.load(f)
    except urllib.error.HTTPError as e: return e.code, e.read()[:300].decode(errors="replace")
fid = env["MAILTRAP_INBOUND_FOLDER_ID"]
s, inbs = get(f"https://mailtrap.io/api/inbound/folders/{fid}/inboxes")
print("inboxes:", s, inbs if s != 200 else [(i.get("id"), i.get("address") or i.get("email_address")) for i in (inbs.get("data", inbs) if isinstance(inbs, dict) else inbs)])
if s == 200:
    for i in (inbs.get("data", inbs) if isinstance(inbs, dict) else inbs):
        s2, msgs = get(f"https://mailtrap.io/api/inbound/inboxes/{i['id']}/messages")
        items = msgs.get("data", msgs) if isinstance(msgs, dict) else msgs
        print(" inbox", i["id"], "messages:", s2, [(m.get("subject"), m.get("created_at") or m.get("received_at")) for m in items] if s2 == 200 else items)
