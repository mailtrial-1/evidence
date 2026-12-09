# Polls the trial's Mailtrap sending domain every 120 s until dns_verified, up to 3 h. Prints status only.
import json, os, time, urllib.request
env = {}
for l in open(os.path.expanduser("~/accept-beeverforge-r1/.env")):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
url = f"https://mailtrap.io/api/accounts/{env['MAILTRAP_ACCOUNT_ID']}/sending_domains"
end = time.time() + 3 * 3600
while time.time() < end:
    r = urllib.request.Request(url, headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"]})
    d = json.load(urllib.request.urlopen(r, timeout=30)); d = d.get("data", d) if isinstance(d, dict) else d
    x = next((x for x in d if x.get("domain_name") == f"{env['TRIAL_SLUG']}.{env['BASE_DOMAIN']}"), None)
    if x and x.get("dns_verified") and x.get("compliance_status") not in ("under_review", "unverified_dns", None):
        print(time.strftime("%H:%M:%S", time.gmtime()), "COMPLIANCE", x.get("compliance_status"), flush=True); break
    time.sleep(120)
else:
    print(time.strftime("%H:%M:%S", time.gmtime()), "still unverified after 3 h", flush=True)
