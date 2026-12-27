/*
 * Trava do anexo (dono 27/12): uma pessoa de outro cliente tenta abrir o anexo e tem que ser barrada.
 * Testa a decisão da função anexoSeguro com um banco de mentira (sem Firebase). Se alguma regra afrouxar, sai com erro
 * e a publicação para.  Uso: node functions/testar-anexo.js
 */
const Module = require('module')
const carregar = Module._load
// a função só precisa do framework e do admin quando roda de verdade; aqui basta a decisão
Module._load = function (req, ...r) {
  if (req === '@google-cloud/functions-framework') return { http() {} }
  if (req === 'firebase-admin') return {}
  if (req === './apagar') return { conferirPin: async () => true }
  return carregar.call(this, req, ...r)
}
const { podeAbrir } = require('./anexo')

const banco = {
  'instituicoes/prefeitura-maceio/orgaos/semed-maceio/membros/ana/ativo': true,
  'nossotime_orgaos/ana/prefeitura-maceio': { 'semed-maceio': true },
  'instituicoes/prefeitura-maceio/orgaos/sms-maceio/membros/bia/ativo': true,
  'nossotime_orgaos/bia/prefeitura-maceio': { 'sms-maceio': true },
  'instituicoes/governo-de-alagoas/orgaos/seduc-al/membros/caio/ativo': true,
  'nossotime_orgaos/caio/governo-de-alagoas': { 'seduc-al': true },
  // caio tenta se pôr no índice de Maceió sem ser membro: não pode valer
  'nossotime_orgaos/caio/prefeitura-maceio': { 'semed-maceio': true },
  'instituicoes/prefeitura-maceio/orgaos/semed-maceio/membros/dani/ativo': false,
  'orgaos/vistoria-maceio/usuarios/edu/ativo': true,
  'instituicoes/prefeitura-maceio/vistoriadores/edu/org': 'vistoria-maceio',
  'orgaos/vistoria-maceio/config/instituicao': 'prefeitura-maceio',
  'orgaos/campo-al/usuarios/fabi/ativo': true,
  'orgaos/campo-al/config/instituicao': 'governo-de-alagoas',
  'timeadm_admins/gil/ativo': true,
}
const ler = async (c) => (c in banco ? banco[c] : null)
const dono = { uid: 'dono', email: 'bene.jr84@gmail.com', email_verified: true }
const p = (uid, extra = {}) => ({ uid, ...extra })
const ANEXO = 'nossotime/prefeitura-maceio/semed-maceio/itens/1700-foto.jpg'
const CAMPO = 'orgaos/vistoria-maceio/inspecoes/9/geral/x.jpg'
const CHAT = 'nossotime/prefeitura-maceio/semed-maceio/chats/ana_bia/1700-audio.webm'

const casos = [
  ['pessoa de outro cliente abre anexo de Maceió', p('caio'), ANEXO, false],
  ['pessoa de outro cliente abre foto do Time em Campo de Maceió', p('caio'), CAMPO, false],
  ['pessoa do Time em Campo de outro cliente abre anexo de Maceió', p('fabi'), ANEXO, false],
  ['membro da própria secretaria abre', p('ana'), ANEXO, true],
  ['membro de outra secretaria do mesmo cliente abre (projeto entre secretarias)', p('bia'), ANEXO, true],
  ['membro desativado é barrado', p('dani'), ANEXO, false],
  ['sem crachá é barrado', null, ANEXO, false],
  ['vistoriador do cliente abre foto da vistoria', p('edu'), CAMPO, true],
  ['membro do cliente abre foto do Time em Campo dele', p('ana'), CAMPO, true],
  ['dono abre', dono, ANEXO, true],
  ['equipe do Time ADM abre', p('gil'), CAMPO, true],
  ['quem está fora da conversa não abre o chat', p('gil'), CHAT, false],
  ['o dono não abre o chat dos outros', dono, CHAT, false],
  ['pessoa da conversa abre o chat', p('bia'), CHAT, true],
  ['no Entrar como o chat fica fechado', p('bia', { espelho: { por: 'dono', id: 'e1', ate: Date.now() + 60e3 } }), CHAT, false],
  ['Entrar como vencido é barrado', p('ana', { espelho: { por: 'dono', id: 'e1', ate: Date.now() - 1 } }), ANEXO, false],
  ['gravação só de quem gravou', p('bia'), 'nossotime/prefeitura-maceio/semed-maceio/gravacoes/ana/1-gravacao.webm', false],
  ['caminho com ".." é barrado', p('ana'), 'nossotime/prefeitura-maceio/semed-maceio/../../governo-de-alagoas/seduc-al/itens/x.jpg', false],
  ['caminho fora dos anexos é barrado', dono, 'suporte_prints/ana/x.jpg', false],
]

;(async () => {
  let erros = 0
  for (const [nome, u, c, esperado] of casos) {
    const r = await podeAbrir(u, c, ler)
    if (r !== esperado) { erros++; console.error(`FALHOU: ${nome} (deu ${r}, devia ${esperado})`) } else console.log(`ok: ${nome}`)
  }
  if (erros) { console.error(`\nTrava do anexo: ${erros} caso(s) errado(s). Nada é publicado.`); process.exit(1) }
  console.log(`\nTrava do anexo: ${casos.length} casos certos.`)
})()
