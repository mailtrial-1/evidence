import json, os, sys, urllib.request, subprocess
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
def get(url, tok):
    r = urllib.request.Request(url, headers={"Authorization": "Bearer " + tok})
    with urllib.request.urlopen(r, timeout=30) as f: return json.load(f)
mt, cf = env["MAILTRAP_API_TOKEN"], env["CLOUDFLARE_API_TOKEN"]
m = json.load(open(os.path.expanduser("~/accept-openhands-r1/provision/openhands-r1.json")))
d = get(f"https://mailtrap.io/api/domains/{m['mailtrapSendingDomainId']}", mt)
print("domain:", d.get("domain_name"), "dns_verified:", d.get("dns_verified"), "compliance:", d.get("compliance_status"))
z = m["cloudflareZoneId"]
cfr = {(r["type"], r["name"]): r["content"] for r in get(f"https://api.cloudflare.com/client/v4/zones/{z}/dns_records?per_page=100", cf)["result"]}
for r in d.get("dns_records", []):
    name = r.get("name") or r.get("domain")
    full = name if name.endswith(env["BASE_DOMAIN"]) else f"{name}.{d['domain_name']}"
    c = cfr.get((r.get("type"), full)) or cfr.get((r.get("type"), name))
    print(f"- {r.get('type')} {name} -> {r.get('value')} | mailtrap status={r.get('status')} | cloudflare name match={'yes' if c else 'NO'} content match={c==r.get('value') if c else '-'}")
