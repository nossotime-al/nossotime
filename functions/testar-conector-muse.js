/*
 * Trava do conector do Muse (functions/muse.js) com as regras de verdade do banco. Nada sai para a internet.
 * Roda sozinha em .github/workflows/travas-dados.yml (job conector-muse); o comando para rodar à mão está lá.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099'
const crypto = require('crypto')
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { VOLTAS, CLIENTE, FERRAMENTAS } = require('./muse')
const { getTestServer } = require('@google-cloud/functions-framework/testing')

let falhas = 0
const confere = (nome, certo, extra) => { if (!certo) falhas++; console.log(certo ? 'OK  ' : 'ERRO', nome, certo ? '' : JSON.stringify(extra ?? '').slice(0, 400)) }
const H = 3600e3, agora = Date.now()
const P = (nome, papel = 'destino') => ({ nome, papel, adicionado_por: 'x', em: 1 })
const item = (titulo, criador, prazo, quem, extra = {}) => ({ tipo: 'comando', nivel: 'normal', formato: 'simples', titulo, prazo, criador, criador_nome: criador, criador_assinatura: criador, criado_em: 1, status: 'aberto', responsaveis: quem, participantes: Object.fromEntries(Object.entries(quem).map(([u, n]) => [u, P(n)])), ...extra })
const M = (nome, tipo, ativo = true) => ({ nome, tipo, ativo })
const pessoas = { pref: 'prefeito', sec: 'secretario', ana: 'setor', beto: 'setor', saude: 'secretario', gab: 'gabinete', saiu: 'setor' }
const dados = {
  instituicoes: { mcz: { config: { gabinete_org: 'gabpref', orgaos: { semed: 'Educação', sms: 'Saúde' } }, gabinete: { pref: true }, comandos_enviados: { pref: { d1: { org: 'semed', titulo: 'Direto', em: 1 } } }, orgaos: {
    gabpref: { config: { nome: 'Gabinete do Prefeito' }, membros: { pref: M('Paulo', 'prefeito') } },
    semed: { config: { nome: 'Educação' }, membros: { sec: M('Sílvia', 'secretario'), ana: M('Ana', 'setor'), beto: M('Beto', 'setor'), gab: M('Gil', 'gabinete'), saiu: M('Saiu', 'setor', false) },
      itens: { a1: item('Reforma da escola', 'sec', agora - 5 * H, { ana: 'Ana' }, { nivel: 'urgente', descricao: 'Telhado', registros: { r1: { uid: 'ana', nome: 'Ana', em: 2, tipo: 'comentario', texto: 'Comecei', anexos: [{ url: 'https://segredo/foto?token=1', nome: 'f', tipo: 'image/png' }] } } }),
        b1: item('Merenda', 'sec', agora + 5 * H, { beto: 'Beto' }, { participantes: { beto: P('Beto'), gab: P('Gil') } }), c1: item('Pronto', 'sec', agora - 9 * H, { ana: 'Ana' }, { status: 'resolvido' }), d1: item('Direto', 'pref', agora + 90 * H, { ana: 'Ana' }) },
      caixa: { ana: { a1: 1, c1: 1, d1: 1 }, beto: { b1: 1, a1: 1 }, gab: { b1: 1 }, saiu: { a1: 1 } },
      reunioes: { r1: { assunto: 'Conselho', pauta: 'Obras', quando: agora + 1000, criador: 'sec', criador_nome: 'Sílvia', criador_tipo: 'secretario', criada_em: 1, status: 'agendada', participantes: { ana: { nome: 'Ana', status: 'convidado' } } } },
      abertos: { ana: { l1: { titulo: 'Ligar para a escola', prioridade: 'normal', data: agora + H, criado_em: 1 } }, sec: { l2: { titulo: 'Lembrete da Sílvia', prioridade: 'normal', data: agora, criado_em: 1 } } } },
    sms: { config: { nome: 'Saúde' }, membros: { saude: M('Sara', 'secretario') }, itens: { s1: item('Vacina', 'saude', agora + H, {}) } } } } },
  nossotime_orgaos: { pref: { mcz: { gabpref: true } }, sec: { mcz: { semed: true } }, ana: { mcz: { semed: true } }, beto: { mcz: { semed: true } }, gab: { mcz: { semed: true } }, saiu: { mcz: { semed: true } }, saude: { mcz: { sms: true } }, dono: { mcz: { semed: true } }, adm: { mcz: { semed: true } } },
  timeadm_admins: { adm: { ativo: true } },
}

async function main() {
  const srv = getTestServer('conectorMuse')
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const B = `http://127.0.0.1:${srv.address().port}`
  await admin.database().ref().set(dados)
  for (const u of [...Object.keys(pessoas), 'dono', 'adm']) await admin.auth().createUser({ uid: u, email: u === 'dono' ? 'bene.jr84@gmail.com' : u + '@x.com', emailVerified: true }).catch(() => undefined)
  const cracha = async (uid, claims) => (await (await fetch('http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST + '/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: await admin.auth().createCustomToken(uid, claims), returnSecureToken: true }) })).json()).idToken
  const post = async (c, corpo, chave) => { const r = await fetch(B + c, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(chave ? { Authorization: 'Bearer ' + chave } : {}) }, body: JSON.stringify(corpo) }); return { s: r.status, h: r.headers, j: await r.json().catch(() => null) } }
  const form = async (c, corpo) => { const r = await fetch(B + c, { method: 'POST', body: new URLSearchParams(corpo) }); return { s: r.status, j: await r.json() } }
  const prova = crypto.randomBytes(32).toString('base64url'), desafio = crypto.createHash('sha256').update(prova).digest('base64url')
  const pedido = { client_id: CLIENTE, redirect_uri: VOLTAS[0], response_type: 'code', code_challenge: desafio, code_challenge_method: 'S256', state: 'abc&=' }
  const codigoDe = async (uid) => { const r = await post('/oauth/aprovar', pedido, await cracha(uid)); return { r, codigo: r.j.ir && new URL(r.j.ir).searchParams.get('code') } }
  const troca = (codigo, extra = {}) => form('/oauth/token', { grant_type: 'authorization_code', code: codigo, redirect_uri: VOLTAS[0], client_id: CLIENTE, code_verifier: prova, ...extra })
  const ligar = async (uid) => (await troca((await codigoDe(uid)).codigo)).j
  const usar = async (chave, name, args) => { const r = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, chave); return r.j?.result ?? { status: r.s, ...r.j } }
  const titulos = async (chave, args) => (await usar(chave, 'listar_comandos', args)).structuredContent.comandos.map((c) => c.titulo).sort().join()

  // o Muse se apresenta
  const semChave = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize' })
  confere('sem chave: 401 e onde autorizar', semChave.s === 401 && semChave.h.get('www-authenticate').includes('/.well-known/oauth-protected-resource'))
  const pr = await (await fetch(B + '/.well-known/oauth-protected-resource/mcp')).json(), as = await (await fetch(B + '/.well-known/oauth-authorization-server')).json()
  confere('endereços da autorização', pr.resource === B + '/mcp' && pr.authorization_servers[0] === as.issuer && as.code_challenge_methods_supported[0] === 'S256', { pr, as })
  confere('registro do Muse', (await post('/oauth/register', { redirect_uris: [VOLTAS[0]] })).s === 201)
  for (const ruim of ['https://mal.com/cb', VOLTAS[0] + '/x', VOLTAS[0] + '?a=1', VOLTAS[0].replace('https', 'http')]) confere('registro de outro endereço negado: ' + ruim, (await post('/oauth/register', { redirect_uris: [VOLTAS[0], ruim] })).s === 400)
  const vai = await fetch(B + '/oauth/authorize?' + new URLSearchParams(pedido), { redirect: 'manual' })
  confere('autorizar leva ao nossotime.site', vai.status === 302 && vai.headers.get('location').startsWith('https://nossotime.site/#ligar-muse?'))
  confere('autorizar com volta falsa não redireciona', (await fetch(B + '/oauth/authorize?' + new URLSearchParams({ ...pedido, redirect_uri: 'https://mal.com' }), { redirect: 'manual' })).status === 400)

  // código e chaves
  const { r: ap, codigo } = await codigoDe('ana')
  confere('volta para a Meta com state', ap.j.ir.startsWith(VOLTAS[0] + '?') && new URL(ap.j.ir).searchParams.get('state') === 'abc&=', ap.j)
  confere('prova errada: negado e código queimado', (await troca(codigo, { code_verifier: 'x'.repeat(43) })).s === 400 && (await troca(codigo)).s === 400)
  confere('sem crachá não aprova', (await post('/oauth/aprovar', pedido, 'x')).s === 401)
  confere('dentro da conta de outra pessoa não liga', (await post('/oauth/aprovar', pedido, await cracha('ana', { espelho: { por: 'dono', id: 'e', ate: agora + H } }))).s === 403)
  confere('sem cadastro ativo não liga', (await post('/oauth/aprovar', pedido, await cracha('saiu'))).s === 403)
  confere('dono sem cadastro no órgão não liga', (await post('/oauth/aprovar', pedido, await cracha('dono'))).s === 403)
  confere('equipe do Time ADM sem cadastro no órgão não liga', (await post('/oauth/aprovar', pedido, await cracha('adm'))).s === 403)

  // protocolo
  const [ana, beto, sec, pref, saude, gab] = await Promise.all(['ana', 'beto', 'sec', 'pref', 'saude', 'gab'].map(ligar))
  const ini = await post('/mcp', { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, ana.access_token)
  confere('initialize', ini.j?.result?.protocolVersion === '2025-06-18', ini.j)
  confere('aviso sem resposta', (await post('/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, ana.access_token)).s === 202)
  const tl = (await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' }, ana.access_token)).j.result.tools
  confere('só "enviar" mexe no trabalho, e o Muse sabe disso', tl.length === Object.keys(FERRAMENTAS).length && tl.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).join() === 'enviar' && tl.find((t) => t.name === 'enviar').annotations.destructiveHint === true)
  confere('GET /mcp: 405', (await fetch(B + '/mcp')).status === 405)

  // cada um vê só o que é dele
  confere('servidora vê a caixa dela', (await titulos(ana.access_token)) === 'Direto,Reforma da escola', await titulos(ana.access_token))
  confere('servidor não vê o dos outros', (await titulos(beto.access_token)) === 'Merenda')
  confere('gabinete vê a caixa', (await titulos(gab.access_token)) === 'Merenda')
  confere('secretária vê a secretaria toda', (await titulos(sec.access_token)) === 'Direto,Merenda,Reforma da escola')
  confere('outra secretaria não vê a Educação', (await titulos(saude.access_token)) === 'Vacina')
  confere('prefeito vê o que mandou direto', (await titulos(pref.access_token)) === 'Direto')
  confere('servidor não abre o comando de outra pessoa', (await usar(beto.access_token, 'ver_comando', { id: 'semed/a1' })).isError === true)
  confere('Saúde não abre comando da Educação', (await usar(saude.access_token, 'ver_comando', { id: 'semed/a1' })).isError === true)
  const det = await usar(ana.access_token, 'ver_comando', { id: 'semed/a1' })
  confere('detalhe com registro e sem link do anexo', det.structuredContent.ultimos_registros[0].anexos === 1 && !JSON.stringify(det).includes('segredo'), det)
  confere('lembrete é só da pessoa', (await usar(ana.access_token, 'listar_lembretes')).structuredContent.lembretes[0].titulo === 'Ligar para a escola' && (await usar(beto.access_token, 'listar_lembretes')).structuredContent.total === 0)
  confere('reunião: convidada vê, quem não foi convidado não', (await usar(ana.access_token, 'listar_reunioes')).structuredContent.total === 1 && (await usar(beto.access_token, 'listar_reunioes')).structuredContent.total === 0)
  const res = (await usar(ana.access_token, 'meu_resumo')).structuredContent
  confere('contagens', res.com_voce.abertos === 2 && res.com_voce.atrasados === 1 && res.com_voce.urgentes === 1 && res.convites_sem_resposta <= 1 && res.lembretes_abertos === 1, res)
  confere('filtros: atrasados, nome sem acento, busca', (await titulos(sec.access_token, { situacao: 'atrasados' })) === 'Reforma da escola' && (await titulos(sec.access_token, { com_quem: 'BETO' })) === 'Merenda' && (await titulos(sec.access_token, { busca: 'telhado' })) === 'Reforma da escola')
  confere('argumento errado é recusado', (await usar(ana.access_token, 'listar_comandos', { situacao: 'x' })).isError === true && (await usar(ana.access_token, 'ver_comando', {})).isError === true && (await usar(ana.access_token, 'ver_reuniao', { id: '__proto__' })).isError === true)

  // preparar não grava nada
  const antes = JSON.stringify((await admin.database().ref('instituicoes').get()).val())
  const prep = (await usar(ana.access_token, 'preparar', { o_que: 'comando', titulo: 'Trocar lâmpada & fio', quando: '2027-01-10 09:00' })).structuredContent
  confere('preparar devolve só o link', prep.enviado === false && prep.abrir.startsWith('https://nossotime.site/?inst=mcz&org=semed#preparar/comando?') && prep.abrir.includes(String(Date.parse('2027-01-10T12:00:00Z'))), prep)
  confere('nenhuma ferramenta gravou no trabalho', JSON.stringify((await admin.database().ref('instituicoes').get()).val()) === antes)
  confere('explica os botões', Object.keys((await usar(ana.access_token, 'como_funciona', { busca: 'radar' })).structuredContent.textos).length > 0)

  // criar como o Timi
  const ler = async (c) => (await admin.database().ref(c).get()).val()
  const nomes = async (k, a) => (await usar(k.access_token, 'procurar_pessoas', a)).structuredContent.pessoas.map((p) => p.nome).sort().join()
  confere('servidora não cria pelo Muse', (await usar(ana.access_token, 'procurar_pessoas')).isError === true && (await usar(ana.access_token, 'montar', { o_que: 'lembrete', titulo: 'x' })).isError === true)
  confere('secretária marca só a equipe dela', (await nomes(sec)) === 'Ana,Beto,Gil', await nomes(sec))
  confere('prefeito alcança todas as secretarias', (await nomes(pref)) === 'Ana,Beto,Gil,Sara,Sílvia', await nomes(pref))
  // dono 27/12 22h29: "quem marca a reunião é o chefe para o subordinado": o gabinete não marca a secretária em nada, ela vem em nao_recebem com o aviso
  const acimaGab = (await usar(gab.access_token, 'procurar_pessoas', { para: 'reuniao' })).structuredContent
  confere('gabinete não marca a secretária em comando nem em reunião, e ela aparece com o aviso', (await nomes(gab)) === 'Ana,Beto' && (await nomes(gab, { para: 'reuniao' })) === 'Ana,Beto'
    && acimaGab.nao_recebem?.some((p) => p.nome === 'Sílvia' && /^Não é possível enviar demandas para Sílvia/.test(p.aviso)), acimaGab)
  const antes2 = JSON.stringify(await ler('instituicoes'))
  const m1 = (await usar(sec.access_token, 'montar', { o_que: 'comando', titulo: 'Comprar telhas', descricao: 'Vinte', pessoas: ['semed/ana'], quando: '2027-01-10 09:00', urgencia: 'urgente' })).structuredContent
  confere('prévia mostra tudo e não grava', m1.enviado === false && m1.para[0].startsWith('Ana') && m1.responsavel === 'Ana' && m1.quando.startsWith('10/01/2027') && JSON.stringify(await ler('instituicoes')) === antes2, m1)
  for (const [n, a] of Object.entries({ 'sem pessoas': { pessoas: [] }, 'pessoa de outra secretaria': { pessoas: ['sms/saude'] }, 'vários sem responsável': { pessoas: ['semed/ana', 'semed/beto'] }, 'prazo passado': { pessoas: ['semed/ana'], quando: '2020-01-01' }, 'pessoa desativada': { pessoas: ['semed/saiu'] } })) confere('não monta: ' + n, (await usar(sec.access_token, 'montar', { o_que: 'comando', titulo: 'x', ...a })).isError === true)
  confere('reunião sem dia: pergunta', (await usar(sec.access_token, 'montar', { o_que: 'reuniao', titulo: 'x', pessoas: ['semed/ana'] })).isError === true)
  confere('código de outra pessoa não envia', (await usar(gab.access_token, 'enviar', { codigo: m1.codigo })).isError === true)
  const e1 = (await usar(sec.access_token, 'enviar', { codigo: m1.codigo })).structuredContent, id1 = e1?.criados[0].abrir.split('/').pop(), i1 = await ler('instituicoes/mcz/orgaos/semed/itens/' + id1)
  confere('comando gravado como o app grava', i1?.criador === 'sec' && i1.tipo === 'comando' && i1.nivel === 'urgente' && i1.responsavel === 'ana' && i1.participantes.ana.papel === 'destino' && i1.criador_assinatura === 'Secretário(a) - Sílvia' && i1.prazo === Date.parse('2027-01-10T12:00:00Z'), { e1, i1 })
  confere('caixas, visto e aviso', (await ler('instituicoes/mcz/orgaos/semed/caixa/ana/' + id1)) && (await ler('instituicoes/mcz/orgaos/semed/caixa/sec/' + id1)) && (await ler('instituicoes/mcz/visualizacoes/ana/' + id1)) && Object.values(await ler('instituicoes/mcz/orgaos/semed/avisos/ana'))[0].titulo === 'URGENTE: Comprar telhas')
  confere('o mesmo código não envia duas vezes', (await usar(sec.access_token, 'enviar', { codigo: m1.codigo })).isError === true)
  confere('quem enviou já vê na lista', (await titulos(sec.access_token)).includes('Comprar telhas'))
  // dono 27/12: monitoramento e obra viraram meta; o conector recusa
  const mm = await usar(pref.access_token, 'montar', { o_que: 'monitoramento', titulo: 'Volta às aulas', pessoas: ['semed/sec'] })
  confere('monitoramento e obra não se montam mais (viraram meta)', mm.isError === true && (await usar(sec.access_token, 'montar', { o_que: 'obra', titulo: 'Quadra', pessoas: ['semed/ana'] })).isError === true, { mm })
  const m2 = (await usar(pref.access_token, 'montar', { o_que: 'comando', titulo: 'Volta às aulas', pessoas: ['semed/sec', 'sms/saude'], responsavel: 'semed/sec' })).structuredContent
  const e2 = (await usar(pref.access_token, 'enviar', { codigo: m2?.codigo })).structuredContent
  confere('prefeito manda para duas secretarias, um em cada', e2?.criados.length === 2 && e2.criados.every((x) => x.abrir?.includes('#fora/')) && Object.keys(await ler('instituicoes/mcz/comandos_enviados/pref')).length === 3, { m2, e2 })
  const m3 = (await usar(sec.access_token, 'montar', { o_que: 'reuniao', titulo: 'Merenda', descricao: 'Cardápio', pessoas: ['semed/ana', 'semed/beto'], quando: '2027-01-12 14:00' })).structuredContent
  const e3 = (await usar(sec.access_token, 'enviar', { codigo: m3.codigo })).structuredContent, r3 = await ler('instituicoes/mcz/orgaos/semed/reunioes/' + e3?.criados[0].abrir.split('/').pop())
  confere('reunião gravada com convites', r3?.criador_tipo === 'secretario' && r3.participantes.beto.status === 'convidado' && r3.quando === Date.parse('2027-01-12T17:00:00Z'), { e3, r3 })
  const m4 = (await usar(sec.access_token, 'montar', { o_que: 'lembrete', titulo: 'Ver orçamento', quando: '2027-01-05' })).structuredContent
  await usar(sec.access_token, 'enviar', { codigo: m4.codigo })
  confere('lembrete é só dela', Object.values(await ler('instituicoes/mcz/orgaos/semed/abertos/sec')).some((l) => l.titulo === 'Ver orçamento'))
  const m5 = (await usar(gab.access_token, 'montar', { o_que: 'comando', titulo: 'Tarde demais', pessoas: ['semed/beto'] })).structuredContent
  await admin.database().ref('instituicoes/mcz/orgaos/semed/membros/gab/ativo').set(false); await new Promise((ok) => setTimeout(ok, 1100))
  confere('desativado entre a prévia e o envio: não envia', (await usar(gab.access_token, 'enviar', { codigo: m5.codigo })).isError === true)

  // renovar, desligar, desativar
  const r2 = await form('/oauth/token', { grant_type: 'refresh_token', refresh_token: ana.refresh_token, client_id: CLIENTE })
  confere('renovar', r2.s === 200 && (await usar(r2.j.access_token, 'meu_resumo')).structuredContent, r2.j)
  confere('renovar não vale duas vezes', (await form('/oauth/token', { grant_type: 'refresh_token', refresh_token: ana.refresh_token })).s === 400)
  confere('chave de renovar não abre dado', (await usar(r2.j.refresh_token, 'meu_resumo')).status === 401)
  await admin.database().ref('muse_chaves/' + crypto.createHash('sha256').update(ana.refresh_token).digest('hex') + '/gasta').set(agora - 10 * 60e3)
  await form('/oauth/token', { grant_type: 'refresh_token', refresh_token: ana.refresh_token })
  confere('chave copiada: a ligação cai', (await usar(r2.j.access_token, 'meu_resumo')).status === 401)
  confere('situação', (await post('/oauth/situacao', {}, await cracha('beto'))).j.ligacoes.length === 1)
  await post('/oauth/desligar', {}, await cracha('beto'))
  confere('desligou: chave não vale na hora', (await usar(beto.access_token, 'meu_resumo')).status === 401 && (await form('/oauth/token', { grant_type: 'refresh_token', refresh_token: beto.refresh_token })).s === 400)
  await form('/oauth/revoke', { token: gab.refresh_token })
  confere('Muse desligou pelo lado dele', (await usar(gab.access_token, 'meu_resumo')).status === 401)
  await new Promise((ok) => setTimeout(ok, 1100))
  await admin.auth().revokeRefreshTokens('saude')
  confere('entradas encerradas (senha trocada): cai', (await usar(saude.access_token, 'meu_resumo')).status === 401)
  await admin.auth().updateUser('pref', { disabled: true })
  confere('conta bloqueada: cai', (await usar(pref.access_token, 'meu_resumo')).status === 401)
  const nova = await ligar('beto')
  await usar(nova.access_token, 'listar_comandos')
  await admin.database().ref('instituicoes/mcz/orgaos/semed/membros/beto/ativo').set(false)
  await new Promise((ok) => setTimeout(ok, 1100))
  confere('cadastro desativado: não lê mais', (await usar(nova.access_token, 'listar_comandos')).isError === true)
  const guardado = JSON.stringify((await admin.database().ref('muse_chaves').get()).val())
  confere('o banco não guarda a chave aberta', !guardado.includes(sec.access_token) && !guardado.includes('nta_'))
  // ninguém lê esses nós pelo app
  for (const no of ['muse_chaves', 'muse_ligacoes/sec', 'muse_codigos', 'muse_rascunhos']) {
    const r = await fetch(`http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}/${no}.json?ns=timeoperacao-eb6d2-default-rtdb&auth=${await cracha('sec')}`)
    confere('pelo app ninguém lê ' + no, r.status === 401)
  }
  console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
