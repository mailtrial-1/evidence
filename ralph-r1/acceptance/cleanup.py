# Tester cleanup after item 18: removes what ralph-r1's teardown left. Only resources tagged or named for this
# trial, plus Mailtrap's demo inbound domain. Prints names, ids and HTTP status only, never secrets.
# Run in VM (stack stopped first): python3 -I cleanup.py ~/accept-ralph-r1/.env
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
slug = env["TRIAL_SLUG"]; tag = f"mailtrial:{slug}"
def call(method, url, tok):
    r = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as f:
            b = f.read(); return f.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace")
cf, mt, cfa, mta = env["CLOUDFLARE_API_TOKEN"], env["MAILTRAP_API_TOKEN"], env["CLOUDFLARE_ACCOUNT_ID"], env["MAILTRAP_ACCOUNT_ID"]
CF = "https://api.cloudflare.com/client/v4"
# Mailtrap webhooks for this trial's URL
_, w = call("GET", "https://mailtrap.io/api/webhooks", mt)
for x in (w.get("data", w) if isinstance(w, dict) else w):
    if f"app-{slug}." in (x.get("url") or ""):
        print("delete webhook", x["id"], call("DELETE", f"https://mailtrap.io/api/webhooks/{x['id']}", mt)[0])
# Mailtrap sending domains: this trial's and the demo inbound domain
_, d = call("GET", f"https://mailtrap.io/api/accounts/{mta}/sending_domains", mt)
for x in (d.get("data", d) if isinstance(d, dict) else d):
    if x.get("domain_name") in (f"{slug}.{env['BASE_DOMAIN']}", "inbound-mailtrap.io"):
        print("delete sending domain", x["domain_name"], x["id"], call("DELETE", f"https://mailtrap.io/api/accounts/{mta}/sending_domains/{x['id']}", mt)[0])
# Cloudflare DNS records tagged for this trial
_, z = call("GET", f"{CF}/zones?name={env['BASE_DOMAIN']}", cf); zid = z["result"][0]["id"]
_, recs = call("GET", f"{CF}/zones/{zid}/dns_records?per_page=100", cf)
for r in recs["result"]:
    if r.get("comment") == tag:
        print("delete dns", r["type"], r["name"], call("DELETE", f"{CF}/zones/{zid}/dns_records/{r['id']}", cf)[0])
# Cloudflare tunnel named for this trial (clear stale connections first)
_, t = call("GET", f"{CF}/accounts/{cfa}/cfd_tunnel?is_deleted=false&name=mailtrial-{slug}", cf)
for x in t.get("result", []):
    print("tunnel connections cleanup", x["name"], call("DELETE", f"{CF}/accounts/{cfa}/cfd_tunnel/{x['id']}/connections", cf)[0])
    print("delete tunnel", x["name"], x["id"], call("DELETE", f"{CF}/accounts/{cfa}/cfd_tunnel/{x['id']}", cf)[0])
