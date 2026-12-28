// Travas do robô de telas (dono, 13/12: nenhum erro corrigido pode voltar). Cada uma segura um alarme falso que já foi
// corrigido. Roda no Time ADM antes de publicar (travas/robo.trava.mjs, dentro do "npm run build") e na varredura do Google antes de usar o robô
// (nossotime/gcp/robo-job.sh): se uma falhar, a varredura não roda com o robô quebrado e o dono é avisado.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ler = (p) => { const u = new URL(p, import.meta.url); return existsSync(u) ? readFileSync(u, 'utf8') : '' }

export function travasDoRobo() {
  const t = []
  const r = ler('telas.mjs')
  // 13/12 (#94): o aviso de nova versão no meio da rodada virava "Erro no Nosso Time" no WhatsApp.
  t.push(['Robô: aviso de nova versão no meio da rodada não conta como falha', /aviso: e\.matches\('\.aviso-versao'\)/.test(r) && /if \(el\.aviso\) \{ naoTocou\.push/.test(r)])
  // 11/12 (#90): "Novo Comando"/"Nova Tarefa" acusados como "aba não abre" (o robô procurava pelo texto visível).
  t.push(['Robô: acha a aba pelo nome falado (Novo Comando / Nova Tarefa)', /\.or\(page\.locator\(`nav button\[aria-label=/.test(r)])
  // 11/12 (#89): "Entrar"/"Enviar link" com o formulário vazio virava "toque sem efeito".
  t.push(['Robô: botão de enviar com formulário vazio não é toque sem efeito', /checkValidity\(\)/.test(r) && /!formVazio/.test(r)])
  // 11/12 (#88): aba lenta no Google virava erro do app; WhatsApp/imprimir/baixar contava como toque sem efeito.
  t.push(['Robô: aba lenta não vira erro e WhatsApp/imprimir/baixar contam como saída', /dispatchEvent\('click'\)/.test(r) && /whatsapp\|compartilh\|imprimir\|baixar\|pdf/.test(r)])
  // 27/12: no anel do Órbita (desenho), o meio da caixa de cada pedaço é o número do centro, e o robô dizia "não dá para
  // tocar" em 10 telas. O robô toca na linha do anel, num ponto que o toque alcança de verdade, como a pessoa faz.
  t.push(['Robô: no desenho (anel do Órbita) toca na própria linha, não no meio da caixa', /instanceof SVGGeometryElement/.test(r) && /document\.elementFromPoint\(x, y\)/.test(r)
    && (r.match(/await tocarNaLinha\(alvo, 5000\)/g) || []).length === 2 && /tocarNaLinha\(a2, 4000\)/.test(r) && !/await alvo\.click\(/.test(r)
    && /mouse\.click\(p\.x, p\.y\)/.test(r) && !/position: p/.test(r)])
  // 11/12 (#84): regra do dono "tocar em tudo, sem exceção".
  t.push(['Robô: regra de tocar em tudo continua escrita', /Tocar em tudo, sem exceção/.test(ler('REGRAS.md'))])
  // 11/12 (#86): a rodada do meio-dia começa pelo fim, para as rodadas do dia cobrirem todas as telas.
  t.push(['Robô: rodada invertida (ROBO_INVERTER) continua cobrindo o fim da fila', /process\.env\.ROBO_INVERTER === '1'\) fila\.splice/.test(r)])
  // 11/12 e 30/11 (#46): senha errada da conta de teste ou conta sem acesso é pulada, não vira falha do app.
  t.push(['Robô: conta de teste sem acesso ou com senha errada é pulada, não vira erro do app', /const puladas = todas\.filter\(\(f\) => PULA\.test\(f\.codigo\) \|\| senhaDoRobo\(f\)\)/.test(r)])
  // Regra do dono: o que sai da conta fica para o fim da rodada (senão o resto das telas não é visitado).
  t.push(['Robô: Sair e encerrar sessão ficam para o fim', /por último, o que encerra a sessão/.test(r) && /const FIM = /.test(r)])
  // 11/12 (#82): janela "comandos novos para você" cobria a tela e virava falha; o robô fecha pelo botão que só adia.
  t.push(['Robô: fecha janelas pelo botão que só adia (Depois), nunca pelo que grava', /async function fecharJanelas/.test(r) && /depois\|agora não/.test(r)])
  return t
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ruins = travasDoRobo().filter(([nome, ok]) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); return !ok })
  if (ruins.length) { console.error(`\n${ruins.length} trava(s) do robô falharam: um erro já corrigido voltou.`); process.exit(1) }
}
