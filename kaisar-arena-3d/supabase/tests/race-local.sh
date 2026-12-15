#!/usr/bin/env bash
# Гонка: 30 зрителей одновременно пытаются забронировать ОДНО и то же место. Должен выиграть ровно один.
set -uo pipefail
DB=$1; N=30
psql -q -d "$DB" -c "insert into auth.users (id) select ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1001, 1000 + $N) g" >/dev/null
OUT=$(mktemp -d)
for i in $(seq 1001 $((1000 + N))); do
  ( psql -qtA -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-$(printf %012d $i)'; select count(*) from public.hold_seats('m5', array['B2-R10-S20','B2-R10-S21']); commit;" >"$OUT/$i" 2>&1 ) &
done
wait
WIN=$(grep -l '^2$' "$OUT"/* | wc -l); TAKEN=$(grep -l 'seat_taken' "$OUT"/* | wc -l)
ROWS=$(psql -qtA -d "$DB" -c "select count(*) from public.seat_locks where match_id = 'm5' and seat_id in ('B2-R10-S20','B2-R10-S21')")
HOLDERS=$(psql -qtA -d "$DB" -c "select count(distinct user_id) from public.seat_holds where match_id = 'm5'")
rm -rf "$OUT"
if [ "$WIN" = 1 ] && [ "$TAKEN" = $((N - 1)) ] && [ "$ROWS" = 2 ] && [ "$HOLDERS" = 1 ]; then
  echo "ок: гонка $N зрителей за одни места — забронировал ровно один, остальные получили «место занято»"
else
  echo "ПРОВАЛ гонки: победителей=$WIN, отказов=$TAKEN, строк=$ROWS, владельцев=$HOLDERS"; exit 1
fi
