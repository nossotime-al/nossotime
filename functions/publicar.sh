#!/bin/bash
# Publica a função avisoPush (rodar no Cloud Shell do projeto timeoperacao-eb6d2).
set -e
gcloud config set project timeoperacao-eb6d2
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com run.googleapis.com eventarc.googleapis.com artifactregistry.googleapis.com pubsub.googleapis.com
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy avisoPush --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=avisoPush --memory=256Mi --max-instances=5 \
  --trigger-location=us-central1 \
  --trigger-event-filters=type=google.firebase.database.ref.v1.created \
  --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb \
  --trigger-event-filters-path-pattern=ref='/instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k}' --quiet
for f in opChamado:chamados opInspecao:inspecoes; do
  nome=${f%%:*}; no=${f##*:}
  gcloud functions deploy $nome --gen2 --region=us-central1 --runtime=nodejs22 \
    --source=. --entry-point=$nome --memory=256Mi --max-instances=5 \
    --trigger-location=us-central1 \
    --trigger-event-filters=type=google.firebase.database.ref.v1.written \
    --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb \
    --trigger-event-filters-path-pattern=ref="/orgaos/{org}/$no/{id}" --quiet
done
echo PUBLICADO_OK
