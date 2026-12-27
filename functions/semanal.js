/*
 * Relatório semanal automático (pedido do dono): toda segunda-feira, 8h de Maceió.
 * Para cada órgão do Nosso Time, calcula os números da semana que passou e avisa o chefe
 * (Secretário; e o Prefeito/Governador no gabinete) com um alerta no celular. Ao tocar no alerta,
 * o app abre o relatório de 1 página já pronto para salvar em PDF ou mandar no WhatsApp.
 * Também guarda o resumo em instituicoes/{inst}/orgaos/{org}/semanal/{AAAA-MM-DD}.
 * Zero IA: só contagens.
 * Disparo: Cloud Scheduler chama a função HTTP relatorioSemanal (veja publicar-semanal.sh).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')

const db = () => admin.database()
const DIA = 86400e3
const fechado = (i) => ['resolvido', 'rejeitado', 'cancelado'].includes(i.status)

function numerosDaSemana(itens, agora) {
  const desde = agora - 7 * DIA
  const abertos = itens.filter((i) => !fechado(i))
  const atrasados = abertos.filter((i) => i.prazo < agora)
  const entregues = itens.filter((i) => i.status === 'resolvido' && i.fechamento && i.fechamento.em >= desde)
  const novos = itens.filter((i) => i.criado_em >= desde)
  const noPrazo = entregues.filter((i) => i.fechamento.em <= i.prazo).length
  return {
    novos: novos.length, entregues: entregues.length, abertos: abertos.length, atrasados: atrasados.length,
    no_prazo_pct: entregues.length ? Math.round((noPrazo / entregues.length) * 100) : null,
    pior: atrasados.sort((a, b) => a.prazo - b.prazo).slice(0, 3).map((i) => i.titulo),
  }
}

async function enviarPush(uid, msg) {
  const lista = Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token && t.app !== 'op')
  if (!lista.length) return 0
  const r = await admin.messaging().sendEachForMulticast({
    tokens: lista.map(([, t]) => t.token),
    data: semInglesDados({ titulo: msg.titulo, texto: msg.texto, url: './#relatorio-semanal', urgente: '', tag: 'semanal' }),
    webpush: { headers: { Urgency: 'normal', TTL: '172800' } },
  })
  return r.successCount
}

functions.http('relatorioSemanal', async (req, res) => {
  const agora = Date.now()
  const hoje = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10)
  const insts = (await db().ref('instituicoes').get()).val() || {}
  let avisados = 0, orgaos = 0
  for (const [inst, dadosInst] of Object.entries(insts)) {
    const gabinete = Object.entries((dadosInst && dadosInst.gabinete) || {}).filter(([, ok]) => ok === true).map(([uid]) => uid)
    for (const [org, o] of Object.entries((dadosInst && dadosInst.orgaos) || {})) {
      if (!o || (o.config && o.config.suspenso)) continue
      const itens = Object.values(o.itens || {})
      if (!itens.length) continue
      orgaos++
      const n = numerosDaSemana(itens, agora)
      await db().ref(`instituicoes/${inst}/orgaos/${org}/semanal/${hoje}`).set({ ...n, em: agora })
      const chefes = Object.entries(o.membros || {}).filter(([, m]) => m && m.ativo && m.tipo === 'secretario').map(([uid]) => uid)
      const nome = (o.config && o.config.nome) || org
      const texto = `${nome}: ${n.entregues} entregas, ${n.novos} novos, ${n.atrasados} atrasados${n.no_prazo_pct != null ? `, ${n.no_prazo_pct}% no prazo` : ''}. Toque para ver o PDF.`
      for (const uid of new Set([...chefes, ...gabinete.filter((g) => o.membros && o.membros[g])])) {
        avisados += await enviarPush(uid, { titulo: '📄 Relatório da semana', texto }).catch(() => 0)
      }
    }
  }
  res.status(200).send(`ok: ${orgaos} órgãos, ${avisados} alertas`)
})
