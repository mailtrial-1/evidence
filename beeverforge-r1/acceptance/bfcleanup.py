# Removes beeverforge-r1 teardown leftovers: Mailtrap webhook 5912 and the demo sending domain inbound-mailtrap.io. Prints ids/statuses only.
import json, os, urllib.request
env = {}
for l in open(os.path.expanduser("~/accept-beeverforge-r1/.env")):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
def call(u, m="GET"):
    r = urllib.request.Request(u, method=m, headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"]})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: b = f.read(); return f.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, None
print("delete webhook 5912", call("https://mailtrap.io/api/webhooks/5912", "DELETE")[0])
acct = env["MAILTRAP_ACCOUNT_ID"]
_, d = call(f"https://mailtrap.io/api/accounts/{acct}/sending_domains")
for x in (d.get("data", d) if isinstance(d, dict) else d):
    if x.get("domain_name") == "inbound-mailtrap.io":
        print("delete domain", x["id"], x["domain_name"], call(f"https://mailtrap.io/api/accounts/{acct}/sending_domains/{x['id']}", "DELETE")[0])
