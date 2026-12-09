#!/usr/bin/env bash
# Builds ~/accept-beeverforge-r1/.env for real mode: the build's .env.example, with every key the trial .env sets
# copied over, and MAIL_TRANSPORT=mailtrap. Prints key names and set/empty only, never values.
set -euo pipefail
SRC=~/mailtrial-beeverforge-r1/.env; EX=~/accept-beeverforge-r1/.env.example; OUT=~/accept-beeverforge-r1/.env
umask 077
python3 -I - "$SRC" "$EX" "$OUT" <<'PY'
import sys
src, ex, out = sys.argv[1:]
vals = {}
for l in open(src):
    if "=" in l and not l.lstrip().startswith("#"):
        k, v = l.rstrip("\n").split("=", 1); vals[k.strip()] = v
vals["MAIL_TRANSPORT"] = "mailtrap"
lines, seen = [], set()
for l in open(ex):
    s = l.rstrip("\n")
    if "=" in s and not s.lstrip().startswith("#"):
        k = s.split("=", 1)[0].strip(); seen.add(k)
        if k in vals: s = f"{k}={vals[k]}"
    lines.append(s)
for k in vals:
    if k not in seen: lines.append(f"{k}={vals[k]}"); seen.add(k)
open(out, "w").write("\n".join(lines) + "\n")
for s in lines:
    if "=" in s and not s.lstrip().startswith("#"):
        k, v = s.split("=", 1)
        print(f"  {k}={'<set>' if v.strip() else '<empty>'}" + ("  (mailtrap)" if k == "MAIL_TRANSPORT" else ""))
PY
chmod 600 "$OUT"; echo "Wrote $OUT (mode 600)"
