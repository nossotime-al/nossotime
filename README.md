# Nosso Time · nossotime.site

Fase 2 do ecossistema Nosso Time (Manual v17.2 TRAVADA): gestão estratégica, delegação e Sala de Comando.
**Zero IA no produto:** tudo é regra fixa no navegador (GitHub Pages) + Firebase (Auth, Realtime Database, Storage).

## O que tem
- **Entrada só por convite** do ADM (link de uso único, 48 ou 72 h, revogável, copiar ou WhatsApp). Tela pública só com E-mail, Senha, Entrar e Esqueci a senha.
- **Comando / Chamado**: Núcleo (Secretário, Gabinete, Assessoria) manda Comando para todos; setor manda Chamado só para setores. Normal / Média / Urgente (urgente pisca), prazo livre.
- **Monitoramento** (com ou sem responsável) e **Monitoramento de Obras** (responsável obrigatório, fotos, destaque). Aumentar % exige foto ou justificativa; o responsável valida.
- **Apoio ilimitado**, fechar com texto obrigatório, rejeitar com justificativa obrigatória.
- **Radar do Secretário**: atrasados com cobrança escrita. O secretário vê tudo, menos os chats privados.
- **Reuniões**: cartão vermelho do secretário (só Ciente), cartão amarelo entre setores (Aceitar / Recusar com justificativa), pedidos para participar, ata obrigatória para encerrar.
- **Chat privado 1 a 1**, quem está online, alertas no aparelho (botão Ativar Alertas), painel premium no computador.
- **3 modelos de layout**, escolhidos em Configurações (Modelo 1 é o padrão).

## O Timi sabe tudo do app

Toda atualização que cria, muda de nome ou tira uma função muda também o manual do Timi, no mesmo PR: `src/lib/agente/manual.ts` (o que é e como se usa) e, se for tela nova, a rota em `scripts/testar-manual.mjs`. As travas reprovam tela, item do menu, opção de Configurações ou botão ensinado que o Timi não saiba explicar. Se a mudança mexe em uma das perguntas decoradas, a resposta muda também em `src/lib/agente/memoria.ts` (as 559 são testadas em `scripts/testar-memoria-timi.mjs`). Os jeitos de pedir tarefa ficam em `src/lib/agente/pedidos.ts`; jeito novo que ele errar entra como uma linha em `scripts/timi-pedidos.mjs` (500, testados em `scripts/testar-pedidos-timi.mjs`).

## Termo de uso e privacidade

O texto fica em `src/termo/termo.json` (regras, termo, privacidade, permissões e as respostas do Timi). Dele saem a tela de aceite,
o aviso antes de cada permissão do aparelho, o endereço `#termo`, as respostas do Timi e as páginas públicas (`public/termos.html`,
`privacidade.html`, `exclusao-dados.html`, `termo.json`). O Time em Campo e o Time ADM guardam uma cópia igual de `src/termo/`.

A trava `scripts/trava-termo.mjs` barra a publicação quando entra no código uma permissão, um serviço de fora, um pacote, um dado
do banco, uma tela ou uma função do servidor que não esteja em `termo-cobertura.json`, e quando o texto muda sem versão nova.
Versão nova = todos aceitam de novo. Depois de mudar o termo: suba `versao`, rode `npm run termo` e `node scripts/trava-termo.mjs --registrar`.

## Firebase
Usa o mesmo projeto do Time em Campo (`timeoperacao-eb6d2`). Os dados do Nosso Time ficam em
`instituicoes/{instituição}/orgaos/{órgão}/…`; o Time em Campo continua em `orgaos/…`.

O Firebase aceita **um** arquivo de regras por projeto. Por isso `firebase/database.rules.json` é gerado juntando
as regras do Time em Campo (`firebase/timeoperacao.rules.json`) com as do Nosso Time (`scripts/regras.mjs`):

```
npm run regras
```

Publique sempre o arquivo gerado (Console do Firebase › Realtime Database › Regras) e `firebase/storage.rules` (Storage › Regras).

## Rodar no computador
```
npm install
npm run dev          # usa o Firebase de verdade
# com emuladores locais: http://localhost:5173/?emu
```
