#!/bin/bash
# Publica o relatório semanal automático (toda segunda, 8h de Maceió). Rodar no Cloud Shell do projeto timeoperacao-eb6d2.
set -e
gcloud config set project timeoperacao-eb6d2
gcloud services enable cloudscheduler.googleapis.com cloudfunctions.googleapis.com run.googleapis.com
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy relatorioSemanal --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=relatorioSemanal --memory=512Mi --max-instances=1 --timeout=300s \
  --trigger-http --no-allow-unauthenticated --quiet
URL=$(gcloud functions describe relatorioSemanal --gen2 --region=us-central1 --format='value(serviceConfig.uri)')
SA=$(gcloud projects describe timeoperacao-eb6d2 --format='value(projectNumber)')-compute@developer.gserviceaccount.com
gcloud functions add-invoker-policy-binding relatorioSemanal --region=us-central1 --member="serviceAccount:$SA" --quiet
gcloud scheduler jobs delete relatorio-semanal --location=us-central1 --quiet 2>/dev/null || true
gcloud scheduler jobs create http relatorio-semanal --location=us-central1 \
  --schedule="0 8 * * 1" --time-zone="America/Maceio" --uri="$URL" --http-method=POST \
  --oidc-service-account-email="$SA" --oidc-token-audience="$URL"
echo "PRONTO: relatório semanal toda segunda às 8h."
