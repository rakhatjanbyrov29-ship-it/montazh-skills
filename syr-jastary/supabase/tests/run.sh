#!/usr/bin/env bash
# Миграция мен RLS тесттерін жергілікті Postgres-те таза базада іске қосады.
# Қолдану: sudo -u postgres bash supabase/tests/run.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB=syr_jastary_test
dropdb --if-exists "$DB"
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/supabase_stub.sql"
for f in "$DIR"/../migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/grants.sql"
psql -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/rls_test.sql" 2>&1 | grep -E "ok:|FAIL|ERROR|PASSED"
psql -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/aggregator_test.sql" 2>&1 | grep -E "ok:|FAIL|ERROR|PASSED"
dropdb "$DB"
