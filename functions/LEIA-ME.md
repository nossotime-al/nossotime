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

# Robôs vigias de segurança (functions/vigias.js)

Publicados pelo mesmo `publicar.sh`. Eles:
- guardam em `auditoria/AAAA-MM` cada ação sensível (ADM criado ou tirado, pessoa nova, desativada ou apagada, lixeira, chamado / inspeção / item apagado de vez);
- avisam o dono no celular e em `seguranca/alertas` quando aparece um ADM novo (feito por outra pessoa) ou quando alguém apaga 10 coisas ou mais na mesma hora.
Só o servidor grava nesses nós; só o dono lê.
