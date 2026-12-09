# Restores the values provision wrote to ~/accept-beeverforge-r1/.env (wiped by the tester's make-env re-run),
# fetching the tunnel token from Cloudflare as provision does, and deletes the stray inbound folder the app
# created while MAILTRAP_INBOUND_FOLDER was empty. Prints names and statuses only.
import json, os, re, sys, urllib.request
P = os.path.expanduser("~/accept-beeverforge-r1/.env")
env = {}
for l in open(P):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
m = json.load(open(os.path.expanduser("~/accept-beeverforge-r1/provision/beeverforge-r1.json")))
def call(url, tok, method="GET"):
    r = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + tok})
    with urllib.request.urlopen(r, timeout=30) as f:
        b = f.read(); return f.status, (json.loads(b) if b else None)
_, t = call(f"https://api.cloudflare.com/client/v4/accounts/{env['CLOUDFLARE_ACCOUNT_ID']}/cfd_tunnel/{m['tunnel_id']}/token", env["CLOUDFLARE_API_TOKEN"])
host = f"app-{env['TRIAL_SLUG']}.{env['BASE_DOMAIN']}"
vals = {"TUNNEL_TOKEN": t["result"], "PUBLIC_BASE_URL": f"https://{host}",
        "MAIL_FROM_DOMAIN": m["sending_domain_name"], "MAILTRAP_INBOUND_FOLDER": f"mailtrial-{env['TRIAL_SLUG']}",
        "MAILTRAP_WEBHOOK_SECRET": ""}
s = open(P).read()
for k, v in vals.items():
    s = re.sub(rf"^{k}=.*$", f"{k}={v}", s, flags=re.M) if re.search(rf"^{k}=", s, re.M) else s + f"{k}={v}\n"
open(P, "w").write(s); os.chmod(P, 0o600)
for k, v in vals.items(): print(k, "<set>" if v else "<empty>")
if len(sys.argv) > 1:
    fid = sys.argv[1]
    st, _ = call(f"https://mailtrap.io/api/inbound/folders/{fid}", env["MAILTRAP_API_TOKEN"], "DELETE")
    print("delete stray folder", fid, st)
