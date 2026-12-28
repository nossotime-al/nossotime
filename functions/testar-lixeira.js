/*
 * Trava da lixeira que apaga de verdade (dono 28/12). Banco e Storage de mentira; se uma regra afrouxar, a publicação para.
 * Uso: node functions/testar-lixeira.js
 */
const { limpeza } = require('./lixeira')
const DIA = 864e5, agora = Date.UTC(2026, 11, 28)
const link = (c) => `https://firebasestorage.googleapis.com/v0/b/b/o/${encodeURIComponent(c)}?alt=media`
const montar = () => ({
  timeadm: {
    clientes: { 'semed-maceio': { instituicao: 'prefeitura-maceio', modulos: { nosso_time: true } }, 'vistoria-maceio': { modulos: { inspecao: true } } },
    apagados: { 'cliente-velho': { apagado_em: agora - 90 * DIA } },
  },
  instituicoes: { 'prefeitura-maceio': { orgaos: {
    'semed-maceio': {
      lixeira: {
        item_velho: { tipo: 'item', excluido_em: agora - 31 * DIA, dados: { anexos: [{ url: link('nossotime/prefeitura-maceio/semed-maceio/itens/1-so-dele.jpg') }, { url: link('nossotime/prefeitura-maceio/semed-maceio/itens/2-compartilhado.jpg') }] } },
        item_novo: { tipo: 'item', excluido_em: agora - 29 * DIA, dados: { anexos: [{ url: link('nossotime/prefeitura-maceio/semed-maceio/itens/3-novo.jpg') }] } },
      },
      itens: { vivo: { anexos: [{ url: link('nossotime/prefeitura-maceio/semed-maceio/itens/2-compartilhado.jpg') }] } },
    },
  } } },
  orgaos: {
    'vistoria-maceio': {
      lixeira: {
        inspecao_v1: { tipo: 'inspecao', excluido_em: agora - 40 * DIA, dados: {} },
        inspecao_v2: { tipo: 'inspecao', excluido_em: agora - 40 * DIA, dados: {} },
        unidade_u1: { tipo: 'unidade', excluido_em: agora - 10 * DIA, dados: {} },
      },
      inspecoes: { v2: { id: 'v2' } }, // a v2 voltou a existir
      pendencias: { p1: { foto: link('orgaos/vistoria-maceio/inspecoes/v1/geral/m2.jpg') } },
    },
    'cliente-velho': { lixeira: { inspecao_x: { tipo: 'inspecao', excluido_em: agora - 90 * DIA, dados: {} } } },
  },
})
const arquivosIniciais = ['nossotime/prefeitura-maceio/semed-maceio/itens/1-so-dele.jpg', 'nossotime/prefeitura-maceio/semed-maceio/itens/2-compartilhado.jpg',
  'nossotime/prefeitura-maceio/semed-maceio/itens/3-novo.jpg', 'orgaos/vistoria-maceio/inspecoes/v1/geral/m1.jpg', 'orgaos/vistoria-maceio/inspecoes/v1/geral/m2.jpg',
  'orgaos/vistoria-maceio/relatorios/v1.pdf', 'orgaos/vistoria-maceio/inspecoes/v2/geral/m9.jpg', 'orgaos/cliente-velho/inspecoes/x/geral/a.jpg']

function falso() {
  const db = montar(), arqs = new Set(arquivosIniciais)
  const pegar = (c) => c.split('/').reduce((o, k) => (o == null ? undefined : o[k]), db)
  return {
    db, arqs,
    banco: { ler: async (c) => JSON.parse(JSON.stringify(pegar(c) ?? null)), apagar: async (c) => { const p = c.split('/'), k = p.pop(); const o = pegar(p.join('/')); if (o) delete o[k] } },
    arquivos: { listar: async (p) => [...arqs].filter((a) => a.startsWith(p)), apagar: async (c) => { arqs.delete(c) } },
  }
}

;(async () => {
  const falhas = []
  const conferir = (nome, ok) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}`); if (!ok) falhas.push(nome) }
  // 1. só contar não apaga nada
  const c = falso()
  const r1 = await limpeza({ ...c, apagar: false, agora })
  conferir('contar não apaga nada do banco', Boolean(c.db.instituicoes['prefeitura-maceio'].orgaos['semed-maceio'].lixeira.item_velho) && Boolean(c.db.orgaos['vistoria-maceio'].lixeira.inspecao_v1))
  conferir('contar não apaga nenhum arquivo', c.arqs.size === arquivosIniciais.length)
  conferir('a contagem vê 1 item do Nosso Time e 2 do Time em Campo', r1.nosso_time.itens === 1 && r1.time_em_campo.itens === 2)
  // 2. apagar de verdade
  const a = falso()
  const r2 = await limpeza({ ...a, apagar: true, agora })
  const lxNT = a.db.instituicoes['prefeitura-maceio'].orgaos['semed-maceio'].lixeira, lxOP = a.db.orgaos['vistoria-maceio'].lixeira
  conferir('item com mais de 30 dias sai da lixeira', !lxNT.item_velho)
  conferir('item com menos de 30 dias fica', Boolean(lxNT.item_novo) && a.arqs.has('nossotime/prefeitura-maceio/semed-maceio/itens/3-novo.jpg'))
  conferir('anexo só daquele item é apagado', !a.arqs.has('nossotime/prefeitura-maceio/semed-maceio/itens/1-so-dele.jpg'))
  conferir('anexo usado em outra tarefa fica', a.arqs.has('nossotime/prefeitura-maceio/semed-maceio/itens/2-compartilhado.jpg'))
  conferir('vistoria velha sai com fotos e PDF', !lxOP.inspecao_v1 && !a.arqs.has('orgaos/vistoria-maceio/inspecoes/v1/geral/m1.jpg') && !a.arqs.has('orgaos/vistoria-maceio/relatorios/v1.pdf'))
  conferir('foto usada numa pendência fica', a.arqs.has('orgaos/vistoria-maceio/inspecoes/v1/geral/m2.jpg'))
  conferir('vistoria que voltou a existir não perde fotos', a.arqs.has('orgaos/vistoria-maceio/inspecoes/v2/geral/m9.jpg'))
  conferir('unidade com menos de 30 dias fica', Boolean(lxOP.unidade_u1))
  conferir('cliente apagado no Time ADM fica de fora', Boolean(a.db.orgaos['cliente-velho'].lixeira.inspecao_x) && a.arqs.has('orgaos/cliente-velho/inspecoes/x/geral/a.jpg') && Boolean(a.db.timeadm.apagados['cliente-velho']))
  conferir('só números no resultado', !JSON.stringify(r2).match(/[a-z]+-maceio|jpg|pdf/))
  if (falhas.length) { console.error(`\nTrava da lixeira: ${falhas.length} caso(s) errado(s). Nada é publicado.`); process.exit(1) }
  console.log('\nTrava da lixeira: tudo certo.')
})()
