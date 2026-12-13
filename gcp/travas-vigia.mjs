// Vigia das travas (dono 13/12: "fazer com que não volte mais"). Roda sozinho de hora em hora na rotina do Google (gcp/rotina.sh).
// Olha as publicações do Time ADM e do Time em Campo no GitHub (só leitura, repositórios públicos; o Nosso Time avisa
// sozinho, no próprio passo da publicação). Se uma trava achou um erro já corrigido
// de volta e por isso a publicação parou, escreve resultado-travas.json no formato do robô; o robo-whatsapp-rodar.js
// manda ao dono no WhatsApp (uma vez; o mesmo aviso só volta depois de 24 horas). Sem nada barrado, não manda nada.
import { writeFileSync } from 'node:fs'

const APPS = { timeoperacao: 'Time em Campo', timeadm: 'Time ADM' }
const PUBLICACOES = ['Publicar interface']
// passo de trava: o nome começa com "Travas" ou roda um dos conferidores
const ehPassoDeTrava = (nome = '') => /^Travas/i.test(nome) || /testar-dados-publicos|testar-raiox|travas\.mjs/i.test(nome)
// olha as últimas 26 horas: se o GitHub recusar a consulta numa hora (limite de consultas sem conta), a hora seguinte pega;
// cada publicação barrada avisa uma vez só (o robo-whatsapp-rodar.js não repete o mesmo aviso em 24 horas)
const JANELA = (Number(process.env.JANELA_HORAS) || 26) * 3600e3
const gh = async (caminho) => {
  const r = await fetch('https://api.github.com/repos/nossotime-al/' + caminho, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'nossotime-vigia-travas' } })
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`)
  return r.json()
}
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const falhas = []
for (const [repo, app] of Object.entries(APPS)) {
  try {
    const { workflow_runs: runs = [] } = await gh(`${repo}/actions/runs?branch=main&status=failure&per_page=20`)
    for (const run of runs) {
      if (!PUBLICACOES.includes(run.name) || Date.now() - Date.parse(run.updated_at) > JANELA) continue
      const { jobs = [] } = await gh(`${repo}/actions/runs/${run.id}/jobs`)
      const passo = jobs.flatMap((j) => j.steps || []).find((s) => s.conclusion === 'failure' && ehPassoDeTrava(s.name))
      if (!passo) continue
      falhas.push({ app, perfil: 'publicação', tela: run.name, codigo: 'VIGIA-TRAVA',
        detalhe: `uma trava achou de volta um erro que já tinha sido corrigido, e a publicação de ${quando(run.created_at)} não foi para o ar. ` +
          `O app continua na versão anterior, que estava certa. Precisa corrigir antes de publicar de novo` })
    }
  } catch (e) { console.log(`${app}: não deu para olhar as publicações agora (${e.message})`) }
}
writeFileSync('resultado-travas.json', JSON.stringify({ falhas }))
console.log(`publicações barradas por trava: ${falhas.length}`)
