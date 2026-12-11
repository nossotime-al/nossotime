// 11/12: travas contra erros já corrigidos. Cada uma confere que a correção continua no código; se sumir, a publicação para.
import { readFileSync } from 'node:fs'

const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }

// 1) Painel no celular: os botões "Abrir" e "Ver" de "Para resolver agora" abrem a folha do item.
//    A folha (FolhaDetalhe) tem de estar na tela do celular, senão o toque não abre nada.
{
  const painel = readFileSync(new URL('../src/telas/Painel.tsx', import.meta.url), 'utf8')
  const i = painel.indexOf('if (celular) return')
  const trecho = i < 0 ? '' : painel.slice(i, painel.indexOf('\n  }', i) > 0 ? i + 600 : i + 600)
  trava('Painel do celular abre a folha do item (Abrir/Ver)', i >= 0 && /<InicioCelular[\s\S]*?<FolhaDetalhe/.test(trecho.split('\n').slice(0, 6).join('\n')))
}

if (falhas.length) { console.error(`\n${falhas.length} trava(s) falharam: um erro já corrigido voltou.`); process.exit(1) }
