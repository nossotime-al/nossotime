#!/bin/bash
# Cópias antigas das funções (dono 24/12: "Ajustar o Google"). Cada publicação deixa uma imagem no Artifact Registry
# (gcf-artifacts); em 24/12 eram 13,9 GB e o grátis é 0,5 GB. A função no ar não usa essa cópia: o Google guarda a dele.
# Política: apaga imagem com mais de 3 dias, mas sempre fica com as 2 mais novas de cada função.
# Uso: bash gcp/limpar-imagens.sh simular   (só escreve no registro do Google o que apagaria)
#      bash gcp/limpar-imagens.sh ligar     (o Google passa a apagar sozinho, em até 1 dia)
set -euo pipefail
MODO=${1:?simular ou ligar}
case "$MODO" in simular) OPC=--dry-run;; ligar) OPC=--no-dry-run;; *) echo "modo desconhecido: $MODO"; exit 1;; esac
PROJ=timeoperacao-eb6d2
cat > /tmp/politica.json <<'J'
[
  {"name": "apagar-antigas", "action": {"type": "Delete"}, "condition": {"tagState": "any", "olderThan": "3d"}},
  {"name": "ficar-com-2", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 2}}
]
J
for R in us-central1 southamerica-east1; do
  echo "== $R =="
  gcloud artifacts repositories set-cleanup-policies gcf-artifacts --project="$PROJ" --location="$R" --policy=/tmp/politica.json $OPC -q
  gcloud artifacts docker images list "$R-docker.pkg.dev/$PROJ/gcf-artifacts" --project="$PROJ" --format=json 2>/dev/null > /tmp/imagens.json
  # conta do que sai e do que fica, pela mesma regra
  node -e '
    const l = JSON.parse(require("fs").readFileSync("/tmp/imagens.json", "utf8")), g = {}
    for (const i of l) (g[i.package] ||= []).push({ em: Date.parse(i.createTime), b: Number(i.metadata?.imageSizeBytes || 0) })
    let sai = 0, fica = 0, bs = 0
    for (const v of Object.values(g)) v.sort((a, b) => b.em - a.em).forEach((x, n) => { if (n >= 2 && Date.now() - x.em > 3 * 864e5) { sai++; bs += x.b } else fica++ })
    console.log(`${Object.keys(g).length} pacotes: ${sai} imagens saem (${(bs / 1e9).toFixed(1)} GB somados, com partes repetidas), ${fica} ficam`)'
done
