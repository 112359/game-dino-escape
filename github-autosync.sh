#!/bin/bash
set -euo pipefail

label=com.leodieterle.dino-github-sync
project="$(cd "$(dirname "$0")" && pwd -P)"
agent="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"

git_project() {
  /usr/bin/git -C "$project" "$@"
}

sync_project() {
  export GIT_TERMINAL_PROMPT=0
  if [[ "$(git_project symbolic-ref --quiet --short HEAD)" != main ]]; then
    echo "Switch to main to resume automatic sync." >&2
    return 1
  fi
  if [[ "$(git_project remote get-url origin)" != git@github.com:112359/game-dino-escape.git ]]; then
    echo "Unexpected origin. Sync stopped." >&2
    return 1
  fi
  git_project fetch origin main
  git_project add -A
  if git_project merge-base --is-ancestor HEAD origin/main &&
     [[ "$(git_project rev-parse HEAD)" != "$(git_project rev-parse origin/main)" ]]; then
    local remote_path remote_changes_present=true
    while IFS= read -r -d '' remote_path; do
      if ! git_project diff --cached --quiet origin/main -- "$remote_path"; then
        remote_changes_present=false
        break
      fi
    done < <(git_project diff --no-renames --name-only -z HEAD origin/main)
    if "$remote_changes_present"; then
      git_project reset --mixed origin/main
    else
      git_project merge --ff-only origin/main
    fi
  fi
  if ! git_project merge-base --is-ancestor origin/main HEAD; then
    echo "main has diverged from origin/main. Resolve the divergence to resume sync." >&2
    return 1
  fi
  if ! git_project diff --cached --quiet; then
    git_project commit -m "Sync Emilia’s Dino Escape"
  fi
  git_project push origin main
}

case "${1:-}" in
  sync)
    sync_project
    ;;
  install)
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    /usr/bin/python3 - "$agent" "$label" "$project" <<'PY'
import os
import plistlib
import sys

agent, label, project = sys.argv[1:]
log = os.path.expanduser("~/Library/Logs/" + label + ".log")
with open(agent, "wb") as target:
    plistlib.dump({
        "Label": label,
        "ProgramArguments": ["/bin/bash", project + "/github-autosync.sh", "sync"],
        "RunAtLoad": True,
        "StartInterval": 300,
        "StandardOutPath": log,
        "StandardErrorPath": log,
    }, target)
PY
    if /bin/launchctl print "$domain/$label" >/dev/null 2>&1; then
      /bin/launchctl bootout "$domain/$label"
    fi
    /bin/launchctl bootstrap "$domain" "$agent"
    /bin/launchctl print "$domain/$label" >/dev/null
    echo "GitHub sync installed. Log: $HOME/Library/Logs/$label.log"
    ;;
  *)
    echo "Usage: bash github-autosync.sh install" >&2
    exit 2
    ;;
esac
