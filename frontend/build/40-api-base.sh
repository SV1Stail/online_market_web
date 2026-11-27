#!/bin/sh
set -eu
min_order="${MIN_ORDER_TOTAL_RUB:-3000}"
case "$min_order" in
  ''|*[!0-9]*|0*)
    echo "MIN_ORDER_TOTAL_RUB must be a positive whole number of rubles" >&2
    exit 1
    ;;
esac
cat > /usr/share/nginx/html/js/config.js << EOF
export const API_BASE = "${API_BASE-}";
export const MIN_ORDER_TOTAL_RUB = ${min_order};
EOF
