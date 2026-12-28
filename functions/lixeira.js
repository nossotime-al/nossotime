/*
 * Lixeira que apaga de verdade (dono 28/12: "Pode fazer 1", "Já publique").
 * O que está há mais de 30 dias na lixeira é apagado de vez, junto com os anexos daquele item:
 *  - Nosso Time: instituicoes/{inst}/orgaos/{org}/lixeira (comandos, tarefas, reuniões e o que foi junto com eles);
 *  - Time em Campo: orgaos/{orgao}/lixeira (rascunho e vistoria, com fotos e PDF; unidade; convite).
 * Fica de fora: os clientes apagados no Time ADM (timeadm/apagados) e o que ainda não fez 30 dias.
 * Anexo que também aparece em outro lugar (outra tarefa, conclusão de meta, pendência, outro item da lixeira) fica.
 * Vistoria que voltou a existir (restaurada ou refeita com o mesmo número) não perde fotos.
 * A primeira rodada só conta (seguranca/lixeira_limpeza/contado_em); a partir da seguinte, apaga.
 * Cada rodada guarda só os números em seguranca/lixeira_limpeza/rodadas (nenhum nome, nenhum texto).
 * Roda sozinha todo dia às 3h de Maceió (Cloud Scheduler chama a função limparLixeira; ninguém precisa mandar).
 * Trava: functions/testar-lixeira.js.
 */
const DIAS = 30
const DIA = 864e5
const ID = /^[\w-]{1,128}$/
const PROTEGIDO = /^(nossotime|orgaos)\//

/** Caminhos de arquivo citados num pedaço do banco (link do Storage, com ou sem chave, ou "path" guardado). */
function arquivosDe(valor) {
  const t = JSON.stringify(valor ?? null), achados = new Set()
  for (const m of t.matchAll(/firebasestorage\.googleapis\.com\/v0\/b\/[^/"\\]+\/o\/([^?"\\#]+)/g)) {
    try { const c = decodeURIComponent(m[1]); if (PROTEGIDO.test(c)) achados.add(c) } catch { /* link quebrado: ignora */ }
  }
  for (const m of t.matchAll(/"((?:nossotime|orgaos)\/[^"\\]+\.[A-Za-z0-9]{2,5})"/g)) achados.add(m[1])
  return [...achados].filter((c) => !c.split('/').some((x) => !x || x === '..'))
}
/** O arquivo ainda é usado em algum lugar do que fica (procura o nome do arquivo, puro e no formato de link). */
const usado = (resto, caminho) => { const nome = caminho.split('/').pop(); return resto.includes(nome) || resto.includes(encodeURIComponent(nome)) }
const velho = (x, limite) => x && typeof x === 'object' && Number(x.excluido_em) > 0 && Number(x.excluido_em) < limite

/**
 * Uma rodada. `banco.ler(c)` e `banco.apagar(c)`; `arquivos.listar(prefixo)` e `arquivos.apagar(c)`.
 * apagar=false só conta. Devolve só números.
 */
async function limpeza({ banco, arquivos, apagar, agora = Date.now() }) {
  const limite = agora - DIAS * DIA
  const r = { nosso_time: { itens: 0, arquivos: 0, guardados: 0 }, time_em_campo: { itens: 0, arquivos: 0, guardados: 0 }, erros: 0 }
  const clientes = (await banco.ler('timeadm/clientes')) || {}
  const insts = new Set(), orgaos = new Set()
  for (const [id, c] of Object.entries(clientes)) {
    if (!ID.test(id) || !c || typeof c !== 'object') continue
    orgaos.add(id)
    if (c.modulos && c.modulos.nosso_time) insts.add(ID.test(String(c.instituicao || '')) ? c.instituicao : 'prefeitura-maceio')
  }
  const fazer = async (fn) => { if (!apagar) return; try { await fn() } catch { r.erros++ } }

  // Nosso Time: procura o uso do anexo no cliente inteiro (projetos entre secretarias, metas, outras lixeiras)
  for (const inst of insts) {
    const tudo = (await banco.ler(`instituicoes/${inst}`)) || {}
    const ext = (await banco.ler(`instituicoes_extensoes/${inst}`)) || {}
    const saem = []
    for (const [org, o] of Object.entries(tudo.orgaos || {})) {
      if (!ID.test(org) || !o || !o.lixeira) continue
      for (const [k, x] of Object.entries(o.lixeira)) if (ID.test(k) && velho(x, limite)) saem.push({ org, k, x })
    }
    if (!saem.length) continue
    for (const s of saem) delete tudo.orgaos[s.org].lixeira[s.k]
    const resto = JSON.stringify(tudo) + JSON.stringify(ext)
    for (const s of saem) {
      r.nosso_time.itens++
      for (const c of arquivosDe(s.x)) {
        if (usado(resto, c)) { r.nosso_time.guardados++; continue }
        r.nosso_time.arquivos++
        await fazer(() => arquivos.apagar(c))
      }
      await fazer(() => banco.apagar(`instituicoes/${inst}/orgaos/${s.org}/lixeira/${s.k}`))
    }
  }

  // Time em Campo: procura o uso no próprio órgão (pendências, chamados, relatórios)
  for (const orgao of orgaos) {
    const lx = (await banco.ler(`orgaos/${orgao}/lixeira`)) || {}
    const saem = Object.entries(lx).filter(([k, x]) => ID.test(k) && velho(x, limite))
    if (!saem.length) continue
    const tudo = (await banco.ler(`orgaos/${orgao}`)) || {}
    for (const [k] of saem) if (tudo.lixeira) delete tudo.lixeira[k]
    const resto = JSON.stringify(tudo)
    for (const [k, x] of saem) {
      r.time_em_campo.itens++
      const lista = new Set(arquivosDe(x))
      const vid = x.tipo === 'inspecao' ? k.replace(/^inspecao_/, '') : ''
      // a vistoria que existe de novo continua com as fotos dela
      if (vid && ID.test(vid) && !(tudo.inspecoes && tudo.inspecoes[vid])) {
        for (const c of await arquivos.listar(`orgaos/${orgao}/inspecoes/${vid}/`)) lista.add(c)
        for (const c of await arquivos.listar(`orgaos/${orgao}/relatorios/${vid}.pdf`)) lista.add(c)
      } else if (vid) for (const c of [...lista]) if (c.startsWith(`orgaos/${orgao}/inspecoes/${vid}/`) || c === `orgaos/${orgao}/relatorios/${vid}.pdf`) lista.delete(c)
      for (const c of lista) {
        if (!c.startsWith(`orgaos/${orgao}/`) || usado(resto, c)) { r.time_em_campo.guardados++; continue }
        r.time_em_campo.arquivos++
        await fazer(() => arquivos.apagar(c))
      }
      await fazer(() => banco.apagar(`orgaos/${orgao}/lixeira/${k}`))
    }
  }
  return r
}

/** Liga o banco e o Storage de verdade (admin) e roda; a primeira vez só conta. */
async function rodarDeVerdade(admin, { soContar = false } = {}) {
  const db = admin.database(), b = admin.storage().bucket(process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app')
  const marca = db.ref('seguranca/lixeira_limpeza')
  const contado = (await marca.child('contado_em').get()).val()
  const apagar = !soContar && Boolean(contado)
  const r = await limpeza({
    apagar,
    banco: { ler: async (c) => (await db.ref(c).get()).val(), apagar: (c) => db.ref(c).remove() },
    arquivos: {
      listar: async (p) => (await b.getFiles({ prefix: p }))[0].map((f) => f.name),
      apagar: (c) => b.file(c).delete({ ignoreNotFound: true }),
    },
  })
  const agora = Date.now()
  await marca.update({ ...(contado ? {} : { contado_em: agora }), [`rodadas/${agora}`]: { apagou: apagar, ...r } })
  return { apagou: apagar, ...r }
}

// Função chamada todo dia pelo Cloud Scheduler (sem acesso público: só a conta do agendador chama)
try {
  const functions = require('@google-cloud/functions-framework')
  functions.http('limparLixeira', async (_req, res) => {
    try {
      const admin = require('firebase-admin')
      const r = await rodarDeVerdade(admin)
      console.log('limparLixeira', JSON.stringify(r))
      res.json(r)
    } catch (e) { console.error('limparLixeira', e.message); res.status(500).json({ erro: 'falhou' }) }
  })
} catch { /* fora do servidor (trava) */ }

module.exports = { limpeza, rodarDeVerdade, arquivosDe, DIAS }
