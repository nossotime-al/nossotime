#!/bin/bash
# Dono 13/12: publica o código da segunda etapa do Time ADM pelo WhatsApp (functions/codigoWhats.js).
# Roda pelo GitHub Actions ("Publicar regras e funções", opção codigo-whatsapp), com WHATSAPP_TOKEN e WHATSAPP_NUMERO_ID.
# 1) Garante na Meta o modelo de autenticação "codigo_acesso" (texto padrão da Meta + botão Copiar código).
# 2) Publica a função codigoWhatsAdm. O registro do Actions é público: nada de código, senha ou telefone aqui.
set -e
: "${WHATSAPP_TOKEN:?defina WHATSAPP_TOKEN}" "${WHATSAPP_NUMERO_ID:?defina WHATSAPP_NUMERO_ID}"
P=timeoperacao-eb6d2
MODELO="${WHATSAPP_MODELO_CODIGO:-codigo_acesso}"
G=https://graph.facebook.com/v21.0
cd "$(dirname "$0")"
CHAVE=$(python3 -c 'import json;print(json.load(open("../src/firebase.config.json"))["apiKey"])')

WABA="${WHATSAPP_WABA_ID:-}"
if [ -z "$WABA" ]; then
  WABA=$(curl -s "$G/debug_token?input_token=$WHATSAPP_TOKEN&access_token=$WHATSAPP_TOKEN" | python3 -c '
import sys, json
d = json.load(sys.stdin).get("data", {})
for s in d.get("granular_scopes", []):
    if s.get("scope") == "whatsapp_business_management" and s.get("target_ids"):
        print(s["target_ids"][0]); break
' || true)
fi
if [ -n "$WABA" ]; then
  EXISTE=$(curl -s "$G/$WABA/message_templates?name=$MODELO&fields=name,status,language" -H "Authorization: Bearer $WHATSAPP_TOKEN" | python3 -c '
import sys, json
d = [t for t in json.load(sys.stdin).get("data", []) if t.get("language") == "pt_BR"]
print(d[0]["status"] if d else "")')
  if [ -z "$EXISTE" ]; then
    curl -s -X POST "$G/$WABA/message_templates" -H "Authorization: Bearer $WHATSAPP_TOKEN" -H 'Content-Type: application/json' \
      -d "{\"name\":\"$MODELO\",\"language\":\"pt_BR\",\"category\":\"AUTHENTICATION\",\"components\":[{\"type\":\"BODY\",\"add_security_recommendation\":true},{\"type\":\"FOOTER\",\"code_expiration_minutes\":5},{\"type\":\"BUTTONS\",\"buttons\":[{\"type\":\"OTP\",\"otp_type\":\"COPY_CODE\",\"text\":\"Copiar código\"}]}]}" \
      | python3 -c 'import sys,json;j=json.load(sys.stdin);print("Modelo criado na Meta:", j.get("status") or ("erro " + str(j.get("error",{}).get("code"))))'
  else
    echo "Modelo $MODELO na Meta: $EXISTE"
  fi
else
  echo "Não achei a conta do WhatsApp Business pelo token; crie o modelo $MODELO (Autenticação, pt_BR) no Gerenciador do WhatsApp."
fi

gcloud config set project $P
gcloud functions deploy codigoWhatsAdm --gen2 --region=us-central1 --runtime=nodejs22 --source=. --quiet \
  --entry-point=codigoWhatsAdm --memory=256Mi --max-instances=3 --timeout=30s \
  --trigger-http --allow-unauthenticated \
  --update-env-vars="FIREBASE_API_KEY=$CHAVE,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_MODELO_CODIGO=$MODELO" >/dev/null
echo "OK codigoWhatsAdm"
echo PUBLICADO_OK
