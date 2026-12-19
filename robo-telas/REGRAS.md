# Regras do robô e dos vigias (memória permanente)

Estas regras valem para toda rodada, toda tela, todo botão e todo vigia, inclusive o que for criado depois.

## 1. Tocar em tudo, sem exceção (dono, 11/12)

> "Ele tem que tocar em tudo cara, eu não quero perder tempo fazendo isso, mande ele tocar em tudo sem exceção! Em tudo! Em tudo."

- O robô **acha sozinho** tudo o que dá para tocar em cada tela: botão, link, aba, cartão, linha da lista, menu, ícone,
  caixa de marcar, lista de escolha. Não existe lista fixa: tela ou botão novo entra sozinho na próxima rodada.
- Quando um toque abre outra tela, janela ou aba, o robô vai até lá e toca em tudo de lá também.
- Toca até no que grava, conclui, apaga e sai (o que sai da conta fica para o fim).
- Em cada toque confere: erro no app, tela que quebrou, "Abrir/Ver" ou cartão que não abriu nada,
  toque que não fez nada, e o que **não conseguiu tocar**. Tudo isso vai para o WhatsApp do dono.
- O relatório de cada rodada lista o que ficou sem tocar e por quê.
- O aviso "Nova versão disponível" (dono, 13/12: "Pode fazer"): o robô toca nele como em tudo, mas não avisa como falha,
  porque ele só aparece quando o site é publicado no meio da rodada. Vai para a lista do que ficou sem tocar, com o motivo.

## 2. Só no cliente de teste do robô

- "Tocar em tudo" (ROBO_TUDO=1) só roda no cliente **Secretaria de Teste do Robô** (robo-teste), com contas e dados de mentira.
- Nunca entra em cliente real (Prefeitura de Maceió ou qualquer outro). Sem ROBO_TUDO, o robô só lê.
- O Time ADM fica fora do "tocar em tudo": lá o administrador vê e mexe em todos os clientes, inclusive os reais.
- A cada rodada as tarefas fixas do robô são refeitas do zero (functions/robo-cliente-rodar.js no nossotime).

## 3. Vigias: tudo, sem exceção

- **Sentinela** (dentro dos 3 apps, src/…/sentinela.ts): anota todo erro de todo usuário, em toda tela: erro de programação,
  ação que falhou, permissão negada, arquivo que não carregou, bloqueio da trava de segurança e erro escrito no console.
- **Vigia dos sites** (.github/workflows/vigia-sites.yml): confere os 3 sites, os redirecionamentos, o DNS e,
  um por um, todo arquivo que cada site carrega.
- **Travas** (scripts/travas.mjs em cada app): cada erro corrigido ganha uma trava; se voltar, a publicação para.

## 4. Sem mudar layout

- Robô e vigias só acham e corrigem erro. Nada de layout muda sem o dono pedir.

## 5. Limite de minutos

- Robôs somam no máximo 1.800 minutos de GitHub Actions por mês. O tempo de cada rodada (ROBO_TUDO_MIN) e o horário
  (robo-completo.yml) são ajustados para caber; o que não couber aparece no relatório como "não deu para tocar".

## Onde os robôs rodam (11/12)
- Dono: "veja o tempo tbm pra dividir com o Google Claude e não estourar o GitHub".
- No Google Cloud, de graça (job `robo-google`, ver `nossotime/gcp/robo-job.sh`): vigia dos sites a cada 4 horas e
  varredura completa, tocando em tudo, de 12 em 12 horas (04h e 16h de Maceió). O job conta os segundos do mês e
  pula rodadas antes de sair do uso grátis.
- No GitHub: só os robôs de cada mudança de código (Central de robôs, Robô de telas no PR) e os botões manuais.

## Travas contra volta de erros (dono, 13/12)

> "Vc tem que corrigir essas falhas e fazer com que não volte mais ok? Não adianta tá corrigindo toda hora e não eliminar o erro de uma vez por todas! Isso vale pra todas as correções já feitas e novas"

- Todo erro corrigido ganha uma trava em `travas/*.trava.mjs`, que confere de verdade (desenhando a tela ou simulando o aparelho) que o erro não voltou.
- As travas rodam sozinhas em todo `npm run build`: em cada PR (robô Bugs) e antes de cada publicação. Se uma falha, nada é publicado.
- Uma correção só vai ao ar junto com a trava dela, e a trava é testada contra o erro antigo antes (tem que falhar sem a correção).
