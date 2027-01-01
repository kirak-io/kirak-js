#!/bin/bash
# Entrypoint for the test-app's `app` compose service (local testing only - see Dockerfile).
#
# 1. Applies the schema - generates the first migration when there is none yet, then
#    `kirak db migrate`.
# 2. Starts uvicorn.
set -e

# kirak.json's database is the host's 127.0.0.1:3307; inside Compose it is mysql:3306. The
# override is written to a container-only copy so it never lands in the host's test-app/,
# where the harness would pick it up.
echo "[test-app] Pointing the database at mysql:3306..."
mkdir -p /srv/app
cp -a /app/. /srv/app/
cd /srv/app
echo '{"database": {"host": "mysql", "port": 3306}}' > kirak.local.json

echo "[test-app] Preparing schema..."
if [ -z "$(ls -A migrations 2>/dev/null)" ]; then
    kirak db makemigrations init
fi
kirak db migrate

echo "[test-app] Starting uvicorn on port 8799..."
exec uvicorn main:app --host 0.0.0.0 --port 8799
