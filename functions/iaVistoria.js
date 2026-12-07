/*
 * B3-02 (dono 07/12): nota da IA em cada ambiente da vistoria nova do Time Operação.
 * Só roda quando o vistoriador aperta "Gerar relatório" (rascunho nunca gasta). A nota da IA é a que vale.
 * O texto vem do banco (falas e nomes dos ambientes); o app só manda as fotos (pequenas) e os áudios sem texto.
 * Cópia de cada avaliação: instituicoes_extensoes/{inst}/ia_vistorias/{org}/{id}.
 */
const admin = require('firebase-admin')

const SITUACOES = ['Bom', 'Regular', 'Péssimo']
const CATEGORIAS = ['Hidráulica', 'Elétrica', 'Estrutura / Telhado', 'Climatização', 'Mobiliário', 'Limpeza / Outros']
const MAX_MIDIAS = 60
const MAX_B64 = 4 * 1024 * 1024
const MIMES = /^(image\/(jpeg|png|webp)|audio\/(webm|ogg|mp4|mpeg|aac|wav|x-m4a|m4a))$/

async function podeVistoria(u, org, v) {
  if (v.owner === u.uid) return true
  const db = admin.database()
  if ((await db.ref(`orgaos/${org}/usuarios/${u.uid}/ativo`).get()).val() === true) return true
  return (await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true
}

async function notasVistoria({ u, org, id, midias, comLimite, modelo }) {
  const db = admin.database()
  const v = (await db.ref(`orgaos/${org}/inspecoes/${id}`).get()).val()
  if (!v) throw Object.assign(new Error('Vistoria não encontrada. Salve e tente de novo.'), { codigo: 404 })
  if (!(await podeVistoria(u, org, v))) throw Object.assign(new Error('Você não faz parte desta equipe de inspeção.'), { codigo: 403 })
  if (v.status === 'completed') throw Object.assign(new Error('Esta vistoria já foi concluída.'), { codigo: 409 })
  const cfg = (await db.ref(`orgaos/${org}/config`).get()).val() || {}
  const inst = typeof cfg.instituicao === 'string' && /^[\w-]{1,128}$/.test(cfg.instituicao) ? cfg.instituicao : org
  const rooms = Array.isArray(v.rooms) ? v.rooms : Object.values(v.rooms || {})
  if (!rooms.length) throw Object.assign(new Error('A vistoria não tem ambientes.'), { codigo: 400 })
  const ids = new Set(rooms.map((r) => r.id))
  const lista = (Array.isArray(midias) ? midias : [])
    .filter((m) => m && ids.has(m.room) && (m.tipo === 'foto' || m.tipo === 'audio') && MIMES.test(String(m.mime)) && typeof m.b64 === 'string' && m.b64.length < MAX_B64)
    .slice(0, MAX_MIDIAS)

  const partes = [{ text: [
    'Você é o avaliador oficial de vistorias de prédios públicos (escolas, unidades de saúde e prédios da prefeitura).',
    `Área do cliente: ${cfg.area || 'educação'}.`,
    'Para CADA ambiente abaixo, leia o que o vistoriador falou/escreveu e olhe as fotos e áudios do ambiente.',
    'Dê a situação: "Bom" (sem problema relevante), "Regular" (problemas que precisam de manutenção, sem risco imediato) ou "Péssimo" (risco, uso prejudicado ou dano grave).',
    'Escreva uma descrição curta e objetiva (até 3 frases, português simples) do que foi visto e do que precisa ser feito.',
    `Se for "Péssimo", diga a categoria do problema principal, uma destas: ${CATEGORIAS.join(', ')}.`,
    'Não invente nada que não esteja na fala, no texto ou nas fotos. Se não houver informação suficiente, avalie com o que tem e diga isso na descrição.',
    'Responda só em JSON: {"ambientes":[{"id":"...","situacao":"Bom|Regular|Péssimo","descricao":"...","categoria_problema":"..."}]}',
  ].join('\n') }]
  for (const r of rooms) {
    const falas = (Array.isArray(r.falas) ? r.falas : Object.values(r.falas || {}))
      .map((f) => `- ${f.tipo === 'audio' ? 'fala' : 'escrito'}: ${String(f.texto || '').slice(0, 1500) || '(áudio sem texto, ouvir o anexo)'}`)
    partes.push({ text: `\nAMBIENTE id="${r.id}" nome="${String(r.name || '').slice(0, 120)}"\n${falas.join('\n') || '(sem falas)'}` })
    for (const m of lista.filter((x) => x.room === r.id)) {
      partes.push({ text: m.tipo === 'foto' ? `Foto do ambiente ${r.id}:` : `Áudio do vistoriador no ambiente ${r.id}:` })
      partes.push({ inline_data: { mime_type: m.mime, data: m.b64 } })
    }
  }

  const texto = await comLimite(inst, partes, 4000, true)
  let j
  try { j = JSON.parse(texto.replace(/^```(json)?|```$/g, '').trim()) } catch { throw Object.assign(new Error('A IA respondeu fora do formato. Tente de novo.'), { codigo: 502 }) }
  const porId = new Map((j.ambientes || []).map((a) => [a.id, a]))
  const notas = rooms.map((r) => {
    const a = porId.get(r.id) || {}
    const situacao = SITUACOES.includes(a.situacao) ? a.situacao : 'Regular'
    const nota = { id: r.id, situacao, descricao: String(a.descricao || 'A IA não conseguiu descrever este ambiente.').slice(0, 800) }
    if (situacao === 'Péssimo') nota.categoria_problema = CATEGORIAS.includes(a.categoria_problema) ? a.categoria_problema : 'Limpeza / Outros'
    return nota
  })
  await db.ref(`instituicoes_extensoes/${inst}/ia_vistorias/${org}/${id}`).set({ em: Date.now(), por: u.uid, modelo, notas, midias: lista.length })
  return { notas, modelo }
}

/** Fala que o navegador do celular não transformou em texto (ex.: Chrome do iPhone). Gasto pequeno, no limite do cliente. */
async function transcrever({ u, org, audio, comLimite }) {
  const db = admin.database()
  const ok = (await db.ref(`orgaos/${org}/usuarios/${u.uid}/ativo`).get()).val() === true
    || (await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true
  if (!ok) throw Object.assign(new Error('Você não faz parte desta equipe de inspeção.'), { codigo: 403 })
  if (!audio || !MIMES.test(String(audio.mime)) || !String(audio.mime).startsWith('audio/') || typeof audio.b64 !== 'string' || audio.b64.length > MAX_B64) {
    throw Object.assign(new Error('Áudio inválido.'), { codigo: 400 })
  }
  const cfg = (await db.ref(`orgaos/${org}/config/instituicao`).get()).val()
  const inst = typeof cfg === 'string' && /^[\w-]{1,128}$/.test(cfg) ? cfg : org
  const texto = await comLimite(inst, [
    { text: 'Transcreva em português do Brasil, palavra por palavra, o que a pessoa fala neste áudio de uma vistoria de prédio público. Responda só com o texto falado, sem comentários. Se não houver fala, responda vazio.' },
    { inline_data: { mime_type: audio.mime, data: audio.b64 } },
  ], 1500)
  return { texto: String(texto || '').trim().slice(0, 4000) }
}

module.exports = { notasVistoria, transcrever }
