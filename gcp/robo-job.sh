#!/bin/bash
# Robôs no Google Cloud (11/12). Dono: "veja o tempo tbm pra dividir com o Google Claude e não estourar o GitHub".
# Roda como Cloud Run job "robo-google" (us-central1, 1 vCPU, 2 GiB), chamado pelo Cloud Scheduler a cada 4 horas.
#  - Sempre: vigia dos sites (o que antes era o vigia-sites.yml do GitHub).
#  - Às 04h e às 16h de Maceió (de 12 em 12 horas): robô completo tocando em tudo no cliente de teste (robo-teste).
#    REGRA DO DONO (11/12): "tocar em tudo, sem exceção". Ver timeadm/robo/REGRAS.md. Nunca entra em cliente real.
#  - Para ficar de graça: conta os segundos usados no mês (gs://$BALDE/uso-AAAA-MM.txt). Passou de LIMITE_TARDE,
#    pula a rodada das 16h; passou de LIMITE_MES, pula a varredura até virar o mês (o vigia continua).
# O código vem direto do GitHub (repositórios públicos), sempre a versão mais nova do main.
set -u
INICIO=$(date +%s)
MODO=${MODO:-auto}; AVISAR=${AVISAR:-sim}; BALDE=${BALDE:-timeoperacao-eb6d2-robo}
LIMITE_TARDE=${LIMITE_TARDE:-110000}; LIMITE_MES=${LIMITE_MES:-140000}
HORA=$(TZ=America/Maceio date +%H); MES=$(TZ=America/Maceio date +%Y-%m)
token() { curl -s -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token | node -pe 'JSON.parse(require("fs").readFileSync(0)).access_token'; }
TOK=$(token)
baixar() { curl -sf -H "Authorization: Bearer $TOK" "https://storage.googleapis.com/storage/v1/b/$BALDE/o/$(node -pe 'encodeURIComponent(process.argv[1])' "$1")?alt=media" -o "$2"; }
subir() { [ -f "$2" ] && curl -sf -X POST -H "Authorization: Bearer $TOK" -H 'Content-Type: application/octet-stream' --data-binary @"$2" "https://storage.googleapis.com/upload/storage/v1/b/$BALDE/o?uploadType=media&name=$(node -pe 'encodeURIComponent(process.argv[1])' "$1")" >/dev/null && echo "guardado: $1"; }

mkdir -p /w && cd /w
curl -sfL https://codeload.github.com/nossotime-al/nossotime/tar.gz/main | tar xz --strip-components=1 || { echo "não baixou o código"; exit 1; }
mkdir -p timeadm && curl -sfL https://codeload.github.com/nossotime-al/timeadm/tar.gz/main | tar xz -C timeadm --strip-components=1 timeadm-main/robo || { echo "não baixou o robô"; exit 1; }
(cd functions && npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null) || { echo "npm falhou"; exit 1; }
export ROBO_NA_NUVEM=1

echo "== vigia dos sites =="
node gcp/vigia.mjs
cp resultado-vigia.json functions/ && (cd functions && ROBO_RESULTADO=resultado-vigia.json node robo-whatsapp-rodar.js)

baixar "uso-$MES.txt" uso.txt || echo 0 > uso.txt
USO=$(cat uso.txt 2>/dev/null || echo 0)
VARRER=0
if [ "$MODO" = varredura ]; then VARRER=1
elif [ "$MODO" = auto ] && { [ "$HORA" = 04 ] || [ "$HORA" = 16 ]; }; then VARRER=1; fi
if [ $VARRER = 1 ] && [ "$MODO" = auto ]; then
  if [ "$USO" -gt "$LIMITE_MES" ]; then echo "varredura pulada: ${USO}s usados no mês (limite grátis)"; VARRER=0
  elif [ "$HORA" = 16 ] && [ "$USO" -gt "$LIMITE_TARDE" ]; then echo "varredura das 16h pulada: ${USO}s usados no mês"; VARRER=0; fi
fi

if [ $VARRER = 1 ]; then
  echo "== robô completo (tocar em tudo) =="
  export GITHUB_ENV=/w/robo.env; : > "$GITHUB_ENV"
  (cd functions && node robo-cliente-rodar.js) | grep -v '::add-mask::'
  set -a; . /w/robo.env; set +a
  npm i --no-save --no-audit --no-fund --loglevel=error --prefix timeadm/robo playwright@1.63.0 >/dev/null
  npx --prefix timeadm/robo playwright install --with-deps --only-shell chromium >/dev/null 2>&1 || { echo "navegador não instalou"; }
  baixar conhecidas.json conhecidas.json || true
  ROBO_CONHECIDAS=conhecidas.json ROBO_TUDO=1 ROBO_TUDO_MIN=${ROBO_TUDO_MIN:-6} ROBO_SITES=NT,OP \
    ROBO_URL_NT='https://nossotime.site/?inst=robo-teste&org=robo-teste' ROBO_URL_OP='https://timeemcampo.site/?orgao=robo-teste' \
    node timeadm/robo/telas.mjs
  subir conhecidas.json conhecidas.json; subir ultima/resultado.json resultado.json; subir ultima/resultado.md resultado.md
  if [ "$AVISAR" != nao ] && [ -f resultado.json ]; then cp resultado.json functions/ && (cd functions && node robo-whatsapp-rodar.js); fi
fi

GASTO=$(( $(date +%s) - INICIO ))
echo $(( USO + GASTO )) > uso.txt; subir "uso-$MES.txt" uso.txt
echo "esta rodada: ${GASTO}s; no mês: $(( USO + GASTO ))s de 180000s grátis (vCPU)"
