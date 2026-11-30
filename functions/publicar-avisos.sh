#!/bin/bash
# Publica a função fixadoPush (alerta no celular quando sai um aviso fixado). Rodar no Cloud Shell do projeto timeoperacao-eb6d2.
set -e
gcloud config set project timeoperacao-eb6d2
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy fixadoPush --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=fixadoPush --memory=256Mi --max-instances=5 \
  --trigger-location=us-central1 \
  --trigger-event-filters=type=google.firebase.database.ref.v1.created \
  --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb \
  --trigger-event-filters-path-pattern=ref='/instituicoes/{inst}/orgaos/{org}/fixados/{id}' --quiet
echo PUBLICADO_OK
