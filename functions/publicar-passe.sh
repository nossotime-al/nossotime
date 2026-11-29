#!/bin/bash
# Publica o login único (passe de 1 uso entre Nosso Time e Time Operação). Rodar no Cloud Shell do projeto timeoperacao-eb6d2.
set -e
gcloud config set project timeoperacao-eb6d2
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com iamcredentials.googleapis.com
cd ~ && rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
SA=$(gcloud projects describe timeoperacao-eb6d2 --format='value(projectNumber)')-compute@developer.gserviceaccount.com
# a função assina a entrada com a própria conta de serviço (sem chave baixada)
gcloud iam service-accounts add-iam-policy-binding "$SA" --member="serviceAccount:$SA" --role=roles/iam.serviceAccountTokenCreator --quiet
gcloud functions deploy passeUnico --gen2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=passeUnico --memory=256Mi --max-instances=3 --timeout=20s \
  --trigger-http --allow-unauthenticated --quiet
echo "PRONTO: login único no ar."
