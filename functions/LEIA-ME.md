# Alerta com a tela bloqueada (avisoPush)

Publicar ou atualizar (no Cloud Shell do console do Google Cloud, projeto timeoperacao-eb6d2):

```
rm -rf nossotime && git clone --depth 1 https://github.com/nossotime-al/nossotime && cd nossotime/functions
gcloud functions deploy avisoPush --gen2 --project=timeoperacao-eb6d2 --region=us-central1 --runtime=nodejs22 \
  --source=. --entry-point=avisoPush --memory=256Mi --max-instances=5 \
  --trigger-location=us-central1 \
  --trigger-event-filters=type=google.firebase.database.ref.v1.created \
  --trigger-event-filters=instance=timeoperacao-eb6d2-default-rtdb \
  --trigger-event-filters-path-pattern=ref='/instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k}'
```
