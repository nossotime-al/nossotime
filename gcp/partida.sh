#!/bin/bash
# Dono 19/12: os repositórios ficaram privados, e o Google não baixa mais o código do GitHub sem chave.
# Agora o GitHub manda o código para o balde do Google a cada publicação (.github/workflows/codigo-google.yml), e cada job
# do Google começa assim: pega a chave da própria conta-robô, baixa codigo/nossotime.tgz do balde e roda o script pedido.
# Uso (no deploy): --args=-c,"$(bash gcp/partida.sh gcp/rotina.sh)"
SCRIPT=${1:?diga o script, ex.: gcp/rotina.sh}
BALDE=${BALDE:-timeoperacao-eb6d2-robo}
cat <<FIM | tr '\n' ' '
T=\$(curl -s -H Metadata-Flavor:Google http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token | node -pe "JSON.parse(require('fs').readFileSync(0)).access_token") &&
mkdir -p /c && curl -sf -H "Authorization: Bearer \$T" "https://storage.googleapis.com/storage/v1/b/$BALDE/o/codigo%2Fnossotime.tgz?alt=media" | tar xz -C /c &&
bash /c/$SCRIPT
FIM
