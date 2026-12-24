/* Trava do editar (dono 24/12: "não é o que ele escrever é lei, eu tenho que revisar antes"). Sem banco e sem internet.
 * Rodar: node functions/testar-editar.js */
const assert = require('assert')
const { editarAnalise, editarResposta, limpar } = require('./editar')

const banco = {}
const ref = (p) => ({
  get: async () => ({ val: () => { const v = p.reduce((o, k) => (o == null ? null : o[k]), banco); return v == null ? null : JSON.parse(JSON.stringify(v)) } }),
  set: async (v) => { const o = p.slice(0, -1).reduce((x, k) => (x[k] ??= {}), banco); if (v == null) delete o[p.at(-1)]; else o[p.at(-1)] = JSON.parse(JSON.stringify(v)) },
  update: async (v) => { for (const [k, x] of Object.entries(v)) await ref([...p, k]).set(x) },
  child: (k) => ref([...p, k]),
})
const recusa = (f, codigo) => assert.rejects(f, (e) => e.codigo === codigo)

;(async () => {
  const quem = { por: 'u1', nome: 'Chefe', em: 10 }
  const veio = { em: 1, situacao: 'critico', resumo: 'Veio assim', prazo: '30 dias', numeros: [{ indicador: 'Cobertura', valor: '88%' }], prioridades: [{ ordem: 1, titulo: 'A', urgencia: 'alta' }], cobrar: [{ quem: 'X', oque: 'Y', ate: '10/01' }],
    reuniao: { em: 2, quadro_atual: 'Quadro', acoes: [{ tecnico: 'T', acao: 'Fazer', prazo: '10/01' }] } }
  banco.a = JSON.parse(JSON.stringify(veio))
  const a = ref(['a']), ed = (parte, acao, dados) => editarAnalise({ ref: a, parte, acao, dados, quem })

  // mudar, acrescentar e apagar linhas; campo desconhecido não entra; o resumo da reunião não se perde
  await ed('analise', 'salvar', { ...veio, resumo: 'Mudei', numeros: [], prioridades: [{ titulo: 'B', urgencia: 'xx' }, { titulo: 'A', urgencia: 'alta' }, { titulo: '  ' }], invasor: 1, em: 999 })
  assert.strictEqual(banco.a.resumo, 'Mudei'); assert.strictEqual(banco.a.em, 1); assert.ok(!('invasor' in banco.a))
  assert.deepStrictEqual(banco.a.prioridades, [{ ordem: 1, titulo: 'B', urgencia: 'normal' }, { ordem: 2, titulo: 'A', urgencia: 'alta' }])
  assert.deepStrictEqual(banco.a.reuniao, veio.reuniao, 'editar a análise mexeu no resumo da reunião')
  assert.deepStrictEqual(banco.a.editado, quem)
  // segunda edição não troca o original
  await ed('analise', 'salvar', { ...veio, resumo: 'Mudei de novo' })
  assert.strictEqual(banco.a.original.resumo, 'Veio assim')
  await recusa(ed('analise', 'salvar', { situacao: 'bom' }), 400)
  await ed('analise', 'original')
  assert.deepStrictEqual(banco.a, veio, 'voltar ao original não devolveu o que veio')
  await recusa(ed('analise', 'original'), 409)

  await ed('reuniao', 'salvar', { quadro_atual: 'Novo', acoes: [{ tecnico: 'Z', acao: 'Outra', prazo: '' }] })
  assert.strictEqual(banco.a.reuniao.quadro_atual, 'Novo'); assert.strictEqual(banco.a.reuniao.em, 2)
  await ed('reuniao', 'apagar')
  assert.ok(!banco.a.reuniao && banco.a.reuniao_apagada.apagada.por === 'u1', 'resumo apagado tem que ficar guardado')
  await recusa(ed('reuniao', 'salvar', {}), 404)
  await ed('analise', 'apagar')
  assert.ok(banco.a.resumo && banco.a.apagada.por === 'u1', 'análise apagada tem que ficar guardada')
  await recusa(ed('analise', 'salvar', veio), 404)

  banco.r = { dia: '2026-12-24', texto: 'Resposta', em: 1 }
  const r = ref(['r']), er = (acao, texto, dia = '2026-12-24') => editarResposta({ ref: r, dia, acao, texto, quem })
  assert.strictEqual((await er('salvar', 'Minha')).texto, 'Minha')
  await recusa(er('salvar', '  '), 400); await recusa(er('salvar', 'x', '2026-12-25'), 409)
  assert.deepStrictEqual(await er('original'), { ok: true, texto: 'Resposta' })
  await er('apagar'); assert.ok(!banco.r)
  assert.strictEqual(limpar('analise', { resumo: 'x'.repeat(9999) }).resumo.length, 3000)
  console.log('ok   editar o que o Nosso Time escreveu: muda, acrescenta, apaga e volta ao original')
})().catch((e) => { console.error('FALHOU', e); process.exit(1) })
