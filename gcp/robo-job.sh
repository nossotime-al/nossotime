#!/bin/bash
# Varredura completa no Google Cloud (11/12). Dono: "Faça a divisão de tudo que temos pra caber certinhos em ambos pra não ter gastos".
# Cloud Run job "varredura-google" (us-central1, 1 vCPU, 2 GiB), disparado pela rotina (gcp/rotina.sh) às 04h, 12h e 20h de Maceió.
# REGRA DO DONO (11/12): "tocar em tudo, sem exceção". Ver timeadm/robo/REGRAS.md. Só no cliente de teste robo-teste.
# A rodada do meio-dia começa pelo fim (ROBO_INVERTER=1), para as do dia somarem tudo.
# Para ficar de graça: até 6 min por conta em cada site (cerca de 26 min por rodada) e no máximo LIMITE_MES segundos
# no mês (gs://$BALDE/uso/varredura-AAAA-MM.txt); passou disso, pula até virar o mês.
# O código vem direto do GitHub (repositórios públicos), sempre a versão mais nova do main.
set -u
INICIO=$(date +%s)
MODO=${MODO:-auto}; AVISAR=${AVISAR:-sim}; BALDE=${BALDE:-timeoperacao-eb6d2-robo}
LIMITE_MES=${LIMITE_MES:-140000}
HORA=$(TZ=America/Maceio date +%H); MES=$(TZ=America/Maceio date +%Y-%m)
token() { curl -s -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token | node -pe 'JSON.parse(require("fs").readFileSync(0)).access_token'; }
TOK=$(token)
baixar() { curl -sf -H "Authorization: Bearer $TOK" "https://storage.googleapis.com/storage/v1/b/$BALDE/o/$(node -pe 'encodeURIComponent(process.argv[1])' "$1")?alt=media" -o "$2"; }
# 15/12: antes falhava calado (curl -sf); desde 11/12 nada foi guardado no balde (resultado da varredura e contador do
# grátis ficaram velhos). Agora mostra o código e o motivo do Google quando não guarda.
# 15/12: a varredura leva ~35 min e a chave pega no começo já venceu quando chega a hora de guardar (o Google devolve a
# chave que tem em cache, às vezes com poucos minutos de vida). Por isso pega uma chave nova a cada vez que guarda.
subir() { [ -f "$2" ] || { echo "não guardou $1: arquivo $2 não existe"; return 1; }
  TOK=$(token)
  local cod; cod=$(curl -s -o /tmp/subir.json -w '%{http_code}' -X POST -H "Authorization: Bearer $TOK" -H 'Content-Type: application/octet-stream' --data-binary @"$2" "https://storage.googleapis.com/upload/storage/v1/b/$BALDE/o?uploadType=media&name=$(node -pe 'encodeURIComponent(process.argv[1])' "$1")")
  if [ "$cod" = 200 ]; then echo "guardado: $1"; else echo "não guardou $1 (código $cod): $(head -c 300 /tmp/subir.json | tr -d '\n')"; return 1; fi; }

mkdir -p /w && cd /w
# 19/12: repositórios privados; o código vem do balde do Google (gcp/partida.sh já baixou em /c). O robô de telas é a
# cópia robo-telas/ (o timeadm privado não chega ao Google): ver robo-telas/LEIA-ME.md
cp -r /c/. . 2>/dev/null || { baixar codigo/nossotime.tgz codigo.tgz && tar xzf codigo.tgz; } || { echo "não achou o código no balde (codigo/nossotime.tgz)"; exit 1; }
mkdir -p timeadm && cp -r robo-telas timeadm/robo || { echo "não achou o robô (robo-telas)"; exit 1; }
(cd functions && npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null) || { echo "npm falhou"; exit 1; }
export ROBO_NA_NUVEM=1

baixar "uso/varredura-$MES.txt" uso.txt || echo 0 > uso.txt
USO=$(cat uso.txt 2>/dev/null || echo 0)
VARRER=1
if [ "$USO" -gt "$LIMITE_MES" ] && [ "$MODO" != varredura ]; then echo "varredura pulada: ${USO}s usados no mês (limite para ficar no grátis)"; VARRER=0; fi
# 13/12 (dono: "fazer com que não volte mais"): antes de varrer, as travas do próprio robô (ex.: o aviso de nova versão não
# conta como falha; tocar em tudo, sem exceção). Se uma voltou, a varredura não roda com o robô errado e o dono é avisado.
if [ $VARRER = 1 ] && [ -f timeadm/robo/travas.mjs ] && ! node timeadm/robo/travas.mjs; then
  VARRER=0
  node -e 'require("fs").writeFileSync("functions/resultado-travas-robo.json", JSON.stringify({ falhas: [{ app: "Time ADM", perfil: "robô", tela: "varredura", codigo: "VIGIA-TRAVA",
    detalhe: "uma trava do robô de telas achou de volta um erro que já tinha sido corrigido, então a varredura completa não rodou para não dar aviso errado. Precisa corrigir o robô" }] }))'
  [ "$AVISAR" != nao ] && (cd functions && ROBO_RESULTADO=resultado-travas-robo.json node robo-whatsapp-rodar.js)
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
echo $(( USO + GASTO )) > uso.txt; subir "uso/varredura-$MES.txt" uso.txt
echo "varredura: ${GASTO}s nesta rodada; $(( USO + GASTO ))s no mês (limite ${LIMITE_MES}s)"
