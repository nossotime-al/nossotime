#!/bin/bash
# Publica o WhatsApp (08/12/2026): roda pelo GitHub Actions ("Publicar regras e funções", opção whatsapp),
# ou no Cloud Shell com as variáveis abaixo definidas.
# - whatsappWebhook: recebe os toques nos botões (Sim, incluir / Atualizar agora / Só ciente / Dar ciência).
# - avisoPush: os avisos de cada pessoa (marcação, prazo, concluído etc.) também vão pelo WhatsApp (B2-03/B2-04).
# - atualizarDados: o "Atualizar agora" também manda os alertas novos pelo WhatsApp.
# Modelos na Meta (conta Nosso Time): alerta_dados e recurso_recebido (3 botões), aviso_pessoa (3 campos),
# aviso_ciencia (3 campos + botão "Dar ciência").
# Depois de publicar: colar o endereço impresso no fim em Meta > app Nosso Time > WhatsApp > Configuração >
# Webhooks, com o texto de WHATSAPP_VERIFICA (padrão abaixo, não é segredo: quem protege é a WHATSAPP_APP_SECRET),
# e assinar o campo "messages".
set -e
: "${WHATSAPP_TOKEN:?defina WHATSAPP_TOKEN}" "${WHATSAPP_NUMERO_ID:?defina WHATSAPP_NUMERO_ID}" "${WHATSAPP_APP_SECRET:?defina WHATSAPP_APP_SECRET}"
WHATSAPP_VERIFICA="${WHATSAPP_VERIFICA:-nossotime-webhook-whatsapp}"
P=timeoperacao-eb6d2
cd "$(dirname "$0")"
gcloud config set project $P
base="--gen2 --region=us-central1 --runtime=nodejs22 --source=. --quiet"
# WHATSAPP_LIGADO=0 publica os avisos desligados (teste antes); o webhook fica sempre ligado para responder.
W="WHATSAPP_LIGADO=${WHATSAPP_LIGADO:-1},WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID"
# dono 15/12: aviso de teste dos robôs (Configurações › Avisos dos robôs), com as chaves do WhatsApp
aviso_teste() {
  gcloud functions deploy avisoTesteDono $base --entry-point=avisoTesteDono --memory=256Mi --max-instances=2 --timeout=30s \
    --trigger-http --allow-unauthenticated \
    --update-env-vars="$W,WHATSAPP_MODELO_AVISO=${WHATSAPP_MODELO_AVISO:-aviso_trabalho}" >/dev/null
  echo "OK avisoTesteDono"
}
# Opção "sentinela" (11/12): publica só o vigia de erros dos apps, com as chaves, para o aviso de erro ir também
# para o WhatsApp do dono. Não mexe no webhook, nos avisos das pessoas nem na foto do perfil.
if [ "$1" = sentinela ]; then
  gcloud functions deploy vigiaErros $base --entry-point=vigiaErros --memory=256Mi --max-instances=5 \
    --trigger-location=us-central1 \
    --trigger-event-filters=type=google.firebase.database.ref.v1.created \
    --trigger-event-filters=instance=$P-default-rtdb \
    --trigger-event-filters-path-pattern=ref='/erros_apps/{dia}/{id}' \
    --update-env-vars="$W,WHATSAPP_MODELO_AVISO=${WHATSAPP_MODELO_AVISO:-aviso_trabalho}" >/dev/null
  echo "OK vigiaErros com WhatsApp"
  aviso_teste
  echo PUBLICADO_OK
  exit 0
fi
gcloud functions deploy whatsappWebhook $base --entry-point=whatsappWebhook --memory=256Mi --max-instances=3 --timeout=300s \
  --trigger-http --allow-unauthenticated \
  --update-env-vars="WHATSAPP_LIGADO=1,WHATSAPP_TOKEN=$WHATSAPP_TOKEN,WHATSAPP_NUMERO_ID=$WHATSAPP_NUMERO_ID,WHATSAPP_APP_SECRET=$WHATSAPP_APP_SECRET,WHATSAPP_VERIFICA=$WHATSAPP_VERIFICA,PORTAL_TRANSPARENCIA_CHAVE=${PORTAL_TRANSPARENCIA_CHAVE:-}" >/dev/null
echo "OK whatsappWebhook"
gcloud functions deploy avisoPush $base --entry-point=avisoPush --memory=256Mi --max-instances=5 \
  --trigger-location=us-central1 \
  --trigger-event-filters=type=google.firebase.database.ref.v1.created \
  --trigger-event-filters=instance=$P-default-rtdb \
  --trigger-event-filters-path-pattern=ref='/instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k}' \
  --update-env-vars="$W,WHATSAPP_MODELO_AVISO=${WHATSAPP_MODELO_AVISO:-aviso_trabalho},WHATSAPP_MODELO_CIENCIA=${WHATSAPP_MODELO_CIENCIA:-aviso_ciencia}" >/dev/null
echo "OK avisoPush"
# 16/12 (dono): o botão "Atualizar agora" roda em São Paulo, dentro do Brasil (os sites do governo só abrem do Brasil).
# A versão antiga, nos Estados Unidos, sai depois que a de São Paulo está no ar.
gcloud functions deploy atualizarDados --gen2 --region=southamerica-east1 --runtime=nodejs22 --source=. --quiet \
  --entry-point=atualizarDados --memory=1Gi --max-instances=2 --timeout=1800s \
  --trigger-http --allow-unauthenticated --update-env-vars="$W,NA_BRASIL=1,PORTAL_TRANSPARENCIA_CHAVE=${PORTAL_TRANSPARENCIA_CHAVE:-}" >/dev/null
gcloud functions delete atualizarDados --gen2 --region=us-central1 --quiet >/dev/null 2>&1 || true
echo "OK atualizarDados"
aviso_teste
echo "Endereço do webhook: $(gcloud functions describe whatsappWebhook --gen2 --region=us-central1 --format='value(serviceConfig.uri)')"
echo PUBLICADO_OK
