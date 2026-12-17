#!/usr/bin/env bash
# Проверка базы на ЛОКАЛЬНОЙ PostgreSQL (не трогает рабочий Supabase).
# Использование: PGHOST=<папка сокета> PGPORT=<порт> PGUSER=postgres bash supabase/tests/run-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=kaisar_test_$$
psql -q -c "create database $DB" >/dev/null
trap 'psql -q -c "drop database if exists $DB" >/dev/null' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/supabase-stub.sql 2>/dev/null
for f in migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage3_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage3_admin_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage4_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage5_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage6_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage7_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stage9_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; s/.*ERROR:  /ОШИБКА: /p; /ПРОЙДЕНЫ/p'
bash tests/race-local.sh "$DB"
bash tests/race-scan-local.sh "$DB"
