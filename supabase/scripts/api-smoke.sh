#!/usr/bin/env bash
# End-to-end check of sign-in and check-in against the LOCAL stack and the test airport.
# Usage: bash supabase/scripts/api-smoke.sh <lat> <lng>   (the same centre you gave pnpm test-airport)
set -euo pipefail
LAT=${1:?lat}; LNG=${2:?lng}
ANON=$(supabase status -o json 2>/dev/null | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('ANON_KEY') or d['PUBLISHABLE_KEY'])")
U=http://127.0.0.1:54321
j() { python3 -c "import json,sys;d=json.load(sys.stdin);print($1)"; }
curl -sf -X POST $U/auth/v1/otp -H "apikey: $ANON" -H "content-type: application/json" -d '{"phone":"+919000000001"}' >/dev/null
TOK=$(curl -sf -X POST $U/auth/v1/verify -H "apikey: $ANON" -H "content-type: application/json" \
  -d '{"phone":"+919000000001","token":"123456","type":"sms"}' | j "d['access_token']")
H=(-H "apikey: $ANON" -H "Authorization: Bearer $TOK" -H "content-type: application/json" -H "Content-Profile: api" -H "Accept-Profile: api")
rpc() { curl -s "${H[@]}" -X POST "$U/rest/v1/rpc/$1" -d "$2"; }
echo "signed in as test traveller 1"
LOC=$(printf '{"p_lat":%s,"p_lng":%s,"p_accuracy_m":20}' "$LAT" "$LNG")
L=$(rpc locate "$LOC")
echo "locate: $(echo "$L" | j "d[0]['airport_iata']+' '+d[0]['terminal_code']+' zones '+','.join(z['code']+'/'+z['pax_area'] for z in d[0]['zones'])")"
ZB=$(echo "$L" | j "[z['id'] for z in d[0]['zones'] if z['code']=='B'][0]")
FU=$(python3 -c "import datetime;print((datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(minutes=90)).isoformat())")
body() { printf '{"p_lat":%s,"p_lng":%s,"p_accuracy_m":20,"p_zone_id":"%s","p_free_until":"%s","p_intents":["dating"]}' "$1" "$2" "$ZB" "$FU"; }
HERE=$(body "$LAT" "$LNG"); FAR=$(body 0.5 0.5)
echo "check_in: $(rpc check_in "$HERE")"
echo "my_session: $(rpc my_session '{}' | j "d[0]['airport_iata']+' '+d[0]['terminal_code']+' zone '+d[0]['zone_code']")"
echo "far away locate (expect empty): $(rpc locate '{"p_lat":0.5,"p_lng":0.5,"p_accuracy_m":20}')"
echo "far away check_in (expect outside_airport): $(rpc check_in "$FAR" | j "d['message']")"
echo "anonymous locate (expect denied): $(curl -s -H "apikey: $ANON" -H 'content-type: application/json' -H 'Content-Profile: api' -X POST $U/rest/v1/rpc/locate -d "$LOC" | j "d['message']")"
rpc end_session '{}' >/dev/null; echo "end_session: $(rpc my_session '{}')"
