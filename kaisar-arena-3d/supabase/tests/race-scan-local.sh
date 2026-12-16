#!/usr/bin/env bash
# Гонка на входе: 20 проверок ОДНОГО билета одновременно (два контролёра у разных турникетов).
# Пройти должен ровно один раз, остальные — «уже использован».
set -uo pipefail
DB=$1; N=20
U=00000000-0000-0000-0000-0000000000a1
psql -q -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$U'; select public.release_seats(); select count(*) from public.hold_seats('m3', array['D4-R03-S03']); select count(*) from public.checkout_test('Тест Жарыс', '+77000000003', ''); commit;" >/dev/null
TOKEN=$(psql -qtA -d "$DB" -c "select qr_token from public.tickets where match_id = 'm3' and seat_id = 'D4-R03-S03' and status = 'valid'")
OUT=$(mktemp -d)
for i in $(seq 1 $N); do
  C=00000000-0000-0000-0000-0000000000c$((1 + i % 2))
  ( psql -qtA -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$C'; select result from public.scan_ticket('KAISAR1:$TOKEN', 'm3'); commit;" >"$OUT/$i" 2>&1 ) &
done
wait
OK=$(grep -l '^ok$' "$OUT"/* | wc -l); USED=$(grep -l '^already_used$' "$OUT"/* | wc -l)
rm -rf "$OUT"
if [ "$OK" = 1 ] && [ "$USED" = $((N - 1)) ]; then
  echo "ок: $N одновременных проверок одного билета — вход разрешён ровно один раз, остальные «уже использован»"
else
  echo "ПРОВАЛ гонки на входе: пропущено=$OK, отказов=$USED"; exit 1
fi
