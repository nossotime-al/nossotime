/*
 * Alerta com a tela bloqueada (Diretriz V15, item 9).
 * Quando o app grava um aviso em instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k},
 * esta função manda a notificação (Firebase Cloud Messaging) para os aparelhos da pessoa,
 * mesmo com o app fechado. Zero IA: só repassa o texto do aviso.
 * Publicação (Cloud Shell): veja functions/LEIA-ME.md
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')
const { textoNivel } = require('./niveis')
const { umaVezPorEvento, primeiraVez, tokensUnicos } = require('./aviso-uma-vez') // dono 27/12: cada aviso sai uma vez só
const { cobraDemandaFechada } = require('./demanda-fechada') // dono 27/12: resolvida não cobra mais
admin.initializeApp({ databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })

/** B2-03: monta a mensagem completa do aviso (cartão, nível, prazo, descrição) e manda pelo WhatsApp. */
async function whatsappDoAviso(inst, org, uid, aviso) {
  if (process.env.WHATSAPP_LIGADO !== '1') return
  const { whatsapp } = require('./alertas')
  let detalhes = String(aviso.texto || '')
  // aviso curto (pergunta do projeto, 23/12): o texto já diz tudo, sem nível, prazo e descrição
  if (aviso.item && !aviso.curto) {
    const it = (await admin.database().ref(`instituicoes/${inst}/orgaos/${org}/itens/${aviso.item}`).get()).val()
    if (it) {
      const prazo = it.prazo ? new Date(it.prazo).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : ''
      const nivel = textoNivel(it.nivel) // normal, média e urgente (sugestão 2, 14/12)
      detalhes = [detalhes, [nivel, prazo && `prazo ${prazo}`].filter(Boolean).join(', '), it.descricao && `"${String(it.descricao).slice(0, 300)}"`].filter(Boolean).join(' · ')
    }
  }
  const link = `https://nossotime.site/${aviso.item ? `#item/${aviso.item}` : aviso.reuniao ? `#reuniao/${aviso.reuniao}` : ''}`
  const campos = [String(aviso.titulo), detalhes || '-', link]
  // B2-04 (dono): comando ou monitoramento do chefe vem com o botão "Dar ciência"; a ciência dada no WhatsApp
  // aparece no sistema (carimbo "pelo WhatsApp"). Modelo aviso_ciencia = aviso_pessoa + 1 botão de resposta rápida.
  const { precisaCiencia, botaoCiencia } = require('./whatsapp')
  // 08/12 (dono): só envio por enquanto; o botão Dar ciência volta com WHATSAPP_BOTOES=1 (após verificar a empresa na Meta)
  if (process.env.WHATSAPP_BOTOES === '1' && aviso.item && await precisaCiencia(inst, org, aviso.item, uid)) {
    return whatsapp([uid], process.env.WHATSAPP_MODELO_CIENCIA || 'aviso_ciencia', campos, null, null, null,
      (u, fone) => botaoCiencia(u, fone, inst, org, aviso.item))
  }
  await whatsapp([uid], process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', campos)
}

functions.cloudEvent('avisoPush', async (ev) => {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  const aviso = d && (d.delta !== undefined ? d.delta : d)
  const caminho = String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')
  const p = caminho.split('/') // instituicoes / inst / orgaos / org / avisos / uid / k
  const uid = p[5]
  if (!uid || !aviso || !aviso.titulo) return
  // dono 27/12: o mesmo aviso (ou o mesmo texto em 2 minutos) não sai de novo, nem no aparelho nem no WhatsApp
  if (!(await primeiraVez(admin.database(), p[1], p[3], uid, p[6], aviso))) return // também cobre o evento entregue duas vezes
  // dono 27/12: demanda já resolvida não cobra mais. Cobrança ou prazo de cartão fechado não sai no celular nem no
  // WhatsApp, e o aviso fica como lido (o app também tira da lista). A notícia do fechamento continua saindo.
  if (await cobraDemandaFechada(admin.database(), p[1], p[3], aviso)) { await admin.database().ref(caminho).update({ lido: true }).catch(() => undefined); return }
  // B2-03 (dono): toda notificação da pessoa vai também para o WhatsApp dela, com todos os detalhes.
  // Desligado até a finalização (WHATSAPP_LIGADO=1 e o modelo aviso_pessoa aprovado na Meta).
  await whatsappDoAviso(p[1], p[3], uid, aviso).catch((e) => console.error('whatsapp aviso', e.message))
  const lista = tokensUnicos(Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token && t.app !== 'op'))
  if (!lista.length) return
  const url = aviso.item ? `./#item/${aviso.item}` : aviso.reuniao ? `./#reuniao/${aviso.reuniao}` : './'
  const texto = String(aviso.texto || '')
  const r = await admin.messaging().sendEachForMulticast({
    tokens: lista.map(([, t]) => t.token),
    data: semInglesDados({ titulo: String(aviso.titulo), texto, url, urgente: aviso.urgente ? '1' : '', tag: 'aviso-' + p[6] }), // a mesma etiqueta do app aberto: um alerta por aparelho
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  })
  // aparelho que desinstalou ou tirou a permissão: apaga o registro
  await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
    ? admin.database().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
})

/* ------------------------------------------------------------------ Time em Campo (timeemcampo.site)
 * Alertas com o app fechado: chamado novo, chamado entregue a alguém, chamado resolvido,
 * inspeção começou e inspeção concluída. Quem recebe é decidido aqui (servidor), pelo perfil de cada um.
 */
const db = () => admin.database()
const lerEvento = (ev) => {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  return d || {}
}
const caminhoDe = (ev) => String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')

async function enviarOp(uids, msg) {
  const alvo = [...new Set(uids.filter(Boolean))]
  for (const uid of alvo) {
    const lista = tokensUnicos(Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token && t.app === 'op'))
    if (!lista.length) continue
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token),
      data: semInglesDados({ titulo: msg.titulo, texto: msg.texto || '', url: msg.url || './', urgente: msg.urgente ? '1' : '', tag: msg.tag || msg.titulo }),
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    })
    await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
      ? db().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
  }
}
async function usuariosOp(org, filtro) {
  const s = await db().ref(`orgaos/${org}/usuarios`).get()
  return Object.entries(s.val() || {}).filter(([, u]) => u && u.ativo === true && filtro(u)).map(([uid]) => uid)
}
const veChamados = (u) => u.role === 'adm_operacao' || u.role === 'operador_chamados' || u.escopo_tela === 'chamados' || u.escopo_tela === 'ambos'

functions.cloudEvent('opChamado', async (ev) => {
  const p = caminhoDe(ev).split('/') // orgaos / org / chamados / id
  const org = p[1], id = p[3]
  if (!org || !id) return
  const antes = lerEvento(ev).data || null
  const agora = (await db().ref(`orgaos/${org}/chamados/${id}`).get()).val()
  if (!agora) return
  const onde = `${agora.unidade_nome || 'Escola'} · ${agora.ambiente || ''}`.trim()
  const url = './#chamados'
  const novo = !antes && Date.now() - Number(agora.aberto_em || 0) < 5 * 60e3
  if (!antes && !novo) return
  if (novo) {
    const quem = (await usuariosOp(org, veChamados)).filter((u) => u !== agora.aberto_por)
    await enviarOp(quem, { titulo: (agora.prioridade === 'Urgente' ? '🚨 Chamado URGENTE' : '🛠️ Novo chamado'), texto: `${onde}${agora.categoria_problema ? ' · ' + agora.categoria_problema : ''}`, url, urgente: agora.prioridade === 'Urgente', tag: 'ch-' + id })
    if (agora.responsavel_uid && agora.responsavel_uid !== agora.aberto_por) await enviarOp([agora.responsavel_uid], { titulo: '📌 Chamado para você', texto: onde, url, urgente: agora.prioridade === 'Urgente', tag: 'ch-resp-' + id })
    return
  }
  if (agora.responsavel_uid && agora.responsavel_uid !== antes.responsavel_uid) {
    await enviarOp([agora.responsavel_uid], { titulo: '📌 Chamado para você', texto: onde, url, urgente: agora.prioridade === 'Urgente', tag: 'ch-resp-' + id })
  }
  if (agora.status === 'resolvido' && antes.status !== 'resolvido') {
    await enviarOp([agora.aberto_por].filter((u) => u !== agora.resolvido_por), { titulo: '✅ Chamado resolvido', texto: onde, url, tag: 'ch-ok-' + id })
  }
})

functions.cloudEvent('opInspecao', async (ev) => {
  const p = caminhoDe(ev).split('/') // orgaos / org / inspecoes / id
  const org = p[1], id = p[3]
  if (!org || !id) return
  const antes = lerEvento(ev).data || null
  if (antes && antes.status === 'completed') return
  const agora = (await db().ref(`orgaos/${org}/inspecoes/${id}`).get()).val()
  if (!agora) return
  const comecou = !antes && Date.now() - Date.parse(agora.created_at || agora.updated_at || '') < 5 * 60e3
  const concluiu = antes && antes.status !== 'completed' && agora.status === 'completed'
  if (!comecou && !concluiu) return
  if (!(await umaVezPorEvento(db(), ev))) return // dono 27/12: o mesmo evento não avisa duas vezes
  const escola = (await db().ref(`orgaos/${org}/unidades/${agora.unit_id}/name`).get()).val() || 'Escola'
  const quem = (await usuariosOp(org, (u) => u.role === 'adm_operacao')).filter((u) => u !== agora.owner)
  await enviarOp(quem, comecou
    ? { titulo: '🟢 Inspeção começou', texto: `${agora.inspector || ''} · ${escola}`, url: './', tag: 'insp-' + id }
    : { titulo: '📋 Inspeção concluída', texto: `${agora.inspector || ''} · ${escola}`, url: './#relatorios', tag: 'insp-ok-' + id })
})

// robôs vigias de segurança (registro e alertas)
require('./vigias')
require('./apagar-junto') // dono 27/12: apagou a meta ou o projeto, sai junto tudo o que era dele
require('./semanal')
require('./passe')
require('./codigoWhats') // dono 13/12: segunda etapa pelo WhatsApp nos três apps (entrar e ligar)
require('./coleta')
require('./cobrancas') // cobrança séria: reenvio em 2 horas (função HTTP reenviarCobrancas)
require('./ia') // IA do app (Gemini) com limite de gasto por cliente
require('./apagar') // apagar vistoria só com a senha de 6 dígitos (função apagarVistoria)
require('./aviso-teste') // dono 15/12: aviso de teste dos robôs no WhatsApp do dono (função avisoTesteDono)
require('./senha') // dono 14/12: senha de 6 dígitos criada, trocada e conferida só pelo servidor (função senhaSeis)
require('./salaVideo') // dono 27/12: passe da sala de vídeo, só para quem pode entrar na reunião (função passeVideo)
require('./pente-fino') // dono 21/12: página exclusiva Pente-fino dos contratos (função penteFino, depois da senha e do cargo)
require('./demo') // dono 20/12 (sugestão 46): cliente de demonstração para vendas (função demoCliente)
require('./lixeira') // dono 28/12: lixeira apaga de vez depois de 30 dias (função limparLixeira, todo dia às 3h)
require('./anexo') // dono 27/12: anexo só para quem pode ver (função anexoSeguro)
require('./espelho') // dono 13/12: entrar como qualquer cliente ou usuário pelo Time ADM (função entrarComo)
require('./assistenteAdm') // assistente do dono no Time ADM (Claude)
require('./conexoes') // dono 22/12: Central de conexões do Time ADM (conexoesAdm, apiNossoTime, conexoesBuscar)
require('./muse') // dono 26/12: conector do Nosso Time no Muse da Meta (função conectorMuse)
require('./whatsapp') // Modelo B do WhatsApp dos chefes (desligado até WHATSAPP_LIGADO=1)

/* ------------------------------------------------------------------ Avisos fixados (pedido do dono 30/11)
 * Quando o Gabinete do Prefeito/Governador, o Secretário (secretaria única) ou o Time ADM grava um aviso em
 * instituicoes/{inst}/orgaos/{org}/fixados/{id}, manda o alerta para o celular de cada membro ativo daquele órgão.
 * O aviso em si fica na tela do app até a pessoa fechar (isso é feito no app).
 */
functions.cloudEvent('fixadoPush', async (ev) => {
  const aviso = lerEvento(ev)
  const a = aviso.delta !== undefined ? aviso.delta : aviso
  const p = caminhoDe(ev).split('/') // instituicoes / inst / orgaos / org / fixados / id
  const inst = p[1]; const org = p[3]
  if (!inst || !org || !a || !a.titulo) return
  if (!(await umaVezPorEvento(db(), ev))) return // dono 27/12: o mesmo evento não avisa duas vezes
  const ms = await db().ref(`instituicoes/${inst}/orgaos/${org}/membros`).get()
  const uids = Object.entries(ms.val() || {}).filter(([, m]) => m && m.ativo === true).map(([uid]) => uid)
  for (const uid of uids) {
    const lista = tokensUnicos(Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token && t.app !== 'op'))
    if (!lista.length) continue
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token),
      data: semInglesDados({ titulo: (a.urgente ? 'Aviso urgente: ' : 'Aviso: ') + String(a.titulo), texto: String(a.texto || ''), url: './', urgente: a.urgente ? '1' : '', tag: 'fixado-' + p[5] }),
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    })
    await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
      ? db().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
  }
})

/* ------------------------------------------------------------------ Índice de Desempenho (Bloco 5)
 * Fechamento a cada 30 dias, chamado pelo Cloud Scheduler (POST /fecharIndices?inst=...&ano_mes=AAAA-MM).
 * Grava em instituicoes_extensoes/{inst}/indices_mensais/{ano_mes}. Ver fechamento-indices.js.
 */
const { registrarFechamento } = require('./fechamento-indices.js')
functions.http('fecharIndices', registrarFechamento())

/* ------------------------------------------------------------------ Substituto nas férias (sugestão 7, 14/12)
 * O que entra na caixa de quem está de férias entra também na caixa do substituto. Ver ferias.js.
 */
const ferias = require('./ferias')
functions.cloudEvent('feriasCaixa', ferias.feriasCaixa)
