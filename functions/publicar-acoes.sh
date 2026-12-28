#!/bin/bash
# Finalização: publica as funções do servidor pelo GitHub Actions ("Publicar regras e funções", opção funcoes).
# Com o argumento "ia" (opção ia), publica só a função da IA. Com "dominio", o login único e a IA.
# Igual a publicar.sh + publicar-avisos.sh + publicar-semanal.sh + atualizarDados, sem Cloud Shell.
# A coleta diária NÃO entra aqui: ela já roda pelo GitHub Actions (coleta-dados.yml).
# WhatsApp (publicar-whatsapp.sh) e login único (publicar-passe.sh) ficam nos passos próprios.
set -e
P=timeoperacao-eb6d2
cd "$(dirname "$0")"
gcloud config set project $P
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com run.googleapis.com eventarc.googleapis.com \
  artifactregistry.googleapis.com pubsub.googleapis.com cloudscheduler.googleapis.com
base="--gen2 --region=us-central1 --runtime=nodejs22 --source=. --quiet"
evento() { # nome entrada tipo caminho maxinst
  gcloud functions deploy "$1" $base --entry-point="$2" --memory=256Mi --max-instances="${5:-5}" \
    --trigger-location=us-central1 \
    --trigger-event-filters=type=google.firebase.database.ref.v1.$3 \
    --trigger-event-filters=instance=$P-default-rtdb \
    --trigger-event-filters-path-pattern=ref="$4" >/dev/null
  echo "OK $1"
}
# Dono 27/12: apagou a meta ou o projeto, sai junto tudo o que era dele (functions/apagar-junto.js). Opção "junto" publica só isso.
apagar_junto() {
  evento apagarJuntoProjeto apagarJuntoProjeto deleted '/instituicoes/{inst}/orgaos/{org}/itens/{id}' 3
  evento apagarJuntoMeta apagarJuntoMeta created '/instituicoes/{inst}/orgaos/{org}/planos/{pid}/apagada' 3
  evento apagarJuntoVolta apagarJuntoVolta deleted '/instituicoes/{inst}/orgaos/{org}/lixeira/{id}' 3
  evento apagarJuntoReuniao apagarJuntoReuniao deleted '/instituicoes/{inst}/orgaos/{org}/reunioes/{id}' 3
}
if [ "$1" = junto ]; then
  apagar_junto
  echo PUBLICADO_OK
  exit 0
fi
# dono 27/12: a ligação de voz e vídeo saiu dos apps ("isso aí não funcionou, eu quero tirar"). As três funções dela
# saem do Google também (só as funções; nada do banco é apagado). Se já não existem, segue. Opção "sem-ligacao" faz só isso.
tirar_ligacao() {
  for f in chamadaPush chamadaUso chamadaServidores; do
    if gcloud functions describe "$f" --region=us-central1 --gen2 >/dev/null 2>&1; then
      gcloud functions delete "$f" --region=us-central1 --gen2 --quiet >/dev/null
    fi
    echo "OK sem $f"
  done
}
if [ "$1" = sem-ligacao ]; then
  tirar_ligacao
  echo PUBLICADO_OK
  exit 0
fi
# Opção "sentinela" (11/12): publica só o vigia de erros dos apps.
if [ "$1" = sentinela ]; then
  evento vigiaErros vigiaErros created '/erros_apps/{dia}/{id}' 5
  exit 0
fi
# Opção "lixeira" (dono 28/12): apaga de vez o que passou de 30 dias na lixeira, todo dia às 3h de Maceió (functions/lixeira.js).
lixeira_de_vez() {
  gcloud functions deploy limparLixeira $base --entry-point=limparLixeira --memory=2Gi --cpu=1 --max-instances=1 --timeout=540s \
    --trigger-http --no-allow-unauthenticated >/dev/null
  URL=$(gcloud functions describe limparLixeira --gen2 --region=us-central1 --format='value(serviceConfig.uri)')
  SA=$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com
  gcloud functions add-invoker-policy-binding limparLixeira --region=us-central1 --member="serviceAccount:$SA" --quiet >/dev/null
  gcloud scheduler jobs delete limpar-lixeira --location=us-central1 --quiet 2>/dev/null || true
  gcloud scheduler jobs create http limpar-lixeira --location=us-central1 \
    --schedule="0 3 * * *" --time-zone="America/Maceio" --uri="$URL" --http-method=POST --attempt-deadline=540s \
    --oidc-service-account-email="$SA" --oidc-token-audience="$URL" >/dev/null
  echo "OK limparLixeira (todo dia às 3h)"
}
if [ "$1" = lixeira ]; then
  lixeira_de_vez
  echo PUBLICADO_OK
  exit 0
fi
# Opção "anexo" (dono 27/12): a função que entrega anexo só para quem pode ver (mesmo cliente, secretaria, conversa).
anexo_seguro() {
  gcloud functions deploy anexoSeguro $base --entry-point=anexoSeguro --memory=512Mi --cpu=1 --concurrency=40 --max-instances=10 --timeout=60s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK anexoSeguro"
}
if [ "$1" = anexo ]; then
  anexo_seguro
  echo PUBLICADO_OK
  exit 0
fi
# Opção "apagar" (11/12, Time em Campo): publica só a função de apagar vistoria com a senha de 6 dígitos.
apagar_vistoria() {
  gcloud functions deploy apagarVistoria $base --entry-point=apagarVistoria --memory=256Mi --max-instances=5 --timeout=30s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK apagarVistoria"
}
if [ "$1" = apagar ]; then
  apagar_vistoria
  echo PUBLICADO_OK
  exit 0
fi
# Opção "demo" (20/12, dono, sugestão 46): cliente de demonstração para vendas (função demoCliente, só o dono).
demo_cliente() {
  gcloud functions deploy demoCliente $base --entry-point=demoCliente --memory=512Mi --max-instances=2 --timeout=300s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK demoCliente"
}
if [ "$1" = demo ]; then
  demo_cliente
  echo PUBLICADO_OK
  exit 0
fi
# Opção "senha" (14/12, dono): senha de 6 dígitos só pelo servidor (criar, trocar, conferir, ação padrão do painel).
# Publicar ANTES das regras que fecham pins/{uid} e antes dos 3 sites novos.
senha_seis() {
  gcloud functions deploy senhaSeis $base --entry-point=senhaSeis --memory=256Mi --max-instances=5 --timeout=30s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK senhaSeis"
}
# Opção "video" (27/12, dono): passe da sala de vídeo. A chave particular nasce aqui e fica só na função: ninguém copia nem cola.
#  Na primeira vez mostra a chave PÚBLICA, para cadastrar na 8x8; o número que a 8x8 devolve vai em functions/sala-video.json. Depois reaproveita a mesma.
passe_video() {
  local v env; env=$(mktemp)
  v=$(gcloud functions describe passeVideo --gen2 --region=us-central1 --format='value(serviceConfig.environmentVariables.VIDEO_CHAVE)' 2>/dev/null || true)
  if [ -z "$v" ]; then
    v=$(openssl genrsa -traditional 4096 2>/dev/null | base64 -w0); echo "::add-mask::$v"
    echo "Chave pública nova, para cadastrar na 8x8:"; echo "$v" | base64 -d | openssl rsa -pubout 2>/dev/null
  fi
  VIDEO_CHAVE="$v" node -e 'process.stdout.write(JSON.stringify({VIDEO_CHAVE:process.env.VIDEO_CHAVE,VIDEO_LIMITE:process.env.VIDEO_LIMITE||"25"}))' > "$env"
  gcloud functions deploy passeVideo $base --entry-point=passeVideo --memory=256Mi --max-instances=5 --timeout=30s \
    --env-vars-file="$env" --trigger-http --allow-unauthenticated >/dev/null
  rm -f "$env"
  echo "OK passeVideo"
}
if [ "$1" = video ]; then
  passe_video
  echo PUBLICADO_OK
  exit 0
fi
# Opção "conexoes" (22/12, dono): Central de conexões do Time ADM, em São Paulo (os sistemas do governo só abrem do Brasil).
#  conexoesAdm (crachá do Time ADM), apiNossoTime (pública, só com chave) e conexoesBuscar (privada, a rotina de hora em hora chama).
conexoes() {
  local SP="--gen2 --region=southamerica-east1 --runtime=nodejs22 --source=. --quiet"
  local V="NA_BRASIL=1"
  for k in WHATSAPP_TOKEN WHATSAPP_NUMERO_ID; do [ -n "${!k:-}" ] && V="$V,$k=${!k}"; done
  gcloud functions deploy conexoesAdm $SP --entry-point=conexoesAdm --memory=256Mi --max-instances=3 --timeout=60s \
    --trigger-http --allow-unauthenticated --update-env-vars="$V" >/dev/null
  echo "OK conexoesAdm"
  gcloud functions deploy apiNossoTime $SP --entry-point=apiNossoTime --memory=512Mi --max-instances=5 --timeout=60s \
    --trigger-http --allow-unauthenticated --update-env-vars="$V" >/dev/null
  echo "OK apiNossoTime"
  gcloud functions deploy conexoesBuscar $SP --entry-point=conexoesBuscar --memory=256Mi --max-instances=1 --timeout=540s \
    --trigger-http --no-allow-unauthenticated --update-env-vars="$V" >/dev/null
  local SA; SA=$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com
  gcloud functions add-invoker-policy-binding conexoesBuscar --region=southamerica-east1 --member="serviceAccount:$SA" --quiet >/dev/null
  echo "OK conexoesBuscar (só a conta do robô chama)"
}
if [ "$1" = conexoes ]; then
  conexoes
  echo PUBLICADO_OK
  exit 0
fi
# Opção "muse" (26/12, dono): conector do Nosso Time no Muse da Meta (functions/muse.js). Só por esta opção: não vai junto com as outras,
# porque o que a pessoa pergunta no Muse passa pela conta dela na Meta. Para desligar para todos: gcloud functions delete conectorMuse.
if [ "$1" = muse ]; then
  URL_MUSE="https://conectormuse-$(gcloud projects describe $P --format='value(projectNumber)').us-central1.run.app"
  gcloud functions deploy conectorMuse $base --entry-point=conectorMuse --memory=512Mi --max-instances=5 --timeout=120s \
    --trigger-http --allow-unauthenticated --update-env-vars="MUSE_BASE=$URL_MUSE,GEMINI_CHAVE=${GEMINI_CHAVE:-},GEMINI_MODELO=${GEMINI_MODELO:-gemini-3.5-flash-lite}" >/dev/null
  curl -fsS "$URL_MUSE/.well-known/oauth-protected-resource" >/dev/null
  echo "OK conectorMuse: $URL_MUSE/mcp"
  echo PUBLICADO_OK
  exit 0
fi
# Opção "pentefino" (21/12, dono): página exclusiva Pente-fino dos contratos (função penteFino, só depois da senha e do cargo).
pente_fino() {
  # 23/12 (dono): o pente-fino não usa mais IA; a publicação tira as chaves que a função tinha
  gcloud functions deploy penteFino $base --entry-point=penteFino --memory=512Mi --max-instances=5 --timeout=120s \
    --trigger-http --allow-unauthenticated --remove-env-vars=GEMINI_CHAVE,GEMINI_MODELO,ANTHROPIC_CHAVE >/dev/null
  echo "OK penteFino"
}
if [ "$1" = pentefino ]; then
  pente_fino
  echo PUBLICADO_OK
  exit 0
fi
if [ "$1" = senha ]; then
  senha_seis
  echo PUBLICADO_OK
  exit 0
fi
# Opção "espelho" (13/12, dono): entrar como qualquer cliente ou usuário pelo Time ADM.
# Publica a função entrarComo, o login único que carrega a marca, o apagar com a senha do dono e os vigias que anotam a entrada.
entrar_como() {
  gcloud functions deploy entrarComo $base --entry-point=entrarComo --memory=256Mi --max-instances=3 --timeout=20s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK entrarComo"
}
if [ "$1" = espelho ]; then
  entrar_como
  gcloud functions deploy passeUnico $base --entry-point=passeUnico --memory=256Mi --max-instances=3 --timeout=20s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK passeUnico"
  apagar_vistoria
  evento vigiaUsuarioOp vigiaUsuarioOp written '/orgaos/{org}/usuarios/{uid}' 3
  evento vigiaMembroNt vigiaMembroNt written '/instituicoes/{inst}/orgaos/{org}/membros/{uid}' 3
  evento vigiaLixeiraOp vigiaLixeira created '/orgaos/{org}/lixeira/{id}' 3
  evento vigiaLixeiraNt vigiaLixeira created '/instituicoes/{inst}/orgaos/{org}/lixeira/{id}' 3
  evento vigiaApagadoChamado vigiaApagado deleted '/orgaos/{org}/chamados/{id}' 3
  evento vigiaApagadoInspecao vigiaApagado deleted '/orgaos/{org}/inspecoes/{id}' 3
  evento vigiaApagadoItem vigiaApagado deleted '/instituicoes/{inst}/orgaos/{org}/itens/{id}' 3
  echo PUBLICADO_OK
  exit 0
fi
# Opção "dominio" (07/12, Time em Campo): publica de novo só o login único e a IA, com o domínio novo liberado.
if [ "$1" = dominio ]; then
  gcloud functions deploy passeUnico $base --entry-point=passeUnico --memory=256Mi --max-instances=3 --timeout=20s \
    --trigger-http --allow-unauthenticated >/dev/null
  echo "OK passeUnico"
fi
if [ "$1" != ia ] && [ "$1" != dominio ]; then
evento avisoPush avisoPush created '/instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k}'
evento fixadoPush fixadoPush created '/instituicoes/{inst}/orgaos/{org}/fixados/{id}'
evento opChamado opChamado written '/orgaos/{org}/chamados/{id}'
evento opInspecao opInspecao written '/orgaos/{org}/inspecoes/{id}'
evento vigiaUsuarioOp vigiaUsuarioOp written '/orgaos/{org}/usuarios/{uid}' 3
evento vigiaMembroNt vigiaMembroNt written '/instituicoes/{inst}/orgaos/{org}/membros/{uid}' 3
evento vigiaLixeiraOp vigiaLixeira created '/orgaos/{org}/lixeira/{id}' 3
evento vigiaLixeiraNt vigiaLixeira created '/instituicoes/{inst}/orgaos/{org}/lixeira/{id}' 3
evento vigiaApagadoChamado vigiaApagado deleted '/orgaos/{org}/chamados/{id}' 3
evento vigiaApagadoInspecao vigiaApagado deleted '/orgaos/{org}/inspecoes/{id}' 3
evento vigiaApagadoItem vigiaApagado deleted '/instituicoes/{inst}/orgaos/{org}/itens/{id}' 3
evento vigiaErros vigiaErros created '/erros_apps/{dia}/{id}' 5
apagar_junto
evento feriasCaixa feriasCaixa created '/instituicoes/{inst}/orgaos/{org}/caixa/{uid}/{id}'

# botão "Atualizar agora" da tela Dados públicos
VARS_BR="NA_BRASIL=1"
for k in PORTAL_TRANSPARENCIA_CHAVE WHATSAPP_LIGADO WHATSAPP_TOKEN WHATSAPP_NUMERO_ID; do [ -n "${!k:-}" ] && VARS_BR="$VARS_BR,$k=${!k}"; done
# 16/12 (dono): o botão "Atualizar agora" roda em São Paulo, dentro do Brasil (os sites do governo só abrem do Brasil).
# A versão antiga, nos Estados Unidos, sai depois que a de São Paulo está no ar.
gcloud functions deploy atualizarDados --gen2 --region=southamerica-east1 --runtime=nodejs22 --source=. --quiet \
  --entry-point=atualizarDados --memory=1Gi --max-instances=2 --timeout=1800s \
  --trigger-http --allow-unauthenticated --update-env-vars="$VARS_BR" >/dev/null
gcloud functions delete atualizarDados --gen2 --region=us-central1 --quiet >/dev/null 2>&1 || true
echo "OK atualizarDados"

# relatório semanal toda segunda às 8h de Maceió
gcloud functions deploy relatorioSemanal $base --entry-point=relatorioSemanal --memory=512Mi --max-instances=1 --timeout=300s \
  --trigger-http --no-allow-unauthenticated >/dev/null
URL=$(gcloud functions describe relatorioSemanal --gen2 --region=us-central1 --format='value(serviceConfig.uri)')
SA=$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com
gcloud functions add-invoker-policy-binding relatorioSemanal --region=us-central1 --member="serviceAccount:$SA" --quiet >/dev/null
gcloud scheduler jobs delete relatorio-semanal --location=us-central1 --quiet 2>/dev/null || true
gcloud scheduler jobs create http relatorio-semanal --location=us-central1 \
  --schedule="0 8 * * 1" --time-zone="America/Maceio" --uri="$URL" --http-method=POST \
  --oidc-service-account-email="$SA" --oidc-token-audience="$URL" >/dev/null
echo "OK relatorioSemanal (segunda 8h)"
apagar_vistoria
senha_seis
passe_video
pente_fino
anexo_seguro
entrar_como
demo_cliente
conexoes
fi
# IA do app (Gemini; Muse da Meta no Criar, com MUSE_CHAVE) com limite de gasto por cliente (functions/ia.js). Sem GEMINI_CHAVE, responde "IA ainda não ligada".
gcloud functions deploy ia $base --entry-point=ia --memory=512Mi --max-instances=8 --timeout=540s \
  --trigger-http --allow-unauthenticated --update-env-vars="GEMINI_CHAVE=${GEMINI_CHAVE:-},GEMINI_MODELO=${GEMINI_MODELO:-gemini-3.5-flash-lite},ANTHROPIC_CHAVE=${ANTHROPIC_CHAVE:-},MUSE_CHAVE=${MUSE_CHAVE:-}" >/dev/null
echo "OK ia"
# Assistente do dono no Time ADM (Claude, functions/assistenteAdm.js). Sem ANTHROPIC_CHAVE, responde "ainda não ligado".
gcloud functions deploy assistenteAdm $base --entry-point=assistenteAdm --memory=512Mi --max-instances=2 --timeout=300s \
  --trigger-http --allow-unauthenticated --update-env-vars="ANTHROPIC_CHAVE=${ANTHROPIC_CHAVE:-},GEMINI_CHAVE=${GEMINI_CHAVE:-},GEMINI_MODELO=${GEMINI_MODELO:-gemini-3.5-flash-lite}" >/dev/null
echo "OK assistenteAdm"
tirar_ligacao
echo PUBLICADO_OK
