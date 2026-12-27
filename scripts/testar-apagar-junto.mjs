// Trava (dono 27/12): apagou a meta ou o projeto, sai junto tudo o que era dele, e não volta a ficar para trás.
// Confere a conta pura do servidor (functions/apagar-junto-conta.js) e que o caminho de apagar continua ligado nela.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chave, oQueSaiDoProjeto, oQueSaiDaMeta, oQueSaiDaReuniao, devolverDoProjeto } = require('../functions/apagar-junto-conta.js')
let falhas = 0
const ok = (c, m) => { if (!c) { falhas++; console.log('FALHOU: ' + m) } else console.log('ok: ' + m) }
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const b = 'instituicoes/i/orgaos/o'

// projeto P1 apagado: sai do painel de todos, do risco, da promessa, da meta, da pauta e dos avisos; o resto fica
const o = {
  caixa: { ana: { P1: 1, P2: 2 }, beto: { P1: 3 } },
  riscos: { P1: { resposta: 'x', em: 1 }, P2: { resposta: 'y', em: 1 } },
  promessas: { pr: { itens: { P1: true, P2: true } } },
  planos: { M1: { estado: 'valendo', objetivo: 'Meta um', programas: { g: { itens: { P1: true, P2: true } } }, fora: { P1: 'outra' } } },
  reunioes: { R1: { meta: 'M1', assunto: 'Reunião de monitoramento: Meta um', assuntos: [{ item: 'P1' }, { t: 'escrito' }] }, R2: { meta: 'M2', assuntos: [{ item: 'P1' }] }, R3: { assunto: 'Outra' } },
  avisos: { ana: { a1: { item: 'P1' }, a2: { item: 'P2' }, a3: { reuniao: 'R1' } }, beto: { b1: { reuniao: 'R3' } } },
  itens: { P2: { titulo: 'Fica' }, C1: { titulo: 'Da ata', da_reuniao: { id: 'R1' } } },
}
const p = oQueSaiDoProjeto(o, 'P1', b)
for (const k of ['caixa/ana/P1', 'caixa/beto/P1', 'riscos/P1', 'promessas/pr/itens/P1', 'planos/M1/programas/g/itens/P1', 'planos/M1/fora/P1', 'avisos/ana/a1', 'reunioes/R2/assuntos'])
  ok(p.mud[`${b}/${k}`] === null, `projeto apagado: sai ${k}`)
ok(JSON.stringify(p.mud[`${b}/reunioes/R1/assuntos`]) === JSON.stringify([{ t: 'escrito' }]), 'projeto apagado: sai da pauta, o resto da pauta fica')
for (const k of ['caixa/ana/P2', 'riscos/P2', 'promessas/pr/itens/P2', 'avisos/ana/a2', 'reunioes/R1', 'reunioes/R3']) ok(!(`${b}/${k}` in p.mud), `projeto apagado: não mexe em ${k}`)
ok(Object.keys(p.levou).every((k) => !/[/.#$\[\]]/.test(k)), 'o que a lixeira guarda tem chaves que o banco aceita (sem barra)')
ok(!(chave('avisos/ana/a1') in p.levou) && p.levou[chave('riscos/P1')] && p.levou[chave('caixa/beto/P1')] === 3, 'lixeira guarda o que saiu (menos aviso), para voltar na restauração')

// restauração devolve o que saiu, sem apagar o que mudou depois
const depois = { planos: o.planos, reunioes: { R1: { assuntos: [{ t: 'escrito' }, { t: 'novo' }] } } }
const v = devolverDoProjeto(depois, 'P1', b, p.levou)
ok(v[`${b}/riscos/P1`]?.resposta === 'x' && v[`${b}/caixa/beto/P1`] === 3, 'restaurar: volta o risco e o painel')
ok(JSON.stringify(v[`${b}/reunioes/R1/assuntos`]) === JSON.stringify([{ t: 'escrito' }, { t: 'novo' }, { item: 'P1' }]), 'restaurar: volta para a pauta sem perder o que entrou depois')
ok(!(`${b}/reunioes/R2/assuntos` in v), 'restaurar: reunião que não existe mais não volta')

// meta M1 apagada: as reuniões dela vão para a lixeira, os avisos delas saem, os comandos da ata ficam
const m = oQueSaiDaMeta(o, 'M1', b, { uid: 'ana', nome: 'Ana' }, 100)
ok(m.reunioes.length === 1 && m.reunioes[0] === 'R1', 'meta apagada: só as reuniões dela')
ok(m.mud[`${b}/reunioes/R1`] === null && m.mud[`${b}/lixeira/reuniao_R1`]?.dados?.assunto && m.mud[`${b}/lixeira/reuniao_R1`].junto_de.id === 'M1', 'meta apagada: reunião vai para a lixeira (o ADM restaura) marcada como junto da meta')
ok(m.mud[`${b}/lixeira/reuniao_R1`].excluido_por === 'ana' && m.mud[`${b}/lixeira/reuniao_R1`].excluido_em === 100, 'meta apagada: a lixeira diz quem apagou e quando')
ok(m.mud[`${b}/avisos/ana/a3`] === null && !(`${b}/avisos/beto/b1` in m.mud), 'meta apagada: saem só os avisos das reuniões dela')
ok(!(`${b}/reunioes/R2` in m.mud) && !(`${b}/reunioes/R3` in m.mud), 'meta apagada: reunião de outra meta ou solta fica')
ok(m.ficam.length === 1 && !(`${b}/itens/C1` in m.mud), 'meta apagada: comando nascido da ata não sai (é de outra pessoa)')

// reunião apagada (à mão ou pela meta): saem só os avisos dela
const rr = oQueSaiDaReuniao(o, 'R1', b)
ok(rr[`${b}/avisos/ana/a3`] === null && Object.keys(rr).length === 1, 'reunião apagada: saem os avisos dela e nada mais')

// nada pode ficar apontando para o que saiu: aplica tudo e procura sobra
const aplica = (base, mud) => { const c = JSON.parse(JSON.stringify(base)); for (const [k, v] of Object.entries(mud)) { const p = k.slice(b.length + 1).split('/'); let x = c; for (const s of p.slice(0, -1)) x = x[s] ??= {}; if (v === null) delete x[p.at(-1)]; else x[p.at(-1)] = v } return c }
let depoisTudo = aplica(o, { ...oQueSaiDoProjeto(o, 'P1', b).mud, [`${b}/itens/P1`]: null })
const dm = oQueSaiDaMeta(depoisTudo, 'M1', b, { uid: 'ana' }, 1)
depoisTudo = aplica(depoisTudo, dm.mud)
for (const rid of dm.reunioes) depoisTudo = aplica(depoisTudo, oQueSaiDaReuniao(depoisTudo, rid, b))
const fora = new Set(['P1', ...dm.reunioes]), sobra = []
for (const [uid, c] of Object.entries(depoisTudo.caixa ?? {})) for (const id of Object.keys(c)) if (fora.has(id)) sobra.push('painel ' + uid)
for (const av of Object.values(depoisTudo.avisos ?? {})) for (const a of Object.values(av)) if (fora.has(a.item) || fora.has(a.reuniao)) sobra.push('aviso')
for (const r of Object.values(depoisTudo.reunioes ?? {})) { if (r.meta === 'M1') sobra.push('reunião da meta'); for (const a of r.assuntos ?? []) if (fora.has(a.item)) sobra.push('pauta') }
for (const p of Object.values(depoisTudo.planos ?? {})) for (const g of Object.values(p.programas ?? {})) for (const id of Object.keys(g.itens ?? {})) if (fora.has(id)) sobra.push('ligação na meta')
ok(!sobra.length, 'meta e projeto apagados: nada fica apontando para eles' + (sobra.length ? ` (sobrou: ${sobra.join(', ')})` : ''))

// o caminho de apagar continua ligado no servidor, em todos os aparelhos
const arv = ler('src/telas/CentralArvore.tsx'), plano = ler('src/lib/plano.ts')
const apagarObj = arv.slice(arv.indexOf('function ApagarObjetivo'), arv.indexOf('function ApagarObjetivo') + 1500)
ok(/apagarMeta\(o\.p\)/.test(apagarObj) && !/arquivarPlano/.test(apagarObj), 'apagar a meta usa apagarMeta (marca apagada), não só arquiva')
ok(/apagada:\s*\{\s*em:/.test(plano), 'apagarMeta grava a marca apagada')
ok(/require\('\.\/apagar-junto'\)/.test(ler('functions/index.js')), 'servidor carrega o apagar junto')
const pub = ler('functions/publicar-acoes.sh')
for (const f of ['apagarJuntoProjeto', 'apagarJuntoMeta', 'apagarJuntoVolta', 'apagarJuntoReuniao']) ok(new RegExp(`evento ${f} ${f} `).test(pub), `publicação inclui ${f}`)
ok(/^apagar_junto$/m.test(pub.slice(pub.indexOf('if [ "$1" != ia ]'))), 'publicação completa (funcoes/tudo) inclui o apagar junto')
ok(/junto_de/.test(ler('functions/vigias.js')), 'vigia não conta o que foi junto como exclusão em massa')

if (falhas) { console.log(`\n${falhas} falha(s).`); process.exit(1) }
console.log('\nApagar junto: tudo certo.')
