#!/bin/bash
# Coleta de dados públicos no Google, em São Paulo (11/12, pedido do dono): o GitHub fica só de reserva.
# Dono: "veja o tempo tbm pra dividir com o Google Claude e não estourar o git hub"; aprovado na tabela de gastos ("Pode ligar").
# Por que São Paulo: os sites de vacinação (PNI), nutrição (SISVAN) e o portal de Alagoas recusam acesso de fora do Brasil.
# O que cria: só o job "coleta-dados-sp" do Cloud Run (1 CPU, 2 GiB, até 90 min). NÃO cria despertador: quem dispara
# às 6h é a rotina dos robôs (gcp/rotina.sh), porque o Cloud Scheduler só tem 3 despertadores grátis e os 3 já estão em uso.
# Sem Cloud Build nem Artifact Registry: usa a imagem pública do Node e baixa o código do GitHub na hora (functions/coleta-sp.sh).
# Custo esperado: 5 a 8 min por dia (uns 60 min no dia em que sai arquivo novo do SISVAN), bem dentro do grátis do Cloud Run.
# Rodar pelo GitHub: Publicar regras e funções → coleta-sp (usa a conta-robô do segredo FIREBASE_CONTA).
set -euo pipefail
PROJ=timeoperacao-eb6d2
REG=southamerica-east1
JOB=coleta-dados-sp
gcloud config set project "$PROJ" -q
gcloud services enable run.googleapis.com -q
SA=${CONTA:?falta a conta-robô}
VARS="WHATSAPP_LIGADO=${WHATSAPP_LIGADO:-0}"
[ -n "${PORTAL_TRANSPARENCIA_CHAVE:-}" ] && VARS="$VARS,PORTAL_TRANSPARENCIA_CHAVE=$PORTAL_TRANSPARENCIA_CHAVE"
for k in WHATSAPP_TOKEN WHATSAPP_NUMERO_ID WHATSAPP_MODELO WHATSAPP_MODELO_SAUDE WHATSAPP_MODELO_ALERTA; do
  [ -n "${!k:-}" ] && VARS="$VARS,$k=${!k}"
done
gcloud run jobs deploy "$JOB" --region="$REG" -q \
  --image=docker.io/library/node:22-bookworm \
  --tasks=1 --max-retries=0 --task-timeout=90m --cpu=1 --memory=2Gi \
  --service-account="$SA" --set-env-vars="$VARS" \
  --command=bash \
  --args=-c,"curl -sfL https://raw.githubusercontent.com/nossotime-al/nossotime/main/functions/coleta-sp.sh -o /coleta-sp.sh && bash /coleta-sp.sh"
echo "Despertadores no projeto (o grátis é 3; a coleta não ganha um próprio):"
gcloud scheduler jobs list --location=us-central1 --format='value(name.basename(),schedule,state)' 2>/dev/null || true
gcloud scheduler jobs list --location="$REG" --format='value(name.basename(),schedule,state)' 2>/dev/null || true
# primeira coleta agora, para conferir que os sites abrem de São Paulo
gcloud run jobs execute "$JOB" --region="$REG" --wait -q || { echo "A primeira coleta em São Paulo falhou: veja o registro do job $JOB."; \
  gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=$JOB" --limit=80 --format='value(textPayload)' --freshness=2h | tac; exit 1; }
sleep 45 # o registro do Google chega com atraso
gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=$JOB" --limit=400 --format='value(textPayload)' --freshness=2h | tac | grep -E '^\[|Coleta|: ok|falhou|PNI' || true
echo "PRONTO: coleta todo dia às 6h em São Paulo, disparada pela rotina dos robôs; o GitHub fica de reserva."
