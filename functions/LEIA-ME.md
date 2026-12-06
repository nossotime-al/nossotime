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

# Motor de coleta de dados públicos (functions/coleta.js, Bloco 1)

Todo dia às 6h de Maceió busca os dados públicos de cada cliente e grava em
`instituicoes_extensoes/{inst}/indicadores/{fonte}`. A cidade (prefeitura) ou o estado (governo) é achado
sozinho pelo nome do cliente; se o nome não bastar, o Time ADM grava o código IBGE no cliente (`ibge_codigo`).
O último dado bom nunca é apagado: se a coleta falhar, só ficam a hora da tentativa e o erro.
Fonte 1: alfabetização (IBGE, Censo 2022, SIDRA tabela 9543).
Ligar SEM Cloud Shell (caminho do dono): GitHub Actions "Coleta de dados públicos" (.github/workflows/coleta-dados.yml),
com o segredo FIREBASE_CONTA = chave JSON da conta de serviço (Firebase > Configurações do projeto > Contas de serviço >
Gerar nova chave privada). Com Cloud Shell, a alternativa é `bash functions/publicar-coleta.sh`.
Fonte 2: emendas parlamentares enviadas para a cidade (ou o estado), por área. Portal da Transparência; precisa do segredo PORTAL_TRANSPARENCIA_CHAVE (nunca no código).

## WhatsApp dos chefes (Modelo B, escolhido em 06/12/2026) — desligado até a finalização
- `alertas.js` manda cada alerta pelo modelo `recurso_recebido` (dinheiro) ou `alerta_dados` (frase pronta), com 3 botões: "Sim, incluir", "Atualizar agora", "Só ciente".
- `whatsapp.js` (função `whatsappWebhook`) recebe os toques: cria Comando, Monitoramento ou Monitoramento de obras no órgão do chefe fazendo as perguntas do formulário do app (ou manda pedido para a secretaria da área), roda a coleta da fonte na hora ("Atualizar agora") ou marca ciente.
- Só responde a números que já receberam alerta e a membros ativos; confere a assinatura da Meta (WHATSAPP_APP_SECRET).
- Publicar: `publicar-whatsapp.sh` (precisa de WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFICA).

## B1-13 SIH (robô do TABNET) e botão "Atualizar agora"
- `sih.js`: abre o formulário do TABNET (deftohtm.exe?sih/cnv/ni{UF}.def), acha as opções pelo nome e pede a tabela em texto. Cidade = filtro Município (código de 6 números); governo = estado inteiro.
- `coleta.js` função HTTP `atualizarDados`: botão "Atualizar agora" da tela Dados públicos (membro ativo, uma vez a cada 5 min por fonte). Publicar junto com a coleta na finalização.
