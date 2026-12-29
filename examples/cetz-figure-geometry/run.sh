#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1 LC_ALL=C
TYPST_VERSION=0.15.1
TYPST_SHA256=a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c
TYPST_URL="https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-x86_64-unknown-linux-musl.tar.xz"
PACKAGES_COMMIT=5aa7faa0e0c5c5a9cbffc8cf61b346a414928d26
PACKAGES_URL="https://raw.githubusercontent.com/typst/packages/${PACKAGES_COMMIT}/packages/preview"
mkdir -p output expected

# The compiler: $TYPST if set, else the official Linux x86_64 release, unpacked under output/.
if [[ -z "${TYPST:-}" ]]; then
  TYPST="$PWD/output/typst/typst"
  if [[ ! -x "$TYPST" ]]; then
    mkdir -p output/typst
    curl -fsSL -o output/typst.tar.xz "$TYPST_URL"
    echo "${TYPST_SHA256}  output/typst.tar.xz" | sha256sum -c --quiet -
    tar -xJf output/typst.tar.xz -C output/typst --strip-components=1
    rm output/typst.tar.xz
  fi
fi

# CeTZ and its one dependency, file by file from a pinned commit of the official package repository.
if ! (cd output/packages/preview 2>/dev/null && sha256sum -c --status "$OLDPWD/packages.sha256"); then
  rm -rf output/packages
  while read -r _ file; do
    printf 'url = "%s/%s"\noutput = "output/packages/preview/%s"\n' "$PACKAGES_URL" "$file" "$file"
  done < packages.sha256 > output/packages.curl
  curl -fsS --create-dirs --parallel --parallel-max 8 -K output/packages.curl
  (cd output/packages/preview && sha256sum -c --quiet "$OLDPWD/packages.sha256")
fi

# From here on nothing may use the network, and no package cache in the home folder is read.
export HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 NO_PROXY=
export https_proxy=$HTTPS_PROXY http_proxy=$HTTPS_PROXY all_proxy=$HTTPS_PROXY no_proxy=
export TYPST_PACKAGE_CACHE_PATH="$PWD/output/empty-cache"
rm -rf output/work output/empty-cache
mkdir -p output/work

status=0
python3 check.py "$TYPST" ../typst-title-card/fonts || status=$?
if [[ $status -ne 0 ]]; then exit $status; fi
if [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "cetz-figure-geometry: recorded expectations"
  exit 0
fi
diff -u expected/facts.json output/facts.json
echo "cetz-figure-geometry: OK"
