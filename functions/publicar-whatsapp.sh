#!/bin/bash
# FINALIZAÇÃO: publica o webhook do WhatsApp dos chefes (Modelo B, "Quer incluir no seu radar?").
# Antes: no painel da Meta (WhatsApp Business), criar os modelos recurso_recebido e alerta_dados com 3 botões de
# resposta rápida (Sim, incluir / Atualizar agora / Só ciente) e ter o token, o ID do número e a chave secreta do app.
# Depois de publicar: colar o endereço impresso no fim em Meta > WhatsApp > Configuração > Webhook, com o mesmo
# texto de WHATSAPP_VERIFICA, e assinar o campo "messages".
set -e
: "${WHATSAPP_TOKEN:?defina WHATSAPP_TOKEN}" "${WHATSAPP_NUMERO_ID:?}" "${WHATSAPP_APP_SECRET:?}" "${WHATSAPP_VERIFICA:?}"
gcloud config set project timeoperacao-eb6d2
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy whatsappWebhook --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=whatsappWebhook --memory=256Mi --max-instances=3 --timeout=300s \
  --trigger-http --allow-unauthenticated --quiet \
  --set-env-vars="WHATSAPP_LIGADO=1,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_APP_SECRET=$WHATSAPP_APP_SECRET,WHATSAPP_VERIFICA=$WHATSAPP_VERIFICA,PORTAL_TRANSPARENCIA_CHAVE=${PORTAL_TRANSPARENCIA_CHAVE:-}"
echo "Endereço do webhook: $(gcloud functions describe whatsappWebhook --gen2 --region=us-central1 --format='value(serviceConfig.uri)')"
