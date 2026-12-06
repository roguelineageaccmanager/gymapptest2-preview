#!/usr/bin/env bash
# Adds the preview-only test tools to an exported copy of the app (the phone
# preview site). Usage: bash tools/preview/inject.sh <exported-site-dir>
set -euo pipefail
site="$1"; here="$(cd "$(dirname "$0")" && pwd)"
cp "$here/dev-panel.js" "$here/dev-panel.css" "$site/"
grep -q 'dev-panel.js' "$site/index.html" || sed -i 's#</head>#<link rel="stylesheet" href="dev-panel.css"><script type="module" src="dev-panel.js"></script></head>#' "$site/index.html"
