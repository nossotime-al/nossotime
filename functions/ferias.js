/*
 * Substituto nas férias (sugestão 7, dono 14/12, desenho A).
 * A pessoa marca em Configurações os dias de férias e quem fica no lugar dela (instituicoes/{inst}/orgaos/{org}/ferias/{uid}).
 * Enquanto durar, todo comando ou tarefa que entrar na caixa dela entra também na caixa do substituto: o servidor faz
 * isso sozinho, nenhum app precisa lembrar. Vale para qualquer caminho que entrega comando (app, repetição, WhatsApp,
 * apoio, repasse, @), porque todos gravam caixa/{uid}/{id}.
 * O substituto entra no item com o mesmo papel da pessoa (destino ou apoio), marcado com "substitui", e fica no
 * histórico. Quando as férias acabam, nada é tirado: quem recebeu continua no comando que pegou.
 * Sem laço: só entra quem ainda não está no item; quem mandou o comando nunca vira substituto do próprio pedido.
 */
// firebase-admin só é carregado quando roda de verdade, assim as contas puras podem ser conferidas sem instalar nada
const admin = { database: () => require('firebase-admin').database() }

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const MAX_MS = 90 * 864e5
const ABERTOS = ['aberto', 'andamento']
const nomeCurto = (n) => String(n || '').trim().split(/\s+/)[0] || String(n || '')
const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })

/** As férias valem agora? (mesma conta do app, src/lib/ferias.ts) */
function feriasValendo(f, agora) {
  return !!f && typeof f.de === 'number' && typeof f.ate === 'number' && f.ate > f.de && f.ate - f.de <= MAX_MS && agora >= f.de && agora <= f.ate
}

/**
 * Decide se o item que entrou na caixa de `uid` vai também para o substituto. Devolve null ou o participante a gravar.
 * Conta pura: recebe as férias, o item e o membro substituto já lidos do banco.
 */
function deveSubstituir({ uid, ferias, item, substituto, agora }) {
  if (!idOk(uid) || !feriasValendo(ferias, agora)) return null
  const sub = ferias.substituto
  if (!idOk(sub) || sub === uid) return null
  if (!item || !ABERTOS.includes(item.status)) return null
  if (item.criador === uid || item.criador === sub) return null
  const part = item.participantes && item.participantes[uid]
  if (!part) return null
  if (item.participantes[sub]) return null
  if (!substituto || substituto.ativo !== true) return null
  const nome = String(substituto.nome || ferias.substituto_nome || '').trim().slice(0, 120)
  if (!nome) return null
  return {
    sub,
    participante: { nome, papel: ['apoio', 'acompanha'].includes(part.papel) ? part.papel : 'destino', adicionado_por: 'sistema', em: agora, substitui: uid, substitui_nome: String(part.nome || '').slice(0, 120) },
    texto: `${nome} recebe este comando no lugar de ${part.nome || 'quem está de férias'} (de férias até ${dia(ferias.ate)}).`,
    aviso: { titulo: `${item.nivel === 'urgente' ? 'URGENTE: ' : ''}No lugar de ${nomeCurto(part.nome)}: ${String(item.titulo || '').slice(0, 200)}`, texto: `${nomeCurto(part.nome)} está de férias até ${dia(ferias.ate)} e você fica no lugar.` },
  }
}

const lerEvento = (ev) => {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  return d || {}
}
const caminhoDe = (ev) => String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')

/** Evento: algo entrou em instituicoes/{inst}/orgaos/{org}/caixa/{uid}/{id}. */
async function feriasCaixa(ev) {
  const p = caminhoDe(ev).split('/') // instituicoes / inst / orgaos / org / caixa / uid / id
  const [inst, org, uid, id] = [p[1], p[3], p[5], p[6]]
  if (p[0] !== 'instituicoes' || p[2] !== 'orgaos' || p[4] !== 'caixa' || ![inst, org, uid, id].every(idOk)) return
  const d = lerEvento(ev)
  if ((d.delta !== undefined ? d.delta : d) == null) return
  const db = admin.database()
  const base = `instituicoes/${inst}/orgaos/${org}`
  const ferias = (await db.ref(`${base}/ferias/${uid}`).get()).val()
  const agora = Date.now()
  if (!feriasValendo(ferias, agora) || !idOk(ferias.substituto)) return
  const [item, substituto] = await Promise.all([
    db.ref(`${base}/itens/${id}`).get().then((s) => s.val()),
    db.ref(`${base}/membros/${ferias.substituto}`).get().then((s) => s.val()),
  ])
  const r = deveSubstituir({ uid, ferias, item, substituto, agora })
  if (!r) return
  const k = db.ref(`${base}/itens/${id}/registros`).push().key
  const a = db.ref(`${base}/avisos/${r.sub}`).push().key
  await db.ref().update({
    [`${base}/itens/${id}/participantes/${r.sub}`]: r.participante,
    [`${base}/itens/${id}/registros/${k}`]: { uid: 'sistema', nome: 'Nosso Time', em: agora, tipo: 'substituto', texto: r.texto },
    [`${base}/itens/${id}/atualizado_em`]: agora,
    [`${base}/caixa/${r.sub}/${id}`]: agora,
    [`${base}/avisos/${r.sub}/${a}`]: { ...r.aviso, item: id, em: agora, ...(item.nivel === 'urgente' ? { urgente: true } : {}) },
  })
}

module.exports = { deveSubstituir, feriasValendo, feriasCaixa }
