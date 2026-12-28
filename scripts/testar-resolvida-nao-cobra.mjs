// Dono 27/12: "demandas já resolvidas, o sistema já tem que reconhecer e não tem que mandar para o chefe cobrar...
// o caso fecha e não fica mostrando para ninguém... e não se manda mensagem mais para cobrar nada."
// Confere no app (lista de avisos, número, balão do Timi, Cobrar, cobranças esperando retorno) e no servidor (celular e WhatsApp).
// Não toca no banco. Rodar: node scripts/testar-resolvida-nao-cobra.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { acoes, notificacoes as N, dadosApp, modelo } from './agente-carregar.mjs'
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const require = createRequire(import.meta.url)
const { cobraDemandaFechada, ehCobranca } = require('../functions/demanda-fechada.js')
const D = 864e5, AGORA = Date.now()
const falhas = [], confere = (nome, ok, veio) => { if (!ok) falhas.push(`${nome} | veio: ${JSON.stringify(veio)}`) }
const chefe = { id: 'ch', nome: 'Lia Chefe', tipo: 'secretario', ativo: true }, jp = { id: 'jp', nome: 'Jose Paulo', tipo: 'setor', ativo: true }
const item = (id, status, mais = {}) => ({ id, titulo: `Comando ${id}`, tipo: 'comando', formato: 'simples', nivel: 'normal', status, criado_em: AGORA - 5 * D, prazo: AGORA - D,
  criador: 'ch', criador_nome: chefe.nome, participantes: { jp: { nome: jp.nome, papel: 'destino', em: 0 } }, responsavel: 'jp', responsavel_nome: jp.nome, responsaveis: { jp: jp.nome },
  cobrancas: { c1: { uid: 'ch', nome: chefe.nome, texto: 'Cadê?', em: AGORA - 3 * 36e5, n: 1, para: { jp: jp.nome } } }, ...mais })
const aberto = item('a', 'andamento'), resolvido = item('r', 'resolvido'), rejeitado = item('x', 'rejeitado'), cancelado = item('k', 'cancelado')
const itens = [aberto, resolvido, rejeitado, cancelado]
const av = (id, titulo, texto, itemId) => N.traduzir({ id, titulo, texto, item: itemId, em: AGORA - 60e3, urgente: true })
const lista = [av('1', 'COBRANÇA: Comando r', 'Lia Chefe: "Cadê?"', 'r'), av('2', 'Novo Comando: Comando r', 'Lia Chefe', 'r'), av('3', 'Resolvido: Comando r', 'Jose Paulo', 'r'),
  av('4', 'COBRANÇA: Comando a', 'Lia Chefe: "Cadê?"', 'a'), av('5', 'Cobrança: Comando k', 'Lia Chefe', 'k'), av('6', 'Pedido de apoio: Comando x', 'Ana', 'x'), av('7', 'Aviso geral', 'sem cartão')]
const saiu = N.semPendenciaDoFechado(lista, itens), por = (id) => saiu.find((n) => n.id === id)
confere('cobrança de demanda resolvida some da lista de avisos', !por('1'), saiu.map((n) => n.id))
confere('cobrança de demanda cancelada some da lista', !por('5'), saiu.map((n) => n.id))
confere('marcação e apoio de demanda fechada ficam como lidos (sem ponto, sem número, sem balão)', por('2')?.lido === true && por('6')?.lido === true && !por('2')?.urgente, [por('2'), por('6')])
confere('a notícia de que foi resolvida continua, sem mudar', por('3') && !por('3').lido, por('3'))
confere('cobrança de demanda aberta continua', por('4') && !por('4').lido, por('4'))
confere('aviso sem cartão continua', por('7') && !por('7').lido, por('7'))
const prazos = N.prazosDeHoje([{ ...resolvido, prazo: AGORA }, { ...aberto, prazo: AGORA }], 'jp').map((n) => n.item)
confere('prazo vence hoje: só da demanda aberta', prazos.join() === 'a', prazos)
const pend = dadosApp.cobrancasPendentes(itens, 'jp').map((x) => x.item.id)
confere('cobranças esperando retorno: só a da demanda aberta (resolvida, rejeitada e cancelada saem)', pend.join() === 'a', pend)
let erro = ''; try { await dadosApp.cobrar(resolvido, chefe, 'Cadê?') } catch (e) { erro = e.message }
confere('cobrar uma demanda já resolvida não grava nada e diz por quê', /já foi resolvido/.test(erro), erro)
for (const it of [resolvido, rejeitado, cancelado]) {
  const d = acoes.direitos(it, chefe, true, false)
  confere(`Timi não cobra demanda ${it.status}`, d.aberto === false, d)
  const r = acoes.respostasDoAviso({ item: it.id, prazo: true }, { eu: chefe, itens, reunioes: [] }, true, false)
  confere(`aviso de prazo da demanda ${it.status} não oferece Cobrar`, !JSON.stringify(r ?? []).includes('Cobrar'), r)
}
confere('selo de cobrado some quando resolve', modelo.cobrado(resolvido) === null && modelo.cobrado(aberto)?.n === 1, [modelo.cobrado(resolvido), modelo.cobrado(aberto)])
// servidor: avisoPush não manda cobrança de demanda fechada para o celular nem para o WhatsApp
const banco = { a: 'andamento', r: 'resolvido', x: 'rejeitado', k: 'cancelado' }
const db = { ref: (c) => ({ get: async () => ({ val: () => banco[c.split('/itens/')[1].split('/')[0]] }) }) }
const srv = async (titulo, it) => cobraDemandaFechada(db, 'inst', 'org', { titulo, item: it })
confere('servidor barra cobrança de demanda resolvida', await srv('COBRANÇA: Comando r', 'r'), 'deixou')
confere('servidor barra cobrança de demanda rejeitada e cancelada', (await srv('Cobrança: x', 'x')) && (await srv('COBRANÇA: k', 'k')), 'deixou')
confere('servidor deixa a cobrança de demanda aberta', !(await srv('COBRANÇA: Comando a', 'a')), 'barrou')
confere('servidor deixa a notícia de resolvido e o retorno da cobrança', !(await srv('Resolvido: Comando r', 'r')) && !(await srv('Retorno da cobrança: Comando r', 'r')), 'barrou')
confere('título com Ç no fim conta como cobrança', ehCobranca('COBRANÇA: x') && ehCobranca('Prazo vence hoje') && !ehCobranca('Cobranças do mês'), '')
const ind = ler('functions/index.js'), cob = ler('functions/cobrancas.js'), app = ler('src/telas/Notificacoes.tsx'), vida = ler('src/lib/vidaTimi.ts'), cart = ler('src/telas/banco/cartoes.tsx')
confere('avisoPush confere antes de mandar (celular e WhatsApp)', ind.indexOf('cobraDemandaFechada(admin.database()') > 0 && ind.indexOf('cobraDemandaFechada(admin.database()') < ind.indexOf('await whatsappDoAviso(p[1]'), '')
confere('reenvio da cobrança em 2 horas pula demanda fechada', /\['resolvido', 'cancelado', 'rejeitado'\]\.includes\(i\.status\)\) continue/.test(cob), '')
confere('lista, número e balão do Timi usam a mesma conta', /semPendenciaDoFechado\(\[\.\.\.prazos, \.\.\.avisos\], itens\)/.test(app) && /avisos: semPendenciaDoFechado\(avisos, itens\)/.test(vida), '')
confere('painel "Me cobrou" do chefe maior só com demanda aberta', /its\.filter\(\(i\) => !fechado\(i\)\)\.flatMap\(\(i\) => Object\.values\(i\.cobrancas/.test(cart), '')
if (falhas.length) { console.log('Demanda resolvida ainda cobra:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log('Demanda resolvida não cobra nem aparece como pendente: app, Timi e servidor.')
