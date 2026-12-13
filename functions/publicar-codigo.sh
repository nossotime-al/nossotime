#!/bin/bash
# Dono 13/12: publica a segunda etapa pelo WhatsApp nos três apps (functions/codigoWhats.js) e liga o app autenticador no projeto.
# Roda pelo GitHub Actions ("Publicar regras e funções", opção codigo-whatsapp), com WHATSAPP_TOKEN e WHATSAPP_NUMERO_ID.
# Publica codigoWhats (nome novo, os três apps) e codigoWhatsAdm (nome antigo, para páginas do Time ADM ainda abertas).
# WHATSAPP_MODELO_CODIGO (opcional): nome do modelo de autenticação aprovado na Meta; sem ele vai pela mensagem de tarefa.
# O registro do Actions é público: nada de código, senha ou telefone aqui.
set -e
: "${WHATSAPP_TOKEN:?defina WHATSAPP_TOKEN}" "${WHATSAPP_NUMERO_ID:?defina WHATSAPP_NUMERO_ID}"
P=timeoperacao-eb6d2
MODELO="${WHATSAPP_MODELO_AVISO:-aviso_trabalho}"
MODELO_CODIGO="${WHATSAPP_MODELO_CODIGO:-}"
cd "$(dirname "$0")"
CHAVE=$(python3 -c 'import json;print(json.load(open("../src/firebase.config.json"))["apiKey"])')

gcloud config set project $P
for NOME in codigoWhats codigoWhatsAdm; do
  gcloud functions deploy $NOME --gen2 --region=us-central1 --runtime=nodejs22 --source=. --quiet \
    --entry-point=$NOME --memory=256Mi --max-instances=5 --timeout=30s \
    --trigger-http --allow-unauthenticated \
    --update-env-vars="FIREBASE_API_KEY=$CHAVE,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_MODELO_AVISO=$MODELO,WHATSAPP_MODELO_CODIGO=$MODELO_CODIGO" >/dev/null
  echo "OK $NOME"
done
# App autenticador (Google Authenticator e outros): liga no projeto se ainda não estiver.
npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null
node ligar-totp.js
echo PUBLICADO_OK
