#!/usr/bin/env bash
set -euo pipefail
for d in frontend api-gateway product-service order-service; do
  echo "== Testing $d =="
  (cd "$d" && npm install && npm test)
done
echo 'All project smoke tests passed.'
