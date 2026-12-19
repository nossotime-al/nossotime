#!/bin/bash
# O que roda dentro do job "coleta-dados-sp" (Google Cloud Run, São Paulo), todo dia às 6h de Maceió.
# Quem chama é a rotina de hora em hora dos robôs (gcp/rotina.sh), para não gastar um 4º despertador (o grátis é 3).
# Baixa o código mais novo do main (repositório público), instala as bibliotecas e roda a coleta.
set -eu
mkdir -p /w && cd /w
# 13/12: baixa o repositório inteiro (pequeno), porque as travas dos Dados públicos conferem também as telas e a rotina
# 19/12: repositórios privados; o código vem do balde do Google (gcp/partida.sh já baixou em /c)
cp -r /c/. . || { echo "não achou o código (gcp/partida.sh baixa codigo/nossotime.tgz do balde)"; exit 1; }
cd functions
# 15/12 (sugestão 26): o Novo Caged vem em arquivo .7z; a imagem do Node não traz o 7z
command -v 7z >/dev/null || { apt-get update -qq >/dev/null && apt-get install -y -qq p7zip-full >/dev/null; } || echo "7z não instalou: o emprego formal fica com o último dado"
npm install --omit=dev --no-audit --no-fund --loglevel=error >/dev/null || { echo "npm falhou"; exit 1; }
# 13/12 (dono: "fazer com que não volte mais"): a coleta usa o main mais novo; antes de gravar qualquer dado, as travas dos
# Dados públicos (convênios só do cliente, emendas, PNI, conferência...) têm que passar. Se uma falhar, a coleta do dia não roda
# (os dados de ontem ficam) e o dono é avisado no WhatsApp.
if ! node testar-dados-publicos.js; then
  echo "trava dos Dados públicos falhou: coleta de hoje não rodou"
  node -e 'require("fs").writeFileSync("resultado-travas-coleta.json", JSON.stringify({ falhas: [{ app: "Nosso Time", perfil: "coleta", tela: "Dados públicos", codigo: "VIGIA-TRAVA",
    detalhe: "uma trava dos Dados públicos achou de volta um erro que já tinha sido corrigido, então a coleta de hoje não rodou e os dados de ontem continuam no painel. Precisa corrigir antes da próxima coleta" }] }))'
  ROBO_NA_NUVEM=1 ROBO_RESULTADO=resultado-travas-coleta.json node robo-whatsapp-rodar.js || true
  exit 1
fi
exec node coleta-rodar.js "${INST:-}"
