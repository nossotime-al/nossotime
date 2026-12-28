/*
 * Robôs vigias (segurança). Zero IA: regras fixas.
 * Ficam olhando o banco e:
 *  1. guardam um registro (auditoria/AAAA-MM) de toda ação sensível: ADM criado ou tirado, pessoa desativada ou apagada,
 *     item mandado para a lixeira, chamado / inspeção / item apagado de vez;
 *  2. avisam o dono no celular (e em seguranca/alertas) quando acontece algo suspeito:
 *     ADM novo, ou a mesma pessoa apagando muita coisa em pouco tempo (exclusão em massa).
 * Só o servidor grava nesses nós; só o dono lê (regras em scripts/regras.mjs).
 * Publicação: functions/publicar.sh (Cloud Shell).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')

const DONO = 'bene.jr84@gmail.com'
const LIMITE_EXCLUSOES = 10 // por pessoa, na mesma hora
const db = () => admin.database()

const lerEvento = (ev) => {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  return d || {}
}
const caminhoDe = (ev) => String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')
// quem fez a ação (o Firebase manda junto no evento); "admin" = o próprio servidor
const autorDe = (ev) => (ev.authtype === 'user' || ev.authtype === 'USER' ? String(ev.authid || '') : ev.authtype ? String(ev.authtype).toLowerCase() : '')
const mesDe = (t) => new Date(t).toISOString().slice(0, 7)
const horaDe = (t) => new Date(t).toISOString().slice(0, 13).replace(/[-T]/g, '')

let donoUid = null
async function uidDoDono() {
  if (donoUid) return donoUid
  try { donoUid = (await admin.auth().getUserByEmail(DONO)).uid } catch { donoUid = null }
  return donoUid
}

async function nomeDe(uid) {
  if (!uid) return 'desconhecido'
  try { const u = await admin.auth().getUser(uid); return u.displayName || u.email || uid } catch { return uid }
}

/**
 * Entrada pelo convite que o próprio Time ADM (dono ou equipe do Time ADM) gerou: não é suspeito.
 * Ex.: o Secretário(a) de uma secretaria nova se cadastrando com o convite de ADM. Fica só no registro,
 * sem alerta no celular do dono (antes o dono recebia "Novo ADM" a cada cadastro desses).
 */
async function conviteDoTimeAdm(caminhoConvite, uid) {
  try {
    const c = (await db().ref(caminhoConvite).get()).val()
    if (!c || c.usado_por !== uid || !c.criado_por) return false
    if (c.criado_por === (await uidDoDono())) return true
    return (await db().ref(`timeadm_admins/${c.criado_por}/ativo`).get()).val() === true
  } catch { return false }
}

const MESES_GUARDADOS = 24 // LGPD: o registro fica 2 anos e depois some sozinho

/** Entrada do dono como outra pessoa aberta agora na conta deste autor (espelho.js), ou null. */
async function entradaDoDono(autor, em) {
  if (!autor || !/^[\w-]{1,128}$/.test(autor)) return null
  const abertas = (await db().ref(`seguranca/espelho_ativo/${autor}`).get()).val() || {}
  const id = Object.keys(abertas).find((k) => abertas[k] && Number(abertas[k].ate) > em)
  return id || null
}

async function registrar(tipo, caminho, autor, resumo) {
  const em = Date.now()
  const linha = { em, tipo, caminho, autor: autor || '', resumo: resumo || '' }
  // feito enquanto o dono estava entrando como esta pessoa: o registro diz isso (pode ter sido o dono ou a própria pessoa)
  const espelho = await entradaDoDono(autor, em).catch(() => null)
  if (espelho) { linha.espelho = espelho; linha.resumo = `${linha.resumo} (durante a entrada do dono como esta pessoa)` }
  await db().ref(`auditoria/${mesDe(em)}`).push(linha)
  if (Math.random() < 0.02) {
    const corte = new Date(em); corte.setUTCMonth(corte.getUTCMonth() - MESES_GUARDADOS)
    const velhos = await db().ref('auditoria').orderByKey().endAt(mesDe(corte.getTime())).get()
    await Promise.all(Object.keys(velhos.val() || {}).map((k) => db().ref(`auditoria/${k}`).remove()))
  }
}

// pessoa desativada ou apagada: derruba o login dela em todos os aparelhos na hora (o app pede e-mail e senha de novo)
async function derrubarSessoes(uid, caminho) {
  if (!uid || uid === (await uidDoDono())) return
  try { await admin.auth().revokeRefreshTokens(uid); await registrar('sessoes_encerradas', caminho, 'admin', 'login encerrado em todos os aparelhos') } catch { /* conta já apagada */ }
}

async function alertar(titulo, texto, extra) {
  const em = Date.now()
  // ação feita na conta de alguém enquanto o dono entrava como essa pessoa: o aviso diz isso
  const espelho = extra && extra.autor ? await entradaDoDono(extra.autor, em).catch(() => null) : null
  if (espelho) texto = `${texto} Isso aconteceu enquanto você entrava como essa pessoa pelo Time ADM.`
  await db().ref('seguranca/alertas').push({ em, titulo, texto, ...(extra || {}), ...(espelho ? { espelho } : {}) })
  const uid = await uidDoDono()
  if (!uid) return
  const lista = Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token)
  if (!lista.length) return
  const r = await admin.messaging().sendEachForMulticast({
    tokens: lista.map(([, t]) => t.token),
    data: semInglesDados({ titulo, texto, url: './', urgente: '1', tag: 'seg-' + em }),
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  })
  await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
    ? db().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
}

// conta exclusões por pessoa e por hora; avisa uma vez quando passa do limite
async function contarExclusao(autor, caminho) {
  if (!autor || autor === 'admin') return
  const k = `seguranca/contagem/${autor}/${horaDe(Date.now())}`
  const r = await db().ref(k).transaction((n) => (Number(n) || 0) + 1)
  // limpa as contagens de mais de 2 dias desta pessoa
  const velhas = await db().ref(`seguranca/contagem/${autor}`).orderByKey().endAt(horaDe(Date.now() - 48 * 3600e3)).get()
  await Promise.all(Object.keys(velhas.val() || {}).map((h) => db().ref(`seguranca/contagem/${autor}/${h}`).remove()))
  if (r.committed && r.snapshot.val() === LIMITE_EXCLUSOES) {
    const quem = await nomeDe(autor)
    await registrar('exclusao_em_massa', caminho, autor, `${LIMITE_EXCLUSOES} exclusões na mesma hora`)
    await alertar('🚨 Muitas exclusões', `${quem} apagou ${LIMITE_EXCLUSOES} coisas em menos de 1 hora (${caminho.split('/').slice(0, -1).join('/')}). Confira a lixeira.`, { autor, caminho })
  }
}

/* Pessoa do Time em Campo mudou: orgaos/{org}/usuarios/{uid} */
functions.cloudEvent('vigiaUsuarioOp', async (ev) => {
  const caminho = caminhoDe(ev)
  const [, org, , uid] = caminho.split('/')
  if (!org || !uid) return
  const antes = lerEvento(ev).data || null
  const agora = (await db().ref(caminho).get()).val()
  const autor = autorDe(ev)
  const nome = (agora && agora.nome) || (antes && antes.nome) || uid
  const virouAdm = agora && agora.ativo === true && agora.role === 'adm_operacao' && !(antes && antes.role === 'adm_operacao' && antes.ativo === true)
  if (virouAdm) {
    await registrar('adm_novo', caminho, autor, `${nome} virou ADM do Time em Campo (${org})`)
    const peloConvite = !antes && autor === uid && agora.convite && await conviteDoTimeAdm(`orgaos/${org}/convites/${agora.convite}`, uid)
    if (autor !== (await uidDoDono()) && !peloConvite) await alertar('🛡️ Novo ADM', `${nome} agora é ADM do Time em Campo (${org}). Feito por: ${await nomeDe(autor)}.`, { autor, caminho })
  } else if (antes && antes.role === 'adm_operacao' && (!agora || agora.role !== 'adm_operacao')) {
    await registrar('adm_removido', caminho, autor, `${nome} deixou de ser ADM (${org})`)
  }
  if (!antes && agora) await registrar('pessoa_nova', caminho, autor, `${nome} entrou no Time em Campo (${org}) como ${agora.role || '?'}`)
  else if (antes && !agora) { await registrar('pessoa_apagada', caminho, autor, `${nome} foi apagado(a) do Time em Campo (${org})`); await contarExclusao(autor, caminho); await derrubarSessoes(uid, caminho) }
  else if (antes && agora && antes.ativo === true && agora.ativo !== true) { await registrar('pessoa_desativada', caminho, autor, `${nome} foi desativado(a) (${org})`); await derrubarSessoes(uid, caminho) }
})

/* Membro do Nosso Time mudou: instituicoes/{inst}/orgaos/{org}/membros/{uid} */
functions.cloudEvent('vigiaMembroNt', async (ev) => {
  const caminho = caminhoDe(ev)
  const [, inst, , org, , uid] = caminho.split('/')
  if (!inst || !org || !uid) return
  const antes = lerEvento(ev).data || null
  const agora = (await db().ref(caminho).get()).val()
  const autor = autorDe(ev)
  const nome = (agora && agora.nome) || (antes && antes.nome) || uid
  const onde = `${inst} / ${org}`
  if (agora && agora.adm === true && agora.ativo === true && !(antes && antes.adm === true && antes.ativo === true)) {
    await registrar('adm_novo', caminho, autor, `${nome} virou ADM do Nosso Time (${onde})`)
    const peloConvite = !antes && autor === uid && agora.convite && await conviteDoTimeAdm(`instituicoes/${inst}/orgaos/${org}/convites/${agora.convite}`, uid)
    if (autor !== (await uidDoDono()) && !peloConvite) await alertar('🛡️ Novo ADM', `${nome} agora é ADM do Nosso Time (${onde}). Feito por: ${await nomeDe(autor)}.`, { autor, caminho })
  } else if (antes && antes.adm === true && (!agora || agora.adm !== true)) {
    await registrar('adm_removido', caminho, autor, `${nome} deixou de ser ADM (${onde})`)
  }
  if (!antes && agora) await registrar('pessoa_nova', caminho, autor, `${nome} entrou no Nosso Time (${onde}) como ${agora.tipo || '?'}`)
  else if (antes && !agora) { await registrar('pessoa_apagada', caminho, autor, `${nome} foi apagado(a) do Nosso Time (${onde})`); await contarExclusao(autor, caminho); await derrubarSessoes(uid, caminho) }
  else if (antes && agora && antes.ativo === true && agora.ativo !== true) { await registrar('pessoa_desativada', caminho, autor, `${nome} foi desativado(a) (${onde})`); await derrubarSessoes(uid, caminho) }
})

/* Algo foi para a lixeira (Time em Campo e Nosso Time) */
functions.cloudEvent('vigiaLixeira', async (ev) => {
  const caminho = caminhoDe(ev)
  const item = lerEvento(ev).delta || {}
  const autor = (item && item.excluido_por) || autorDe(ev)
  const resumo = String((item && (item.titulo || item.nome || (item.dados && (item.dados.titulo || item.dados.unidade_nome)) || item.tipo)) || '').slice(0, 120)
  await registrar('lixeira', caminho, autor, resumo)
  // dono 27/12: reunião que foi para a lixeira junto com a meta não conta como exclusão em massa (a pessoa apagou uma coisa só)
  if (!(item && item.junto_de)) await contarExclusao(autor, caminho)
})

/* Chamado, inspeção ou item apagado de vez (sem passar pela lixeira) */
functions.cloudEvent('vigiaApagado', async (ev) => {
  const caminho = caminhoDe(ev)
  const p = caminho.split('/') // .../{org}/{chamados|inspecoes|itens}/{id}
  const id = p[p.length - 1], no = p[p.length - 2]
  const singular = { chamados: 'chamado', inspecoes: 'inspecao', itens: 'item' }[no] || no
  // se foi para a lixeira, o vigiaLixeira já contou
  if ((await db().ref(`${p.slice(0, -2).join('/')}/lixeira/${singular}_${id}`).get()).exists()) return
  const antes = lerEvento(ev).data || {}
  const autor = autorDe(ev)
  const resumo = String(antes.titulo || antes.unidade_nome || antes.inspector || '').slice(0, 120)
  await registrar('apagado', caminho, autor, resumo)
  await contarExclusao(autor, caminho)
})

/* Sentinela (11/12): todo erro que acontece no aparelho de alguém (erros_apps/{dia}/{id}, gravado pelo próprio app)
   é agrupado em erros_resumo/{assinatura} (quantas vezes, onde, quando) e avisa o dono no celular na hora.
   Também manda no WhatsApp do dono quando as chaves do WhatsApp estão na função.
   O mesmo erro só avisa de novo depois de 6 horas, para o celular não tocar sem parar.
   Guarda 30 dias de erros e apaga os mais velhos sozinho. */
const APPS = { NT: 'Nosso Time', OP: 'Time em Campo', ADM: 'Time ADM' }
const SILENCIO_MS = 6 * 3600e3
const assinaturaDe = (x) => require('crypto').createHash('sha1').update(`${x.app}|${x.tipo}|${String(x.msg || '').replace(/\d+/g, '#')}`).digest('hex').slice(0, 16)
functions.cloudEvent('vigiaErros', async (ev) => {
  const caminho = caminhoDe(ev)
  const x = (await db().ref(caminho).get()).val()
  if (!x || !x.app || !x.msg) return
  const sig = assinaturaDe(x)
  const agora = Date.now()
  let avisar = false
  await db().ref(`erros_resumo/${sig}`).transaction((r) => {
    const n = ((r && r.n) || 0) + 1
    avisar = !r || !r.avisado_em || agora - r.avisado_em > SILENCIO_MS
    return { app: x.app, tipo: x.tipo || '', msg: x.msg, tela: x.tela || '', org: x.org || '', versao: x.versao || '',
      n, primeiro: (r && r.primeiro) || agora, ultimo: agora, avisado_em: avisar ? agora : (r && r.avisado_em) || 0,
      orgs: { ...((r && r.orgs) || {}), [String(x.org || 'sem').replace(/[.#$/[\]]/g, '_') || 'sem']: true } }
  })
  if (avisar) {
    const uid = await uidDoDono()
    const titulo = `🤖 Erro no ${APPS[x.app] || x.app}`
    // 27/12 (dono): no celular também em português simples, como no WhatsApp (o texto técnico do erro vinha em inglês)
    const texto = `${require('./dono-aviso').ondeErro(x.tela)}${x.org ? `, cliente ${x.org}` : ''}: ${require('./dono-aviso').explicar(x.tipo, x.msg)}.`
    const lista = uid ? Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token) : []
    if (lista.length) {
      await admin.messaging().sendEachForMulticast({
        tokens: lista.map(([, t]) => t.token),
        data: semInglesDados({ titulo, texto, url: './', tag: 'erro-' + sig }),
        webpush: { headers: { Urgency: 'high', TTL: '86400' } },
      }).catch((e) => console.error('push erro', e.message))
    }
    // 11/12 (dono): o mesmo aviso também no WhatsApp do dono, pelo número do Nosso Time (modelo aviso_trabalho:
    // título e detalhes). Só sai quando a função foi publicada com as chaves do WhatsApp (publicar-whatsapp.sh sentinela).
    if (uid) {
      const { whatsapp } = require('./alertas')
      // 11/12 (dono): no WhatsApp vai em português simples, sem o texto técnico do erro
      const simples = `${require('./dono-aviso').ondeErro(x.tela)}${x.org ? `, cliente ${x.org}` : ''}: ${require('./dono-aviso').explicar(x.tipo, x.msg)}.`
      const n = await whatsapp([uid], process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', [`Erro no ${APPS[x.app] || x.app}`, simples]).catch((e) => { console.error('whatsapp erro', e.message); return 0 })
      await db().ref(`erros_resumo/${sig}/whatsapp_em`).set(n ? agora : 0).catch(() => {})
    }
  }
  if (Math.random() < 0.02) {
    const corte = new Date(agora - 30 * 864e5).toISOString().slice(0, 10)
    const velhos = await db().ref('erros_apps').orderByKey().endAt(corte).get()
    await Promise.all(Object.keys(velhos.val() || {}).map((k) => db().ref(`erros_apps/${k}`).remove()))
  }
})

// exportado só para teste local
module.exports = { autorDe, horaDe, mesDe, assinaturaDe }
