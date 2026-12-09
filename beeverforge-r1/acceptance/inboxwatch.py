# Polls Alice's app inbox every 15 s for up to N seconds; prints subjects and times when it changes. No secrets.
import json, sys, time, urllib.request, http.cookiejar
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request("http://localhost:3000/api/auth", data=json.dumps({"action": "login", "localPart": "alice", "password": "acceptance-password-1"}).encode(), headers={"Content-Type": "application/json"}))
end = time.time() + float(sys.argv[1]); seen = None
while time.time() < end:
    m = json.load(op.open("http://localhost:3000/api/messages?folder=inbox")).get("messages", [])
    now = time.strftime("%H:%M:%S", time.gmtime())
    if seen is None: seen = len(m); print(now, "start: app inbox", seen, flush=True)
    elif len(m) != seen:
        print(now, "APP INBOX got:", [(x["subject"], x["from_addr"], x["ts"], x.get("thread_id")) for x in m][:3], flush=True); break
    time.sleep(15)
print(time.strftime("%H:%M:%S", time.gmtime()), "watch ended", flush=True)
