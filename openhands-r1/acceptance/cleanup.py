# Delete this trial's leftover tunnel(s) and Mailtrap sending domain(s) by name; prints ids/status only.
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
slug, base = env["TRIAL_SLUG"], env["BASE_DOMAIN"]
def call(method, url, tok):
    r = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as f:
            b = f.read(); return f.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace")
cf, mt, acct = env["CLOUDFLARE_API_TOKEN"], env["MAILTRAP_API_TOKEN"], env["CLOUDFLARE_ACCOUNT_ID"]
_, t = call("GET", f"https://api.cloudflare.com/client/v4/accounts/{acct}/cfd_tunnel?is_deleted=false&name=mailtrial-{slug}", cf)
for x in t.get("result", []):
    print("delete tunnel", x["name"], x["id"], call("DELETE", f"https://api.cloudflare.com/client/v4/accounts/{acct}/cfd_tunnel/{x['id']}?cascade=true", cf)[0])
_, d = call("GET", f"https://mailtrap.io/api/accounts/{env['MAILTRAP_ACCOUNT_ID']}/sending_domains", mt)
for x in (d.get("data", d) if isinstance(d, dict) else d):
    if x.get("domain_name") == f"{slug}.{base}":
        print("delete sending domain", x["domain_name"], x["id"], call("DELETE", f"https://mailtrap.io/api/accounts/{env['MAILTRAP_ACCOUNT_ID']}/sending_domains/{x['id']}", mt)[0])
