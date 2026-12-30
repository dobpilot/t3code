#!/usr/bin/env bash
# Build the pinned Linux bundle in a fresh staging directory, never in the install.
set -euo pipefail

if [[ $# -ne 3 ]]; then
    echo "Usage: $0 T3-Code.AppImage cloudflared-checkout output.AppImage" >&2
    exit 2
fi
export T3_BASE_APPIMAGE="$(realpath -e "$1")"
connector="$(realpath -e "$2")"
export T3_OUTPUT_APPIMAGE="$(realpath -m "$3")"
src="$(dirname "$(realpath "$0")")"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
[[ ! -e "$T3_OUTPUT_APPIMAGE" ]] || { echo "Output already exists" >&2; exit 1; }
[[ "$(git -C "$connector" rev-parse HEAD)" == "b1878e5f11758c87ec5814563d483fae868fadef" ]] ||
    { echo "Use the connector revision in README.md" >&2; exit 1; }
[[ -z "$(git -C "$connector" status --porcelain --untracked-files=normal)" ]] ||
    { echo "Use a clean cloudflared checkout" >&2; exit 1; }
cp "$src"/*.py "$src"/*.js "$src"/*.mjs "$src"/*.cjs "$work/"
offset=$("$T3_BASE_APPIMAGE" --appimage-offset)
unsquashfs -no-progress -offset "$offset" -d "$work/app" "$T3_BASE_APPIMAGE"
resources="$work/app/resources"
go -C "$connector" build -mod=readonly -trimpath \
    -ldflags "-s -w -X main.Version=2026.12.2 -X main.BuildTime=$(date -u +%F)" \
    -o "$resources/t3-cloudflared" ./cmd/cloudflared
cp "$connector/LICENSE" "$resources/t3-cloudflared.LICENSE"
{
    head -n 2 "$work/app/AppRun"
    cat "$src/proxy-env.sh"
    tail -n +3 "$work/app/AppRun"
} > "$work/launcher"
install -m 755 "$work/launcher" "$work/app/AppRun"
python3 "$work/build.py"
python3 "$work/package.py"
