#!/bin/bash
# Republica só os vigias de pessoas (vigiaUsuarioOp e vigiaMembroNt). Rodar no Cloud Shell.
set -e
gcloud config set project timeoperacao-eb6d2
cd ~ && rm -rf nt && git clone -q --depth 1 https://github.com/nossotime-al/nossotime nt && cd nt/functions
for f in vigiaUsuarioOp:/orgaos/{org}/usuarios/{uid} vigiaMembroNt:/instituicoes/{inst}/orgaos/{org}/membros/{uid}; do
  n=${f%%:*}; c=${f#*:}
  gcloud functions deploy $n --gen2 --region=us-central1 --runtime=nodejs22 --source=. --entry-point=$n --memory=256Mi --max-instances=3 \
    --trigger-location=us-central1 --trigger-event-filters=type=google.firebase.database.ref.v1.written \
    --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb --trigger-event-filters-path-pattern=ref="$c" --quiet >/dev/null
  echo "OK $n"
done
echo PUBLICADO_OK
