#!/usr/bin/env bash
# Runs on the server. Started by `node deploy/deploy.mjs upload`, for the first set-up and for updates.
# Usage: install.sh <unpacked bundle> <settings file>
# If the new version does not answer, the previous one is put back.
set -euo pipefail
# The upload uses stricter rights; the shop's own user has to be able to open the program folder
umask 022

bundle=$1
settings=$2
base=/opt/digital-home
env_file=/etc/digital-home.env

fail() {
  echo "STOPPED: $*" >&2
  exit 1
}

setting() { sed -n "s/^$1=//p" "$settings" | tail -n 1; }

fetch() {
  if command -v curl >/dev/null; then curl -fsSL "$1"; else wget -qO- "$1"; fi
}

[ "$(id -u)" = 0 ] || fail "log in as root (DEPLOY_SSH=root@...)."
[ "$(uname -m)" = x86_64 ] || fail "this server is $(uname -m); the bundle is made for x86_64."
command -v systemctl >/dev/null || fail "this server has no systemd."
free_mb=$(df -Pm /opt | awk 'NR == 2 { print $4 }')
[ "$free_mb" -ge 400 ] || fail "only $free_mb MB of disk space are free; 400 MB are needed."

mkdir -p "$base/releases"
id digitalhome >/dev/null 2>&1 ||
  useradd --system --no-create-home --shell /usr/sbin/nologin digitalhome

# Node.js: only the program itself, in the version the shop was built for. Debian's own is too old.
version=$(cat "$bundle/server/node-version")
if [ "$("$base/node" --version 2>/dev/null || true)" != "v$version" ]; then
  echo "Installing Node.js $version ..."
  command -v curl >/dev/null || command -v wget >/dev/null ||
    { apt-get update -q && apt-get install -yq curl ca-certificates; }
  tmp=$(mktemp -d "$base/node.XXXXXX") # Not /tmp: on some servers that takes up memory
  trap 'rm -rf "$tmp"' EXIT
  name=node-v$version-linux-x64
  fetch "https://nodejs.org/dist/v$version/$name.tar.gz" >"$tmp/$name.tar.gz"
  fetch "https://nodejs.org/dist/v$version/SHASUMS256.txt" >"$tmp/sums"
  (cd "$tmp" && grep " $name.tar.gz\$" sums | sha256sum -c --quiet -) || fail "the Node.js download is damaged."
  tar -xzf "$tmp/$name.tar.gz" -C "$tmp" --strip-components=2 "$name/bin/node"
  install -m 755 "$tmp/node" "$base/node.new"
  mv -f "$base/node.new" "$base/node"
  rm -rf "$tmp"
fi

release=$base/releases/$(date -u +%Y%m%d-%H%M%S)
previous=$(readlink "$base/current" 2>/dev/null || true)
mv "$bundle" "$release"
# The shop may read its program files, but write only to its caches
mkdir -p "$release/.next/cache"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"
chown -R digitalhome: "$release/.next/cache" "$release/.next/server/app"

[ ! -f "$env_file" ] || cp -p "$env_file" "$env_file.previous"
install -m 600 -o root -g root "$settings" "$env_file"
install -m 644 "$release/server/digital-home.service" /etc/systemd/system/digital-home.service
# The disk is small: keep at most 100 MB of logs
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=100M\n' >/etc/systemd/journald.conf.d/digital-home.conf
systemctl daemon-reload
systemctl restart systemd-journald || true

use_release() {
  ln -sfn "$1" "$base/current.new"
  mv -Tf "$base/current.new" "$base/current"
}

port=$(setting PORT)
host=$(setting APP_URL | sed -E 's#^https?://##; s#/.*$##')

answers() {
  for _ in $(seq 1 60); do
    if "$base/node" -e '
      const [port, host] = process.argv.slice(1);
      require("http")
        .get({ host: "127.0.0.1", port, path: "/api/auth/me", headers: { host }, timeout: 3000 }, (res) =>
          process.exit(res.statusCode === 200 ? 0 : 1))
        .on("error", () => process.exit(1));
    ' "$port" "$host"; then return 0; fi
    sleep 1
  done
  return 1
}

use_release "$release"
if [ -z "$(setting PROXY_ADDRESSES)" ]; then
  echo "INSTALLED, but not started: PROXY_ADDRESSES is empty."
  echo "Next, on your PC: node deploy/deploy.mjs check-proxy"
  exit 0
fi

systemctl enable --quiet digital-home
systemctl restart digital-home
if ! answers; then
  echo "The new version does not answer. Its last log lines:" >&2
  journalctl -u digital-home -n 25 --no-pager -o cat >&2 || true
  # Without proxy addresses, the previous version was only installed and never ran
  if [ -d "$previous" ] && grep -qs '^PROXY_ADDRESSES=.' "$env_file.previous"; then
    mv -f "$env_file.previous" "$env_file"
    use_release "$previous"
    systemctl restart digital-home
    rm -rf "$release"
    if answers; then fail "the previous version is running again."; fi
    fail "the previous version does not answer either."
  fi
  systemctl stop digital-home
  fail "there is no earlier version that ran before."
fi

# Keep this version and the one before
for old in "$base"/releases/*; do
  [ "$old" = "$release" ] || [ "$old" = "$previous" ] || rm -rf "$old"
done
echo "RUNNING: $(du -sh "$release" | cut -f1) on disk, $(df -Pm /opt | awk 'NR == 2 { print $4 }') MB free."
