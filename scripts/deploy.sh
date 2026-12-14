#!/usr/bin/env bash
# Install or update Weather Hub on the Home Assistant host. Safe to run again.
#   HA_HOST, HA_CONFIG_DIR, HA_CONTAINER   the target; can be kept in scripts/deploy.local (see README)
#   NO_RESTART=1                           install, but leave restarting to you
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [ -f scripts/deploy.local ]; then . scripts/deploy.local; fi
HOST="${HA_HOST:?set HA_HOST to the SSH target, such as user@homeassistant.local}"
CONTAINER="${HA_CONTAINER:-home-assistant}"
HA_CONFIG_DIR="${HA_CONFIG_DIR:?set HA_CONFIG_DIR to the Home Assistant config folder on that host}"
CARD=dist/weather-hub-card.js
# Your own copy of the dashboard, if there is one; otherwise the example.
DASH=dashboards/weather-hub.local.yaml
[ -f "$DASH" ] || DASH=dashboards/weather-hub.yaml

# The content hash makes browsers fetch the card again whenever it changes.
VERSION="$(sed -n "s/^const VERSION = '\(.*\)';/\1/p" "$CARD")-$(shasum -a 256 "$CARD" | cut -c1-8)"

SSH_OPTS=(-o ControlPath=none -o KexAlgorithms=curve25519-sha256 -o GSSAPIAuthentication=no
          -o ConnectTimeout=40 -o ServerAliveInterval=15 -o LogLevel=ERROR)
remote() { ssh "${SSH_OPTS[@]}" -T "$HOST" "$@"; }

# The connection can drop now and then. ssh reports that as exit code 255, and only that is retried.
retry() {
  local n rc
  for n in 1 2 3 4 5; do
    rc=0; "$@" || rc=$?
    [ "$rc" -ne 255 ] && return "$rc"
    echo "    connection lost (attempt $n of 5)" >&2; sleep 5
  done
  return 255
}

install() {
  COPYFILE_DISABLE=1 tar -czf - "$CARD" "$DASH" packages scripts/install_remote.py |
    remote "set -e; d=\$(mktemp -d); trap 'rm -rf \"\$d\"' EXIT; tar -xzf - -C \"\$d\"
      sudo -n python3 \"\$d/scripts/install_remote.py\" \"\$d\" '$HA_CONFIG_DIR' '$CONTAINER' '$VERSION'"
}

echo "==> Installing Weather Hub $VERSION on $HOST, dashboard from $DASH"
rc=0; retry install || rc=$?
case "$rc" in
  0)  echo "==> Files updated; Home Assistant does not need a restart" ;;
  10) if [ -n "${NO_RESTART:-}" ]; then echo "==> Restart Home Assistant to finish"; exit 0; fi
      echo "==> Restarting Home Assistant ($CONTAINER)"
      retry remote "sudo -n docker restart '$CONTAINER' >/dev/null" ;;
  *)  echo "==> Install failed (exit code $rc)" >&2; exit "$rc" ;;
esac

echo "==> Waiting for Home Assistant to serve the card"
retry remote "for i in \$(seq 1 90); do
    code=\$(curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:8123/local/weather-hub/weather-hub-card.js?v=$VERSION' || true)
    [ \"\$code\" = 200 ] && { echo '    HTTP 200'; exit 0; }; sleep 2
  done; echo 'ERROR: no HTTP 200 after 3 minutes' >&2; exit 1"
echo "==> Done: http://${HOST#*@}:8123/weather-hub/overview"
