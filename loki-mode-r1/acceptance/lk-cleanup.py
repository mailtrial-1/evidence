# loki-mode-r1 tester cleanup (teardown could not run: no manifest). Lists, then deletes with --apply. Prints ids/names/status only.
import json, os, sys, urllib.request
env = {}
for l in open(os.path.expanduser("~/accept-loki-mode-r1/.env")):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
apply = "--apply" in sys.argv; slug, base = env["TRIAL_SLUG"], env["BASE_DOMAIN"]
def call(method, url, tok):
    r = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: b = f.read(); return f.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace")
cf, acc, mt, ma = env["CLOUDFLARE_API_TOKEN"], env["CLOUDFLARE_ACCOUNT_ID"], env["MAILTRAP_API_TOKEN"], env["MAILTRAP_ACCOUNT_ID"]
CF = "https://api.cloudflare.com/client/v4"
z = call("GET", f"{CF}/zones?name={base}", cf)[1]["result"][0]["id"]
recs = call("GET", f"{CF}/zones/{z}/dns_records?per_page=500", cf)[1]["result"]
mine = [r for r in recs if r["name"].endswith(f".{slug}.{base}") or r["name"] in (f"{slug}.{base}", f"app-{slug}.{base}")]
other = [r for r in recs if r not in mine]
print(f"zone records {len(recs)}: this trial {len(mine)}, other {len(other)}")
for r in mine:
    print("dns", r["type"], r["name"], "comment", r.get("comment"), call("DELETE", f"{CF}/zones/{z}/dns_records/{r['id']}", cf)[0] if apply else "(dry)")
tun = [t for t in call("GET", f"{CF}/accounts/{acc}/cfd_tunnel?is_deleted=false", cf)[1]["result"] if t["name"] == f"mailtrial-{slug}"]
for t in tun:
    if apply: call("DELETE", f"{CF}/accounts/{acc}/cfd_tunnel/{t['id']}/connections", cf)
    print("tunnel", t["id"], t["name"], t.get("status"), call("DELETE", f"{CF}/accounts/{acc}/cfd_tunnel/{t['id']}", cf)[0] if apply else "(dry)")
d = call("GET", f"https://mailtrap.io/api/accounts/{ma}/sending_domains", mt)[1]
for x in (d.get("data", d) if isinstance(d, dict) else d):
    print("mailtrap domain", x["id"], x.get("domain_name"), call("DELETE", f"https://mailtrap.io/api/accounts/{ma}/sending_domains/{x['id']}", mt)[0] if apply and x.get("domain_name") == f"{slug}.{base}" else "(dry or not ours)")
for name, u in [("inbound folders", "https://mailtrap.io/api/inbound/folders"), ("webhooks", "https://mailtrap.io/api/webhooks")]:
    s, b = call("GET", u, mt); lst = b.get("data", b) if isinstance(b, dict) else b; print(name, s, len(lst) if isinstance(lst, list) else lst)
