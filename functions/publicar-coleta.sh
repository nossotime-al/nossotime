#!/bin/bash
# Publica o motor de coleta de dados públicos (Bloco 1: IBGE alfabetização e as próximas APIs).
# ANTIGO (16/12): a coleta roda no job de São Paulo (publicar-coleta-sp.sh) e o botão é publicado por publicar-acoes.sh.
# Este script só fica de registro e não publica nada fora do Brasil.
echo "Use functions/publicar-coleta-sp.sh (coleta em São Paulo)."; exit 0
# Roda sozinho todo dia às 6h de Maceió. Rodar no Cloud Shell do projeto timeoperacao-eb6d2.
set -e
gcloud config set project timeoperacao-eb6d2
gcloud services enable cloudscheduler.googleapis.com cloudfunctions.googleapis.com run.googleapis.com
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy coletaDados --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=coletaDados --memory=256Mi --max-instances=1 --timeout=540s \
  --trigger-http --no-allow-unauthenticated --quiet
URL=$(gcloud functions describe coletaDados --gen2 --region=us-central1 --format='value(serviceConfig.uri)')
SA=$(gcloud projects describe timeoperacao-eb6d2 --format='value(projectNumber)')-compute@developer.gserviceaccount.com
gcloud functions add-invoker-policy-binding coletaDados --region=us-central1 --member="serviceAccount:$SA" --quiet
gcloud scheduler jobs delete coleta-dados --location=us-central1 --quiet 2>/dev/null || true
gcloud scheduler jobs create http coleta-dados --location=us-central1 \
  --schedule="0 6 * * *" --time-zone="America/Maceio" --uri="$URL" --http-method=POST \
  --oidc-service-account-email="$SA" --oidc-token-audience="$URL"
# botão "Atualizar agora" da tela Dados públicos (B1-13): aberto, mas confere o login e o acesso de quem pede
gcloud functions deploy atualizarDados --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=atualizarDados --memory=512Mi --max-instances=2 --timeout=540s \
  --trigger-http --allow-unauthenticated --quiet
# primeira coleta agora, sem esperar o dia seguinte
gcloud scheduler jobs run coleta-dados --location=us-central1
echo "PRONTO: coleta de dados públicos todo dia às 6h (primeira rodada já disparada)."
