/*
 * Dono 11/12 ("Pode criar"): cliente de teste só do robô de telas, separado dos clientes reais, com dados de mentira
 * e contas próprias (ADM, Servidor e Diretoria) no Nosso Time e no Time em Campo. Assim o robô entra e toca em tudo
 * sem nunca ver nem mexer em dados da Prefeitura.
 * - Cria o que faltar (cliente, setor, contas, perfis, uma tarefa e um chamado de exemplo); o que já existe fica.
 * - A cada rodada troca as senhas das contas do robô por senhas novas e sorteadas, que só existem dentro da rodada
 *   do GitHub Actions (escondidas no registro): ninguém precisa guardar segredo.
 * Roda pelo .github/workflows/robo-completo.yml. Precisa de FIREBASE_CONTA.
 */
const admin = require('firebase-admin')
const crypto = require('crypto')
const { appendFileSync } = require('fs')
const conta = process.env.FIREBASE_CONTA
// 11/12: no Google Cloud (gcp/robo-job.sh) entra com a própria conta-robô do job, sem chave
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()

const ID = 'robo-teste' // cliente (órgão) e instituição
const NOME = 'Secretaria de Teste do Robô'
const SETOR = { id: 'setor-de-teste', nome: 'Setor de Teste' }
const CONTAS = [
  { perfil: 'ADM', email: 'robo.adm@teste.nossotime.site', nome: 'Robô ADM (teste)', nt: { tipo: 'secretario', adm: true }, op: { role: 'adm_operacao', escopo_tela: 'ambos', modulos: { inspecao: true, abrir: true, resolver: true } } },
  { perfil: 'Servidor', email: 'robo.servidor@teste.nossotime.site', nome: 'Robô Servidor (teste)', nt: { tipo: 'setor', setor: true }, op: { role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true } } },
  { perfil: 'Diretoria', email: 'robo.diretoria@teste.nossotime.site', nome: 'Robô Diretoria (teste)', nt: { tipo: 'gabinete' }, op: { role: 'operador_chamados', escopo_tela: 'chamados', modulos: { abrir: true, resolver: true } } },
]
const SIGLA = { ADM: 'ADM', Servidor: 'SERV', Diretoria: 'DIR' }
const env = (k, v) => { if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `${k}=${v}\n`) }
const mascara = (v) => console.log(`::add-mask::${v}`)
const existe = async (p) => (await db.ref(p).get()).exists()

async function main() {
  const agora = Date.now()
  // cliente (mesmos caminhos que o Time ADM grava ao criar um cliente)
  if (!(await existe(`timeadm/clientes/${ID}`))) {
    const modulos = { inspecao: true, chamados: true, nosso_time: true }
    await db.ref().update({
      [`timeadm/clientes/${ID}`]: { id: ID, nome: NOME, modelo: 'secretaria', status: 'ativo', modulos, instituicao: ID, marca_nome: 'Nosso Time Teste', criado_em: agora, atualizado_em: agora, teste_robo: true },
      [`orgaos/${ID}/config`]: { nome: NOME, modelo: 3, logo_url: '', cor: '#103656', modulos, suspenso: false, marca_nome: 'Nosso Time Teste', instituicao: ID, area: 'educacao' },
      [`instituicoes/${ID}/config/marca_nome`]: 'Nosso Time Teste',
      [`instituicoes/${ID}/config/nome`]: 'Prefeitura de Teste do Robô',
      [`instituicoes/${ID}/config/orgaos/${ID}`]: NOME,
      [`instituicoes/${ID}/orgaos/${ID}/config`]: { nome: NOME, suspenso: false },
      [`instituicoes/${ID}/orgaos/${ID}/setores/${SETOR.id}`]: { nome: SETOR.nome, criado_por: 'robo', criado_em: agora },
    })
    console.log('cliente de teste criado')
  } else console.log('cliente de teste já existe')

  const uids = {}
  for (const c of CONTAS) {
    const senha = crypto.randomBytes(18).toString('base64url') + 'Aa1!' // regra de senha do login: maiúscula, minúscula, número e símbolo
    mascara(senha)
    let u = await admin.auth().getUserByEmail(c.email).catch(() => null)
    if (!u) u = await admin.auth().createUser({ email: c.email, password: senha, displayName: c.nome, emailVerified: true })
    else await admin.auth().updateUser(u.uid, { password: senha })
    uids[c.perfil] = u.uid
    env(`ROBO_${SIGLA[c.perfil]}_EMAIL`, c.email)
    env(`ROBO_${SIGLA[c.perfil]}_SENHA`, senha)
    const m = {}
    if (!(await existe(`instituicoes/${ID}/orgaos/${ID}/membros/${u.uid}`))) {
      m[`instituicoes/${ID}/orgaos/${ID}/membros/${u.uid}`] = JSON.parse(JSON.stringify({ nome: c.nome, tipo: c.nt.tipo, setor_id: SETOR.id, setor_nome: SETOR.nome, ativo: true, criado_em: agora, adm: c.nt.adm || undefined, teste_robo: true }))
      m[`instituicoes/${ID}/orgaos/${ID}/contatos/${u.uid}`] = { email: c.email }
      m[`nossotime_orgaos/${u.uid}/${ID}/${ID}`] = true
    }
    if (!(await existe(`orgaos/${ID}/usuarios/${u.uid}`))) {
      m[`orgaos/${ID}/usuarios/${u.uid}`] = { nome: c.nome, email: c.email, ...c.op, unidade_id: null, ativo: true, criado_em: agora, teste_robo: true }
      m[`usuarios_orgao/${u.uid}`] = ID
    }
    if (Object.keys(m).length) { await db.ref().update(m); console.log(`perfis da conta ${c.perfil} criados`) }
  }

  // dados de mentira para as telas não ficarem vazias (só na primeira vez)
  if (!(await existe(`instituicoes/${ID}/orgaos/${ID}/itens`))) {
    const id = db.ref().push().key
    const adm = uids.ADM; const serv = uids.Servidor
    await db.ref(`instituicoes/${ID}/orgaos/${ID}/itens/${id}`).set({
      tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: 'Tarefa de teste do robô', descricao: 'Dado de mentira para o robô conferir as telas.',
      criador: adm, criador_nome: 'Robô ADM (teste)', criador_assinatura: 'Robô ADM (teste)', prazo: agora + 7 * 864e5, criado_em: agora, atualizado_em: agora, status: 'aberto',
      participantes: { [serv]: { nome: 'Robô Servidor (teste)', papel: 'destino', adicionado_por: adm, em: agora } },
      responsaveis: { [serv]: 'Robô Servidor (teste)' }, responsavel: serv, responsavel_nome: 'Robô Servidor (teste)', teste_robo: true,
    })
    await db.ref().update({ [`instituicoes/${ID}/orgaos/${ID}/caixa/${adm}/${id}`]: agora, [`instituicoes/${ID}/orgaos/${ID}/caixa/${serv}/${id}`]: agora })
    console.log('tarefa de exemplo criada')
  }
  // 11/12 (dono: "tocar em tudo"): o robô toca até em Concluir, Apagar e Sair. Para cada rodada achar as telas completas,
  // as tarefas fixas do robô voltam ao começo a cada rodada (mesmo id, regravadas do zero).
  {
    const adm = uids.ADM; const serv = uids.Servidor; const dir = uids.Diretoria
    const fixa = (id, x) => db.ref(`instituicoes/${ID}/orgaos/${ID}/itens/${id}`).set({
      tipo: 'comando', nivel: 'normal', formato: 'simples', descricao: 'Dado de mentira para o robô tocar em tudo.',
      criado_em: agora - 3 * 864e5, atualizado_em: agora, status: 'aberto', teste_robo: true, ...x,
    })
    // atrasada, criada pelo próprio Servidor: aparece em "Para resolver agora" com o botão Abrir
    await fixa('robo-atrasada', {
      titulo: 'Tarefa atrasada do robô', criador: serv, criador_nome: 'Robô Servidor (teste)', criador_assinatura: 'Robô Servidor (teste)', prazo: agora - 2 * 864e5,
      participantes: { [serv]: { nome: 'Robô Servidor (teste)', papel: 'destino', adicionado_por: serv, em: agora } },
      responsaveis: { [serv]: 'Robô Servidor (teste)' }, responsavel: serv, responsavel_nome: 'Robô Servidor (teste)',
    })
    // vence hoje, do ADM para a Diretoria
    await fixa('robo-hoje', {
      titulo: 'Tarefa do robô para hoje', criador: adm, criador_nome: 'Robô ADM (teste)', criador_assinatura: 'Robô ADM (teste)', prazo: agora + 3 * 36e5,
      participantes: { [dir]: { nome: 'Robô Diretoria (teste)', papel: 'destino', adicionado_por: adm, em: agora } },
      responsaveis: { [dir]: 'Robô Diretoria (teste)' }, responsavel: dir, responsavel_nome: 'Robô Diretoria (teste)',
      ciencias: { [dir]: { nome: 'Robô Diretoria (teste)', em: agora } },
    })
    const cx = {}
    for (const [id, quem] of [['robo-atrasada', [serv]], ['robo-hoje', [adm, dir]]]) for (const u of quem) cx[`instituicoes/${ID}/orgaos/${ID}/caixa/${u}/${id}`] = agora
    await db.ref().update(cx)
    console.log('tarefas fixas do robô refeitas')
  }
  console.log('pronto')
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
