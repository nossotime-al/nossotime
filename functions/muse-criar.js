/*
 * Muse criando e enviando, como o Timi (dono 26/12 23h42: "eu quero que o Muse faça o que o Timi faz"). Usado só por functions/muse.js.
 *  1) procurar_pessoas  quem a pessoa pode marcar (as mesmas regras do formulário: podeMarcar, em src/lib/modelo.ts)
 *  2) montar            confere tudo e devolve a prévia com um código. NADA é gravado no trabalho
 *  3) enviar            com o código da prévia (vale 10 minutos e uma vez só). O Muse pede o toque da pessoa antes desta
 * Quem cria pelo Muse é quem cria falando com o Timi: gabinetes e chefes. Servidor(a) recebe o link do formulário ("preparar").
 * A gravação vai ao banco COMO A PESSOA: se as regras do banco não deixam pelo app, não deixam por aqui. O que se grava é igual a
 * criarItem e criarReuniao (src/lib/dados.ts) e criarAberto (src/lib/abertos.ts): mudou lá, muda aqui.
 * Como o Timi, não conclui, não cobra, não muda prazo e não apaga.
 */
const admin = require('firebase-admin')
const NUCLEO = ['secretario', 'gabinete', 'assessoria', 'prefeito', 'vice_prefeito', 'gabinete_prefeito']
const GABINETE = ['prefeito', 'vice_prefeito', 'gabinete_prefeito']
const RASCUNHO = 10 * 60e3
// dono 27/12: monitoramento e obra viraram meta e não se criam mais por aqui (nem um pedido montado antes)
const NOMES = { comando: 'Comando', reuniao: 'Reunião', lembrete: 'Lembrete' }
const TEXTO_ACIMA = (nome) => `Não é possível enviar demandas para ${nome} por aqui. Essa pessoa coordena sua área, e as tarefas, comandos e reuniões partem dela.`
const VIROU_META = 'Monitoramento agora é meta. Quem cria meta são os chefes, na Central do Nosso Time.'

const ehTopo = (m) => GABINETE.includes(m.tipo) || Boolean(m.prefeito)
const ehChefeTopo = (m) => m.tipo === 'prefeito' || m.tipo === 'vice_prefeito' || (Boolean(m.prefeito) && m.tipo === 'secretario')
const podeMarcar = (eu, alvo) => (eu.topo ? !ehChefeTopo(alvo) || (eu.tipo === 'prefeito' && alvo.tipo === 'vice_prefeito') : !ehTopo(alvo) && (alvo.tipo !== 'secretario' || eu.tipo === 'secretario'))
const limpo = (x) => JSON.parse(JSON.stringify(x))
const chave = () => admin.database().ref().push().key

/** O cargo por extenso e a assinatura, como em src/lib/modelo.ts (nomeTipo e assinatura). */
function cargo(m, estado) {
  const c = estado ? 'Governador' : 'Prefeito'
  if (m.tipo === 'prefeito' || (m.prefeito && m.tipo === 'secretario')) return `${c}(a)`
  if (m.tipo === 'vice_prefeito') return `Vice-${c.toLowerCase()}(a)`
  if (m.tipo === 'gabinete_prefeito' || m.prefeito) return `Gabinete do ${c}`
  return { secretario: 'Secretário(a)', gabinete: 'Gabinete do Secretário', assessoria: 'Assessoria', setor: 'Servidor(a)' }[m.tipo] || 'Servidor(a)'
}
function assinatura(m, estado) {
  const p = String(m.nome || '').trim().split(/\s+/)[0] || m.nome
  if (m.tipo === 'assessoria') return m.prefeito ? `${cargo(m, estado)} - ${p} - Assessor(a)` : `Secretário(a) - ${p} - Assessor(a)`
  return m.tipo === 'setor' ? `${m.setor_nome || 'Setor'} - ${p}` : `${cargo(m, estado)} - ${p}`
}

module.exports = ({ lerComo, gravarComo, pessoa, erro, txt, horaDe, quando, linkDo, semAcento, novo, impressao, esquecer }) => {
  const db = () => admin.database()

  /** O lugar em que a pessoa está criando, com o cadastro dela. */
  async function quemCria(uid, onde) {
    const ls = await pessoa(uid), alvo = semAcento(onde)
    const o = alvo ? ls.find((x) => x.org === onde || semAcento(x.nome).includes(alvo)) : ls.find((x) => NUCLEO.includes(x.tipo)) || ls[0]
    if (!o) throw erro(404, `Não achei esse lugar. Você trabalha em: ${ls.map((x) => x.nome).join(', ')}.`)
    const [m, inst, modelo] = await Promise.all([db().ref(`${o.raiz}/membros/${uid}`).get().then((s) => s.val()), lerComo(uid, `instituicoes/${o.inst}/config`), lerComo(uid, `orgaos/${o.org}/config/modelo`)])
    const governanca = inst?.governanca_org === o.org && ['secretario', 'gabinete'].includes(m.tipo)
    return { ...m, id: uid, o, inst: inst || {}, estado: modelo === 2, topo: ehTopo(m) || governanca }
  }
  /** Comando: quem as regras deixam marcar (o topo alcança todas as secretarias). Reunião: a equipe do próprio órgão. */
  async function podeEscolher(eu, reuniao) {
    const fora = eu.topo && !reuniao ? Object.entries(eu.inst.orgaos || {}).filter(([org]) => org !== eu.o.org && org !== eu.inst.gabinete_org && /^[\w-]{1,128}$/.test(org)) : []
    const partes = await Promise.all([[eu.o.org, eu.o.nome], ...fora].map(async ([org, nome]) =>
      Object.entries((await lerComo(eu.id, `instituicoes/${eu.o.inst}/orgaos/${org}/membros`)) || {}).filter(([, m]) => m && m.ativo === true && !m.dono).map(([uid, m]) => ({ ...m, uid, org, onde: nome, id: `${org}/${uid}` }))))
    // dono 27/12 22h29: "quem marca a reunião é o chefe para o subordinado": reunião segue a mesma regra do comando
    return partes.flat().filter((m) => m.uid !== eu.id && podeMarcar(eu, m))
  }
  /** Dono 27/12 22h28: quem está acima aparece na busca, mas não recebe demanda de quem está abaixo (texto 2 que o dono aprovou). */
  async function acimaNaBusca(eu) {
    const l = Object.entries((await lerComo(eu.id, `instituicoes/${eu.o.inst}/orgaos/${eu.o.org}/membros`)) || {})
    return l.filter(([uid, m]) => m && m.ativo === true && !m.dono && uid !== eu.id && !podeMarcar(eu, m)).map(([, m]) => ({ nome: txt(m.nome, 80), cargo: cargo(m, eu.estado), aviso: TEXTO_ACIMA(txt(m.nome, 80)) }))
  }
  const soQuemCria = (eu) => { if (!NUCLEO.includes(eu.tipo)) throw erro(403, 'Servidor(a) cria pelo formulário. Use "preparar" e entregue o link.') }

  /** Confere o pedido inteiro. Roda ao montar e de novo ao enviar (o cadastro pode ter mudado). */
  async function conferirPedido(uid, a) {
    if (!Object.hasOwn(NOMES, a.o_que)) throw erro(400, a.o_que === 'monitoramento' || a.o_que === 'obra' ? VIROU_META : 'Diga o que montar: comando, reunião ou lembrete.')
    const eu = await quemCria(uid, a.onde)
    soQuemCria(eu)
    const titulo = txt(a.titulo, 140), agora = Date.now(), quandoMs = a.quando ? horaDe(a.quando) : a.o_que === 'reuniao' ? 0 : agora + 2 * 864e5
    if (!titulo) throw erro(400, 'Faltou o título.')
    if (!quandoMs) throw erro(400, 'Pergunte à pessoa o dia e a hora da reunião.')
    if (quandoMs < agora - (a.o_que === 'lembrete' ? 864e5 : 0)) throw erro(400, 'Essa data já passou.')
    const base = { eu, titulo, quandoMs, descricao: txt(a.descricao, 3000) }
    if (a.o_que === 'lembrete') return { ...base, escolhidos: [] }
    const ids = [...new Set(a.pessoas || [])]
    if (!ids.length) throw erro(400, 'Pergunte à pessoa para quem vai e ache o id em "procurar_pessoas".')
    const podem = await podeEscolher(eu, a.o_que === 'reuniao'), escolhidos = ids.map((id) => podem.find((p) => p.id === id))
    if (escolhidos.some((p) => !p)) throw erro(400, 'Uma das pessoas não pode ser marcada por você. Use os ids de "procurar_pessoas".')
    if (a.o_que === 'reuniao') return { ...base, escolhidos }
    const resp = a.responsavel ? escolhidos.find((p) => p.id === a.responsavel) : escolhidos.length === 1 ? escolhidos[0] : null
    if (!resp) throw erro(400, 'Com várias pessoas, pergunte quem é o responsável e mande o id dela em "responsavel".')
    return { ...base, escolhidos, resp }
  }

  async function avisar(eu, org, uid, aviso) {
    await gravarComo(eu.id, { [`instituicoes/${eu.o.inst}/orgaos/${org}/avisos/${uid}/${chave()}`]: limpo({ ...aviso, em: Date.now() }) }).catch((e) => console.error('muse aviso', e.message))
  }

  async function criarComando(a, { eu, titulo, descricao, quandoMs, escolhidos, resp }) {
    const formato = 'simples', nivel = a.urgencia || 'normal', inst = eu.o.inst, feitos = []
    // um comando em cada secretaria de quem foi marcado, cada um com o seu responsável
    for (const org of new Set(escolhidos.map((p) => p.org))) {
      const grupo = escolhidos.filter((p) => p.org === org), r = grupo.find((p) => p.id === resp.id) || grupo[0], id = chave(), em = Date.now(), raiz = `instituicoes/${inst}/orgaos/${org}`, fora = org !== eu.o.org
      const item = limpo({
        tipo: 'comando', nivel, formato, titulo, descricao: descricao || undefined, prazo: quandoMs, local: txt(a.local, 140) || undefined,
        ...(formato !== 'simples' ? { medida: 'pct', pct_parte: true, progresso: 0, etapas: { ia: { estado: 'pedida', em } } } : {}),
        criador: eu.id, criador_nome: eu.nome, criador_assinatura: assinatura(eu, eu.estado), criado_em: em, atualizado_em: em, status: 'aberto',
        participantes: Object.fromEntries(grupo.map((p) => [p.uid, { nome: p.nome, papel: 'destino', adicionado_por: eu.id, em }])), responsaveis: { [r.uid]: r.nome }, responsavel: r.uid, responsavel_nome: r.nome,
      })
      // se uma secretaria recusar, as outras seguem e a pessoa fica sabendo qual não recebeu
      const falhou = await gravarComo(eu.id, {
        [`${raiz}/itens/${id}`]: item, ...Object.fromEntries(grupo.map((p) => [`${raiz}/caixa/${p.uid}/${id}`, em])),
        ...(fora ? { [`instituicoes/${inst}/comandos_enviados/${eu.id}/${id}`]: { org, titulo, em } } : { [`${raiz}/caixa/${eu.id}/${id}`]: em }),
      }).then(() => null, (e) => e)
      if (falhou) { feitos.push({ para: grupo.map((p) => p.nome).join(', '), nao_enviado: falhou.codigo ? falhou.message : 'O Nosso Time não respondeu.' }); continue }
      feitos.push({ para: grupo.map((p) => p.nome).join(', '), abrir: linkDo(eu.o, fora ? `#fora/${org}/${id}` : `#item/${id}`) })
      // daqui para baixo, uma falha não desfaz o comando
      await gravarComo(eu.id, Object.fromEntries(grupo.map((p) => [`instituicoes/${inst}/visualizacoes/${p.uid}/${id}`, { item_id: id, de_nome: eu.nome, texto: titulo, em }]))).catch((e) => console.error('muse visto', e.message))
      await Promise.all(grupo.map((p) => avisar(eu, org, p.uid, { titulo: nivel === 'urgente' ? `URGENTE: ${titulo}` : `Novo Comando: ${titulo}`, texto: eu.nome, item: id, urgente: nivel === 'urgente' || undefined })))
      if (formato !== 'simples' && process.env.GEMINI_CHAVE) {
        const { comLimite, lerJson } = require('./ia')
        await require('./etapas').gerarEtapas({ u: { uid: eu.id }, inst, org, item: id, comLimite, lerJson }).catch((e) => console.error('muse etapas', e.message))
      }
    }
    return feitos
  }
  async function criarReuniao(a, { eu, titulo, descricao, quandoMs, escolhidos }) {
    const id = chave(), verm = eu.tipo === 'secretario'
    await gravarComo(eu.id, { [`${eu.o.raiz}/reunioes/${id}`]: limpo({
      assunto: titulo, pauta: descricao || undefined, quando: quandoMs, local: txt(a.local, 160) || undefined, link: a.link || undefined, criador: eu.id, criador_nome: eu.nome, criador_tipo: eu.tipo, criada_em: Date.now(), status: 'agendada',
      participantes: Object.fromEntries(escolhidos.map((p) => [p.uid, { nome: p.nome, status: 'convidado' }])),
    }) })
    await Promise.all(escolhidos.map((p) => avisar(eu, eu.o.org, p.uid, { titulo: verm ? `Convocação do(a) Secretário(a): ${titulo}` : `Convite de reunião: ${titulo}`, texto: eu.nome, reuniao: id, urgente: verm || undefined })))
    return [{ para: escolhidos.map((p) => p.nome).join(', '), abrir: linkDo(eu.o, '#reuniao/' + id) }]
  }
  async function criarLembrete(a, { eu, titulo, descricao, quandoMs }) {
    await gravarComo(eu.id, { [`${eu.o.raiz}/abertos/${eu.id}/${chave()}`]: limpo({ titulo, descricao: descricao || undefined, prioridade: a.prioridade || 'normal', data: quandoMs, criado_em: Date.now() }) })
    return [{ para: 'só você', abrir: linkDo(eu.o, '#caixa/abertos') }]
  }

  return {
    procurar_pessoas: {
      title: 'Achar pessoas', description: 'Quem a pessoa pode marcar no Nosso Time, com cargo, setor e secretaria. Quem está acima dela vem em "nao_recebem", com o aviso para dizer. Use antes de "montar" para achar os ids. Se dois nomes servirem, pergunte qual é.',
      propriedades: { para: { type: 'string', enum: ['comando', 'reuniao'], description: 'Comando, monitoramento e obra: "comando" (padrão).' }, busca: { type: 'string', maxLength: 80, description: 'Nome, @usuário, cargo, setor ou secretaria.' }, onde: { type: 'string', maxLength: 128, description: 'Só se a pessoa trabalha em mais de um lugar.' } },
      async fazer(uid, a) {
        const eu = await quemCria(uid, a.onde), partes = semAcento(a.busca).replace('@', '').split(/\s+/).filter(Boolean)
        soQuemCria(eu)
        const l = (await podeEscolher(eu, a.para === 'reuniao')).map((p) => ({ id: p.id, nome: txt(p.nome, 80), cargo: cargo(p, eu.estado), setor: txt(p.setor_nome, 80), secretaria: txt(p.onde, 100), usuario: txt(p.usuario, 40) }))
          .filter((p) => { const t = semAcento([p.nome, p.cargo, p.setor, p.secretaria, p.usuario].join(' ')); return partes.every((x) => t.includes(x)) }).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'))
        const acima = (await acimaNaBusca(eu)).filter((p) => { const t = semAcento([p.nome, p.cargo].join(' ')); return partes.every((x) => t.includes(x)) }).slice(0, 10)
        return { total: l.length, mostrando: Math.min(l.length, 40), pessoas: l.slice(0, 40), ...(acima.length ? { nao_recebem: acima, como_dizer: 'Quem está em "nao_recebem" está acima da pessoa e não recebe demanda dela. Diga o "aviso" com essas palavras e não monte nada para essa pessoa.' } : {}) }
      },
    },
    montar: {
      title: 'Montar para conferir', description: 'Monta um comando, reunião ou lembrete e devolve a prévia com um código. Ainda NÃO envia. Mostre a prévia inteira à pessoa (para quem, título, descrição, prazo e urgência) e pergunte se pode enviar.',
      propriedades: {
        o_que: { type: 'string', enum: Object.keys(NOMES), description: 'comando: um pedido com prazo. lembrete: só para a própria pessoa. Monitoramento e obra não existem mais: viraram meta, que os chefes criam na Central.' },
        titulo: { type: 'string', maxLength: 140, description: 'Curto e claro, começando com verbo; na reunião, o assunto.' }, descricao: { type: 'string', maxLength: 3000, description: 'O pedido completo; na reunião, a pauta.' },
        pessoas: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 30, description: 'Ids de "procurar_pessoas". Vazio no lembrete.' }, responsavel: { type: 'string', maxLength: 260, description: 'Id do responsável, quando há mais de uma pessoa.' },
        quando: { type: 'string', maxLength: 20, description: 'Prazo, hora da reunião ou dia do lembrete, em Maceió: AAAA-MM-DD HH:MM. Sem prazo dito, 2 dias. Na reunião é obrigatório.' },
        urgencia: { type: 'string', enum: ['normal', 'media', 'urgente'], description: 'Do comando. Padrão: normal.' }, prioridade: { type: 'string', enum: ['baixa', 'normal', 'alta', 'urgente'], description: 'Só do lembrete.' },
        local: { type: 'string', maxLength: 140 }, link: { type: 'string', maxLength: 300, pattern: '^https://\\S+$', description: 'Só da reunião online.' }, onde: { type: 'string', maxLength: 128, description: 'Só se a pessoa trabalha em mais de um lugar.' },
      }, obrigatorias: ['o_que', 'titulo'],
      async fazer(uid, a) {
        const p = await conferirPedido(uid, a), codigo = novo('ntp_')
        // o prazo fica fechado na prévia: o que a pessoa conferiu é o que vai
        await db().ref('muse_rascunhos/' + impressao(codigo)).set({ uid, pedido: JSON.stringify({ ...a, onde: p.eu.o.org }), quando: p.quandoMs, ate: Date.now() + RASCUNHO })
        return {
          codigo, enviado: false, o_que: NOMES[a.o_que], de: assinatura(p.eu, p.eu.estado), onde: p.eu.o.nome, para: p.escolhidos.map((x) => `${txt(x.nome, 80)} (${cargo(x, p.eu.estado)}, ${txt(x.onde, 100)})`), responsavel: p.resp ? txt(p.resp.nome, 80) : '',
          titulo: p.titulo, descricao: p.descricao, quando: quando(p.quandoMs), urgencia: a.urgencia === 'media' ? 'média' : a.urgencia || 'normal', local: a.local || '', falta: 'Mostre à pessoa e pergunte se pode enviar. Só depois do sim, use "enviar" com este código. Vale 10 minutos.',
        }
      },
    },
    enviar: {
      title: 'Enviar', envia: true, description: 'Envia de verdade o que foi montado: a equipe recebe o aviso na hora. Use só depois que a pessoa viu a prévia de "montar" e disse que pode enviar. Cada código envia uma vez.',
      propriedades: { codigo: { type: 'string', maxLength: 60 } }, obrigatorias: ['codigo'],
      async fazer(uid, a) {
        let r = null
        await db().ref('muse_rascunhos/' + impressao(a.codigo)).transaction((v) => { r = v; return v && v.uid !== uid ? v : null })
        if (!r || r.uid !== uid || !(r.ate > Date.now())) throw erro(410, 'Este código venceu ou já foi enviado. Confira em "listar_comandos" antes de montar de novo.')
        const pedido = JSON.parse(r.pedido), p = await conferirPedido(uid, { ...pedido, quando: undefined, ...(pedido.o_que === 'reuniao' ? { quando: '2999-01-01' } : {}) })
        if (r.quando < Date.now() && pedido.o_que !== 'lembrete') throw erro(400, 'Esse horário já passou. Monte de novo.')
        p.quandoMs = r.quando
        const feitos = pedido.o_que === 'reuniao' ? await criarReuniao(pedido, p) : pedido.o_que === 'lembrete' ? await criarLembrete(pedido, p) : await criarComando(pedido, p)
        esquecer(uid)
        if (feitos.every((x) => x.nao_enviado)) throw erro(403, 'Não foi enviado: ' + feitos[0].nao_enviado)
        return { enviado: true, o_que: NOMES[pedido.o_que], titulo: p.titulo, quando: quando(r.quando), criados: feitos }
      },
    },
  }
}
