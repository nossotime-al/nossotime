#!/bin/bash
# O que roda dentro do job "coleta-dados-sp" (Google Cloud Run, São Paulo), todo dia às 6h de Maceió.
# Quem chama é a rotina de hora em hora dos robôs (gcp/rotina.sh), para não gastar um 4º despertador (o grátis é 3).
# Baixa o código mais novo do main (repositório público), instala as bibliotecas e roda a coleta.
set -eu
mkdir -p /w && cd /w
curl -sfL https://codeload.github.com/nossotime-al/nossotime/tar.gz/main | tar xz --strip-components=1 nossotime-main/functions \
  || { echo "não baixou o código"; exit 1; }
cd functions
npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null || { echo "npm falhou"; exit 1; }
exec node coleta-rodar.js
