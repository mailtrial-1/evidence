# Polls Alice's Mailtrap inbound inbox and her app inbox every 15 s; prints when either changes.
# Subjects and times only, never secrets. Run in VM: python3 -I watch.py <mailtrap inbox id> <seconds>
import json, sys, time, os, urllib.request, http.cookiejar
env = {}
for l in open(os.path.expanduser("~/accept-ralph-r1/.env")):
    if "=" in l and not l.startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); env[k] = v
def mt(url):
    r = urllib.request.Request(url, headers={"Authorization": "Bearer " + env["MAILTRAP_API_TOKEN"]})
    with urllib.request.urlopen(r, timeout=30) as f: return json.load(f)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request("http://localhost:3000/api/auth/login",
    data=json.dumps({"localPart": "alice", "password": "acceptance-password-1"}).encode(),
    headers={"Content-Type": "application/json"}))
inbox = sys.argv[1]; deadline = time.time() + float(sys.argv[2])
seen_mt = seen_app = None
while time.time() < deadline:
    m = mt(f"https://mailtrap.io/api/inbound/inboxes/{inbox}/messages")
    items = m.get("data", m) if isinstance(m, dict) else m
    a = json.load(op.open("http://localhost:3000/api/mail/messages?folder=inbox"))
    ai = a.get("items", []) if isinstance(a, dict) else a
    now = time.strftime("%H:%M:%S", time.gmtime())
    if seen_mt is None:
        seen_mt, seen_app = len(items), len(ai); print(now, "start: mailtrap", seen_mt, "app inbox", seen_app, flush=True)
    if len(items) != seen_mt:
        print(now, "MAILTRAP got:", [(x.get("subject"), x.get("created_at") or x.get("received_at")) for x in items][:3], flush=True); seen_mt = len(items)
    if len(ai) != seen_app:
        print(now, "APP INBOX got:", [(x.get("subject"), x.get("createdAt") or x.get("receivedAt") or x.get("date")) for x in ai][:3], flush=True); seen_app = len(ai)
        break
    time.sleep(15)
print(time.strftime("%H:%M:%S", time.gmtime()), "watch ended", flush=True)
