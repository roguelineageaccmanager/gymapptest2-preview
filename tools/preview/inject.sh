#!/usr/bin/env bash
# Adds the preview-only test tools to an exported copy of the app (the phone
# preview site). Usage: bash tools/preview/inject.sh <exported-site-dir>
set -euo pipefail
site="$1"; here="$(cd "$(dirname "$0")" && pwd)"
cp "$here/dev-panel.js" "$here/dev-panel.css" "$site/"
# The panel isn't part of the app's cache hash: its links carry a version, and the
# preview gets its own cache version, so phones always load the newest tools.
tag=$(cat "$here/dev-panel.js" "$here/dev-panel.css" | sha256sum | cut -c1-6)
grep -q 'dev-panel.js' "$site/index.html" || sed -i "s#</head>#<link rel=\"stylesheet\" href=\"dev-panel.css?v=$tag\"><script type=\"module\" src=\"dev-panel.js?v=$tag\"></script></head>#" "$site/index.html"
sed -i "s/const BUILD = '\([0-9a-f]*\)[^']*';/const BUILD = '\1-p$tag';/" "$site/sw.js"
