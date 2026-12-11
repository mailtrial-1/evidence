# Sets the tunnel ingress (app hostname -> http://app:3000, then 404). Prints status only.
import json, sys, os, urllib.request
env = {}
for l in open(os.path.expanduser(sys.argv[1])):
    if "=" in l and not l.startswith("#"): k, v = l.rstrip("\n").split("=", 1); env[k] = v
m = json.load(open(os.path.expanduser(sys.argv[2])))
body = {"config": {"ingress": [{"hostname": "app-" + env["TRIAL_SLUG"] + "." + env["BASE_DOMAIN"], "service": "http://app:3000"}, {"service": "http_status:404"}]}}
r = urllib.request.Request(f"https://api.cloudflare.com/client/v4/accounts/{env['CLOUDFLARE_ACCOUNT_ID']}/cfd_tunnel/{(m.get("tunnel_id") or m.get("tunnelId"))}/configurations",
    data=json.dumps(body).encode(), method="PUT", headers={"Authorization": "Bearer " + env["CLOUDFLARE_API_TOKEN"], "Content-Type": "application/json"})
with urllib.request.urlopen(r, timeout=30) as f: d = json.load(f)
print("success:", d.get("success"), "ingress:", [(i.get("hostname"), i.get("service")) for i in d["result"]["config"]["ingress"]])
