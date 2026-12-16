/*
 * WhatsApp dos chefes, Modelo B "Quer incluir no seu radar?" (escolhido pelo dono em 06/12/2026).
 *
 * 1. O alerta chega no WhatsApp do chefe (functions/alertas.js) com 3 botões: "Sim, incluir", "Atualizar agora", "Só ciente".
 * 2. "Sim, incluir": o robô pergunta Comando, Monitoramento ou Monitoramento de obras e faz as perguntas do formulário
 *    do app (título e descrição já vêm do alerta; para quem; como medir; prazo; nível), mostra o resumo e cria o item
 *    no órgão do chefe, igual ao botão "Novo" do app (src/lib/dados.ts criarItem). Fica no Radar dele.
 *    Se escolher a secretaria da área do alerta, vai como pedido para a outra secretaria (igual ao app).
 * 3. "Atualizar agora": roda a coleta daquela fonte na hora e responde com o número novo.
 * 4. "Só ciente": marca ciente no alerta (some do painel dele).
 *
 * DESLIGADO até a finalização: sem WHATSAPP_LIGADO=1 a função responde e não faz nada.
 * Segredos: WHATSAPP_LIGADO, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_VERIFICA (texto qualquer, o mesmo
 * colado no painel da Meta em Webhooks), WHATSAPP_APP_SECRET (chave secreta do app da Meta, confere a assinatura).
 * Endereço do webhook: o da função whatsappWebhook (functions/publicar-whatsapp.sh).
 *
 * Só responde a números que receberam alerta (whatsapp_fones/{número}) e a quem ainda é membro ativo.
 * Dados (só o servidor lê e grava; sem regra no banco = ninguém do app acessa):
 *   whatsapp_fones/{número} = { uid, em }        whatsapp_ref/{id} = { inst, no, alerta, em }
 *   whatsapp_conversas/{número} = { uid, inst, org, ref, passo, d, em }    whatsapp_lidas/{id da mensagem} = em
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')

const db = () => admin.database()
const APP = process.env.APP_URL || 'https://nossotime.site/'
const DIA = 864e5
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const corta = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t }
const dataBr = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const CHEFES = ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario']

/* ------------------------------------------------------------------ envio (mensagens de sessão, 24 h depois do toque) */
async function enviar(fone, corpo) {
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone, ...corpo }),
  }).catch(() => null)
  if (!r || !r.ok) console.error('whatsapp envio falhou', r && r.status, r && (await r.text().catch(() => '')))
}
const texto = (fone, t) => enviar(fone, { type: 'text', text: { body: t, preview_url: true } })
/** Até 3 botões (título até 20 letras). */
const botoes = (fone, t, lista) => enviar(fone, { type: 'interactive', interactive: { type: 'button', body: { text: corta(t, 1024) },
  action: { buttons: lista.slice(0, 3).map(([id, title]) => ({ type: 'reply', reply: { id, title: corta(title, 20) } })) } } })
/** Lista de até 10 opções (título até 24 letras, descrição até 72). */
const lista = (fone, t, botao, linhas) => enviar(fone, { type: 'interactive', interactive: { type: 'list', body: { text: corta(t, 1024) },
  action: { button: corta(botao, 20), sections: [{ title: 'Opções', rows: linhas.slice(0, 10).map(([id, title, description]) => ({ id, title: corta(title, 24), ...(description ? { description: corta(description, 72) } : {}) })) }] } } })

/* ------------------------------------------------------------------ usado por alertas.js ao mandar o modelo */
/** Guarda número → pessoa e devolve os 3 botões do modelo com o código curto do alerta. */
async function botoesDoAlerta(uid, fone, inst, no, alertaId) {
  const digitos = fone.replace(/\D/g, '')
  await db().ref(`whatsapp_fones/${digitos}`).set({ uid, em: Date.now() })
  const id = db().ref('whatsapp_ref').push().key
  await db().ref(`whatsapp_ref/${id}`).set({ inst, no, alerta: alertaId, em: Date.now() })
  return ['incluir', 'atualizar', 'ciente'].map((acao, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: `${acao}|${id}` }] }))
}

/* ------------------------------------------------------------------ B2-04: ciência pelo WhatsApp */
const CHEFES_CIENCIA = ['secretario', 'gabinete', 'prefeito', 'vice_prefeito', 'gabinete_prefeito']
const CIENCIA_DESDE = Date.UTC(2026, 11, 6) // igual a src/lib/ciencia.ts
const itemRef = (inst, org, item) => db().ref(`instituicoes/${inst}/orgaos/${org}/itens/${item}`)

/** Mesma regra do app: comando do chefe, aberto, a pessoa está marcada, não criou e ainda não deu ciência. */
async function precisaCiencia(inst, org, item, uid) {
  const i = (await itemRef(inst, org, item).get()).val()
  if (!i || i.criador === uid || (i.ciencias || {})[uid] || Number(i.criado_em || 0) < CIENCIA_DESDE) return false
  if (['resolvido', 'rejeitado', 'cancelado'].includes(i.status)) return false
  const p = (i.participantes || {})[uid]
  if (!p || (p.papel !== 'destino' && p.papel !== 'apoio')) return false
  const c = (await db().ref(`instituicoes/${inst}/orgaos/${org}/membros/${i.criador}`).get()).val()
  return !c || CHEFES_CIENCIA.includes(c.tipo)
}

/** Guarda número → pessoa e devolve o botão "Dar ciência" do modelo aviso_ciencia. */
async function botaoCiencia(uid, fone, inst, org, item) {
  await db().ref(`whatsapp_fones/${fone.replace(/\D/g, '')}`).set({ uid, em: Date.now() })
  const id = db().ref('whatsapp_ref').push().key
  await db().ref(`whatsapp_ref/${id}`).set({ inst, org, item, ciencia: true, em: Date.now() })
  return [{ type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `ciencia_item|${id}` }] }]
}

async function darCienciaWhats(fone, uid, refId) {
  const ref = (await db().ref(`whatsapp_ref/${refId}`).get()).val()
  if (!ref || !ref.ciencia) return texto(fone, 'Esse aviso é antigo. Veja no app: ' + APP)
  const m = (await db().ref(`instituicoes/${ref.inst}/orgaos/${ref.org}/membros/${uid}`).get()).val()
  if (!m || !m.ativo) return texto(fone, 'Seu acesso não está mais ativo. Fale com a equipe do Nosso Time.')
  const i = (await itemRef(ref.inst, ref.org, ref.item).get()).val()
  if (!i || !(i.participantes || {})[uid]) return texto(fone, 'Esse comando não está mais com você. Veja no app: ' + APP)
  const ja = (i.ciencias || {})[uid]
  if (ja) return texto(fone, `Você já tinha dado ciência em ${dataBr(ja.em)}.`)
  await itemRef(ref.inst, ref.org, ref.item).child(`ciencias/${uid}`).set({ nome: m.nome || '', em: Date.now(), via: 'whatsapp' })
  return texto(fone, `*Ciência registrada.* Já aparece no sistema para quem mandou "${corta(i.titulo, 80)}". Ciência não é iniciar: o andamento continua no app.\n\nAbrir: ${APP}#item/${ref.item}`)
}

/* ------------------------------------------------------------------ quem é o chefe e onde cria o item */
async function quemE(inst, uid) {
  const orgs = (await db().ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
  let achado = null
  for (const [org, o] of Object.entries(orgs)) {
    const m = (o.membros || {})[uid]
    if (!m || !m.ativo) continue
    const cand = { org, m, nomeOrg: (o.config || {}).nome || org }
    if (!achado || (CHEFES.includes(m.tipo) && !CHEFES.includes(achado.m.tipo))) achado = cand
  }
  return achado && CHEFES.includes(achado.m.tipo) ? { ...achado, orgs } : null
}
async function assinatura(m, org) {
  const p = (m.nome || '').trim().split(/\s+/)[0] || m.nome
  const estado = (await db().ref(`orgaos/${org}/config/modelo`).get()).val() === 2
  const c = estado ? 'Governador' : 'Prefeito'
  if (m.tipo === 'prefeito') return `${c}(a) - ${p}`
  if (m.tipo === 'vice_prefeito') return `Vice-${c.toLowerCase()}(a) - ${p}`
  if (m.tipo === 'gabinete_prefeito') return `Gabinete do ${c} - ${p}`
  if (m.prefeito) return `${c}(a) - ${p}`
  return `Secretário(a) - ${p}`
}

/* ------------------------------------------------------------------ criar o item (mesma forma do app) */
async function criarItem(inst, org, eu, d, alerta) {
  const base = `instituicoes/${inst}/orgaos/${org}`
  const membros = (await db().ref(`${base}/membros`).get()).val() || {}
  const destinos = (d.destinos || []).filter((id) => membros[id] && membros[id].ativo).map((id) => ({ id, nome: membros[id].nome }))
  if (!destinos.length) throw new Error('ninguém escolhido')
  const agora = Date.now()
  const id = db().ref(`${base}/itens`).push().key
  const participantes = Object.fromEntries(destinos.map((m) => [m.id, { nome: m.nome, papel: 'destino', adicionado_por: eu.uid, em: agora }]))
  const resps = d.formato === 'simples' ? [] : destinos
  const k = db().ref('x').push().key
  const item = JSON.parse(JSON.stringify({
    tipo: 'comando', nivel: d.nivel, formato: d.formato, titulo: d.titulo, descricao: d.descricao || undefined, prazo: d.prazo, local: d.local || undefined,
    ...(d.formato !== 'simples' ? { medida: d.medida } : {}),
    criador: eu.uid, criador_nome: eu.m.nome, criador_assinatura: await assinatura(eu.m, org), criado_em: agora, atualizado_em: agora,
    status: 'aberto', participantes,
    responsaveis: resps.length ? Object.fromEntries(resps.map((m) => [m.id, m.nome])) : undefined,
    responsavel: resps[0] && resps[0].id, responsavel_nome: resps.map((m) => m.nome).join(', ') || undefined,
    progresso: d.formato === 'simples' || d.medida === 'entrega' ? undefined : 0,
    origem: 'whatsapp', alerta: alerta ? { fonte: alerta.fonte, titulo: alerta.titulo } : undefined,
    registros: { [k]: { uid: eu.uid, nome: eu.m.nome, em: agora, tipo: 'comentario', texto: `Criado pelo WhatsApp a partir do alerta: ${alerta ? `${alerta.titulo}. ${alerta.texto || ''} ${alerta.origem || ''}` : ''}`.trim() } },
  }))
  const mud = { [`${base}/itens/${id}`]: item, [`${base}/caixa/${eu.uid}/${id}`]: agora }
  for (const m of destinos) {
    mud[`${base}/caixa/${m.id}/${id}`] = agora
    mud[`instituicoes/${inst}/visualizacoes/${m.id}/${id}`] = { item_id: id, de_nome: eu.m.nome, texto: d.titulo, em: agora }
    mud[`${base}/avisos/${m.id}/${db().ref('x').push().key}`] = JSON.parse(JSON.stringify({ titulo: d.nivel === 'urgente' ? `URGENTE: ${d.titulo}` : `Novo Comando: ${d.titulo}`, texto: eu.m.nome, item: id, urgente: d.nivel === 'urgente' || undefined, em: agora }))
  }
  await db().ref().update(mud)
  return { id, destinos }
}
/** Secretaria da área (outro órgão): vai como pedido, igual ao "Qual secretaria vai resolver?" do app. */
async function enviarPedido(inst, org, eu, dest, d) {
  const id = db().ref(`instituicoes/${inst}/orgaos/${dest}/pedidos_externos`).push().key
  await db().ref(`instituicoes/${inst}/orgaos/${dest}/pedidos_externos/${id}`).set(JSON.parse(JSON.stringify({
    titulo: d.titulo, descricao: d.descricao || undefined, nivel: d.nivel, prazo: d.prazo,
    criador: eu.uid, criador_nome: eu.m.nome, criador_assinatura: await assinatura(eu.m, org), de_org: org, de_nome: eu.nomeOrg, criado_em: Date.now(), status: 'novo',
  })))
  await db().ref(`instituicoes/${inst}/orgaos/${org}/pedidos_enviados/${eu.uid}/${id}`).set({ dest, titulo: d.titulo, em: Date.now() })
}

/* ------------------------------------------------------------------ as perguntas (Modelo B) */
const FORMATOS = { simples: 'Comando', monitoramento: 'Monitoramento', obra: 'Monitoramento de obras' }
const NIVEL = { normal: 'Normal', media: 'Média', urgente: 'Urgente' }
const PRAZOS = { simples: [1, 3, 7], monitoramento: [7, 15, 30], obra: [30, 60, 90] }
/** 23:59 de Maceió (UTC-3) do dia dado. */
const fimMaceio = (ano, mes0, dia) => Date.UTC(ano, mes0, dia, 26, 59)
/** 23:59 de Maceió daqui a N dias. */
const fimDoDia = (dias) => { const h = new Date(Date.now() - 3 * 36e5); return fimMaceio(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate() + dias) }

async function perguntar(fone, c) {
  const d = c.d
  const p = (n) => `${n} de ${d.formato === 'obra' ? 6 : 5} · `
  switch (c.passo) {
    case 'tipo':
      return lista(fone, 'Como você quer acompanhar?', 'Escolher', [
        ['f:simples', 'Comando', 'alguém resolve e conclui'],
        ['f:monitoramento', 'Monitoramento', 'acompanha o avanço até o fim'],
        ['f:obra', 'Monitoramento de obras', 'com o local da obra'],
      ])
    case 'titulo':
      return botoes(fone, `${p(1)}Já preenchi pelo alerta:\n\n*Título:* ${d.titulo}\n*Descrição:* ${d.descricao || '-'}\n\nQuer manter?`, [['t:manter', 'Manter'], ['t:outro', 'Escrever outro']])
    case 'titulo_escrever':
      return texto(fone, 'Escreva o título na primeira linha. Se quiser, a descrição nas linhas de baixo.')
    case 'local':
      return texto(fone, `${p(2)}Qual o local da obra? (ex.: EM Padre Brandão)`)
    case 'quem': {
      const n = d.formato === 'obra' ? 3 : 2
      const ja = (d.destinos || []).length
      // B2-09/B2-10: ninguém marca o topo (Prefeito/Governador, Vices, Gabinete deles); Secretário só é marcado pelo topo
      const topo = (m) => ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(m.tipo) || m.prefeito === true
      const euM = (c.membros || {})[c.uid] || {}
      const membros = Object.entries(c.membros || {}).filter(([id, m]) => m && m.ativo && id !== c.uid && !(d.destinos || []).includes(id) && !topo(m) && (m.tipo !== 'secretario' || topo(euM)))
        .sort((a, b) => (CHEFES.includes(b[1].tipo) - CHEFES.includes(a[1].tipo)) || String(a[1].nome).localeCompare(String(b[1].nome), 'pt-BR')).slice(0, ja || !c.areaOrg ? 9 : 8)
      const linhas = membros.map(([id, m]) => [`p:${id}`, m.nome, m.setor_nome || ({ secretario: 'Secretário(a)', gabinete: 'Gabinete', assessoria: 'Assessoria', gabinete_prefeito: 'Gabinete', vice_prefeito: 'Vice' })[m.tipo] || ''])
      if (!ja && c.areaOrg) linhas.unshift([`s:${c.areaOrg.id}`, corta(c.areaOrg.nome, 24), 'vai como pedido para a secretaria da área'])
      if (!linhas.length) return texto(fone, 'Não achei ninguém ativo no seu órgão para receber. Crie pelo app: ' + APP)
      return lista(fone, `${p(n)}${d.formato === 'simples' ? 'Para quem vai?' : 'Quem acompanha?'}${ja ? `\n\nJá escolhidos: ${d.destinos.map((id) => c.membros[id].nome).join(', ')}` : ''}`, 'Escolher pessoa', linhas)
    }
    case 'mais':
      return botoes(fone, `Escolhidos: ${d.destinos.map((id) => c.membros[id].nome).join(', ')}.\nMais alguém?`, [['m:mais', 'Adicionar outra'], ['m:pronto', 'Pronto']])
    case 'medida':
      return botoes(fone, `${p(d.formato === 'obra' ? 4 : 3)}Como vai medir?\n\nCom porcentagem: cada avanço soma ao total.\nPor entregas: conta as entregas feitas.`, [['md:pct', 'Com porcentagem'], ['md:entrega', 'Por entregas']])
    case 'prazo': {
      const n = d.formato === 'simples' ? 3 : d.formato === 'obra' ? 5 : 4
      return botoes(fone, `${p(n)}Prazo? (ou escreva a data, ex.: 20/12)`, PRAZOS[d.formato].map((x) => [`pz:${x}`, x === 1 ? 'Amanhã' : `${x} dias`]))
    }
    case 'nivel': {
      const n = d.formato === 'simples' ? 4 : d.formato === 'obra' ? 6 : 5
      return botoes(fone, `${p(n)}Nível?`, [['n:normal', 'Normal'], ['n:media', 'Média'], ['n:urgente', 'Urgente']])
    }
    case 'confirma': {
      const quem = d.ext ? `${d.ext_nome} (pedido para a secretaria)` : d.destinos.map((id) => c.membros[id].nome).join(', ')
      const l = [`*${FORMATOS[d.formato]}:* ${d.titulo}`, d.descricao && `*Descrição:* ${d.descricao}`, d.local && `*Local:* ${d.local}`,
        `*${d.formato === 'simples' ? 'Para' : 'Responsáveis'}:* ${quem}`, d.formato !== 'simples' && `*Medida:* ${d.medida === 'pct' ? 'com porcentagem' : 'por entregas'}`,
        `*Prazo:* ${dataBr(d.prazo)} · ${NIVEL[d.nivel]}`].filter(Boolean)
      return botoes(fone, `Confira:\n\n${l.join('\n')}`, [['ok:criar', 'Criar'], ['ok:mudar', 'Mudar algo'], ['ok:cancelar', 'Cancelar']])
    }
  }
}

/** Próximo passo depois de uma resposta. Devolve false quando a resposta não serve para o passo atual. */
function avancar(c, r) {
  const d = c.d
  const [k, v] = r.id ? [r.id.split(':')[0], r.id.split(':').slice(1).join(':')] : ['txt', r.texto]
  const depoisQuem = () => (d.formato === 'simples' || d.ext ? 'prazo' : 'medida')
  switch (c.passo) {
    case 'tipo': if (k !== 'f' || !FORMATOS[v]) return false; d.formato = v; c.passo = 'titulo'; return true
    case 'titulo':
      if (k === 't' && v === 'manter') { c.passo = d.formato === 'obra' ? 'local' : 'quem'; return true }
      if (k === 't' && v === 'outro') { c.passo = 'titulo_escrever'; return true }
      if (k === 'txt') { c.passo = 'titulo_escrever'; return avancar(c, r) }
      return false
    case 'titulo_escrever': {
      if (k !== 'txt' || !String(v).trim()) return false
      const [t, ...resto] = String(v).trim().split('\n')
      d.titulo = corta(t.trim(), 140); d.descricao = resto.join('\n').trim() || d.descricao
      c.passo = d.formato === 'obra' ? 'local' : 'quem'; return true
    }
    case 'local': if (k !== 'txt' || !String(v).trim()) return false; d.local = corta(String(v).trim(), 140); c.passo = 'quem'; return true
    case 'quem':
      if (k === 's' && c.areaOrg && v === c.areaOrg.id) { d.ext = v; d.ext_nome = c.areaOrg.nome; d.formato = 'simples'; d.destinos = []; c.passo = 'prazo'; return true }
      if (k !== 'p' || !c.membros[v]) return false
      d.destinos = [...new Set([...(d.destinos || []), v])]; c.passo = 'mais'; return true
    case 'mais':
      if (k === 'm' && v === 'mais') { c.passo = 'quem'; return true }
      if (k === 'm' && v === 'pronto') { c.passo = depoisQuem(); return true }
      return false
    case 'medida': if (k !== 'md' || !['pct', 'entrega'].includes(v)) return false; d.medida = v; c.passo = 'prazo'; return true
    case 'prazo': {
      if (k === 'pz') { d.prazo = fimDoDia(Number(v)); c.passo = 'nivel'; return true }
      const m = k === 'txt' && String(v).match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/)
      if (!m) return false
      const h = new Date(Date.now() - 3 * 36e5)
      const ano = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : h.getUTCFullYear()
      let t = fimMaceio(ano, Number(m[2]) - 1, Number(m[1]))
      if (!m[3] && t < Date.now()) t = fimMaceio(ano + 1, Number(m[2]) - 1, Number(m[1]))
      if (!Number.isFinite(t) || t < Date.now()) return false
      d.prazo = t; c.passo = 'nivel'; return true
    }
    case 'nivel': if (k !== 'n' || !NIVEL[v]) return false; d.nivel = v; c.passo = 'confirma'; return true
    default: return false
  }
}

/* ------------------------------------------------------------------ atualizar agora */
function resumoFonte(id, x) {
  if (!x) return 'Ainda não há dado.'
  const n = (v) => Number(v || 0).toLocaleString('pt-BR')
  if (id === 'sinan') return Object.values(x.doencas || {}).filter((d) => d && d.ultima).map((d) => `${d.nome}: ${n(d.ultima.valor)} casos na semana ${d.ultima.semana}${d.acima ? ' (acima da média)' : ' (dentro da média)'}`).join('\n') || 'Sem casos novos.'
  if (id === 'pni') return Object.values(x.cobertura || {}).filter((c) => c && c.cobertura != null).map((c) => `${c.nome}: ${String(c.cobertura).replace('.', ',')}% (meta ${c.meta}%)`).join('\n')
  if (id === 'cadunico' && x.ultimo) return `Extrema pobreza: ${n(x.ultimo.extrema_pobreza)} ${x.ultimo.medida === 'pessoas' ? 'pessoas' : 'famílias'} (${x.ultimo.cad_mes_rotulo || x.ultimo.mes_rotulo})\nBolsa Família: ${n(x.ultimo.bolsa_familias)} famílias`
  if (id === 'siconfi' && x.minimos) return Object.entries(x.minimos).filter(([, m]) => m).map(([k, m]) => `${k === 'saude' ? 'Saúde' : k === 'educacao' ? 'Educação' : 'FUNDEB'}: ${String(m.aplicado).replace('.', ',')}% (mínimo ${m.minimo}%)`).join('\n')
  if (x.valor != null) return `${n(x.valor)} ${x.unidade || ''}`.trim()
  return 'Dado atualizado no painel.'
}
async function atualizarAgora(fone, ref) {
  const alerta = (await db().ref(`instituicoes_extensoes/${ref.inst}/${ref.no}/${ref.alerta}`).get()).val()
  if (!alerta || !alerta.fonte) return texto(fone, 'Esse alerta não existe mais.')
  await texto(fone, 'Buscando o dado agora. Leva alguns segundos.')
  // 16/12 (dono): a busca roda em São Paulo (os sites do governo só abrem do Brasil); este webhook fica nos Estados Unidos
  const r = await require('./coleta').atualizarNoBrasil(ref.inst, alerta.fonte).catch((x) => ({ ok: [], falhou: [`${alerta.fonte}: ${x.message}`] }))
  const x = (await db().ref(`instituicoes_extensoes/${ref.inst}/indicadores/${alerta.fonte}`).get()).val()
  const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })
  const falhou = r && r.falhou && r.falhou.length
  return botoes(fone, `*${alerta.titulo} · ${falhou ? 'a fonte não respondeu agora' : `atualizado ${hora}`}*\n\n${resumoFonte(alerta.fonte, x)}${falhou && x && x.coletado_em ? `\n\nÚltimo dado bom: ${dataBr(x.coletado_em)}.` : ''}`,
    [['incluir', 'Incluir no radar'], ['abrir', 'Abrir no app']])
}

/* ------------------------------------------------------------------ cada mensagem recebida */
async function receber(msg) {
  const fone = String(msg.from || '').replace(/\D/g, '')
  if (!fone) return
  // a Meta pode mandar a mesma mensagem de novo: só trata uma vez
  const lida = db().ref(`whatsapp_lidas/${String(msg.id || '').replace(/[.#$/[\]]/g, '_')}`)
  const t = await lida.transaction((v) => (v ? undefined : Date.now()))
  if (!t.committed) return
  const quem = (await db().ref(`whatsapp_fones/${fone}`).get()).val()
  if (!quem) return // número que nunca recebeu alerta: não responde
  const cRef = db().ref(`whatsapp_conversas/${fone}`)
  let c = (await cRef.get()).val()
  if (c && Date.now() - c.em > DIA) c = null

  // o que a pessoa tocou ou escreveu
  let r = {}
  if (msg.type === 'button') r = { id: msg.button && msg.button.payload, titulo: msg.button && msg.button.text }
  else if (msg.type === 'interactive') { const i = msg.interactive || {}; r = { id: (i.button_reply || i.list_reply || {}).id } }
  else if (msg.type === 'text') r = { texto: (msg.text || {}).body || '' }
  else return texto(fone, 'Aqui eu entendo só toques nos botões e texto.')

  // botões do alerta: incluir|ref, atualizar|ref, ciente|ref; botão do comando: ciencia_item|ref
  const [acao, refId] = String(r.id || '').split('|')
  if (acao === 'ciencia_item' && refId) return darCienciaWhats(fone, quem.uid, refId)
  if (refId && ['incluir', 'atualizar', 'ciente'].includes(acao)) {
    const ref = (await db().ref(`whatsapp_ref/${refId}`).get()).val()
    if (!ref) return texto(fone, 'Esse alerta é antigo. Veja no painel: ' + APP)
    const eu = await quemE(ref.inst, quem.uid)
    if (!eu) return texto(fone, 'Seu acesso não está mais ativo. Fale com a equipe do Nosso Time.')
    if (acao === 'atualizar') { await cRef.update({ uid: quem.uid, inst: ref.inst, ref, em: Date.now() }); return atualizarAgora(fone, ref) }
    if (acao === 'ciente') {
      await db().ref(`instituicoes_extensoes/${ref.inst}/${ref.no}/${ref.alerta}/cientes/${quem.uid}`).set({ nome: eu.m.nome || '', em: Date.now() })
      await cRef.remove()
      return texto(fone, 'Marcado como ciente. O alerta saiu do seu painel.')
    }
    return comecar(fone, cRef, quem.uid, ref, eu)
  }
  if (r.id === 'abrir') return texto(fone, APP + '#painel')
  if (r.id === 'incluir' && c && c.ref) { const eu = await quemE(c.ref.inst, quem.uid); if (eu) return comecar(fone, cRef, quem.uid, c.ref, eu) }

  if (!c || !c.passo) return texto(fone, 'Para criar um comando ou monitoramento, toque em "Sim, incluir" no alerta. Também dá para criar pelo app: ' + APP)
  if (r.texto && /^(cancelar|sair|parar)$/i.test(r.texto.trim())) { await cRef.remove(); return texto(fone, 'Cancelado. Nada foi criado.') }
  const eu = await quemE(c.inst, quem.uid)
  if (!eu) { await cRef.remove(); return texto(fone, 'Seu acesso não está mais ativo.') }
  c.membros = ((eu.orgs[c.org] || {}).membros) || {}
  c.d = c.d || {}

  if (c.passo === 'confirma') {
    if (r.id === 'ok:cancelar') { await cRef.remove(); return texto(fone, 'Cancelado. Nada foi criado.') }
    if (r.id === 'ok:mudar') { const a = (await db().ref(`instituicoes_extensoes/${c.inst}/${c.ref.no}/${c.ref.alerta}`).get()).val(); return comecar(fone, cRef, quem.uid, c.ref, eu, a) }
    if (r.id === 'ok:criar') {
      const alerta = (await db().ref(`instituicoes_extensoes/${c.inst}/${c.ref.no}/${c.ref.alerta}`).get()).val()
      try {
        if (c.d.ext) {
          await enviarPedido(c.inst, c.org, eu, c.d.ext, c.d)
          await texto(fone, `*Pedido enviado para ${c.d.ext_nome}.* Lá eles aceitam ou recusam com justificativa. Você acompanha no painel: ${APP}#painel`)
        } else {
          const { id, destinos } = await criarItem(c.inst, c.org, { uid: quem.uid, m: eu.m }, c.d, alerta)
          await texto(fone, `*${FORMATOS[c.d.formato]} criado e no seu Radar.* ${destinos.map((m) => m.nome).join(', ')} ${destinos.length > 1 ? 'foram avisados' : 'foi avisado(a)'} no app.\n\nAbrir: ${APP}#item/${id}`)
        }
        if (alerta) await db().ref(`instituicoes_extensoes/${c.inst}/${c.ref.no}/${c.ref.alerta}/cientes/${quem.uid}`).set({ nome: eu.m.nome || '', em: Date.now() })
      } catch (x) {
        console.error(x)
        await texto(fone, 'Não consegui criar agora. Tente pelo app: ' + APP)
      }
      return cRef.remove()
    }
    return perguntar(fone, c)
  }
  if (!avancar(c, r)) { await texto(fone, 'Não entendi. Toque numa das opções (ou escreva "cancelar").'); return perguntar(fone, c) }
  const { membros: _m, ...guardar } = c; void _m
  await cRef.set({ ...guardar, em: Date.now() })
  return perguntar(fone, c)
}

async function comecar(fone, cRef, uid, ref, eu, alertaJa) {
  const alerta = alertaJa || (await db().ref(`instituicoes_extensoes/${ref.inst}/${ref.no}/${ref.alerta}`).get()).val() || {}
  const { areaDoOrgao } = require('./alertas')
  // secretaria da área do alerta, quando não é o próprio órgão do chefe
  const area = Object.entries(eu.orgs).find(([org, o]) => org !== eu.org && alerta.area && alerta.area !== 'todas' && areaDoOrgao((o.config || {}).nome) === alerta.area)
  const c = {
    uid, inst: ref.inst, org: eu.org, ref, passo: 'tipo', em: Date.now(),
    areaOrg: area ? { id: area[0], nome: (area[1].config || {}).nome || area[0] } : null,
    d: { titulo: corta(alerta.titulo || 'Alerta', 140), descricao: [alerta.texto, alerta.origem].filter(Boolean).join(' · ') || undefined, destinos: [] },
  }
  await cRef.set(JSON.parse(JSON.stringify(c)))
  c.membros = (eu.orgs[eu.org] || {}).membros || {}
  return perguntar(fone, c)
}

/* ------------------------------------------------------------------ webhook da Meta */
functions.http('whatsappWebhook', async (req, res) => {
  const { WHATSAPP_LIGADO, WHATSAPP_VERIFICA, WHATSAPP_APP_SECRET } = process.env
  if (WHATSAPP_LIGADO !== '1') return res.status(200).send('desligado')
  // verificação do endereço no painel da Meta
  if (req.method === 'GET') {
    if (req.query['hub.mode'] === 'subscribe' && WHATSAPP_VERIFICA && req.query['hub.verify_token'] === WHATSAPP_VERIFICA) return res.status(200).send(String(req.query['hub.challenge']))
    return res.status(403).send('não')
  }
  // só aceita o que a Meta assinou com a chave secreta do app
  const ass = String(req.get('x-hub-signature-256') || '')
  const esperado = 'sha256=' + crypto.createHmac('sha256', WHATSAPP_APP_SECRET || '').update(req.rawBody || '').digest('hex')
  if (!WHATSAPP_APP_SECRET || ass.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(ass), Buffer.from(esperado))) return res.status(401).send('assinatura')
  try {
    for (const e of (req.body && req.body.entry) || []) for (const ch of e.changes || []) for (const m of (ch.value && ch.value.messages) || []) await receber(m)
  } catch (x) { console.error(x) }
  res.status(200).send('ok')
})

module.exports = { botoesDoAlerta, precisaCiencia, botaoCiencia, darCienciaWhats, avancar, perguntar, receber, resumoFonte, fimDoDia }
