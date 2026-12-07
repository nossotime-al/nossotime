#!/bin/bash
# Publica de uma vez, no Cloud Shell do projeto timeoperacao-eb6d2:
# 1) as regras do banco (Time em Campo + Nosso Time), 2) o relatório semanal de segunda.
# O login único (publicar-passe.sh) fica separado: só sai com o "sim" do dono.
set -e
gcloud config set project timeoperacao-eb6d2
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime
echo "== Regras do banco"
curl -sf -X PUT -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "Content-Type: application/json" \
  --data-binary @"$HOME/nossotime/firebase/database.rules.json" \
  "https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/.settings/rules.json" && echo " regras publicadas"
echo "== Relatório semanal"
bash ~/nossotime/functions/publicar-semanal.sh
echo "PRONTO: regras + relatório semanal."
