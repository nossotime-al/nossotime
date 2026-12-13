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
# acha a conta do WhatsApp Business do token: 1) permissões do próprio token; 2) empresas do token.
# Só escreve o caminho que deu certo ou o código de erro da Meta (nada de token ou número).
achar() { python3 -c "$1" 2>/dev/null || true; }
if [ -z "$WABA" ]; then
  R=$(curl -s "$G/debug_token?input_token=$WHATSAPP_TOKEN&access_token=$WHATSAPP_TOKEN")
  WABA=$(echo "$R" | achar '
import sys, json
d = json.load(sys.stdin)
for s in d.get("data", {}).get("granular_scopes", []):
    if s.get("scope") in ("whatsapp_business_management", "whatsapp_business_messaging") and s.get("target_ids"):
        print(s["target_ids"][0]); break
else:
    sys.stderr.write("debug_token: %s\n" % d.get("error", {}).get("code", "sem lista"))
')
  [ -n "$WABA" ] && echo "Conta achada pelas permissões do token"
fi
if [ -z "$WABA" ]; then
  for B in $(curl -s "$G/me/businesses?fields=id" -H "Authorization: Bearer $WHATSAPP_TOKEN" | achar 'import sys,json;print(" ".join(b["id"] for b in json.load(sys.stdin).get("data",[])))'); do
    for TIPO in owned_whatsapp_business_accounts client_whatsapp_business_accounts; do
      for W in $(curl -s "$G/$B/$TIPO?fields=id" -H "Authorization: Bearer $WHATSAPP_TOKEN" | achar 'import sys,json;print(" ".join(w["id"] for w in json.load(sys.stdin).get("data",[])))'); do
        if curl -s "$G/$W/phone_numbers?fields=id" -H "Authorization: Bearer $WHATSAPP_TOKEN" | grep -q "\"$WHATSAPP_NUMERO_ID\""; then WABA=$W; break 3; fi
      done
    done
  done
  [ -n "$WABA" ] && echo "Conta achada pelas empresas do token"
fi
if [ -z "$WABA" ]; then
  curl -s "$G/me?fields=id" -H "Authorization: Bearer $WHATSAPP_TOKEN" | achar 'import sys,json;d=json.load(sys.stdin);print("me:", "ok" if d.get("id") else d.get("error",{}).get("code"))'
fi
if [ -n "$WABA" ]; then
  EXISTE=$(curl -s "$G/$WABA/message_templates?name=$MODELO&fields=name,status,language" -H "Authorization: Bearer $WHATSAPP_TOKEN" | python3 -c '
import sys, json
d = [t for t in json.load(sys.stdin).get("data", []) if t.get("language") == "pt_BR"]
print(d[0]["status"] if d else "")')
  if [ -z "$EXISTE" ]; then
    curl -s -X POST "$G/$WABA/message_templates" -H "Authorization: Bearer $WHATSAPP_TOKEN" -H 'Content-Type: application/json' \
      -d "{\"name\":\"$MODELO\",\"language\":\"pt_BR\",\"category\":\"AUTHENTICATION\",\"components\":[{\"type\":\"BODY\",\"add_security_recommendation\":true},{\"type\":\"FOOTER\",\"code_expiration_minutes\":5},{\"type\":\"BUTTONS\",\"buttons\":[{\"type\":\"OTP\",\"otp_type\":\"COPY_CODE\",\"text\":\"Copiar código\"}]}]}" \
      | python3 -c 'import sys,json;j=json.load(sys.stdin);print("Modelo criado na Meta:", j.get("status") or ("erro " + str(j.get("error",{}).get("code")) + " " + str(j.get("error",{}).get("error_subcode",""))))'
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
