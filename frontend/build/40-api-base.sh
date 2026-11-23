#!/bin/sh
set -eu
cat > /usr/share/nginx/html/js/config.js << EOF
export const API_BASE = "${API_BASE-}";
EOF
