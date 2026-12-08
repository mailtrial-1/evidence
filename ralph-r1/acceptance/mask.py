# Masks any value (>=6 chars) found in the given env file, re-read per line so values written mid-run are masked too.
import sys, os
envf = os.path.expanduser(sys.argv[1])
def secrets():
    s = []
    try:
        for l in open(envf):
            if "=" in l and not l.startswith("#"):
                k, v = l.rstrip("\n").split("=", 1)
                if len(v.strip()) >= 6 and k not in ("TRIAL_SLUG", "BASE_DOMAIN", "MAIL_FROM_DOMAIN", "PUBLIC_BASE_URL", "MAIL_TRANSPORT", "MAILTRAP_INBOUND_FOLDER"):
                    s.append(v.strip())
    except Exception: pass
    return sorted(s, key=len, reverse=True)
for line in sys.stdin:
    for v in secrets(): line = line.replace(v, "<masked>")
    sys.stdout.write(line); sys.stdout.flush()
