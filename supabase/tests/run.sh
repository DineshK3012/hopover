#!/usr/bin/env bash
# Builds the schema on a throwaway Supabase Postgres container and runs the scenario test.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=17.11.0.004
NAME=hopover-db-test-$$
# The same image is on AWS ECR and Docker Hub; if one registry refuses (rate or data limits), use the other.
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=postgres "public.ecr.aws/supabase/postgres:$TAG" >/dev/null 2>&1 \
  || docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=postgres "supabase/postgres:$TAG" >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres -q && break; sleep 1; done
sleep 3
for f in migrations/*.sql tests/*.sql; do
  echo "== $f"
  if ! out=$(docker exec -i "$NAME" psql -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres < "$f" 2>&1); then
    echo "$out"; echo "FAILED: $f"; exit 1
  fi
  echo "$out" | grep -E 'ok:|FAIL|ERROR' || true
done
echo "database tests passed"
