#!/usr/bin/env bash
# Recopie public/a11y.js (source de référence) vers l'admin Payload et le catalogue CKAN.
# Usage : scripts/sync-a11y.sh [chemin dataizen-payload] [chemin dataizen-ckan]
set -euo pipefail
ICI=$(cd "$(dirname "$0")/.." && pwd)
PAYLOAD=${1:-$ICI/../payload-poc}
CKAN=${2:-$ICI/../dataizen-ckan}
cp "$ICI/public/a11y.js" "$PAYLOAD/public/a11y.js"
mkdir -p "$CKAN/src/ckan-app/ckan/public/dtz"
cp "$ICI/public/a11y.js" "$CKAN/src/ckan-app/ckan/public/dtz/a11y.js"
shasum "$ICI/public/a11y.js" "$PAYLOAD/public/a11y.js" "$CKAN/src/ckan-app/ckan/public/dtz/a11y.js"
echo "Penser à reconstruire Payload et l'image CKAN."
