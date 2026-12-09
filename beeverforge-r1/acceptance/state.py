# Shared-account state check: prints names/counts only, never secrets. Run in VM: python3 -I state.py <envfile>
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
def get(url, tok):
    r = urllib.request.Request(url, headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return json.load(f)
    except urllib.error.HTTPError as e: return {"_http": e.code, "_body": e.read()[:200].decode(errors="replace")}
cf, mt = env["CLOUDFLARE_API_TOKEN"], env["MAILTRAP_API_TOKEN"]
z = get("https://api.cloudflare.com/client/v4/zones?name=" + env["BASE_DOMAIN"], cf)
zid = z["result"][0]["id"]
recs = get(f"https://api.cloudflare.com/client/v4/zones/{zid}/dns_records?per_page=100", cf)["result"]
print("CF DNS records:", len(recs))
for r in recs: print("  ", r["type"], r["name"], "comment=", r.get("comment"))
t = get(f"https://api.cloudflare.com/client/v4/accounts/{env['CLOUDFLARE_ACCOUNT_ID']}/cfd_tunnel?is_deleted=false", cf)
print("CF tunnels:", [(x["name"], x["status"]) for x in t.get("result", [])])
d = get(f"https://mailtrap.io/api/accounts/{env['MAILTRAP_ACCOUNT_ID']}/sending_domains", mt)
dl = d.get("data", d) if isinstance(d, dict) else d
print("MT sending domains:", [(x.get("domain_name"), x.get("dns_verified"), x.get("compliance_status")) for x in (dl if isinstance(dl, list) else [])] if not (isinstance(d, dict) and "_http" in d) else d)
f = get("https://mailtrap.io/api/inbound/folders", mt)
print("MT inbound folders:", f if isinstance(f, dict) and "_http" in f else [(x.get("id"), x.get("name")) for x in (f.get("data", f) if isinstance(f, dict) else f)])
w = get("https://mailtrap.io/api/webhooks", mt)
print("MT webhooks:", w if isinstance(w, dict) and "_http" in w else [(x.get("id"), x.get("url")) for x in (w.get("data", w) if isinstance(w, dict) else w)])
