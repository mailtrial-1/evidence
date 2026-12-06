#!/usr/bin/env bash
# openhands-r1 G4 secrets scan. Run on x1home in your own terminal (not via Claude's "!").
# Prompts for each trial secret (hidden) and reports only WHERE it was found, never the value.
# Scope: raw OpenHands state (minus the LLM profile/provider files that hold the OpenRouter key by design),
# the pushed repo's full history, the evidence tarball, and every file about to be pushed as evidence.
set -euo pipefail
T=~/mailtrial/openhands-r1; cd "$T"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/raw" "$W/evidence"
tar xzf openhands-raw.tar.gz -C "$W/raw" 2>/dev/null
rm -rf "$W/raw/.openhands/profiles" "$W/raw/.openhands/provider-connections"   # the allowed key location
tar xzf evidence-openhands-r1.tar.gz -C "$W/evidence"
tar xzf "$W/evidence/evidence-openhands-r1/worktree.tar.gz" -C "$W/evidence"
GIT_SSH_COMMAND='ssh -F /dev/null -p 2222 -i /opt/code/mailtrial-host/mailtrapbot-ssh-key -o IdentitiesOnly=yes' \
  git clone -q ssh://git@git.robertprince.net:2222/mailtrial/mailtrial-openhands-r1.git "$W/repo"
git -C "$W/repo" log -p --all > "$W/repo-history.txt"
PUSH=(log.md openrouter-key.json openrouter-tokens-total.csv openrouter-tokens-by-model.csv SPEC.source.txt acceptance)
for name in OpenRouter Forgejo Cloudflare Mailtrap; do
  read -rsp "$name secret: " S; echo
  [ -z "$S" ] && { echo "$name: skipped (empty)"; continue; }
  found=0
  r=$(grep -rlF -- "$S" "$W/raw" 2>/dev/null | sed "s|$W/raw/||" | head -20 || true)
  [ -n "$r" ] && { echo "$name: IN RAW SESSION ($(echo "$r" | wc -l) files):"; echo "$r" | sed 's/^/    /'; found=1; }
  grep -qF -- "$S" "$W/repo-history.txt" && { echo "$name: IN REPO HISTORY"; found=1; }
  e=$(grep -rlF -- "$S" "$W/evidence" 2>/dev/null | sed "s|$W/evidence/||" || true)
  [ -n "$e" ] && { echo "$name: IN EVIDENCE TARBALL:"; echo "$e" | sed 's/^/    /'; found=1; }
  p=$(grep -rlF -- "$S" "${PUSH[@]}" 2>/dev/null || true)
  [ -n "$p" ] && { echo "$name: IN FILES TO PUSH:"; echo "$p" | sed 's/^/    /'; found=1; }
  [ $found = 0 ] && echo "$name: clean"
  unset S
done
echo "Scan done. Raw session stays on the host; only the repo, tarball and files-to-push results gate the evidence push."
