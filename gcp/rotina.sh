#!/bin/bash
# Rotina no Google Cloud (11/12). Dono: "Faça a divisão de tudo que temos pra caber certinhos em ambos pra não ter gastos".
# Cloud Run job "robo-google" (us-central1, 1 vCPU, 512 MiB), chamado de hora em hora pelo único despertador
# novo (Cloud Scheduler "robo-google"; o grátis é de 3 despertadores e os outros 2 são relatorio-semanal e fechamento-indices).
#  - Toda hora: reenvio das cobranças não vistas em 2 horas (antes no GitHub, cobrancas.yml).
#  - Toda hora: comandos que se repetem (functions/repeticoes.js) criam o próximo cartão.
#  - Dia útil, na 1ª hora de trabalho: pergunta do projeto parado e aviso antes do atraso (functions/pergunta-projeto.js).
#  - 03h: cartões fechados há mais de 90 dias ficam leves (functions/arquivo.js guarda o histórico à parte).
#  - A cada 4 horas (00, 04, 08, 12, 16, 20): vigia dos sites (antes no GitHub, vigia-sites.yml do timeadm).
#  - 04h, 12h e 20h: dispara a varredura completa "varredura-google" (gcp/robo-job.sh); a do meio-dia começa pelo fim.
#  - 06h (segunda a sexta, menos feriado): dispara a coleta dos dados públicos em São Paulo ("coleta-dados-sp"), se ela existir.
#  - 06h, 13h e 20h (segunda a sexta, menos feriado): dispara o pente-fino dos contratos no job próprio, menor (pente-fino-sp); 07h, 14h e 21h: confere os portais.
# Para ficar de graça, guarda as bibliotecas num pacote no balde (não instala tudo de novo a cada hora).
set -u
INICIO=$(date +%s)
BALDE=${BALDE:-timeoperacao-eb6d2-robo}; PROJETO=timeoperacao-eb6d2
HORA=$(TZ=America/Maceio date +%H); MES=$(TZ=America/Maceio date +%Y-%m); MODO=${MODO:-auto}
token() { curl -s -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token | node -pe 'JSON.parse(require("fs").readFileSync(0)).access_token'; }
TOK=$(token)
enc() { node -pe 'encodeURIComponent(process.argv[1])' "$1"; }
baixar() { curl -sf -H "Authorization: Bearer $TOK" "https://storage.googleapis.com/storage/v1/b/$BALDE/o/$(enc "$1")?alt=media" -o "$2"; }
# 15/12: antes falhava calado (curl -sf); desde 11/12 nada foi guardado no balde (resultado da varredura e contador do
# grátis ficaram velhos). Agora mostra o código e o motivo do Google quando não guarda.
subir() { [ -f "$2" ] || { echo "não guardou $1: arquivo $2 não existe"; return 1; }
  local cod; cod=$(curl -s -o /tmp/subir.json -w '%{http_code}' -X POST -H "Authorization: Bearer $TOK" -H 'Content-Type: application/octet-stream' --data-binary @"$2" "https://storage.googleapis.com/upload/storage/v1/b/$BALDE/o?uploadType=media&name=$(enc "$1")")
  if [ "$cod" = 200 ]; then echo "guardado: $1"; else echo "não guardou $1 (código $cod): $(head -c 300 /tmp/subir.json | tr -d '\n')"; return 1; fi; }
disparar() { # job, região, [env extra em JSON]
  local corpo='{}'; [ -n "${3:-}" ] && corpo="{\"overrides\":{\"containerOverrides\":[{\"env\":$3}]}}"
  local cod; cod=$(curl -s -o /tmp/disparo.json -w '%{http_code}' -X POST -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
    -d "$corpo" "https://run.googleapis.com/v2/projects/$PROJETO/locations/$2/jobs/$1:run")
  case $cod in 200) echo "disparado: $1";; 404) echo "$1 ainda não existe"; return 44;; *) echo "não disparou $1 (código $cod)";; esac
}
# 24/12 (dono: "Ajustar o Google"): o pente-fino tem job próprio e menor (functions/publicar-pente-fino-sp.sh); se ele não
# existir, roda no job da coleta, como antes
pente_fino() { disparar pente-fino-sp southamerica-east1; [ $? = 44 ] && disparar coleta-dados-sp southamerica-east1 '[{"name":"FONTES","value":"pente_fino"}]'; }

# 28/12 (dono: "manter as do tempo de segunda a domingo, independente do feriado"): só a chuva e os alertas da Defesa Civil, no
# job pequeno (o mesmo do pente-fino, poucos minutos)
tempo() { local v='[{"name":"FONTES","value":"chuva_defesa_civil"}]'; disparar pente-fino-sp southamerica-east1 "$v"; [ $? = 44 ] && disparar coleta-dados-sp southamerica-east1 "$v"; }

# 29/12 (dono: "Deixe ele fazendo finais de semana tbm até concluir tudo, somente esse que vai ler de 2020 pra cá";
# depois, no cartão: "Todo dia, até terminar", com o feriado; e "terminar tudo dia 5 de janeiro"): às 8h e às 16h, só os diários antigos, até 6 meses por vez. Quando concluir, diarios-antigos.js para de pedir e nada mais liga.
antigos() { (cd functions && node diarios-antigos.js --falta) | tee /tmp/antigos.txt; grep -q '^DISPARAR$' /tmp/antigos.txt && disparar pente-fino-sp southamerica-east1 '[{"name":"FONTES","value":"diarios_antigos"}]'; }

mkdir -p /w && cd /w
# 19/12: repositórios privados; o código vem do balde do Google (gcp/partida.sh já baixou em /c)
cp -r /c/functions /c/gcp . 2>/dev/null || { baixar codigo/nossotime.tgz codigo.tgz && tar xzf codigo.tgz functions gcp; } || { echo "não achou o código no balde (codigo/nossotime.tgz)"; exit 1; }
CHAVE=$(sha1sum functions/package.json | cut -c1-12)
if baixar "cache/nm-$CHAVE.tgz" nm.tgz && tar xzf nm.tgz -C functions; then echo "bibliotecas do pacote guardado"
else (cd functions && npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null) && tar czf nm.tgz -C functions node_modules && subir "cache/nm-$CHAVE.tgz" nm.tgz && echo "bibliotecas instaladas e guardadas"; fi
export ROBO_NA_NUVEM=1

# 15/12 (dono): bate o ponto toda hora; o vigia do GitHub (vigia-coleta.yml) avisa se ficar 2 horas sem bater
[ -f functions/vigia-coleta-rodar.js ] && (cd functions && node vigia-coleta-rodar.js --batida)
# 16/12 (dono: "Pode fazer e juntar"): o horário do GitHub atrasa muito (o vigia de hora em hora rodou 1 vez em 24 horas).
# Aqui a rotina roda toda hora sem falhar: confere a coleta e avisa o dono. O vigia do GitHub fica de reserva (Google parado).
[ -f functions/vigia-coleta-rodar.js ] && { echo "== vigia da coleta =="; (cd functions && node vigia-coleta-rodar.js) || true; }
echo "== cobranças =="; (cd functions && node cobrancas-rodar.js)
# 14/12 (sugestão 3): comandos e tarefas que se repetem toda semana ou todo mês; cria o próximo cartão na hora certa
echo "== repetições =="; (cd functions && node repeticoes-rodar.js)
# 23/12 (dono): uma vez por dia útil pergunta à equipe do projeto parado e avisa o chefe antes do atraso (o robô confere a hora)
[ -f functions/pergunta-projeto-rodar.js ] && { echo "== perguntas dos projetos =="; (cd functions && node pergunta-projeto-rodar.js) || true; }
# 28/12 (dono): o índice de cada meta, de manhã e de tarde, vai para a linha do tempo e para todos que acompanham (o robô confere a hora)
[ -f functions/indice-meta-rodar.js ] && { echo "== índices das metas =="; (cd functions && node indice-meta-rodar.js) || true; }
# 22/12 (dono): Central de conexões. A busca roda em São Paulo (conexoesBuscar, privada); daqui só chama com o crachá do robô.
URL_CX=$(curl -s -H "Authorization: Bearer $TOK" "https://cloudfunctions.googleapis.com/v2/projects/$PROJETO/locations/southamerica-east1/functions/conexoesBuscar" | node -pe 'JSON.parse(require("fs").readFileSync(0)).serviceConfig?.uri||""' 2>/dev/null)
TOK_CX=$(curl -s -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=$URL_CX")
[ -n "$URL_CX" ] && { echo "== conexões =="; curl -s -m 560 -X POST -H "Authorization: Bearer $TOK_CX" "$URL_CX" | head -c 300; echo; }
# 14/12 (sugestão 10): uma vez por dia, às 03h, guarda à parte o histórico dos cartões fechados há mais de 90 dias
[ "$HORA" = 03 ] && { echo "== arquivo dos cartões antigos =="; (cd functions && node arquivo-rodar.js); }
# 13/12 (dono: "fazer com que não volte mais"): toda hora, vê se uma trava barrou a publicação do Time ADM ou do Time em Campo
# e, se barrou, avisa o dono no WhatsApp (uma vez por publicação). O Nosso Time avisa no próprio passo da publicação.
if [ -f gcp/travas-vigia.mjs ]; then
  echo "== travas das publicações =="
  node gcp/travas-vigia.mjs && cp resultado-travas.json functions/ && (cd functions && ROBO_RESULTADO=resultado-travas.json node robo-whatsapp-rodar.js)
fi

if [ "$MODO" = vigia ] || [ $((10#$HORA % 4)) = 0 ]; then
  echo "== vigia dos sites =="
  node gcp/vigia.mjs && cp resultado-vigia.json functions/ && (cd functions && ROBO_RESULTADO=resultado-vigia.json node robo-whatsapp-rodar.js)
fi
# no teste à mão (MODO=vigia) não dispara nada
if [ "$MODO" = auto ]; then
# varredura de 8 em 8 horas; a do meio-dia começa pelo fim, para as rodadas do dia somarem tudo
[ "$HORA" = 04 ] && disparar varredura-google us-central1
[ "$HORA" = 12 ] && disparar varredura-google us-central1 '[{"name":"ROBO_INVERTER","value":"1"}]'
[ "$HORA" = 20 ] && disparar varredura-google us-central1
case "$HORA" in 08|16) antigos;; esac
# 28/12 (dono: "só funciona de segunda a sexta quando não há feriado"): coleta e pente-fino não rodam no fim de semana nem em
# feriado (functions/dia-de-coleta.js). Se a conta do dia falhar, roda como antes.
DIA_COLETA=$( (cd functions && node dia-de-coleta.js) || echo SIM)
if [ "${DIA_COLETA%% *}" = NAO ]; then
  echo "sem coleta e sem pente-fino hoje (${DIA_COLETA#NAO }); às 6h roda só o tempo"
  [ "$HORA" = 06 ] && tempo
else
[ "$HORA" = 06 ] && disparar coleta-dados-sp southamerica-east1
# 22/12 (dono: "A coleta das 6h rodou certinho hoje?"): o horário do GitHub pulou as rodadas do pente-fino (6h, 13h e 20h).
# Agora quem dispara é esta rotina do Google, que roda toda hora; uma hora depois ela confere se o portal de cada cliente
# abriu e avisa o dono (functions/pente-fino-conferir-rodar.js). O pente-fino.yml do GitHub fica só para rodar à mão.
case "$HORA" in 06|13|20) pente_fino;; esac
# 22/12 (dono: "Esse erro não tem trava?"): toda hora confere se a última rodada do pente-fino rodou; se não gravou nada até
# 1h30 depois do horário, avisa o dono e pede de novo sozinha (functions/pente-fino-vigia-rodada.js)
if [ -f functions/pente-fino-vigia-rodada.js ]; then
  echo "== vigia das rodadas do pente-fino =="
  (cd functions && node pente-fino-vigia-rodada.js) | tee /tmp/vigia-pf.txt
  grep -q '^DISPARAR$' /tmp/vigia-pf.txt && pente_fino
fi
case "$HORA" in 07|14|21) [ -f functions/pente-fino-conferir-rodar.js ] && { echo "== conferência do pente-fino =="; (cd functions && node pente-fino-conferir-rodar.js "$(( ($(date +%s) - 3900) * 1000 ))") || true; };; esac
# 19/12 (dono: "isso tem que rodar só"): se a coleta de hoje caiu ou não terminou, tenta de novo sozinha (7h às 20h,
# até 3 vezes por dia; functions/coleta-recuperar.js decide e avisa o dono)
if [ "$HORA" != 06 ] && [ -f functions/coleta-recuperar.js ]; then
  echo "== recuperar coleta =="
  (cd functions && node coleta-recuperar.js) | tee /tmp/recuperar.txt
  grep -q '^DISPARAR$' /tmp/recuperar.txt && disparar coleta-dados-sp southamerica-east1
fi
fi
fi

GASTO=$(( $(date +%s) - INICIO ))
baixar "uso/rotina-$MES.txt" uso.txt || echo 0 > uso.txt
echo $(( $(cat uso.txt) + GASTO )) > uso.txt; subir "uso/rotina-$MES.txt" uso.txt
echo "rotina: ${GASTO}s nesta hora; $(cat uso.txt)s no mês"
