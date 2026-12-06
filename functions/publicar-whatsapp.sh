#!/bin/bash
# FINALIZAÇÃO: publica o webhook do WhatsApp dos chefes (Modelo B, "Quer incluir no seu radar?").
# Antes: no painel da Meta (WhatsApp Business), criar os modelos recurso_recebido e alerta_dados com 3 botões de
# resposta rápida (Sim, incluir / Atualizar agora / Só ciente), o modelo aviso_pessoa sem botões (3 campos: título,
# detalhes, link; B2-03), o modelo aviso_ciencia igual ao aviso_pessoa mais 1 botão de resposta rápida
# "Dar ciência" (B2-04: comando do chefe; a ciência dada no WhatsApp aparece no sistema), e ter o token, o ID do número e a chave secreta do app.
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
# B2-03: os avisos de cada pessoa (marcação, prazo, concluído etc.) também vão pelo WhatsApp (modelo aviso_pessoa,
# 3 campos: título, detalhes, link). Republica o avisoPush com as mesmas chaves.
gcloud functions deploy avisoPush --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=avisoPush --memory=256Mi --max-instances=5 \
  --trigger-location=us-central1 \
  --trigger-event-filters=type=google.firebase.database.ref.v1.created \
  --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb \
  --trigger-event-filters-path-pattern=ref='/instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k}' --quiet \
  --set-env-vars="WHATSAPP_LIGADO=1,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_MODELO_AVISO=${WHATSAPP_MODELO_AVISO:-aviso_pessoa},WHATSAPP_MODELO_CIENCIA=${WHATSAPP_MODELO_CIENCIA:-aviso_ciencia}"
echo "Endereço do webhook: $(gcloud functions describe whatsappWebhook --gen2 --region=us-central1 --format='value(serviceConfig.uri)')"
