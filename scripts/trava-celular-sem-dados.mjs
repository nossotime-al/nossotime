// Dono 28/12: "em versão de celular não se vê dado público e nem se cria meta! Isso é tarefa de tela grande". No celular o Timi responde o dado,
// com a fonte, a última atualização e o botão Compartilhar, sem mandar a pessoa para outra tela. Rodar: node scripts/trava-celular-sem-dados.mjs
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')

export function celularSemDados() {
  const erros = [], exige = (ok, m) => { if (!ok) erros.push(m) }
  const app = ler('src/App.tsx'), so = ler('src/telas/SoNaTelaGrande.tsx'), timi = ler('src/telas/fone/Timi.tsx')
  for (const r of ['dados', 'cobrancas', 'apresentacoes', 'pentefino', 'sala', 'telao']) exige(new RegExp(`ROTAS_DA_TELA_GRANDE = \\[[^\\]]*'${r}'`).test(so), `#${r} voltou a abrir no celular`)
  exige(/const soNaGrande = noCelularAgora && ROTAS_DA_TELA_GRANDE\.includes\(rota\)/.test(app) && /if \(soNaGrande\) tela = <SoNaTelaGrande/.test(app), 'o celular não barra mais as telas de dados públicos')
  exige(/rota === 'pentefino' && veDados && !soNaGrande/.test(app) && /rota === 'sala'\) && \(veTudo \|\| gabinete\) && !soNaGrande/.test(app), 'pente-fino ou Sala de Comando abrem no celular')
  for (const m of ['dados', 'apresentacoes', 'cobrancas']) for (const l of app.split('\n').filter((x) => x.includes(`href="#${m}"`) && x.includes('menu-item'))) exige(l.includes('!noCelular'), `#${m} está no menu do celular`)
  for (const f of ['src/telas/Celular.tsx', 'src/telas/fone/Telas.tsx', 'src/telas/inicio/Inicio.tsx']) exige(!/AlertasRecursos|DadosPublicos|DadosTela|irNova\(|central\/nova/.test(ler(f)), `${f}: dado público ou criação de meta na tela do celular`)
  exige(/!\(celular && SO_NA_GRANDE\.test\(abrir!\)\)/.test(timi) && /\{abreAqui\(f\.abrir\) &&/.test(timi), 'o Timi do celular mostra botão que abre dado público')
  exige(/ehDadoPublico\(f\) && <span className="tm-botoes"><Compartilhar texto=\{f\.texto\}/.test(timi) && /!f\.reservado && \/\^dados/.test(timi), 'a resposta de dado público perdeu o Compartilhar, ou o pente-fino ganhou')
  for (const f of ['src/lib/agente/dados.ts', 'src/lib/agente/detalhes.ts', 'src/telas/fone/Timi.tsx']) exige(!/(?:consulte|acesse|veja)[^'"`\n]{0,40}computador/i.test(ler(f)), `${f}: o Timi manda a pessoa para o computador`)
  return erros
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const e = celularSemDados(); for (const x of e) console.error('ERRO ' + x); console.log(e.length ? `${e.length} falhas` : 'celular sem dados públicos: ok'); process.exit(e.length ? 1 : 0) }
