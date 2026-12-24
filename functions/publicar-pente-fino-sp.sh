#!/bin/bash
# Job próprio e menor do pente-fino (dono 24/12: "Ajustar o Google", para gastar menos).
# Antes o pente-fino rodava 3 vezes por dia no job da coleta (2 CPUs, 8 GiB), que é grande por causa dos arquivos da coleta
# geral. O pente-fino usa até 1,4 GB: aqui ele roda com 1 CPU e 3 GiB, menos da metade do custo por minuto.
# Mesma região (São Paulo), mesmo código (functions/coleta-sp.sh) e mesma conta-robô. Não cria despertador: quem dispara é a
# rotina (gcp/rotina.sh); se este job não existir, ela usa o da coleta, como antes.
# Rodar pelo GitHub: Publicar regras e funções → pente-fino-job
set -euo pipefail
PROJ=timeoperacao-eb6d2
REG=southamerica-east1
JOB=pente-fino-sp
SA=${CONTA:?falta a conta-robô}
gcloud config set project "$PROJ" -q
# o Node fica com 2 GB; o resto é das bibliotecas, que no Cloud Run ocupam memória (a última opção vale sobre a de coleta-sp.sh)
VARS="FONTES=pente_fino,NODE_OPTIONS=--max-old-space-size=2048,WHATSAPP_LIGADO=${WHATSAPP_LIGADO:-0}"
[ -n "${PORTAL_TRANSPARENCIA_CHAVE:-}" ] && VARS="$VARS,PORTAL_TRANSPARENCIA_CHAVE=$PORTAL_TRANSPARENCIA_CHAVE"
for k in WHATSAPP_TOKEN WHATSAPP_NUMERO_ID WHATSAPP_MODELO WHATSAPP_MODELO_SAUDE WHATSAPP_MODELO_ALERTA; do
  [ -n "${!k:-}" ] && VARS="$VARS,$k=${!k}"
done
gcloud run jobs deploy "$JOB" --region="$REG" -q \
  --image=docker.io/library/node:22-bookworm \
  --tasks=1 --max-retries=0 --task-timeout=90m --cpu=1 --memory=3Gi \
  --service-account="$SA" --set-env-vars="$VARS" \
  --command=bash \
  --args=-c,"$(bash gcp/partida.sh functions/coleta-sp.sh)"
echo "PRONTO: job $JOB criado."
