#!/bin/bash
# Coleta de dados públicos no Google, em São Paulo (11/12, pedido do dono): o GitHub fica só de reserva.
# Por que São Paulo: os sites de vacinação (PNI), nutrição (SISVAN) e o portal de Alagoas recusam acesso de fora do Brasil.
# O que cria: um "job" do Cloud Run (roda node coleta-rodar.js, até 90 min, 1 CPU e 2 GiB) e o despertador às 6h de Maceió.
# Custo esperado: dentro da faixa grátis do Cloud Run (coleta de ~40 min/dia ≈ 72 mil de 240 mil vCPU-segundos grátis por mês).
# Rodar pelo GitHub (Publicar regras e funções → coleta-sp) ou no Cloud Shell do projeto timeoperacao-eb6d2.
set -euo pipefail
PROJ=timeoperacao-eb6d2
REG=southamerica-east1
JOB=coleta-dados-sp
gcloud config set project "$PROJ"
gcloud services enable run.googleapis.com cloudscheduler.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
SA=$(gcloud projects describe "$PROJ" --format='value(projectNumber)')-compute@developer.gserviceaccount.com
cd "$(dirname "$0")"
VARS="WHATSAPP_LIGADO=${WHATSAPP_LIGADO:-0}"
[ -n "${PORTAL_TRANSPARENCIA_CHAVE:-}" ] && VARS="$VARS,PORTAL_TRANSPARENCIA_CHAVE=$PORTAL_TRANSPARENCIA_CHAVE"
for k in WHATSAPP_TOKEN WHATSAPP_NUMERO_ID WHATSAPP_MODELO WHATSAPP_MODELO_SAUDE WHATSAPP_MODELO_ALERTA; do
  [ -n "${!k:-}" ] && VARS="$VARS,$k=${!k}"
done
gcloud run jobs deploy "$JOB" --source=. --region="$REG" --command=node --args=coleta-rodar.js \
  --tasks=1 --max-retries=0 --task-timeout=90m --cpu=1 --memory=2Gi \
  --service-account="$SA" --set-env-vars="$VARS" --quiet
# despertador: todo dia às 6h de Maceió
URI="https://run.googleapis.com/v2/projects/$PROJ/locations/$REG/jobs/$JOB:run"
gcloud scheduler jobs delete "$JOB" --location="$REG" --quiet 2>/dev/null || true
gcloud scheduler jobs create http "$JOB" --location="$REG" --schedule="0 6 * * *" --time-zone="America/Maceio" \
  --uri="$URI" --http-method=POST --oauth-service-account-email="$SA"
# a coleta antiga em us-central1 (função coletaDados, 9 min) não dá conta: o despertador dela sai, se existir
gcloud scheduler jobs delete coleta-dados --location=us-central1 --quiet 2>/dev/null || true
# primeira coleta agora, para conferir que os sites abrem de São Paulo
gcloud run jobs execute "$JOB" --region="$REG" --wait || { echo "A primeira coleta em São Paulo falhou: veja o registro do job $JOB."; exit 1; }
echo "PRONTO: coleta todo dia às 6h em São Paulo; o GitHub fica de reserva."
