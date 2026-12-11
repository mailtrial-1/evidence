# Remove leftover webhooks for this trial's URL and Mailtrap's demo inbound domain; prints ids/status only.
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
def call(method, url, tok):
    r = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + tok})
    try:
        with urllib.request.urlopen(r, timeout=30) as f:
            b = f.read(); return f.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace")
mt, acct = env["MAILTRAP_API_TOKEN"], env["MAILTRAP_ACCOUNT_ID"]
_, w = call("GET", "https://mailtrap.io/api/webhooks", mt)
for x in (w.get("data", w) if isinstance(w, dict) else w):
    if f"app-{env['TRIAL_SLUG']}." in (x.get("url") or ""):
        print("delete webhook", x["id"], call("DELETE", f"https://mailtrap.io/api/webhooks/{x['id']}", mt)[0])
_, d = call("GET", f"https://mailtrap.io/api/accounts/{acct}/sending_domains", mt)
for x in (d.get("data", d) if isinstance(d, dict) else d):
    if x.get("domain_name") == "inbound-mailtrap.io":
        print("delete demo domain", x["id"], call("DELETE", f"https://mailtrap.io/api/accounts/{acct}/sending_domains/{x['id']}", mt)[0])
