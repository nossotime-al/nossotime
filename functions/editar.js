/*
 * Editar o que o Nosso Time escreveu (dono 24/12): "Não é o que ele escrever é lei, eu tenho que revisar antes".
 * O chefe muda, acrescenta ou apaga a análise de um dado, o resumo da reunião com os técnicos e as respostas do painel.
 * O texto original fica guardado em "original" (dá para voltar) e "editado" diz quem mudou e quando. Não chama a análise
 * de novo, então não gasta nada. Quem pode: os mesmos que pedem a análise (conferido em ia.js).
 */
const erro = (m, codigo) => Object.assign(new Error(m), { codigo })
const txt = (v, n) => String(v == null ? '' : v).replace(/[^\S\n]+/g, ' ').trim().slice(0, n)
const um = (v, ops, padrao) => (ops.includes(v) ? v : padrao)
const lista = (v, n, f) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).slice(0, n).map((x) => f(x && typeof x === 'object' ? x : {})).filter(Boolean)
const frases = (v) => (Array.isArray(v) ? v : []).slice(0, 30).map((x) => txt(x, 1000)).filter(Boolean)

const CAMPOS = {
  analise: ['situacao', 'resumo', 'prazo', 'numeros', 'mudou', 'melhorar', 'se_nao_melhorar', 'impacto', 'prioridades', 'cobrar'],
  reuniao: ['quadro_atual', 'manter', 'corrigir', 'acoes', 'cobrar_proxima', 'nao_esperar'],
}
/** Só os campos conhecidos, no tamanho certo; linha toda em branco sai. */
function limpar(parte, d) {
  d = d && typeof d === 'object' ? d : {}
  if (parte === 'reuniao') return {
    quadro_atual: txt(d.quadro_atual, 3000), manter: frases(d.manter), corrigir: frases(d.corrigir),
    acoes: lista(d.acoes, 30, (x) => { const r = { tecnico: txt(x.tecnico, 160), acao: txt(x.acao, 1000), prazo: txt(x.prazo, 60) }; return r.acao ? r : null }),
    cobrar_proxima: frases(d.cobrar_proxima), nao_esperar: frases(d.nao_esperar),
  }
  return {
    situacao: um(d.situacao, ['bom', 'atencao', 'critico'], 'atencao'), resumo: txt(d.resumo, 3000), prazo: txt(d.prazo, 200),
    numeros: lista(d.numeros, 30, (x) => { const r = { indicador: txt(x.indicador, 200), valor: txt(x.valor, 120) }; return r.indicador || r.valor ? r : null }),
    mudou: lista(d.mudou, 30, (x) => { const r = { indicador: txt(x.indicador, 200), antes: txt(x.antes, 120), agora: txt(x.agora, 120), direcao: um(x.direcao, ['melhorou', 'piorou', 'igual'], 'igual') }; return r.indicador ? r : null }),
    melhorar: lista(d.melhorar, 30, (x) => { const r = { ponto: txt(x.ponto, 300), como: txt(x.como, 1000) }; return r.ponto || r.como ? r : null }),
    se_nao_melhorar: txt(d.se_nao_melhorar, 2000), impacto: { resolver: txt(d.impacto && d.impacto.resolver, 1500), deixar: txt(d.impacto && d.impacto.deixar, 1500) },
    prioridades: lista(d.prioridades, 30, (x) => { const t = txt(x.titulo, 500); return t ? { titulo: t, urgencia: um(x.urgencia, ['urgente', 'alta', 'normal'], 'normal') } : null }).map((x, i) => ({ ordem: i + 1, ...x })),
    cobrar: lista(d.cobrar, 30, (x) => { const r = { quem: txt(x.quem, 160), oque: txt(x.oque, 1000), ate: txt(x.ate, 60) }; return r.oque ? r : null }),
  }
}
const temTexto = (v) => (typeof v === 'string' ? Boolean(v) : v && typeof v === 'object' ? Object.values(v).some(temTexto) : false)
const pegar = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] != null).map((k) => [k, o[k]]))
const semCampos = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)))

/** Registro depois da mudança: 'salvar' troca os campos e guarda o original da primeira vez; 'original' devolve o que veio. */
function mudar(atual, campos, acao, novo, quem) {
  if (acao === 'original') {
    if (!atual.original) throw erro('Este texto já é o original.', 409)
    return { ...semCampos(atual, [...campos, 'original', 'editado']), ...atual.original }
  }
  return { ...semCampos(atual, campos), ...novo, original: atual.original || pegar(atual, campos), editado: quem }
}

/** Análise de um dado (parte 'analise') ou resumo da reunião (parte 'reuniao'). ref = analises_ia/{escopo}/{quadro}/{id}. */
async function editarAnalise({ ref, parte, acao, dados, quem }) {
  const a = (await ref.get()).val()
  if (!a || a.apagada) throw erro('Análise não encontrada.', 404)
  const no = parte === 'reuniao' ? ref.child('reuniao') : ref, atual = parte === 'reuniao' ? a.reuniao : a
  if (!atual) throw erro('O resumo da reunião ainda não foi preparado.', 404)
  if (acao === 'apagar') {
    // some da tela e da comparação da próxima análise, mas continua guardada com quem apagou
    if (parte === 'reuniao') await ref.update({ reuniao: null, reuniao_apagada: { ...atual, apagada: quem } })
    else await ref.child('apagada').set(quem)
    return { ok: true }
  }
  const novo = acao === 'salvar' ? limpar(parte, dados) : null
  if (novo && !temTexto(semCampos(novo, ['situacao']))) throw erro('Não dá para salvar tudo em branco. Se não quer este texto, use Apagar.', 400)
  await no.set(mudar(atual, CAMPOS[parte], acao, novo, quem))
  return { ok: true }
}

/** Resposta do painel guardada hoje (previsão, número, pauta, explicar a página e pergunta da Central). */
async function editarResposta({ ref, dia, acao, texto, quem }) {
  const r = (await ref.get()).val()
  if (!r || r.dia !== dia || typeof r.texto !== 'string') throw erro('Esta resposta é de outro dia. Peça de novo e edite.', 409)
  if (acao === 'apagar') { await ref.set(null); return { ok: true } }
  const t = String(texto || '').trim().slice(0, 6000)
  if (acao === 'salvar' && !t) throw erro('Não dá para salvar em branco. Se não quer este texto, use Apagar.', 400)
  const novo = mudar(r, ['texto'], acao, { texto: t }, quem)
  await ref.set(novo)
  return { ok: true, texto: novo.texto, ...(novo.editado ? { editado: novo.editado } : {}) }
}

module.exports = { ACOES: ['salvar', 'original', 'apagar'], limpar, mudar, editarAnalise, editarResposta }
