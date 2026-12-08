#!/bin/bash
# Põe a foto de perfil do WhatsApp do Nosso Time (functions/whatsapp-perfil.jpg, Modelo B escolhido pelo dono em 08/12/2026).
set -e
: "${WHATSAPP_TOKEN:?}" "${WHATSAPP_NUMERO_ID:?}"
APP=1161219190157012
F="$(dirname "$0")/whatsapp-perfil.jpg"
G=https://graph.facebook.com/v21.0
ID=$(curl -s -X POST "$G/$APP/uploads?file_length=$(stat -c%s "$F")&file_type=image/jpeg" -H "Authorization: Bearer $WHATSAPP_TOKEN" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
H=$(curl -s -X POST "$G/$ID" -H "Authorization: OAuth $WHATSAPP_TOKEN" -H "file_offset: 0" --data-binary @"$F" | python3 -c 'import sys,json;print(json.load(sys.stdin)["h"])')
curl -s -X POST "$G/$WHATSAPP_NUMERO_ID/whatsapp_business_profile" -H "Authorization: Bearer $WHATSAPP_TOKEN" \
  -H 'Content-Type: application/json' -d "{\"messaging_product\":\"whatsapp\",\"profile_picture_handle\":\"$H\"}"
echo; echo FOTO_OK
