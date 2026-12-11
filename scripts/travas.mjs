// 11/12: travas contra erros já corrigidos. Cada uma confere que a correção continua no código; se sumir, a publicação para.
import { readFileSync } from 'node:fs'

const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }

// 1) Painel no celular: os botões "Abrir" e "Ver" de "Para resolver agora" abrem a folha do item.
//    A folha (FolhaDetalhe) tem de estar na tela do celular, senão o toque não abre nada.
{
  const painel = readFileSync(new URL('../src/telas/Painel.tsx', import.meta.url), 'utf8')
  const i = painel.indexOf('if (celular) return')
  const trecho = i < 0 ? '' : painel.slice(i, i + 600)
  trava('Painel do celular abre a folha do item (Abrir/Ver)', i >= 0 && /<InicioCelular[\s\S]*?<FolhaDetalhe/.test(trecho.split('\n').slice(0, 6).join('\n')))
}

// 2) Pessoa sem nome gravado (ex.: participante só com "concluiu") não pode derrubar a tela do item.
//    As iniciais do avatar têm de aceitar nome vazio.
{
  const ui = readFileSync(new URL('../src/ui.tsx', import.meta.url), 'utf8')
  const gab = readFileSync(new URL('../src/telas/MeuGabinete.tsx', import.meta.url), 'utf8')
  const ok = (t) => /const iniciais = \(n\?: string\) => \(n \?\? ''\)\.trim\(\)/.test(t)
  trava('Avatar aceita pessoa sem nome (tela do item não quebra)', ok(ui) && ok(gab))
}

// 3) Chat: abrir uma conversa vazia gravava só "lida" e criava uma conversa sem nome, que derrubava a tela #chat.
//    Só marca lida com mensagem, a lista ignora a sobra e a busca aceita pessoa sem nome.
{
  const chat = readFileSync(new URL('../src/telas/Chat.tsx', import.meta.url), 'utf8')
  const dados = readFileSync(new URL('../src/lib/dados.ts', import.meta.url), 'utf8')
  trava('Chat não cria conversa sem nome nem quebra com ela', /if \(m\.length\) void marcarLida/.test(chat)
    && /const semAcento = \(t\?: string\) => \(t \?\? ''\)/.test(chat) && /filter\(\(\[, v\]\) => v && v\.outro\)/.test(dados))
}

if (falhas.length) { console.error(`\n${falhas.length} trava(s) falharam: um erro já corrigido voltou.`); process.exit(1) }
