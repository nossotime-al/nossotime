#!/bin/bash
# Dono 13/12: publica o código da segunda etapa do Time ADM pelo WhatsApp (functions/codigoWhats.js).
# Roda pelo GitHub Actions ("Publicar regras e funções", opção codigo-whatsapp), com WHATSAPP_TOKEN e WHATSAPP_NUMERO_ID.
# Publica a função codigoWhatsAdm; o código vai pela mensagem de tarefa (aviso_trabalho). O registro do Actions é público: nada de código, senha ou telefone aqui.
set -e
: "${WHATSAPP_TOKEN:?defina WHATSAPP_TOKEN}" "${WHATSAPP_NUMERO_ID:?defina WHATSAPP_NUMERO_ID}"
P=timeoperacao-eb6d2
MODELO="${WHATSAPP_MODELO_AVISO:-aviso_trabalho}"
cd "$(dirname "$0")"
CHAVE=$(python3 -c 'import json;print(json.load(open("../src/firebase.config.json"))["apiKey"])')
# Dono 13/12: o código vai pela mensagem de tarefa que já chega no WhatsApp dele; nenhum modelo novo na Meta.

gcloud config set project $P
gcloud functions deploy codigoWhatsAdm --gen2 --region=us-central1 --runtime=nodejs22 --source=. --quiet \
  --entry-point=codigoWhatsAdm --memory=256Mi --max-instances=3 --timeout=30s \
  --trigger-http --allow-unauthenticated \
  --update-env-vars="FIREBASE_API_KEY=$CHAVE,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_MODELO_AVISO=$MODELO" >/dev/null
echo "OK codigoWhatsAdm"
echo PUBLICADO_OK
