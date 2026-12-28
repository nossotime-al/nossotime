// Gera firebase/database.rules.json juntando:
//  - as regras do Time em Campo (nó "orgaos", copiadas de nossotime-al/timeoperacao em firebase/timeoperacao.rules.json)
//  - as regras do Nosso Time (nó "instituicoes", escritas abaixo)
// O Firebase só aceita UM arquivo de regras por projeto: publique sempre o arquivo gerado.
// Uso: node scripts/regras.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const DONO = 'bene.jr84@gmail.com'
const B = "root.child('instituicoes').child($inst).child('orgaos').child($org)"
const eu = `${B}.child('membros').child(auth.uid)`
const logado = 'auth != null'
const donoReal = `(${logado} && auth.token.email === '${DONO}' && auth.token.email_verified === true)`
// equipe do Time ADM (pedido do dono 30/11): quem o dono convidou age como o Time ADM em todos os clientes,
// mas só o dono convida, desativa ou tira alguém da equipe (timeadm_admins / timeadm_convites)
const admTime = `(${logado} && root.child('timeadm_admins').child(auth.uid).child('ativo').val() === true)`
const dono = `(${donoReal} || ${admTime})`
// o dono (Time ADM) entra em qualquer cliente como ADM, mesmo sem ser membro (pedido de 29/11: "acesso a todas as telas")
const ativo = `((${logado} && ${eu}.child('ativo').val() === true) || ${dono})`
const adm = `(${ativo} && (${eu}.child('adm').val() === true || ${dono}))`
// perfis fixos (regra do dono 30/11): Gabinete do Prefeito = prefeito, vice_prefeito, gabinete_prefeito; secretarias = secretario, setor (Servidor)
const tipoEu = `${eu}.child('tipo').val()`
const secretario = `((${ativo} && (${tipoEu} === 'secretario' || ${tipoEu} === 'prefeito' || ${tipoEu} === 'vice_prefeito')) || ${dono})`
const nucleo = `(${ativo} && (${tipoEu} === 'secretario' || ${tipoEu} === 'gabinete' || ${tipoEu} === 'assessoria' || ${tipoEu} === 'prefeito' || ${tipoEu} === 'vice_prefeito' || ${tipoEu} === 'gabinete_prefeito') || ${dono})`
const gabInst = `(${logado} && root.child('instituicoes').child($inst).child('gabinete').child(auth.uid).val() === true)`
// membro ativo do órgão Gabinete do Prefeito (instituicoes/{inst}/config/gabinete_org) com um dos 3 perfis fixos
const MG = "root.child('instituicoes').child($inst).child('orgaos').child(root.child('instituicoes').child($inst).child('config').child('gabinete_org').val() + '').child('membros').child(auth.uid)"
// sem gabinete_org gravado o caminho dá erro e derruba a regra inteira: checa antes (curto-circuito)
const temGabOrg = "root.child('instituicoes').child($inst).child('config').child('gabinete_org').isString()"
const doGabineteFixo = `(${logado} && ${temGabOrg} && ${MG}.child('ativo').val() === true && (${MG}.child('tipo').val() === 'prefeito' || ${MG}.child('tipo').val() === 'vice_prefeito' || ${MG}.child('tipo').val() === 'gabinete_prefeito'))`
// Super secretaria (dono, 08/12): a secretaria de governança/coordenação (instituicoes/{inst}/config/governanca_org, só o
// Time ADM grava) tem os mesmos poderes do Governador/Prefeito. Vale para o Secretário e o Gabinete do Secretário dela.
const MGOV = "root.child('instituicoes').child($inst).child('orgaos').child(root.child('instituicoes').child($inst).child('config').child('governanca_org').val() + '').child('membros').child(auth.uid)"
const temGovOrg = "root.child('instituicoes').child($inst).child('config').child('governanca_org').isString()"
const daGovernanca = `(${logado} && ${temGovOrg} && ${MGOV}.child('ativo').val() === true && (${MGOV}.child('tipo').val() === 'secretario' || ${MGOV}.child('tipo').val() === 'gabinete'))`
// Time em Campo (nó "orgaos"): vistoriador ativo de uma secretaria do Time em Campo, da mesma instituição. O id é conferido antes
// de virar caminho (um id inválido daria erro e derrubaria a regra inteira).
const tcDe = (campo) => {
  const v = `${campo}.val()`, t = `root.child('orgaos').child(${v})`
  return `(${campo}.isString() && ${v}.length <= 80 && ${v}.matches(/^[A-Za-z0-9_-]+$/) && ${t}.child('usuarios').child(auth.uid).child('ativo').val() === true && (${t}.child('config').child('instituicao').val() === $inst || (!${t}.child('config').child('instituicao').exists() && $inst === 'prefeitura-maceio')))`
}
// pedido do Time em Campo: a secretaria de origem não é a de destino
// dono 21/12: só pede (cobra) apoio quem tem a autoridade dada no Time ADM (Acessos > Cobrar apoio: orgaos/{de_org}/usuarios/{uid}/cobra_apoio) ou é ADM da secretaria de origem
const tcEu = "root.child('orgaos').child(newData.child('de_org').val()).child('usuarios').child(auth.uid)"
const cobraApoio = `(${tcEu}.child('cobra_apoio').val() === true || ${tcEu}.child('role').val() === 'adm_operacao')`
const deTimeEmCampo = `(${tcDe("newData.child('de_org')")} && newData.child('de_org').val() !== $org && ${cobraApoio})`
// Pedidos entre secretarias (dono, 11/12): o pedido aparece para os dois secretários (de quem pediu e de quem recebe) e para as pessoas marcadas
const tiposNucleo = (m) => `(${m}.child('tipo').val() === 'secretario' || ${m}.child('tipo').val() === 'gabinete' || ${m}.child('tipo').val() === 'assessoria' || ${m}.child('tipo').val() === 'prefeito' || ${m}.child('tipo').val() === 'vice_prefeito' || ${m}.child('tipo').val() === 'gabinete_prefeito')`
const membroDe = (org, uid = 'auth.uid') => `root.child('instituicoes').child($inst).child('orgaos').child(${org}).child('membros').child(${uid})`
// núcleo (Secretário, Gabinete, Assessoria) da secretaria de origem de um pedido (p = o pedido)
const nucleoDaOrigem = (p) => `(${logado} && ${p}.child('de_org').isString() && ${p}.child('de_org').val().length <= 80 && ${p}.child('de_org').val().matches(/^[A-Za-z0-9_-]+$/) && ${membroDe(`${p}.child('de_org').val()`)}.child('ativo').val() === true && ${tiposNucleo(membroDe(`${p}.child('de_org').val()`))})`
// núcleo (Secretário, Gabinete, Assessoria) de uma secretaria org (org = expressão já conferida)
const nucleoDe = (org) => `(${logado} && ${membroDe(org)}.child('ativo').val() === true && ${tiposNucleo(membroDe(org))})`
const idOk = (x) => `${x}.isString() && ${x}.val().length <= 80 && ${x}.val().matches(/^[A-Za-z0-9_-]+$/)`
// secretário cadastrado na instituição (instituicoes/{inst}/nucleos/{uid}): vê as pessoas das outras secretarias para marcar num pedido entre secretarias
const NI = "root.child('instituicoes').child($inst).child('nucleos').child(auth.uid).child('org')"
const nucleoDaInst = `(${NI}.isString() && ${nucleoDe(`${NI}.val()`)})`
// o pedido a que um aviso se refere (pedido_org = secretaria que recebeu o pedido; os dois ids já conferidos)
const PA = "root.child('instituicoes').child($inst).child('orgaos').child(newData.child('pedido_org').val()).child('pedidos_externos').child(newData.child('pedido').val())"
// vistoriador ativo do Time em Campo cadastrado na instituição (instituicoes/{inst}/vistoriadores/{uid}): vê a lista de pessoas das secretarias para marcar quem recebe
const VI = "root.child('instituicoes').child($inst).child('vistoriadores').child(auth.uid).child('org')"
const vistoriadorDaInst = `(${logado} && ${VI}.isString() && root.child('orgaos').child(${VI}.val()).child('usuarios').child(auth.uid).child('ativo').val() === true)`
const doGabinete = `(${doGabineteFixo} || ${daGovernanca})`
// B2-18: quem cuida da antessala do chefe maior (índice instituicoes/{inst}/antessala/{uid}) mexe na TV e na agenda do Gabinete
const antessalaGab = `(${logado} && ${temGabOrg} && $org === root.child('instituicoes').child($inst).child('config').child('gabinete_org').val() && root.child('instituicoes').child($inst).child('antessala').child(auth.uid).exists())`
// Secretário de secretaria única contratante (orgaos/{org}/config/modelo === 3): envia aviso só para o próprio órgão
const SO = "root.child('instituicoes').child($inst).child('orgaos').child(newData.child('org').val() + '').child('membros').child(auth.uid)"
const secUnico = `(${logado} && newData.child('org').val() === $org && ${SO}.child('ativo').val() === true && ${SO}.child('tipo').val() === 'secretario' && root.child('orgaos').child($org).child('config').child('modelo').val() === 3)`
// B2-09/B2-10: alvo do topo (pelo perfil neste órgão) e quem escreve é do topo (Gabinete do Prefeito/Governador ou perfil daqui)
const alvoM = (uid) => `${B}.child('membros').child(${uid})`
// quem é do órgão Gabinete do Prefeito/Governador também é topo em qualquer secretaria (mesmo sem perfil nela)
const gabM = (uid) => `root.child('instituicoes').child($inst).child('orgaos').child(root.child('instituicoes').child($inst).child('config').child('gabinete_org').val() + '').child('membros').child(${uid})`
const topoAlvo = (uid) => `(${alvoM(uid)}.child('tipo').val() === 'prefeito' || ${alvoM(uid)}.child('tipo').val() === 'vice_prefeito' || ${alvoM(uid)}.child('tipo').val() === 'gabinete_prefeito' || ${alvoM(uid)}.child('prefeito').val() === true || (${temGabOrg} && ${gabM(uid)}.child('ativo').val() === true))`
const topoEu = `(${doGabinete} || (${logado} && (${tipoEu} === 'prefeito' || ${tipoEu} === 'vice_prefeito' || ${tipoEu} === 'gabinete_prefeito' || ${eu}.child('prefeito').val() === true)))`
const marcavel = (uid) => `(!${topoAlvo(uid)} && (${alvoM(uid)}.child('tipo').val() !== 'secretario' || ${topoEu}))`
// B2-11 a B2-14: quem pode COMEÇAR conversa (conversa já começada continua). O outro do par sai do nome do par.
// dono 25/12: o topo também escolhe a equipe do próprio Gabinete (menos o Prefeito/Governador e os Vices); a pessoa precisa ser desta pasta
const doMeuGabinete = (uid) => `(${topoEu} && ${alvoM(uid)}.child('ativo').val() === true && !${chefeTopoAlvo(uid)})`
// dono 27/12 17h14: o Governador e o Prefeito marcam qualquer pessoa, também o Vice; o Secretário, qualquer pessoa da secretaria dele
const souPrefeito = `(${logado} && ((${temGabOrg} && ${MG}.child('ativo').val() === true && ${MG}.child('tipo').val() === 'prefeito') || (${ativo} && ${tipoEu} === 'prefeito')))`
const viceMarcado = (uid) => `(${souPrefeito} && ${alvoM(uid)}.child('ativo').val() === true && ${alvoM(uid)}.child('tipo').val() === 'vice_prefeito')`
const daMinhaPasta = (uid) => `(${ativo} && ${tipoEu} === 'secretario' && ${alvoM(uid)}.child('ativo').val() === true && !${topoAlvo(uid)})`
const outroPar = "$par.replace(auth.uid + '_', '').replace('_' + auth.uid, '')"
const chefeTopoAlvo = (uid) => `(${alvoM(uid)}.child('tipo').val() === 'prefeito' || ${alvoM(uid)}.child('tipo').val() === 'vice_prefeito' || (${alvoM(uid)}.child('prefeito').val() === true && ${alvoM(uid)}.child('tipo').val() === 'secretario') || (${temGabOrg} && ${gabM(uid)}.child('ativo').val() === true && (${gabM(uid)}.child('tipo').val() === 'prefeito' || ${gabM(uid)}.child('tipo').val() === 'vice_prefeito')))`
const chefeTopoEu = `((${logado} && ${temGabOrg} && ${MG}.child('ativo').val() === true && (${MG}.child('tipo').val() === 'prefeito' || ${MG}.child('tipo').val() === 'vice_prefeito')) || (${logado} && (${tipoEu} === 'prefeito' || ${tipoEu} === 'vice_prefeito' || (${eu}.child('prefeito').val() === true && ${tipoEu} === 'secretario'))))`
const fazAta = `(${ativo} && ${B}.child('reunioes').child($id).child('ata_de').child('id').val() === auth.uid && ${B}.child('reunioes').child($id).child('status').val() !== 'encerrada')`
// dono 27/12: quem conclui uma meta: o Secretário na pasta dele, o Prefeito/Governador e os Vices
const chefeConclui = `(${secretario} || ${chefeTopoEu})`
// dono 28/12: a finalização cabe ao chefe que criou a meta (planos/{pid}/por; a proposta da equipe, a quem aprovou). Se ele não é mais chefe
// ativo daqui, qualquer chefe da pasta finaliza. A mesma conta de quemFinaliza (src/lib/conclusao.ts).
const autorMeta = (c) => `${B}.child('planos').child($pid).child('${c}')`, chefeAtivo = (c) => `(${autorMeta(c)}.exists() && ${B}.child('membros').child(${autorMeta(c)}.val() + '').child('ativo').val() === true && (${['secretario', 'prefeito', 'vice_prefeito'].map((t) => `${B}.child('membros').child(${autorMeta(c)}.val() + '').child('tipo').val() === '${t}'`).join(' || ')}))`
const finalizaMeta = `(${chefeConclui} && (${autorMeta('por')}.val() === auth.uid || (!${chefeAtivo('por')} && (${autorMeta('aprovado_por')}.val() === auth.uid || !${chefeAtivo('aprovado_por')}))))`
/** Quem cria projeto de meta na Central (a mesma lista de temCentral no app): secretário, gabinete, o topo e o dono. */
const criaProjeto = `((${ativo} && (${tipoEu} === 'secretario' || ${tipoEu} === 'gabinete' || ${tipoEu} === 'prefeito' || ${tipoEu} === 'vice_prefeito' || ${tipoEu} === 'gabinete_prefeito')) || ${doGabinete} || ${dono})`
/**
 * Dono 27/12: "Só quem coloca meta é os chefes" / "Só chefes criam, com exceção das super secretárias". Põe meta: Secretário,
 * Prefeito/Governador e Vice (na pasta ou no Gabinete), a super secretaria (Secretário e Gabinete dela) e o dono. Gabinete do
 * Prefeito, gabinete da secretaria, assessoria e servidor não põem. A mesma lista de podeCriarMeta (src/lib/modelo.ts).
 */
const chefeTopoFixo = `(${logado} && ${temGabOrg} && ${MG}.child('ativo').val() === true && (${MG}.child('tipo').val() === 'prefeito' || ${MG}.child('tipo').val() === 'vice_prefeito'))`
const veTudo = `(${secretario} || (${ativo} && ${dono}))`
const ou = (...x) => '(' + x.map((y) => '(' + y + ')').join(' || ') + ')'
// dono 27/12 17h09 ("tentei colocar mais de uma pessoa como responsável e não foi"): no projeto da Central o topo junta pessoas de
// secretarias diferentes. A de outra pasta entra com participantes/{uid}/org = a secretaria dela, e só vale enquanto está ativa lá.
const casaP = (p) => `${p}.child('participantes').child(auth.uid).child('org')`
const deOutraCasa = (p) => `(${logado} && ${idOk(casaP(p))} && ${membroDe(`${casaP(p)}.val()`)}.child('ativo').val() === true)`
// o projeto de um aviso (item_org = a pasta onde ele mora; os dois ids já conferidos)
const ITEM_AV = "root.child('instituicoes').child($inst).child('orgaos').child(newData.child('item_org').val()).child('itens').child(newData.child('item').val())"
const estaNo = (p, uid) => `(${p}.child('criador').val() === ${uid} || ${p}.child('participantes').child(${uid}).exists())`
const alvoFora = (uid) => membroDe("newData.child('org').val()", uid)
const chamaDeFora = (uid) => `((${topoEu} || ${dono}) && ${idOk("newData.child('org')")} && ${alvoFora(uid)}.child('ativo').val() === true && ((${alvoFora(uid)}.child('tipo').val() !== 'prefeito' && ${alvoFora(uid)}.child('tipo').val() !== 'vice_prefeito' && !${chefeTopoAlvo(uid)}) || (${souPrefeito} && ${alvoFora(uid)}.child('tipo').val() === 'vice_prefeito')))`
const e = (...x) => '(' + x.map((y) => '(' + y + ')').join(' && ') + ')'
const criaMetaInst = ou(chefeTopoFixo, daGovernanca, dono)
const criaMeta = ou(secretario, `${ativo} && ${eu}.child('prefeito').val() === true`, criaMetaInst)
// dono 27/12 19h06: no "Entrar como" (marca espelho na entrada) o chat e a conversa com o Timi da pessoa ficam fechados
const foraDoEspelho = 'auth.token.espelho == null'
const podeIniciarChat = ou(chefeTopoEu, e(`!${chefeTopoAlvo(outroPar)}`, ou(`${alvoM(outroPar)}.child('tipo').val() !== 'secretario'`, topoEu)))
// B2-15: quem o Time ADM deixou ver a tela do chefe (uid) lê os comandos dele, só para olhar
const veTelaDe = (uid) => `(${logado} && root.child('instituicoes').child($inst).child('acesso_telas').child(auth.uid).child(${uid}).exists())`
// as respostas que restam a quem está abaixo, nesta conversa (dono 27/12 22h32)
const CRED = (d) => `${d}.parent().parent().child('creditos').child(auth.uid)`
const DESDE = (d) => `${d}.parent().parent().child('desde').child(auth.uid)`
const noPar = ou(`$par.beginsWith(auth.uid + '_')`, `$par.endsWith('_' + auth.uid)`)

// convite válido (lido do banco antes da gravação) e queimado na mesma gravação
const conv = (k) => `${B}.child('convites').child(newData.child('convite').val() + '').child('${k}')`
const conviteOk = e(
  `auth.uid === $uid`, `!data.exists()`, `newData.child('convite').isString()`,
  `${conv('usado')}.val() !== true`, `${conv('revogado')}.val() !== true`, `${conv('expira_em')}.val() > now`,
  `newData.child('tipo').val() === ${conv('tipo')}.val()`, `newData.child('ativo').val() === true`,
  `newData.parent().parent().child('convites').child(newData.child('convite').val() + '').child('usado_por').val() === auth.uid`,
)
const queimar = e(logado, `data.parent().exists()`, `data.parent().child('usado').val() !== true`, `data.parent().child('revogado').val() !== true`,
  `data.parent().child('expira_em').val() > now`, `newData.parent().parent().parent().child('membros').child(auth.uid).child('convite').val() === $hash`)

// item (Comando / Chamado / Monitoramento / Obra) depois da gravação, visto a partir de caixa/$uid/$id
// dono 27/12: comando em etapas. Quem escreve etapa de um comando (simples): quem mandou, o chefe, o topo ou o ADM; ou cartão que ainda não existe
const decideEtapas = ou(`${B}.child('itens').child($id).child('formato').val() !== 'simples'`, `${B}.child('itens').child($id).child('criador').val() === auth.uid`, veTudo, adm, doGabinete)
// etapa com as tarefas de cada responsável (dono 27/12 13h18): quem decide pelo projeto, e o projeto como vai ficar, a n degraus daqui
const decideProjeto = ou(`${B}.child('itens').child($id).child('criador').val() === auth.uid`, veTudo, adm, doGabinete)
const itemNaMudanca = (n) => 'newData' + '.parent()'.repeat(n), itemChegando = `!${B}.child('itens').child($id).exists()`
const cuidaDoProjeto = (n) => ou(`${itemNaMudanca(n)}.child('responsaveis').child(auth.uid).exists()`, decideProjeto)
const itemNovo = "newData.parent().parent().parent().child('itens').child($id)"
const naoVazio = (x) => `${x}.isString() && ${x}.val().length > 0`

const nossoTime = {
  $inst: {
    config: { '.read': logado, '.write': dono },
    // Gabinete da prefeitura (Modo Prefeitura): vê todas as secretarias; só o dono marca
    // ou a própria pessoa, quando entrou como Prefeito, Vice ou Gabinete do Prefeito no órgão Gabinete
    // aviso "Visualizei" (Bloco 4): quem marca cria o aviso; só a pessoa marcada lê e marca como visto
    visualizacoes: {
      $uid: {
        '.read': ou(`auth.uid === $uid`, dono),
        $id: {
          '.write': e(logado, ou(
            e('!data.exists()', `newData.hasChildren(['item_id', 'de_nome', 'texto', 'em'])`, `auth.uid !== $uid`),
            e('data.exists()', `auth.uid === $uid`, `newData.hasChild('visto_em')`, `newData.child('visto_em').isNumber()`),
          )),
        },
      },
    },
    // B2-13: comandos que o topo mandou direto para outras secretarias (para o "Meus comandos" de quem mandou)
    comandos_enviados: { $uid: { '.read': ou(`auth.uid === $uid`, veTelaDe('$uid')), $id: { '.write': e(`auth.uid === $uid`, doGabinete) } } },
    // dono 27/12: projetos de outra secretaria em que a pessoa é responsável (instituicoes/{inst}/projetos_fora/{uid}/{item} = { org }).
    // Quem é do topo põe e tira; a própria pessoa só tira o que não abre mais
    projetos_fora: { $uid: { '.read': `auth.uid === $uid`, $id: {
      '.write': ou(doGabinete, dono, e(`auth.uid === $uid`, '!newData.exists()')),
      '.validate': e("newData.child('org').isString()", "newData.child('em').isNumber()"), $outro: { '.validate': `$outro === 'org' || $outro === 'em'` },
    } } },
    // B2-15 (dono, 06/12): o Time ADM concede a alguém ver a tela de um chefe (só para olhar). Só o Time ADM grava.
    acesso_telas: { $uid: { '.read': ou(`auth.uid === $uid`, dono), '.write': dono } },
    // o mesmo, pelo lado do chefe: ele vê quem tem acesso à tela dele
    telas_compartilhadas: { $chefe: { '.read': ou(`auth.uid === $chefe`, dono), '.write': dono } },
    // B2-20: @usuário único na instituição (usuarios/{usuario} = uid). Lê uma chave por vez (para conferir se está livre);
    // a pessoa pega um @ livre, troca ou larga o dela; o Time ADM pode tudo
    usuarios: {
      $u: {
        '.read': true,
        '.write': ou(dono, e(logado, ou(e('!data.exists()', 'newData.val() === auth.uid'), e('data.val() === auth.uid', ou('!newData.exists()', 'newData.val() === auth.uid'))))),
        // a chave troca o ponto por vírgula ("ana.lima" → "ana,lima"): o banco não aceita ponto em chave
        '.validate': "newData.isString() && $u.matches(/^[a-z0-9,_]{3,30}$/)",
      },
    },
    // dono 07/12: achar pessoa pelo e-mail sem mostrar e-mails. emails/{sha256 do e-mail} = uid; lê uma chave por vez
    emails: {
      $h: {
        '.read': logado,
        '.write': ou(dono, e(logado, ou(e('!data.exists()', 'newData.val() === auth.uid'), e('data.val() === auth.uid', ou('!newData.exists()', 'newData.val() === auth.uid'))))),
        '.validate': "newData.isString() && $h.matches(/^[a-f0-9]{64}$/)",
      },
    },
    // B2-18: quem cuida da antessala do Prefeito/Governador. O Time ADM marca e tira; a própria pessoa grava ao aceitar
    // um convite com antessala (o perfil dela, gravado junto, precisa dizer antessala: true)
    antessala: {
      '.read': ou(dono, doGabinete),
      $uid: {
        '.read': ou(`auth.uid === $uid`, dono, doGabinete),
        '.write': ou(dono, e(`auth.uid === $uid`, '!data.exists()',
          "newData.parent().parent().child('orgaos').child(newData.child('org').val() + '').child('membros').child($uid).child('antessala').val() === true",
          "newData.parent().parent().child('orgaos').child(newData.child('org').val() + '').child('membros').child($uid).child('ativo').val() === true")),
        '.validate': "newData.child('org').isString() && newData.child('nome').isString()",
      },
    },
    // vistoriador do Time em Campo: a própria pessoa anota de qual secretaria é (só se for vistoriador ativo dela, desta instituição)
    vistoriadores: { $uid: { '.read': `auth.uid === $uid`, '.write': e(`auth.uid === $uid`, 'newData.exists()', tcDe("newData.child('org')")), '.validate': `newData.hasChildren(['org'])` } },
    // secretário (núcleo): a própria pessoa anota de qual secretaria é núcleo (só se for mesmo)
    nucleos: { $uid: { '.read': `auth.uid === $uid`, '.write': e(`auth.uid === $uid`, 'newData.exists()', idOk("newData.child('org')"), nucleoDe("newData.child('org').val()")), '.validate': `newData.hasChildren(['org'])` } },
    // pedidos em que a pessoa foi marcada: a entrada só existe enquanto o pedido marca essa pessoa
    pedidos_marcados: {
      $uid: {
        '.read': `auth.uid === $uid`,
        $id: {
          '.write': e(logado, ou(
            e('newData.exists()', "newData.child('org').isString()", "newData.child('org').val().length <= 80", "newData.child('org').val().matches(/^[A-Za-z0-9_-]+$/)", "newData.parent().parent().parent().child('orgaos').child(newData.child('org').val()).child('pedidos_externos').child($id).child('marcados').child($uid).exists()"),
            e('!newData.exists()', "data.child('org').isString()", "data.child('org').val().length <= 80", "data.child('org').val().matches(/^[A-Za-z0-9_-]+$/)", "!newData.parent().parent().parent().child('orgaos').child(data.child('org').val()).child('pedidos_externos').child($id).child('marcados').child($uid).exists()"),
          )),
        },
      },
    },
    gabinete: { '.read': dono, $uid: { '.read': ou(`auth.uid === $uid`, dono), '.write': ou(dono, e(`auth.uid === $uid`, doGabinete, 'newData.val() === true')), '.validate': 'newData.isBoolean()' } },
    orgaos: {
      $org: {
        config: { '.read': logado, '.write': ou(adm, dono) },
        privado: { '.read': false, '.write': false },
        membros: {
          // o Gabinete do Prefeito vê quem é Secretário em cada secretaria (chat ao vivo)
          // e o vistoriador do Time em Campo e o núcleo das secretarias da mesma instituição, para marcar pessoas num pedido entre secretarias
          '.read': ou(ativo, dono, gabInst, vistoriadorDaInst, nucleoDaInst),
          $uid: {
            '.write': ou(
              e(`auth.uid === $uid`, donoReal, `newData.child('dono').val() === true`, `newData.child('ativo').val() === true`),
              conviteOk,
              e(adm, ou(`$uid !== auth.uid`, dono)),
            ),
            '.validate': `newData.hasChildren(['nome', 'tipo', 'ativo'])`,
            nome: { '.write': e(ativo, `auth.uid === $uid`), '.validate': naoVazio('newData') },
            tipo: { '.validate': `newData.val() === 'secretario' || newData.val() === 'gabinete' || newData.val() === 'assessoria' || newData.val() === 'setor' || newData.val() === 'prefeito' || newData.val() === 'vice_prefeito' || newData.val() === 'gabinete_prefeito'` },
            ativo: { '.validate': 'newData.isBoolean()' },
            // convite master (criado pelo dono no Time ADM) faz o 1º ADM do órgão
            adm: { '.validate': ou('newData.val() === data.val()', `newData.val() === false && !data.exists()`, dono,
              e('!data.exists()', 'newData.val() === true', ou(`${B}.child('convites').child(newData.parent().child('convite').val() + '').child('master').val() === true`, `${B}.child('convites').child(newData.parent().child('convite').val() + '').child('adm').val() === true`))) },
            dono: { '.validate': ou('newData.val() === data.val()', e(donoReal, `$uid === auth.uid`)) },
            // B2-20: @usuário (menos Prefeito/Governador, Vices e Secretário), igual ao índice da instituição
            usuario: { '.write': e(ativo, `auth.uid === $uid`),
              '.validate': "newData.isString() && newData.parent().parent().parent().parent().parent().child('usuarios').child(newData.val().replace('.', ',')).val() === $uid && newData.val().matches(/^[a-z0-9._]{3,30}$/) && newData.parent().child('tipo').val() !== 'prefeito' && newData.parent().child('tipo').val() !== 'vice_prefeito' && newData.parent().child('tipo').val() !== 'secretario'" },
            // B2-18: só o Time ADM marca a antessala, ou o convite com antessala ao ser aceito
            antessala: { '.validate': ou('newData.val() === data.val()', dono,
              e('!data.exists()', 'newData.val() === true', `${B}.child('convites').child(newData.parent().child('convite').val() + '').child('antessala').val() === true`)) },
          },
        },
        // e-mail fica à parte: só a própria pessoa e o ADM leem (LGPD)
        contatos: {
          '.read': ou(adm, dono),
          $uid: { '.read': `auth.uid === $uid`, '.write': ou(`auth.uid === $uid`, adm),
            // B2-20: WhatsApp em sigilo (só a pessoa e o ADM), no formato +55 + DDD + número
            whatsapp: { '.validate': "newData.isString() && newData.val().matches(/^\\+55[0-9]{10,11}$/)" } },
        },
        convites: {
          '.read': ou(adm, dono),
          $hash: {
            '.read': true,
            '.write': ou(adm, dono),
            usado: { '.write': e(queimar, 'newData.val() === true') },
            usado_por: { '.write': e(queimar, 'newData.val() === auth.uid') },
            usado_em: { '.write': queimar },
          },
        },
        setores: {
          '.read': true,
          $setor: {
            // B2-23/24 (dono, 06/12): só o ADM (e o dono/Time ADM) cria setor. Única exceção: no cadastro de um perfil fixo
            // (Prefeito(a), Vice, Gabinetes, Secretário(a)), o setor da lotação dele é criado junto. Servidor nunca cria.
            '.write': ou(adm, e(logado, '!data.exists()',
              "!data.parent().parent().child('membros').child(auth.uid).exists()",
              "newData.parent().parent().child('membros').child(auth.uid).child('ativo').val() === true",
              "newData.parent().parent().child('membros').child(auth.uid).child('tipo').val() !== 'setor'")),
            '.validate': `newData.child('nome').isString() && newData.child('nome').val().length > 1`,
          },
        },
        // Plano da gestão (pacotão item 9, dono 21/12): objetivo, programas e projetos (os projetos são itens Monitoramento).
        // Vê e mexe o núcleo da secretaria (secretário, gabinete, assessoria) e o topo; a proposta é montada pelo servidor.
        planos: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $pid: {
            // dono 27/12: só o chefe conclui a meta, muda como ela terminou ou reabre
            // dono 27/12: meta NOVA só dos chefes e da super secretaria; a equipe da meta segue montando o que já existe
            '.write': e(ou(nucleo, doGabinete, gabInst), ou('data.exists()', criaMeta), ou(`data.child('estado').val() !== 'concluida'`, chefeConclui), ou(`newData.child('estado').val() !== 'concluida'`, `newData.child('conclusao').child('res').isString()`), ou(`!data.child('fases').exists()`, `newData.child('fases').exists()`, chefeConclui)),
            '.validate': e(`newData.child('objetivo').isString()`, `newData.child('objetivo').val().length >= 8`, `newData.child('objetivo').val().length <= 300`, `newData.child('prazo').isNumber()`),
            estado: { '.validate': `newData.val() === 'montando' || newData.val() === 'proposta' || newData.val() === 'valendo' || newData.val() === 'erro' || newData.val() === 'arquivado' || (newData.val() === 'concluida' && (data.val() === 'concluida' || ${finalizaMeta}) && ${chefeConclui} && newData.parent().child('conclusao').child('res').isString())` },
            conclusao: {
              '.validate': e(chefeConclui, `newData.hasChildren(['res', 'quando', 'em', 'por', 'texto'])`),
              res: { '.validate': `newData.val() === 'cumprida' || newData.val() === 'parte' || newData.val() === 'nao'` },
              quando: { '.validate': 'newData.isNumber()' }, em: { '.validate': 'newData.isNumber()' },
              texto: { '.validate': 'newData.isString() && newData.val().length <= 1500' },
            },
            // dono 27/12: meta apagada. Quem apaga grava a própria marca; o servidor tira junto as reuniões (functions/apagar-junto.js)
            apagada: { '.validate': e(`newData.parent().child('estado').val() === 'arquivado'`, `newData.child('em').isNumber()`, `newData.child('por').val() === auth.uid`) },
            // dono 27/12 21h40: a análise do time e os textos da apresentação da meta. Só o chefe pede, muda e apaga; a equipe da meta lê
            analise: {
              '.validate': e(chefeConclui, `newData.hasChildren(['em', 'por', 'quem'])`),
              em: { '.validate': 'newData.isNumber()' }, mudou: { '.validate': 'newData.isNumber()' }, por: { '.validate': 'newData.isString()' }, quem: { '.validate': 'newData.isString() && newData.val().length <= 120' },
              ...Object.fromEntries(['deu', 'travou', 'mudar'].map((k) => [k, { $i: { '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= 200` } }])),
              ...Object.fromEntries([['porque', 600], ['esforco', 600], ['frase', 80]].map(([k, n]) => [k, { '.validate': `newData.isString() && newData.val().length <= ${n}` }])),
              $outro: { '.validate': false },
            },
            apresentacao: { $s: { '.validate': chefeConclui, a: { '.validate': `newData.isString() && newData.val().length <= 200` }, b: { '.validate': `newData.isString() && newData.val().length <= 600` }, $outro: { '.validate': false } } },
            // a fase que passou, quando o chefe continua a meta (dono 27/12 13h18)
            fases: { $f: { '.validate': e(ou('data.exists()', finalizaMeta), chefeConclui, `newData.hasChildren(['n', 'res', 'quando', 'em', 'por', 'texto'])`, `newData.child('quando').isNumber()`, `newData.child('texto').val().length <= 1500`) } },
          },
        },
        // dono 27/12 22h51: o livro da gestão. O chefe guarda o nome e a frase da capa, a palavra de abertura e as metas que entram
        livros: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $k: {
            '.write': chefeConclui,
            '.validate': e(`newData.hasChildren(['em', 'por'])`, `newData.child('por').val() === auth.uid`),
            em: { '.validate': 'newData.isNumber()' }, por: { '.validate': 'newData.isString()' },
            ...Object.fromEntries([['lugar', 80], ['frase', 60], ['palavra', 2400]].map(([k, n]) => [k, { '.validate': `newData.isString() && newData.val().length <= ${n}` }])),
            escolha: { $m: { '.validate': 'newData.isBoolean()' } },
            $outro: { '.validate': false },
          },
        },
        // dono 28/12 0h00: o filme da gestão. Ficam só as metas, as fotos e os textos que o chefe mudou
        filmes: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $k: {
            '.write': chefeConclui,
            '.validate': e(`newData.hasChildren(['em', 'por'])`, `newData.child('por').val() === auth.uid`),
            em: { '.validate': 'newData.isNumber()' }, por: { '.validate': 'newData.isString()' },
            metas: { $m: { '.validate': 'newData.isBoolean()' } }, fotos: { $f: { '.validate': 'newData.isBoolean()' } },
            textos: { $c: { a: { '.validate': `newData.isString() && newData.val().length <= 120` }, b: { '.validate': `newData.isString() && newData.val().length <= 160` }, $outro: { '.validate': false } } },
            $outro: { '.validate': false },
          },
        },
        // dono 27/12: o período de cada chefe na pasta, para o histórico do ciclo dele. Só o Time ADM grava.
        ciclos: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $id: {
            '.write': dono,
            '.validate': e(`newData.hasChildren(['nome', 'inicio'])`, `newData.child('nome').isString()`, `newData.child('nome').val().length <= 120`, `newData.child('inicio').isNumber()`, `(!newData.child('fim').exists() || (newData.child('fim').isNumber() && newData.child('fim').val() >= newData.child('inicio').val()))`),
          },
        },
        // Central da gestão (dono 22/12, Sala de Situação): resposta de cada risco, promessas da gestão e o índice de cada dia.
        // Quem vê e mexe é o mesmo do Plano (núcleo da secretaria e o topo).
        riscos: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $id: {
            '.write': ou(nucleo, doGabinete, gabInst),
            '.validate': e(`newData.child('resposta').isString()`, `newData.child('resposta').val().length >= 3`, `newData.child('resposta').val().length <= 240`, `newData.child('em').isNumber()`),
          },
        },
        promessas: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $id: {
            '.write': ou(nucleo, doGabinete, gabInst),
            '.validate': e(`newData.child('texto').isString()`, `newData.child('texto').val().length >= 6`, `newData.child('texto').val().length <= 240`, `newData.child('em').isNumber()`),
            itens: { $item: { '.validate': 'newData.val() === true' } },
          },
        },
        gestao_indice: {
          '.read': ou(nucleo, veTudo, doGabinete, gabInst),
          $dia: {
            '.write': ou(nucleo, doGabinete, gabInst),
            '.validate': e('newData.isNumber()', 'newData.val() >= 0', 'newData.val() <= 100', `$dia.matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)`),
          },
        },
        itens: {
          // B2-15: busca dos comandos de um chefe (orderByChild criador + equalTo) por quem pode ver a tela dele
          '.read': ou(veTudo, gabInst, dono, e(`query.orderByChild === 'criador'`, veTelaDe("query.equalTo + ''"))),
          '.indexOn': ['criado_em', 'criador', 'ultima_cobranca', 'repetir/proxima', 'arquivado/em'],
          $id: {
            '.read': ou(e(ativo, ou(`data.child('criador').val() === auth.uid`, `data.child('participantes').child(auth.uid).exists()`)), veTelaDe("data.child('criador').val() + ''"), deOutraCasa('data')),
            '.write': ou(
              // responsável de outra secretaria: trabalha no projeto, não cria nem apaga
              e(deOutraCasa('data'), 'data.exists()', 'newData.exists()'),
              // criar: núcleo cria Comando; setor cria Chamado
              e(ativo, '!data.exists()', `newData.child('criador').val() === auth.uid`, ou(nucleo, `newData.child('tipo').val() === 'chamado'`)),
              // B2-13 (dono, 06/12): Prefeito/Governador, Vices e Gabinete deles criam o comando direto na secretaria de quem recebe
              e(doGabinete, '!data.exists()', `newData.child('criador').val() === auth.uid`, `newData.child('tipo').val() === 'comando'`),
              // e mexem no comando que mandaram (cobrar, comentar, cancelar)
              e(doGabinete, 'data.exists()', 'newData.exists()', `data.child('criador').val() === auth.uid`),
              // B2-16 (dono, 06/12): dentro da secretaria, o topo comenta, cobra e acompanha qualquer comando (não apaga)
              e(doGabinete, 'data.exists()', 'newData.exists()'),
              // restaurar da lixeira (ADM)
              e(adm, '!data.exists()', `${B}.child('lixeira').child('item_' + $id).exists()`),
              // mexer: criador, quem está no item, o secretário, o dono e o ADM
              e(ativo, 'data.exists()', 'newData.exists()', ou(`data.child('criador').val() === auth.uid`, `data.child('participantes').child(auth.uid).exists()`, veTudo, adm)),
              // excluir: só o criador ou o dono
              e(ativo, 'data.exists()', '!newData.exists()', ou(`data.child('criador').val() === auth.uid`, dono)),
            ),
            '.validate': e(`newData.hasChildren(['titulo', 'tipo', 'nivel', 'formato', 'criador', 'prazo', 'status'])`,
              // dono 27/12: "retire a função criar monitoramento ... Essa função virou meta". Monitoramento e obra novos só nascem
              // como projeto de uma meta, pela Central de quem tem Central (secretário, gabinete, topo e dono). Restaurar da lixeira segue valendo.
              ou('data.exists()', `newData.child('formato').val() === 'simples'`, criaProjeto, `${B}.child('lixeira').child('item_' + $id).exists()`),
              // sugestão 6: o pedido de mais prazo só sai por quem pediu (retirar) ou por quem decide
              ou(`!data.child('pedido_prazo').exists()`, `newData.child('pedido_prazo').exists()`, `data.child('pedido_prazo').child('uid').val() === auth.uid`,
                `data.child('criador').val() === auth.uid`, veTudo, adm, doGabinete),
              // dono 27/12: o pedido de etapas também só sai por quem pediu ou por quem decide; as etapas aprovadas, só por quem decide
              ou(`!data.child('pedido_etapas').exists()`, `newData.child('pedido_etapas').exists()`, `data.child('pedido_etapas').child('uid').val() === auth.uid`,
                `data.child('criador').val() === auth.uid`, veTudo, adm, doGabinete),
              ou(`data.child('formato').val() !== 'simples'`, `!data.child('etapas').exists()`, `newData.child('etapas').exists()`,
                `data.child('criador').val() === auth.uid`, veTudo, adm, doGabinete),
              // o índice da meta também não se apaga por fora
              ou(`!data.child('indice').exists()`, `newData.child('indice').exists()`),
              // dono 28/12: quem lança o gasto do projeto é, obrigatoriamente, um dos responsáveis
              ou(`!newData.child('plano').child('financeiro').exists()`, `newData.child('responsaveis').child(newData.child('plano').child('financeiro').child('id').val() + '').exists()`)),
            tipo: { '.validate': `newData.val() === 'comando' || newData.val() === 'chamado'` },
            nivel: { '.validate': `newData.val() === 'normal' || newData.val() === 'media' || newData.val() === 'urgente'` },
            // dono 27/12: o formato não muda depois de criado (um comando não vira monitoramento por fora)
            formato: { '.validate': `(newData.val() === 'simples' || newData.val() === 'monitoramento' || newData.val() === 'obra') && (!data.exists() || newData.val() === data.val())` },
            criador: { '.validate': 'newData.val() === data.val() || !data.exists()' },
            // fechar como resolvido exige texto; rejeitar exige justificativa
            status: { '.validate': e(
              `newData.val() !== 'resolvido' || (${naoVazio("newData.parent().child('fechamento').child('texto')")})`,
              // dono 27/12 ("quando eu mando um comando para a pessoa, a responsabilidade é dela"): o comando é fechado por quem recebeu.
              // Com responsável, só ele; sem responsável, quem foi marcado (não quem só acompanha); quem mandou, só o que ficou com ele mesmo.
              // Mesma regra de fechaOComando (src/lib/modelo.ts). Nem chefe nem ADM fecham o comando de outra pessoa.
              ou(`newData.val() !== 'resolvido'`, `data.val() === 'resolvido'`, `newData.parent().child('formato').val() !== 'simples'`,
                e(ou(`newData.parent().child('responsaveis').exists()`, `newData.parent().child('responsavel').isString()`),
                  ou(`newData.parent().child('responsaveis').child(auth.uid).exists()`, e(`!newData.parent().child('responsaveis').exists()`, `newData.parent().child('responsavel').val() === auth.uid`))),
                e(`!newData.parent().child('responsaveis').exists()`, `!newData.parent().child('responsavel').isString()`,
                  ou(e(`newData.parent().child('participantes').child(auth.uid).exists()`, `newData.parent().child('participantes').child(auth.uid).child('papel').val() !== 'acompanha'`),
                    e(`newData.parent().child('criador').val() === auth.uid`, `!newData.parent().child('participantes').exists()`)))),
              // B2-25 (dono, 06/12): monitoramento com % por parte e responsável só é fechado pelo responsável ou por quem criou
              ou(`newData.val() !== 'resolvido'`, `data.val() === 'resolvido'`, `newData.parent().child('formato').val() === 'simples'`, `newData.parent().child('pct_parte').val() !== true`,
                `!newData.parent().child('responsaveis').exists()`, `newData.parent().child('responsaveis').child(auth.uid).exists()`,
                `newData.parent().child('criador').val() === auth.uid`, veTudo, adm, doGabinete),
              // dono 23/12: projeto e obra (monitoramento) só quem criou ou o chefe encerra ou cancela; a equipe trabalha nas etapas
              ou('newData.val() === data.val()', '!data.exists()', `newData.parent().child('formato').val() === 'simples'`,
                `newData.val() !== 'resolvido' && newData.val() !== 'rejeitado' && newData.val() !== 'cancelado'`,
                `newData.parent().child('criador').val() === auth.uid`, veTudo, adm, doGabinete),
              // dono 25/12: projeto da Central (tem meta) só quem criou apaga; o chefe da pasta e o ADM também não
              ou('newData.val() === data.val()', '!data.exists()', `newData.val() !== 'cancelado'`, `!newData.parent().child('plano').child('pid').exists()`,
                `newData.parent().child('criador').val() === auth.uid`, dono),
              `newData.val() !== 'rejeitado' || (${naoVazio("newData.parent().child('rejeicao').child('texto')")})`,
              `newData.val() !== 'cancelado' || (${naoVazio("newData.parent().child('cancelamento').child('texto')")})`,
            ) },
            // B2-09/B2-10 (dono, 06/12): ninguém marca o topo (Prefeito/Governador, Vices e Gabinete deles), nem sabendo o
            // e-mail; o Secretário só é marcado pelo topo. Quem já estava no item continua; a pessoa pode se pôr sozinha.
            participantes: {
              $uid: { '.validate': ou('data.exists()', '$uid === auth.uid', dono, marcavel('$uid'), doMeuGabinete('$uid'), viceMarcado('$uid'), daMinhaPasta('$uid'), chamaDeFora('$uid')),
                // a secretaria de quem é de fora só o topo grava, e só com a pessoa ativa lá; ninguém muda a própria
                org: { '.validate': ou('newData.val() === data.val()', chamaDeFora('$uid').replaceAll("newData.child('org')", 'newData')) },
                // B2-27: o % da parte só é informado pela própria pessoa
                parte_pct: { '.validate': e('newData.isNumber()', 'newData.val() >= 0', 'newData.val() <= 100', ou('$uid === auth.uid', 'newData.val() === data.val()')) } },
            },
            // B2-27: no monitoramento com % por parte, quem define o % do projeto é o responsável (ou quem criou / chefe)
            progresso: { '.validate': ou('newData.val() === data.val()', `newData.parent().child('pct_parte').val() !== true`,
              // sugestão 5 (14/12): com etapas, a % é das etapas com prova e quem conclui uma etapa grava a % junto
              `newData.parent().child('etapas').child('cartoes').exists()`, `newData.parent().child('responsaveis').child(auth.uid).exists()`, `newData.parent().child('criador').val() === auth.uid`, veTudo, adm, doGabinete) },
            // obra: responsável nomeado obrigatório (e nunca alguém do topo escolhido por outra pessoa)
            responsavel: { '.validate': e('newData.isString()', ou('newData.val() === data.val()', 'newData.val() === auth.uid', dono, marcavel('newData.val()'), doMeuGabinete('newData.val()'), viceMarcado('newData.val()'), daMinhaPasta('newData.val()'), e(ou(topoEu, dono), `newData.parent().child('participantes').child(newData.val()).child('org').isString()`)),
              // dono 25/12: no projeto da Central o responsável é sempre outra pessoa, nunca quem criou (o que já estava assim continua até trocar)
              ou('newData.val() === data.val()', `!newData.parent().child('plano').child('pid').exists()`, `newData.val() !== newData.parent().child('criador').val()`)) },
            // dono 25/12: vários responsáveis no projeto da Central, e nenhum deles é quem criou
            responsaveis: { $uid: { '.validate': ou('data.exists()', `!newData.parent().parent().child('plano').child('pid').exists()`, `$uid !== newData.parent().parent().child('criador').val()`) } },
            // sugestão 6 (dono 14/12): pedir mais prazo. O prazo só muda por quem mandou (ou o chefe); quem está no comando
            // pede uma nova data com justificativa e quem mandou aprova ou nega (aprovar grava o prazo novo)
            prazo: { '.validate': ou('newData.val() === data.val()', '!data.exists()', `data.parent().child('criador').val() === auth.uid`, veTudo, adm, doGabinete) },
            pedido_prazo: {
              '.validate': e(`newData.hasChildren(['uid', 'nome', 'em', 'de', 'para', 'motivo'])`,
                // novo: só em nome próprio e por quem está no comando; depois, só quem pediu mexe; o ADM restaura da lixeira
                ou(e('!data.exists()', `newData.child('uid').val() === auth.uid`, `newData.parent().child('participantes').child(auth.uid).exists()`),
                  e(`newData.child('uid').val() === data.child('uid').val()`, `data.child('uid').val() === auth.uid`), adm),
                `newData.child('em').isNumber()`, `newData.child('de').isNumber()`, `newData.child('para').isNumber()`,
                `newData.child('para').val() > newData.child('de').val()`,
                `newData.child('para').val() <= newData.child('de').val() + 15552000000`,
                `newData.child('de').val() === newData.parent().child('prazo').val()`,
                `newData.child('nome').isString()`,
                `newData.child('motivo').isString() && newData.child('motivo').val().length >= 10 && newData.child('motivo').val().length <= 500`),
              uid: { '.validate': 'newData.isString()' }, nome: { '.validate': 'newData.isString()' }, em: { '.validate': 'newData.isNumber()' },
              de: { '.validate': 'newData.isNumber()' }, para: { '.validate': 'newData.isNumber()' }, motivo: { '.validate': 'newData.isString()' },
              $outro: { '.validate': false },
            },
            // dono 27/12: quem recebeu o comando pede para fazer em etapas, em nome próprio; quem mandou (ou o chefe) aprova ou nega
            pedido_etapas: {
              '.validate': e(`newData.hasChildren(['uid', 'nome', 'em', 'etapas'])`,
                ou(e('!data.exists()', `newData.child('uid').val() === auth.uid`, `newData.parent().child('participantes').child(auth.uid).exists()`,
                  `newData.parent().child('participantes').child(auth.uid).child('papel').val() !== 'acompanha'`),
                  e(`newData.child('uid').val() === data.child('uid').val()`, `data.child('uid').val() === auth.uid`), adm),
                `newData.parent().child('formato').val() === 'simples'`, `newData.child('etapas').hasChildren(['e1', 'e2'])`),
              uid: { '.validate': 'newData.isString()' }, nome: { '.validate': 'newData.isString()' }, em: { '.validate': 'newData.isNumber()' },
              etapas: {
                $e: {
                  '.validate': `$e.matches(/^e([1-9]|1[0-2])$/) && newData.hasChildren(['texto', 'ordem'])`,
                  texto: { '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= 200` },
                  ordem: { '.validate': 'newData.isNumber()' },
                  prazo: { '.validate': 'newData.isNumber() && newData.val() <= newData.parent().parent().parent().parent().child(\'prazo\').val()' },
                  $outro: { '.validate': false },
                },
              },
              $outro: { '.validate': false },
            },
            // sugestão 5 (dono 14/12): etapas do monitoramento. A IA (servidor) monta; uma etapa só se conclui com prova:
            // texto de pelo menos 8 letras ou uma foto, gravada por quem concluiu (restaurar da lixeira mantém quem foi)
            etapas: {
              ia: { estado: { '.validate': `newData.val() === 'pedida' || newData.val() === 'gerando' || newData.val() === 'pronto' || newData.val() === 'erro'` } },
              cartoes: {
                $c: {
                  // a etapa que já passou (fechada) só volta a abrir por quem decide pelo projeto
                  // dono 28/12: meta que o Nosso Time não mede só começa a etapa com quem alimenta o índice
                  '.validate': e(ou('data.exists()', `${itemNaMudanca(3)}.child('indice').child('de').val() !== 'mao'`, `${itemNaMudanca(3)}.child('indice').child('quem').child('id').isString()`, itemChegando), `newData.hasChildren(['titulo', 'ordem'])`, ou(`!data.child('fechada').exists()`, `newData.child('fechada').exists()`, decideProjeto)),
                  fechada: { '.validate': e(`newData.hasChildren(['em', 'uid'])`, `newData.child('em').isNumber()`, ou(`newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`, itemChegando)) },
                  origem: { '.validate': e(`newData.hasChildren(['jeito', 'em'])`, ou(`newData.child('jeito').val() === 'sugestao'`, `newData.child('jeito').val() === 'reuniao'`), `newData.child('em').isNumber()`) },
                  titulo: { '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= 80` },
                  ordem: { '.validate': 'newData.isNumber()' },
                  etapas: {
                    $e: {
                      // dono 27/12: no comando (simples), etapa nova ou mudada só por quem mandou, o chefe ou o ADM; quem recebeu pede
                      '.validate': e(`newData.hasChildren(['texto', 'ordem'])`, ou('data.exists()', decideEtapas),
                        // tarefa concluída só volta atrás por quem a concluiu ou por quem decide pelo projeto
                        ou(`!data.child('de').exists()`, `!data.child('feito').exists()`, `newData.child('feito').exists()`, `data.child('de').val() === auth.uid`, decideProjeto)),
                      // de quem é a tarefa: sempre um dos responsáveis
                      de: { '.validate': e('newData.isString()', ou('newData.val() === data.val()', `${itemNaMudanca(6)}.child('responsaveis').child(newData.val()).exists()`, itemChegando)) },
                      // o que a pessoa escreve e anexa antes de concluir: só o dono da tarefa, em nome próprio
                      notas: { $n: { '.validate': e(`newData.hasChildren(['uid', 'nome', 'em'])`, `newData.child('em').isNumber()`,
                        ou(`newData.child('uid').val() === data.child('uid').val()`, itemChegando, e(`newData.child('uid').val() === auth.uid`, ou(`!newData.parent().parent().child('de').exists()`, `newData.parent().parent().child('de').val() === auth.uid`))),
                        ou(`newData.child('texto').isString() && newData.child('texto').val().length > 0 && newData.child('texto').val().length <= 2000`, `newData.child('anexos').child('0').child('url').isString()`)) } },
                      texto: { '.validate': e(`newData.isString() && newData.val().length > 0 && newData.val().length <= 200`, ou('newData.val() === data.val()', decideEtapas)) },
                      ordem: { '.validate': 'newData.isNumber()' },
                      prazo: { '.validate': e('newData.isNumber()', ou('newData.val() === data.val()', decideEtapas)) },
                      feito: {
                        '.validate': e(`newData.hasChildren(['uid', 'nome', 'em', 'prova'])`, 'newData.child(\'em\').isNumber()',
                          ou(`newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`, `!${B}.child('itens').child($id).exists()`),
                          ou(`newData.child('prova').child('texto').isString() && newData.child('prova').child('texto').val().length >= 8`,
                            `newData.child('prova').child('anexos').child('0').child('url').isString()`),
                          // dono 27/12: a tarefa só o dono dela conclui, e sempre com a justificativa escrita
                          ou(`!newData.parent().child('de').exists()`, `newData.child('uid').val() === data.child('uid').val()`, itemChegando,
                            e(`newData.parent().child('de').val() === auth.uid`, `newData.child('prova').child('texto').isString() && newData.child('prova').child('texto').val().length >= 8`))),
                      },
                      criado_por: { '.validate': 'newData.isString()' },
                      $outro: { '.validate': false },
                    },
                  },
                  $outro: { '.validate': false },
                },
              },
              // a equipe disse que não há mais etapas; quem encerra o projeto continua sendo o chefe
              fim: { '.validate': e(`newData.hasChildren(['em', 'uid', 'nome'])`, ou(`newData.child('uid').val() === data.child('uid').val()`, itemChegando, e(`newData.child('uid').val() === auth.uid`, cuidaDoProjeto(2)))) },
            },
            // a próxima etapa (dono 27/12 13h18): cada um diz o que vai fazer, o texto é montado e só vale com o aprovo de todos; ou vem da ata.
            // Cada um escreve e aprova só por si; o aprovo é da versão que a pessoa leu: mudou o texto, a versão muda e o aprovo antigo não conta
            proxima: {
              '.validate': e(`newData.hasChildren(['jeito', 'em', 'por', 'por_nome'])`, ou(cuidaDoProjeto(1), itemChegando)),
              jeito: { '.validate': `newData.val() === 'sugestao' || newData.val() === 'reuniao'` },
              em: { '.validate': 'newData.isNumber()' }, por: { '.validate': 'newData.isString()' }, por_nome: { '.validate': 'newData.isString()' },
              versao: { '.validate': 'newData.isNumber()' }, reuniao: { '.validate': `newData.isString() && newData.val().length <= 128` },
              ideias: { $uid: { '.validate': e(ou('$uid === auth.uid', `newData.child('texto').val() === data.child('texto').val()`, itemChegando), `newData.child('em').isNumber()`, `newData.child('texto').isString() && newData.child('texto').val().length > 0 && newData.child('texto').val().length <= 1000`) } },
              titulo: { '.validate': e(`newData.isString() && newData.val().length > 0 && newData.val().length <= 80`, ou('newData.val() === data.val()', `newData.parent().child('versao').val() !== data.parent().child('versao').val()`)) },
              tarefas: { $t: {
                '.validate': `newData.hasChildren(['de', 'texto', 'ordem'])`, ordem: { '.validate': 'newData.isNumber()' },
                de: { '.validate': e('newData.isString()', ou('newData.val() === data.val()', `newData.parent().parent().parent().child('versao').val() !== data.parent().parent().parent().child('versao').val()`)) },
                texto: { '.validate': e(`newData.isString() && newData.val().length > 0 && newData.val().length <= 200`, ou('newData.val() === data.val()', `newData.parent().parent().parent().child('versao').val() !== data.parent().parent().parent().child('versao').val()`)) },
                $outro: { '.validate': false },
              } },
              aprovou: { $uid: { '.validate': ou('newData.val() === data.val()', itemChegando, e('$uid === auth.uid', `newData.val() === newData.parent().parent().child('versao').val()`)) } },
              nao: { '.validate': e(`newData.hasChildren(['uid', 'nome', 'motivo', 'em'])`, ou(`newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`, itemChegando), `newData.child('motivo').isString() && newData.child('motivo').val().length >= 8 && newData.child('motivo').val().length <= 500`) },
              $outro: { '.validate': false },
            },
            // dono 27/12 13h18: "manda pra etapa pra todos verem a sugestão dele". O chefe escreve em nome dele; o responsável só marca que pegou
            sugestoes: { $s: {
              '.validate': e(`newData.hasChildren(['em', 'uid', 'nome', 'texto'])`, ou(itemChegando, e('data.exists()', ...['em', 'uid', 'nome', 'texto'].map((c) => `newData.child('${c}').val() === data.child('${c}').val()`)), e('!data.exists()', `newData.child('uid').val() === auth.uid`, ou(chefeConclui, `data.parent().parent().child('criador').val() === auth.uid`)))),
              em: { '.validate': 'newData.isNumber()' }, uid: { '.validate': 'newData.isString()' }, nome: { '.validate': 'newData.isString() && newData.val().length <= 120' },
              texto: { '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 200' },
              pegou: { '.validate': e(`newData.hasChildren(['uid', 'nome', 'em'])`, ou(itemChegando, 'newData.val() === data.val()', `newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`)) },
              $outro: { '.validate': false },
            } },
            // dono 28/12: o responsável financeiro do projeto, escolhido por quem decide por ele (quem criou ou o chefe)
            plano: { financeiro: {
              '.validate': e(`newData.hasChildren(['id', 'nome'])`, ou('newData.val() === data.val()', itemChegando, `newData.child('id').val() === data.child('id').val()`, `data.child('id').val() === auth.uid`, decideProjeto)),
              id: { '.validate': 'newData.isString() && newData.val().length <= 128' }, nome: { '.validate': 'newData.isString() && newData.val().length <= 120' }, $outro: { '.validate': false },
            } },
            // dono 28/12: o índice da meta só o servidor grava (functions/indice-meta.js). O projeto que muda de pasta ou volta da lixeira leva o dele
            indice: { '.validate': itemChegando },
            // cada gasto do projeto: só o responsável financeiro lança, corrige e tira, em nome próprio. O tirado fica marcado, não some
            gastos: { $g: {
              '.validate': e(`newData.hasChildren(['v', 't', 'em', 'uid', 'nome'])`, ou(itemChegando, e(`${itemNaMudanca(2)}.child('plano').child('financeiro').child('id').val() === auth.uid`, ou(`newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`)))),
              v: { '.validate': 'newData.isNumber() && newData.val() > 0 && newData.val() <= 100000000000' }, t: { '.validate': 'newData.isString() && newData.val().length >= 3 && newData.val().length <= 200' },
              em: { '.validate': 'newData.isNumber()' }, posto_em: { '.validate': 'newData.isNumber()' }, uid: { '.validate': 'newData.isString()' }, nome: { '.validate': 'newData.isString() && newData.val().length <= 120' },
              tirado: { '.validate': e(`newData.hasChildren(['em', 'uid'])`, `newData.child('em').isNumber()`, ou(itemChegando, `newData.child('uid').val() === auth.uid`, `newData.child('uid').val() === data.child('uid').val()`)) },
              $outro: { '.validate': false },
            } },
            // sugestão 9 (14/12): assuntos do cartão, só ids que existem na lista da secretaria
            assuntos: { $a: { '.validate': e('newData.val() === true', `${B}.child('assuntos').child($a).child('nome').isString()`) } },
            // sugestão 10 (14/12): só o robô marca o cartão como guardado; no app dá só para manter ou tirar a marca
            // (o ADM, ao tirar da lixeira um cartão guardado, devolve a marca junto: o histórico continua no arquivo)
            arquivado: { '.validate': ou(e('data.exists()', ...['em', 'fechado_em', 'entregas'].map((c) => `newData.child('${c}').val() === data.child('${c}').val()`)),
              e('!data.exists()', adm, `${B}.child('arquivo').child($id).exists()`)) },
            $outro: { '.validate': true },
          },
        },
        // sugestão 10 (14/12): histórico guardado dos cartões fechados há mais de 90 dias. Lê quem lê o cartão; só o robô grava.
        arquivo: {
          $id: {
            '.read': ou(veTudo, gabInst, dono,
              e(ativo, ou(`${B}.child('itens').child($id).child('criador').val() === auth.uid`, `${B}.child('itens').child($id).child('participantes').child(auth.uid).exists()`)),
              veTelaDe(`${B}.child('itens').child($id).child('criador').val() + ''`)),
            '.write': false,
          },
        },
        // B2-27: diligência de auditoria. Só o chefe lê (Secretário(a)/dono, topo, ou quem criou o item); o responsável grava
        // sem poder ler (não sabe que existe). Encerrar: só o chefe.
        diligencias: {
          '.read': ou(veTudo, doGabinete),
          $id: {
            '.read': ou(veTudo, doGabinete, e(ativo, `${B}.child('itens').child($id).child('criador').val() === auth.uid`)),
            '.write': ou(veTudo, doGabinete,
              e(ativo, `${B}.child('itens').child($id).child('criador').val() === auth.uid`),
              e(ativo, `${B}.child('itens').child($id).child('responsaveis').child(auth.uid).exists()`, `newData.child('aberta').val() === true`)),
            '.validate': `newData.hasChildren(['titulo', 'pct_responsavel', 'aberta', 'em'])`,
          },
        },
        caixa: {
          $uid: {
            '.read': `auth.uid === $uid`,
            $id: {
              '.write': ou(
                e(ativo, `auth.uid === $uid`),
                e(adm, `${B}.child('lixeira').child('item_' + $id).exists()`),
                // B2-13: comando direto do topo entra na caixa de quem foi marcado
                e(doGabinete, `${itemNovo}.child('criador').val() === auth.uid`, `${itemNovo}.child('participantes').child($uid).exists()`),
                e(ativo,
                  ou(nucleo, `${B}.child('membros').child($uid).child('tipo').val() === 'setor'`),
                  `${itemNovo}.child('participantes').child($uid).exists()`,
                  ou(`${itemNovo}.child('criador').val() === auth.uid`, `${itemNovo}.child('participantes').child(auth.uid).exists()`, veTudo, adm)),
              ),
            },
          },
        },
        // Modo Prefeitura: chamado aberto por alguém de outra secretaria da mesma instituição
        pedidos_externos: {
          '.read': ou(nucleo, dono),
          $id: {
            // quem pediu, as pessoas marcadas e o núcleo da secretaria de quem pediu
            '.read': ou(`auth != null && data.child('criador').val() === auth.uid`, `auth != null && data.child('marcados').child(auth.uid).exists()`, nucleoDaOrigem('data')),
            '.write': ou(
              e(logado, '!data.exists()', `newData.child('criador').val() === auth.uid`, `newData.child('status').val() === 'novo'`, `root.child('nossotime_orgaos').child(auth.uid).child($inst).exists()`),
              // pedido feito numa vistoria do Time em Campo: quem pede é vistoriador ativo da secretaria de origem (orgaos/{de_org}),
              // que é da mesma instituição e não é a de destino
              e(logado, '!data.exists()', `newData.child('criador').val() === auth.uid`, `newData.child('status').val() === 'novo'`, `newData.child('origem').val() === 'timeemcampo'`, deTimeEmCampo),
              // quem pediu cancela enquanto ninguém respondeu
              e(logado, 'data.exists()', 'newData.exists()', `data.child('criador').val() === auth.uid`, `data.child('status').val() === 'novo'`, `newData.child('status').val() === 'cancelado'`, `newData.child('criador').val() === auth.uid`),
              e(nucleo, 'data.exists()', 'newData.exists()'),
            ),
            '.validate': `newData.hasChildren(['titulo', 'criador', 'status', 'prazo'])`,
            // a pessoa marcada para resolver (desta secretaria) aceita ou recusa, como o núcleo; o núcleo de quem pediu fecha
            status: { '.write': ou(
              e(ativo, `data.parent().child('marcados').child(auth.uid).child('lado').val() === 'destino'`, `data.val() === 'novo'`, `(newData.val() === 'aceito' || newData.val() === 'recusado')`),
              e(nucleoDaOrigem('data.parent()'), `data.exists()`, `data.val() !== 'cancelado'`, `newData.val() === 'fechado'`),
            ) },
            ...Object.fromEntries(['respondido_por', 'respondido_em', 'resposta', 'item_id'].map((k) => [k, { '.write': e(ativo, '!data.exists()', `data.parent().child('marcados').child(auth.uid).child('lado').val() === 'destino'`, `data.parent().child('status').val() === 'novo'`) }])),
            // o Chamado aceito foi fechado (ou reaberto) por quem trabalha nele: o pedido de origem fica sabendo
            resolvido: { '.write': e(ativo, `data.parent().child('status').val() === 'aceito'`), '.validate': `newData.hasChildren(['em', 'por'])` },
            // marcar pessoas (dono, 11/12): os dois secretários marcam (e desmarcam) quem estiver envolvido, das duas secretarias;
            // lado diz de qual secretaria a pessoa é. Na criação, quem pede marca quem vai receber.
            marcados: {
              $uid: {
                '.write': ou(nucleoDaOrigem('data.parent().parent()'), nucleo),
                '.validate': ou(
                  e(`newData.child('lado').val() === 'destino'`, `${membroDe('$org', '$uid')}.child('ativo').val() === true`, ou(nucleo, nucleoDaOrigem('newData.parent().parent()'), '!data.parent().parent().exists()')),
                  e(`newData.child('lado').val() === 'origem'`, "newData.parent().parent().child('de_org').isString()", `${membroDe("newData.parent().parent().child('de_org').val()", '$uid')}.child('ativo').val() === true`, ou(nucleo, nucleoDaOrigem('newData.parent().parent()'))),
                ),
                nome: { '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 120' },
              },
            },
            // cobrar a resolução: os dois núcleos; cada cobrança fica no pedido
            cobrancas: { $k: { '.write': e('!data.exists()', ou(nucleo, nucleoDaOrigem('data.parent().parent()'))), '.validate': `newData.hasChildren(['por', 'em']) && newData.child('uid').val() === auth.uid` } },
            // monitorar (dono, 11/12): cada secretário dos dois lados põe o pedido nas prioridades dele
            monitores: { $uid: { '.write': e(`auth.uid === $uid`, ou(nucleo, nucleoDaOrigem('data.parent().parent()'))), '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 120' } },
            // fechar o pedido: os dois núcleos
            fechado: { '.write': e('!data.exists()', ou(nucleo, nucleoDaOrigem('data.parent()'))), '.validate': `newData.hasChildren(['por', 'em']) && newData.child('uid').val() === auth.uid` },
          },
        },
        // pedidos que saíram desta secretaria (o núcleo daqui acompanha): a entrada só nasce junto com o pedido de quem pediu
        pedidos_saida: {
          '.read': ou(nucleo, dono),
          $id: {
            '.write': e(logado, '!data.exists()', "newData.child('dest').isString()", "newData.child('dest').val().length <= 80", "newData.child('dest').val().matches(/^[A-Za-z0-9_-]+$/)", "newData.child('dest').val() !== $org",
              "newData.parent().parent().parent().child(newData.child('dest').val()).child('pedidos_externos').child($id).child('de_org').val() === $org",
              "newData.parent().parent().parent().child(newData.child('dest').val()).child('pedidos_externos').child($id).child('criador').val() === auth.uid"),
            '.validate': `newData.hasChildren(['dest', 'em'])`,
          },
        },
        // agenda oficial do Chefe Maior: todos veem; o Núcleo marca
        agenda: { '.read': ou(ativo, dono, antessalaGab), '.write': ou(nucleo, antessalaGab), $id: { '.validate': `newData.hasChildren(['titulo', 'quando'])` } },
        // Lembrete (antes "Comando aberto"), sem responsável; só quem criou lê, grava e fecha.
        // Dono 14/12: todo membro ativo grava o seu (Servidor também), não só o Núcleo
        abertos: {
          '.read': dono,
          $uid: {
            '.read': ou(`auth.uid === $uid`, dono),
            '.write': e(ativo, `auth.uid === $uid`),
            $id: { '.validate': `newData.hasChildren(['titulo', 'prioridade', 'data', 'criado_em']) && newData.child('titulo').isString() && newData.child('titulo').val().length <= 140` },
          },
        },
        // Minhas anotações (dono 27/12 22h20): o que a pessoa pede para o Timi guardar. Só ela lê e grava as suas: nem o dono, nem o ADM,
        // nem o Entrar como abrem (cada pessoa vê só as próprias, também no banco). Testado em scripts/testar-regras-anotacoes.mjs
        anotacoes: {
          $uid: {
            '.read': e(`auth.uid === $uid`, foraDoEspelho),
            '.write': e(ativo, `auth.uid === $uid`, foraDoEspelho),
            $id: {
              '.validate': `newData.hasChildren(['texto', 'em', 'origem']) && newData.child('texto').isString() && newData.child('texto').val().length >= 1 && newData.child('texto').val().length <= 2000 && newData.child('em').isNumber() && newData.child('origem').val().matches(/^(timi|escrita)$/)`,
              texto: {}, em: {}, origem: {}, fixada: { '.validate': 'newData.val() === true' }, editada_em: { '.validate': 'newData.isNumber()' },
              $outro: { '.validate': false },
            },
          },
        },
        // A conversa da pessoa com o Timi (dono 27/12): uma só, com histórico. Só ela lê e grava a sua
        timi_conversa: {
          $uid: {
            '.read': e(`auth.uid === $uid`, foraDoEspelho),
            '.write': e(ativo, `auth.uid === $uid`, foraDoEspelho),
            '.indexOn': ['em'],
            $id: { '.validate': `newData.hasChildren(['de', 'texto', 'em']) && newData.child('de').val().matches(/^(eu|timi)$/) && newData.child('texto').isString() && newData.child('texto').val().length <= 4000 && newData.child('em').isNumber()` },
          },
        },
        // Ofensa contra colega no Timi (dono 27/12 12h01): quem, contra quem e quando, sem as palavras. A pessoa registra a dela e ninguém muda
        // nem apaga; leem a própria pessoa (para contar) e o chefe da secretaria
        timi_ofensas: {
          '.read': secretario,
          $uid: {
            '.read': `auth.uid === $uid`,
            $id: {
              '.write': e(ativo, `auth.uid === $uid`, `!data.exists()`, `newData.exists()`),
              '.validate': `newData.hasChildren(['contra', 'nome', 'em']) && newData.child('contra').isString() && newData.child('contra').val().length <= 128 && newData.child('nome').isString() && newData.child('nome').val().length <= 120 && newData.child('em').isNumber() && newData.child('em').val() <= now + 60000`,
              contra: {}, nome: {}, em: {}, $outro: { '.validate': `false` },
            },
          },
        },
        // Avisos fixados (pedido do dono 30/11): ficam na tela ao abrir o app até cada pessoa fechar.
        // Enviam: Prefeito/Vice/Gabinete do Prefeito (ou do Governador), o Time ADM (dono) e,
        // só quando a secretaria é a única contratante (modelo 3), o Secretário dela.
        // Uma cópia por órgão de destino; quem fechou fica em lidos/{uid}.
        fixados: {
          '.read': ou(ativo, doGabinete),
          $id: {
            '.write': e(
              ou(dono, doGabinete, secUnico),
              ou('!data.exists()', `data.child('por').val() === auth.uid`, dono, doGabinete),
              ou(dono, `newData.child('por').val() === auth.uid`, e('data.exists()', `newData.child('por').val() === data.child('por').val()`)),
            ),
            '.validate': `newData.hasChildren(['titulo', 'texto', 'em', 'por', 'org']) && ${naoVazio("newData.child('titulo')")} && newData.child('titulo').val().length <= 140 && newData.child('texto').isString() && newData.child('texto').val().length <= 4000`,
            lidos: { $uid: { '.write': e(ativo, `auth.uid === $uid`), '.validate': 'newData.isNumber()' } },
          },
        },
        pedidos_enviados: { '.read': dono, $uid: { '.read': `auth.uid === $uid`, '.write': e(ativo, `auth.uid === $uid`) } },
        reunioes: {
          // dono 27/12 9h44: Prefeito, Governador, vices e gabinetes deles veem as videoconferências de todas as secretarias
          '.read': ou(ativo, dono, antessalaGab, gabInst), '.indexOn': ['quando'],
          $id: {
            '.write': ou(
              e(ativo, '!data.exists()', `newData.child('criador').val() === auth.uid`),
              e(ativo, 'data.exists()', ou(`data.child('criador').val() === auth.uid`, adm)),
              e(adm, '!data.exists()', `${B}.child('lixeira').child('reuniao_' + $id).exists()`),
            ),
            '.validate': `newData.hasChildren(['assunto', 'criador', 'quando', 'status'])`,
            // dono 25/12: quem chamou a reunião escolhe quem faz a ata (ata_de). Essa pessoa grava a ata, as fotos e os documentos e encerra;
            // o resto da reunião (dia, pauta, convidados, quem faz a ata) continua só de quem chamou e do ADM
            // dono 27/12: quem está na sala de vídeo agora. Cada um só grava a si mesmo e some ao sair (onDisconnect)
            na_sala: { $uid: { '.write': e(`auth.uid === $uid`, ou(e(ativo, ou(nucleo, `${B}.child('reunioes').child($id).child('criador').val() === auth.uid`, `${B}.child('reunioes').child($id).child('ata_de').child('id').val() === auth.uid`, `${B}.child('reunioes').child($id).child('participantes').child(auth.uid).child('status').val() !== null && ${B}.child('reunioes').child($id).child('participantes').child(auth.uid).child('status').val() !== 'pedido'`)), gabInst), ou('!newData.exists()', `${B}.child('reunioes').child($id).child('status').exists()`)), $ap: { '.validate': `newData.hasChildren(['nome', 'em']) && newData.child('nome').isString() && newData.child('nome').val().length <= 80 && newData.child('em').isNumber() && (!newData.child('de').exists() || (newData.child('de').isString() && newData.child('de').val().length <= 80))` } } },
            ata: { '.write': fazAta }, anexos: { '.write': fazAta },
            // dono 27/12: quem faz a ata também preenche a pauta, pode passar a missão para outra pessoa ativa ou pedir substituição
            assuntos: { '.write': fazAta, $i: { '.validate': ['t:300', 'ponto:600', 'quem:120', 'item:128'].map((x) => x.split(':')).map(([k, n]) => `(!newData.child('${k}').exists() || (newData.child('${k}').isString() && newData.child('${k}').val().length <= ${n}))`).join(' && ') } },
            // dono 28/12: a apresentação de cada reunião da meta. O Nosso Time escreve; quem chamou, quem faz a ata, o chefe e o ADM mudam
            apresentacao: {
              '.write': ou(fazAta, e(chefeConclui, `${B}.child('reunioes').child($id).child('status').exists()`)),
              '.validate': `newData.hasChildren(['em', 'por', 'nome', 'telas'])`,
              em: { '.validate': 'newData.isNumber()' }, mudou: { '.validate': 'newData.isNumber()' }, por: { '.validate': 'newData.isString()' }, nome: { '.validate': 'newData.isString() && newData.val().length <= 120' }, primeira: { '.validate': 'newData.isBoolean()' },
              telas: { $t: {
                '.validate': `$t.matches(/^[0-9]{1,2}$/) && newData.hasChildren(['tipo', 't'])`,
                tipo: { '.validate': `newData.val() === 'capa' || newData.val() === 'numero' || newData.val() === 'lista' || newData.val() === 'texto'` },
                ...Object.fromEntries([['t', 140], ['b', 500], ['v', 24]].map(([k, n]) => [k, { '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= ${n}` }])),
                l: { $i: { '.validate': 'newData.isString() && newData.val().length > 0 && newData.val().length <= 200' } },
                $outro: { '.validate': false },
              } },
              $outro: { '.validate': false },
            },
            ata_troca: { '.write': e(fazAta, ou('!newData.exists()', `newData.child('id').val() === auth.uid`)), '.validate': `newData.hasChildren(['id', 'nome', 'em']) && (!newData.child('motivo').exists() || (newData.child('motivo').isString() && newData.child('motivo').val().length <= 300))` },
            ata_de: { '.write': e(fazAta, 'newData.exists()'), '.validate': e(`newData.hasChildren(['id', 'nome'])`, ou(`newData.child('id').val() === data.child('id').val()`, `${B}.child('membros').child(newData.child('id').val() + '').child('ativo').val() === true`)) },
            status: { '.write': e(fazAta, `newData.val() === 'encerrada'`), '.validate': `newData.val() !== 'encerrada' || (${naoVazio("newData.parent().child('ata').child('texto')")})` },
            participantes: {
              $uid: {
                // cada um responde por si: pedir para participar, Ciente, Aceitar ou Recusar (com justificativa)
                '.write': ou(e(ativo, `auth.uid === $uid`, ou(
                  `data.exists() && newData.child('status').val() !== 'convidado'`,
                  `!data.exists() && newData.child('status').val() === 'pedido'`,
                  `!data.exists() && newData.child('status').val() === 'participando' && ${secretario}`,
                )),
                // dono 27/12: ao passar a ata, a outra pessoa já entra na reunião (só ela, e só nessa hora)
                e(fazAta, `$uid !== auth.uid && newData.child('status').val() === 'participando' && newData.parent().parent().child('ata_de').child('id').val() === $uid`)),
                // dono 27/12 22h29: "quem marca a reunião é o chefe para o subordinado": convidado novo só se quem convida pode marcar a pessoa
                '.validate': e(`newData.child('status').isString()`, `newData.child('status').val() !== 'recusado' || (${naoVazio("newData.child('justificativa')")})`,
                  ou('data.exists()', '$uid === auth.uid', dono, marcavel('$uid'), doMeuGabinete('$uid'), viceMarcado('$uid'), daMinhaPasta('$uid'), "newData.parent().parent().child('ata_de').child('id').val() === $uid")),
              },
            },
            $outro: { '.validate': true },
          },
        },
        // trava de obras (Bloco 1): obra fora do painel dos servidores comuns; só Chefe, Gabinete e ADM gravam
        obras_bloqueadas: {
          '.read': ou(adm, secretario, gabInst, dono),
          '.write': ou(adm, secretario, gabInst, dono),
        },
        // lixeira: excluir vira "mover para a lixeira"; o ADM lê e restaura; só o dono apaga de vez
        lixeira: {
          '.read': ou(adm, dono),
          $id: {
            '.write': ou(
              e(ativo, '!data.exists()', `newData.child('excluido_por').val() === auth.uid`),
              e(ou(adm, dono), 'data.exists()'),
            ),
          },
        },
        // chat privado 1 a 1: só as duas pessoas (nem o secretário vê)
        // a conversa do Prefeito com um Secretário fica no órgão do Secretário
        chats: {
          $par: {
            '.read': e(ou(ativo, gabInst), noPar, foraDoEspelho),
            // dono 27/12 22h32 e 23h01: ninguém começa conversa com quem está acima, nem responde à vontade. Quem pode começar grava tudo e,
            // ao mandar mensagem, dá 3 respostas por 24 horas à outra pessoa (creditos/{uid} e desde/{uid}). Quem está abaixo só grava a própria mensagem nova,
            // gastando 1 resposta na mesma gravação; acabaram, só uma nova mensagem de quem está acima abre mais 3.
            '.write': e(ou(ativo, gabInst), noPar, ou(podeIniciarChat, dono), foraDoEspelho),
            msgs: {
              $k: {
                '.write': e(ou(ativo, gabInst), noPar, foraDoEspelho, '!data.exists()', "newData.child('de').val() === auth.uid",
                  `${CRED('data')}.isNumber()`, `${CRED('data')}.val() >= 1`, `${CRED('newData')}.val() === ${CRED('data')}.val() - 1`,
                  // dono 27/12 23h01: as respostas valem 24 horas, contadas da última mensagem do chefe (hora do servidor)
                  `${DESDE('data')}.isNumber()`, `now < ${DESDE('data')}.val() + 86400000`),
              },
            },
            creditos: {
              $uid: {
                '.write': e(ou(ativo, gabInst), noPar, foraDoEspelho, '$uid === auth.uid', 'data.isNumber()', 'data.val() >= 1', 'newData.val() === data.val() - 1'),
                '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 3',
              },
            },
            // quando o chefe mandou a última mensagem: só a hora do servidor, gravada por quem pode começar conversa (a regra do $par)
            desde: { $uid: { '.validate': 'newData.isNumber() && newData.val() === now' } },
          },
        },
        conversas: {
          $uid: {
            '.read': e(`auth.uid === $uid`, foraDoEspelho),
            $par: { '.write': e(ou(ativo, gabInst), noPar, ou(`$par.beginsWith($uid + '_')`, `$par.endsWith('_' + $uid)`), foraDoEspelho) },
          },
        },
        // Sugestão 7 (dono, 14/12): férias e substituto. Só a própria pessoa (ou o ADM) marca; quem está no órgão lê, para o
        // selo "de férias · Maria recebe junto". O servidor (functions/ferias.js) põe o substituto nos comandos que chegarem.
        // Nunca se apaga: "Voltei antes" e "Desmarcar" só trazem o último dia para agora.
        ferias: {
          '.read': ou(ativo, gabInst),
          $uid: {
            '.write': e(ativo, 'newData.exists()', ou('auth.uid === $uid', adm)),
            '.validate': "newData.hasChildren(['de', 'ate', 'substituto', 'substituto_nome', 'por', 'em'])",
            de: { '.validate': 'newData.isNumber()' },
            // até 90 dias, contando o primeiro e o último
            ate: { '.validate': "newData.isNumber() && newData.parent().child('de').isNumber() && newData.val() > newData.parent().child('de').val() && newData.val() - newData.parent().child('de').val() < 7776000000" },
            // o substituto é outra pessoa, ativa neste órgão
            substituto: { '.validate': e('newData.isString()', 'newData.val() !== $uid', "newData.val().matches(/^[A-Za-z0-9_-]{1,128}$/)", `${B}.child('membros').child(newData.val()).child('ativo').val() === true`) },
            substituto_nome: { '.validate': e(naoVazio('newData'), 'newData.val().length <= 120') },
            por: { '.validate': 'newData.val() === auth.uid' },
            em: { '.validate': 'newData.isNumber() && newData.val() <= now + 300000' },
            $outro: { '.validate': false },
          },
        },
        // Sugestão 9 (dono, 14/12): assuntos dos cartões (Obras, Imprensa, Ministério Público...). Lista da secretaria: quem
        // está no órgão lê; quem está ativo cria em nome próprio; quem criou (ou o ADM/Secretário) muda nome e cor ou arquiva.
        // Nunca se apaga, para os cartões antigos não ficarem com assunto sem nome.
        assuntos: {
          '.read': ou(ativo, gabInst),
          $a: {
            '.write': e(ativo, 'newData.exists()', ou(e('!data.exists()', "newData.child('criado_por').val() === auth.uid"),
              e('data.exists()', ou("data.child('criado_por').val() === auth.uid", adm, veTudo)))),
            '.validate': "newData.hasChildren(['nome', 'cor', 'criado_por', 'em'])",
            nome: { '.validate': 'newData.isString() && newData.val().length >= 2 && newData.val().length <= 30' },
            cor: { '.validate': "newData.isString() && newData.val().matches(/^(azul|verde|ambar|vermelho|roxo|teal|coral|cinza)$/)" },
            criado_por: { '.validate': 'newData.val() === data.val() || !data.exists()' },
            em: { '.validate': 'newData.isNumber() && (newData.val() === data.val() || newData.val() <= now + 300000)' },
            arquivado: { '.validate': 'newData.isBoolean()' },
            $outro: { '.validate': false },
          },
        },
        online: { '.read': ou(ativo, gabInst), $uid: { '.write': `auth.uid === $uid` } },
        // Criar Tela: telas criadas pela secretaria (lê quem tem acesso ao órgão; grava quem está ativo no órgão)
        telas: {
          '.read': ou(ativo, gabInst),
          $tid: { '.write': e(ou(ativo, gabInst), "newData.hasChildren(['titulo', 'visao', 'criado_por', 'em'])"), '.validate': "newData.child('titulo').isString() && newData.child('titulo').val().length > 0 && newData.child('titulo').val().length <= 120" },
        },
        // Modo TV do chefe: escolhas, recado e anexos que aparecem na TV (gabinete ou chefe escreve)
        tv: {
          '.read': ou(ativo, gabInst, antessalaGab),
          '.write': ou(ativo, gabInst, antessalaGab),
          '.validate': "!newData.child('recado').exists() || (newData.child('recado').isString() && newData.child('recado').val().length <= 2000)",
        },
        // presença para o Time ADM (visto por último); o próprio grava
        presenca: { '.read': ou(ativo, dono), $uid: { '.write': `auth.uid === $uid`, '.validate': "newData.hasChildren(['online', 'visto_em'])" } },
        // só contagem e horário das conversas (sem texto); quem está no par grava; só o dono lê
        chats_meta: {
          '.read': dono,
          $par: {
            '.write': e(ou(ativo, gabInst), noPar),
            '.validate': "newData.hasChildren(['qtd', 'em']) && newData.child('qtd').isNumber() && (!data.child('qtd').exists() || newData.child('qtd').val() >= data.child('qtd').val()) && newData.child('em').isNumber()",
          },
        },
        avisos: {
          $uid: {
            '.read': `auth.uid === $uid`,
            '.write': `auth.uid === $uid`,
            $k: { '.write': ou(`auth.uid === $uid`, e(ativo, '!data.exists()'), e(doGabinete, '!data.exists()'),
              // dono 27/12: projeto com pessoas de secretarias diferentes: quem está nele avisa quem está nele
              e('!data.exists()', logado, idOk("newData.child('item')"), idOk("newData.child('item_org')"), estaNo(ITEM_AV, 'auth.uid'), estaNo(ITEM_AV, '$uid'), ou(`${membroDe("newData.child('item_org').val()")}.child('ativo').val() === true`, deOutraCasa(ITEM_AV))),
              // aviso de um pedido entre secretarias (marcar, cobrar, fechar), para quem está marcado nele, vindo do núcleo da outra secretaria do pedido
              e('!data.exists()', idOk("newData.child('pedido')"), idOk("newData.child('pedido_org')"), `${PA}.child('marcados').child($uid).exists()`,
                ou(`newData.child('pedido_org').val() === $org`, `${PA}.child('de_org').val() === $org`),
                ou(nucleoDaOrigem(PA), nucleoDe("newData.child('pedido_org').val()")))) },
          },
        },
      },
    },
  },
}

const timeOriginal = readFileSync(new URL('../firebase/timeoperacao.rules.json', import.meta.url), 'utf8')
// nas regras do Time em Campo, onde vale o dono passa a valer também a equipe do Time ADM
if (!timeOriginal.includes(donoReal)) throw new Error('regra do dono não encontrada em timeoperacao.rules.json')
const time = JSON.parse(timeOriginal.split(donoReal).join(dono))
// em quais órgãos do Nosso Time cada pessoa é membro (para entrar direto no órgão certo e trocar de órgão)
const membroNovo = "newData.parent().parent().parent().parent().child('instituicoes').child($inst).child('orgaos').child($org).child('membros').child($uid).child('ativo').val() === true"
const nossotimeOrgaos = {
  $uid: {
    '.read': ou(`auth.uid === $uid`, dono),
    $inst: { $org: { '.write': ou(dono, e(`auth.uid === $uid`, membroNovo)), '.validate': 'newData.isBoolean()' } },
  },
}
// aparelhos de cada pessoa para o alerta com a tela bloqueada (a função lê com acesso de servidor)
const pushTokens = { $uid: { '.read': `auth.uid === $uid`, $id: { '.write': `auth.uid === $uid`, '.validate': `newData.child('token').isString()` } } }
// robôs vigias (functions/vigias.js): registro de ações sensíveis e alertas. Só o servidor grava; só o dono lê.
const soDono = { '.read': dono, '.write': false }
// Central de conexões (dono 22/12): impressões das chaves e chaves dos órgãos. Nenhum app lê nem grava; só o servidor.
const nada = { '.read': false, '.write': false }
// dono 15/12: celular dos avisos dos robôs. Só o dono de verdade (e-mail confirmado) lê e grava; não deixa apagar
// (o aviso ficaria sem destino) nem gravar algo que não seja celular +55 DDD 9 NNNN-NNNN. O último aviso é do servidor.
const donoAvisos = {
  '.read': donoReal,
  whatsapp: { '.write': `${donoReal} && newData.exists()`, '.validate': "newData.isString() && newData.val().matches(/^\\+55[0-9]{2}9[0-9]{8}$/)" },
  ultimo: { '.write': false },
  $outro: { '.validate': false },
}
// senha de 6 dígitos (src/pin.ts nos 3 apps): cada pessoa lê e grava só a própria, valendo em todos os apps
// dono 14/12 ("Sim para o banco com senha"): a senha de 6 dígitos só é criada, trocada e conferida pelo servidor
// (função senhaSeis, functions/senha.js). O aparelho não lê o resumo nem grava nada; só vê se já tem senha (criado_em).
const pins = { $uid: { criado_em: { '.read': `auth != null && auth.uid === $uid` } } }
// Foto do perfil (dono 14/12, nos 4 apps; src/lib/fotoPerfil.tsx): quem entrou no app vê a foto de qualquer pessoa;
// só a própria pessoa grava ou tira a dela. Guarda só o endereço da foto no Storage (perfis/{uid}/...) e a hora.
const fotos = {
  '.read': logado,
  $uid: {
    '.write': `auth != null && auth.uid === $uid`,
    '.validate': "newData.hasChildren(['url', 'caminho', 'em'])",
    url: { '.validate': "newData.isString() && newData.val().length <= 1000 && newData.val().beginsWith('https://firebasestorage.googleapis.com/')" },
    caminho: { '.validate': "newData.isString() && newData.val().length <= 120 && newData.val().beginsWith('perfis/' + $uid + '/') && newData.val().matches(/^perfis\\/[A-Za-z0-9_-]+\\/[0-9]+\\.jpg$/)" },
    em: { '.validate': 'newData.val() === now' },
    $outro: { '.validate': false },
  },
}
// painel do jeito de cada um (ordem, maximizado, itens adicionados, espaços da Sala): só a própria pessoa (src/lib/meuPainel.ts)
const paineisDelegado = `root.child('paineis_delegados').child($uid).child(auth.uid).val() === true`
const paineis = { $uid: { '.read': `auth != null && (auth.uid === $uid || ${paineisDelegado} || ${dono})`, '.write': `auth != null && (auth.uid === $uid || ${dono})` } }
// Modelos de Comando (sugestão 4, 14/12): cada pessoa guarda os seus, por instituição e secretaria (src/lib/modelosComando.ts)
const modelosComando = {
  $uid: {
    '.read': `auth != null && (auth.uid === $uid || ${dono})`,
    '.write': `auth != null && (auth.uid === $uid || ${dono})`,
    $inst: { $org: { $id: {
      '.validate': "newData.hasChildren(['nome', 'titulo', 'nivel', 'formato', 'dias', 'hora', 'criado_em']) && newData.child('nome').isString() && newData.child('nome').val().length > 0 && newData.child('nome').val().length <= 40 && newData.child('titulo').isString() && newData.child('titulo').val().length <= 140 && newData.child('nivel').val().matches(/^(normal|media|urgente)$/) && newData.child('formato').val().matches(/^(simples|monitoramento|obra)$/) && newData.child('dias').isNumber() && newData.child('dias').val() >= 0 && newData.child('dias').val() <= 365 && newData.child('hora').val().matches(/^[0-2][0-9]:[0-5][0-9]$/)",
    } } },
  },
}
// Delegação (Bloco 1): o chefe dá acesso à própria tela a pessoas específicas; só o chefe ou o dono muda
const paineisDelegados = {
  $uid_chefe: {
    '.read': `auth != null && (auth.uid === $uid_chefe || ${dono})`,
    $uid_convidado: {
      '.read': `auth != null && auth.uid === $uid_convidado`,
      '.write': `auth != null && (auth.uid === $uid_chefe || ${dono})`,
      '.validate': 'newData.isBoolean()',
    },
  },
}
// Arquivo de Telas (Bloco 1): "remover" nunca apaga; envia para cá. Quem é dono da tela adiciona/restaura; só o dono apaga de vez
const paineisArquivo = {
  $uid: {
    '.read': `auth != null && (auth.uid === $uid || ${dono})`,
    $tela_id: {
      '.write': `auth != null && ((auth.uid === $uid && newData.exists()) || ${dono})`,
      '.validate': "newData.hasChildren(['titulo', 'removido_em', 'origem_painel'])",
    },
  },
}
// Suporte (pedido do dono 30/11): uma conversa por pessoa, em suporte/{uid} (dados) e suporte_msgs/{uid} (mensagens).
// Só a própria pessoa e o Time ADM (dono) leem. A pessoa escreve só como "usuario"; o dono responde como "adm".
const suporteChamado = {
  $uid: {
    '.read': ou(dono, `auth.uid === $uid`),
    '.write': ou(dono, e(`auth.uid === $uid`, `newData.child('de').val() === $uid`)),
    '.validate': `newData.hasChildren(['de', 'status', 'atualizado_em']) && (newData.child('status').val() === 'aberto' || newData.child('status').val() === 'fechado')`,
  },
}
const suporteMensagens = {
  $uid: {
    '.read': ou(dono, `auth.uid === $uid`),
    $mid: {
      '.write': ou(dono, e(`auth.uid === $uid`, `newData.child('autor').val() === 'usuario'`)),
      '.validate': `newData.hasChildren(['autor', 'texto', 'em']) && newData.child('texto').isString() && newData.child('texto').val().length > 0 && newData.child('texto').val().length <= 2000`,
    },
  },
}
const txt = (n) => ({ '.validate': `newData.isString() && newData.val().length <= ${n}` })
// Equipe do Time ADM. Convite: só o dono cria, revoga ou apaga; quem recebe só marca como usado ao entrar.
const convAdm = (k) => `root.child('timeadm_convites').child(newData.child('convite').val() + '').child('${k}')`
const timeadmAdmins = {
  '.read': donoReal,
  $uid: {
    '.read': ou(donoReal, `auth.uid === $uid`),
    '.write': ou(donoReal, e(
      `auth.uid === $uid`, '!data.exists()', `newData.child('ativo').val() === true`, `newData.child('convite').isString()`,
      `${convAdm('usado')}.val() !== true`, `${convAdm('revogado')}.val() !== true`, `${convAdm('expira_em')}.val() > now`,
      `newData.parent().parent().child('timeadm_convites').child(newData.child('convite').val() + '').child('usado_por').val() === auth.uid`,
    )),
    '.validate': `newData.hasChildren(['nome', 'ativo', 'desde']) && newData.child('nome').isString() && newData.child('ativo').isBoolean()`,
  },
}
const usoAdm = e(logado, 'data.parent().exists()', `data.parent().child('usado').val() !== true`, `data.parent().child('revogado').val() !== true`,
  `data.parent().child('expira_em').val() > now`, `newData.parent().parent().parent().child('timeadm_admins').child(auth.uid).child('convite').val() === $hash`)
const timeadmConvites = {
  '.read': donoReal,
  $hash: {
    '.write': donoReal,
    usado: { '.write': e(usoAdm, 'newData.val() === true') },
    usado_por: { '.write': e(usoAdm, 'newData.val() === auth.uid') },
    usado_em: { '.write': e(usoAdm, 'newData.isNumber()') },
  },
}
// Extensões por cliente (Bloco 1): só o dono (Time ADM) grava; o Gabinete lê os índices do próprio cliente
const instituicoesExtensoes = {
  $inst: {
    indices_mensais: {
      $ano_mes: { '.read': ou(gabInst, dono), '.write': dono },
    },
    aniversariantes: {
      '.read': logado,
      $mm_dd: { '.write': dono },
    },
    consumo_ia: { '.read': dono, '.write': dono },
    // Central de conexões (dono 22/12): dados que outro sistema mandou pela chave guardada no Time ADM. Só o servidor grava.
    conexoes: { '.read': ou(gabInst, dono), '.write': false },
    // Dono 27/12: o quadro do dado recebido, na página escolhida no Time ADM, já sem dado pessoal. Cada secretaria lê só o que foi
    // marcado para ela (os chefes e o gabinete dela, não o Servidor); o Gabinete do Prefeito ou Governador lê todos.
    dados_recebidos: {
      '.read': ou(gabInst, dono),
      '.write': false,
      $org: { '.read': e(logado, `${membroDe('$org')}.child('ativo').val() === true`, `${membroDe('$org')}.child('tipo').val() !== 'setor'`) },
    },
    // B3-20: análises da IA dos Dados públicos (só o servidor grava). Tudo junto ("todas") só o Gabinete/dono lê;
    // a análise de uma área (educacao, saude...) qualquer membro logado lê (os chefes daquela secretaria).
    analises_ia: {
      todas: { '.read': ou(gabInst, dono) },
      $escopo: { '.read': logado },
    },
    // quem já abriu a análise de cada quadro (libera a "Reunião com o time de técnicos"): cada um marca só o seu
    analises_vistas: { $uid: { '.read': 'auth != null && auth.uid === $uid', $chave: { '.write': 'auth != null && auth.uid === $uid', '.validate': 'newData.isNumber()' } } },
    // dono 21/12: apresentação especial da reunião com o time de técnicos, salva por chefe (só a própria pessoa lê e grava)
    apresentacoes: { $uid: { '.read': 'auth != null && auth.uid === $uid', $id: { '.write': 'auth != null && auth.uid === $uid', '.validate': "!newData.exists() || (newData.child('em').isNumber() && newData.child('nome').isString() && newData.child('nome').val().length <= 200 && newData.child('quadro').isString())" } } },
    // dados públicos coletados pelo motor de coleta (functions/coleta.js, Bloco 1): só o servidor grava
    indicadores: { '.read': logado },
    // Modelo A dos dados públicos (dono 23/12): leitura pronta e história dos valores (functions/leitura.js), só o servidor grava
    indicadores_leitura: { '.read': logado },
    indicadores_historico: { '.read': logado },
    // 28/12: os mesmos dados públicos, de cada município do estado (functions/municipios.js); só o servidor grava
    municipios: { '.read': logado },
    // "o que mudou desde a sua última visita": os números que a pessoa viu em cada quadro; cada um lê e grava só os seus
    visitas_dados: { $uid: { '.read': 'auth != null && auth.uid === $uid', $quadro: { '.write': 'auth != null && auth.uid === $uid', '.validate': "$quadro.matches(/^[a-z0-9_]{1,60}$/) && newData.child('dia').isString() && newData.child('dia').val().length <= 10",
      dia: {}, v: { $id: { '.validate': 'newData.isNumber()' } }, ant: { dia: { '.validate': 'newData.isString() && newData.val().length <= 10' }, v: { $id: { '.validate': 'newData.isNumber()' } }, $outro: { '.validate': false } }, $outro: { '.validate': false } } } },
    // "A cobrança deu resultado?" (dono 23/12): cada um registra e vê só as próprias cobranças; não apaga (encerrar grava
    // encerrada_em) nem troca o número cobrado. O resultado é conta do servidor (functions/porque.js).
    cobrancas_dados: { $uid: { '.read': 'auth != null && auth.uid === $uid', $item: { '.write': 'auth != null && auth.uid === $uid && newData.exists()',
      '.validate': "$item.length <= 60 && newData.hasChildren(['quadro', 'numero', 'nome', 'v0', 'dia', 'em']) && (!data.exists() || (newData.child('quadro').val() === data.child('quadro').val() && newData.child('numero').val() === data.child('numero').val() && newData.child('v0').val() === data.child('v0').val() && newData.child('dia').val() === data.child('dia').val()))",
      quadro: { '.validate': 'newData.isString() && newData.val().matches(/^[a-z0-9_]{1,60}$/)' }, numero: { '.validate': 'newData.isString() && newData.val().matches(/^[a-z0-9_]{1,60}$/)' },
      nome: { '.validate': 'newData.isString() && newData.val().length <= 160' }, nome_quadro: { '.validate': 'newData.isString() && newData.val().length <= 160' }, mostra0: { '.validate': 'newData.isString() && newData.val().length <= 40' },
      v0: { '.validate': 'newData.isNumber()' }, dia: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)' }, em: { '.validate': 'newData.isNumber()' }, prazo: { '.validate': 'newData.isNumber()' },
      quem: { '.validate': 'newData.isString() && newData.val().length <= 120' }, org: { '.validate': 'newData.isString() && newData.val().length <= 80' }, encerrada_em: { '.validate': 'newData.isNumber()' }, $outro: { '.validate': false } } } },
    cobrancas_resultado: { $uid: { '.read': 'auth != null && auth.uid === $uid' } },
    // Sugestão 22 (dono 14/12): metas da Prefeitura em cima dos dados públicos, uma por indicador. Todos que veem os Dados leem.
    // Prefeito, Vice, super secretaria e o dono põem metas de todas as pastas (dono 27/12: o Gabinete do Prefeito deixou de pôr); o Secretário só da pasta
    // dele (org = a secretaria dele, em nucleos/{uid}/org) e não mexe na meta de outra pasta. Nunca se apaga: "tirar" grava tirada_em.
    metas: {
      '.read': logado,
      $id: {
        '.write': `newData.exists() && $id.matches(/^[a-z0-9_]{1,60}$/) && (${criaMetaInst} || (${logado} && ${NI}.isString() && ${NI}.val().length <= 80 && ${NI}.val().matches(/^[A-Za-z0-9_-]+$/) && ${membroDe(`${NI}.val()`)}.child('ativo').val() === true && ${membroDe(`${NI}.val()`)}.child('tipo').val() === 'secretario' && newData.child('org').val() === ${NI}.val() && (!data.exists() || data.child('org').val() === ${NI}.val())))`,
        '.validate': "newData.hasChildren(['meta', 'ate', 'base', 'desde', 'por', 'em']) && newData.child('meta').isNumber() && newData.child('base').isNumber() && newData.child('ate').isNumber() && newData.child('ate').val() >= 2024 && newData.child('ate').val() <= 2040 && newData.child('desde').isNumber() && newData.child('em').isNumber() && newData.child('por').val() === auth.uid && (!newData.child('org').exists() || (newData.child('org').isString() && newData.child('org').val().length <= 80)) && (!newData.child('tirada_em').exists() || newData.child('tirada_em').isNumber())",
        $outro: { '.validate': "$outro === 'meta' || $outro === 'ate' || $outro === 'base' || $outro === 'desde' || $outro === 'por' || $outro === 'em' || $outro === 'org' || $outro === 'tirada_em'" },
      },
    },
    // B1-07 alertas de recursos recebidos: só o servidor cria; cada pessoa marca "ciente" só em nome próprio
    alertas_recursos: {
      '.read': logado,
      $id: {
        cientes: {
          $uid: { '.write': 'auth != null && auth.uid === $uid', '.validate': "newData.hasChildren(['em']) && newData.child('em').isNumber()" },
        },
      },
    },
    // B1-09 alertas de saúde (doença acima da média): mesma regra
    alertas_saude: {
      '.read': logado,
      $id: {
        cientes: {
          $uid: { '.write': 'auth != null && auth.uid === $uid', '.validate': "newData.hasChildren(['em']) && newData.child('em').isNumber()" },
        },
      },
    },
    // config/ia_ativa: false = Modelo Standard (zero IA); true = Modelo Pro. Só o dono liga ou desliga
    config: { '.read': logado, ia_ativa: { '.write': dono, '.validate': 'newData.isBoolean()' } },
  },
}
// Sentinela (11/12): cada app anota sozinho os erros que acontecem no aparelho das pessoas (src/lib/sentinela.ts).
// Qualquer pessoa logada só CRIA (nunca muda nem apaga); só o dono lê. Sem nome nem e-mail: app, tela, órgão, versão, mensagem.
const errosApps = {
  '.read': dono,
  $dia: {
    '.validate': "$dia.matches(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/)",
    $id: {
      '.write': e(logado, '!data.exists()'),
      '.validate': "newData.hasChildren(['app', 'tipo', 'em', 'msg'])",
      app: { '.validate': "newData.val() === 'NT' || newData.val() === 'OP' || newData.val() === 'ADM'" },
      tipo: txt(12), msg: txt(300), tela: txt(80), pilha: txt(600), org: txt(60), versao: txt(40), aparelho: txt(12),
      em: { '.validate': 'newData.val() === now' },
      $outro: { '.validate': false },
    },
  },
}
// dono 27/12: aceite do termo de uso (src/termo). Cada pessoa grava só o próprio aceite, uma vez por versão, com a hora do servidor;
// ninguém muda nem apaga depois. No "Entrar como" (marca espelho na entrada) ninguém aceita por ninguém. Só o dono e a equipe leem tudo.
const semEspelho = 'auth.token.espelho == null'
const termoAceites = {
  '.read': dono,
  $uid: {
    '.read': `auth.uid === $uid`,
    $versao: {
      '.write': `auth != null && auth.uid === $uid && ${semEspelho} && !data.exists() && newData.exists()`,
      '.validate': "$versao.matches(/^v[0-9]+_[0-9]+$/) && newData.hasChildren(['versao', 'em', 'app', 'aparelho', 'leu_tudo'])",
      versao: { '.validate': "newData.isString() && newData.val().matches(/^[0-9]+\\.[0-9]+$/)" },
      em: { '.validate': 'newData.val() === now' },
      app: { '.validate': "newData.isString() && newData.val().matches(/^(nossotime|timeemcampo|timeadm)$/)" },
      aparelho: { '.validate': "newData.isString() && newData.val().matches(/^(celular|tablet|computador)$/)" },
      leu_tudo: { '.validate': 'newData.isBoolean()' },
      $outro: { '.validate': false },
    },
  },
}
// o que a pessoa respondeu no aviso antes de cada permissão do aparelho (a última resposta de cada uma)
const termoPermissoes = {
  '.read': dono,
  $uid: {
    '.read': `auth.uid === $uid`,
    $app: {
      $tipo: {
        '.write': `auth != null && auth.uid === $uid && ${semEspelho}`,
        '.validate': "$app.matches(/^(nossotime|timeemcampo|timeadm)$/) && $tipo.matches(/^(microfone|camera|localizacao|notificacoes|tela|ditado)$/) && newData.hasChildren(['versao', 'resposta', 'em'])",
        versao: { '.validate': 'newData.isString() && newData.val().length <= 10' },
        resposta: { '.validate': "newData.isString() && newData.val().matches(/^(permitiu|negou|agora_nao)$/)" },
        em: { '.validate': 'newData.val() === now' },
        $outro: { '.validate': false },
      },
    },
  },
}
const tudo = { rules: { ...time.rules, timeadm_admins: timeadmAdmins, timeadm_convites: timeadmConvites, instituicoes: nossoTime, nossotime_orgaos: nossotimeOrgaos, push_tokens: pushTokens, auditoria: soDono, seguranca: soDono, pins, fotos, paineis, modelos_comando: modelosComando, paineis_delegados: paineisDelegados, paineis_arquivo: paineisArquivo, instituicoes_extensoes: instituicoesExtensoes, suporte: { '.read': dono, ...suporteChamado }, suporte_msgs: suporteMensagens, erros_apps: errosApps, erros_resumo: soDono, robo_avisados: soDono, dono_avisos: donoAvisos, conexoes: { '.read': dono, '.write': false, '.indexOn': ['sentido'] }, conexoes_registro: soDono, conexoes_eventos: soDono, conexoes_barradas: soDono, conexoes_chaves: nada, conexoes_privado: nada, conexoes_segredos: nada, termo_aceites: termoAceites, termo_permissoes: termoPermissoes } }
writeFileSync(new URL('../firebase/database.rules.json', import.meta.url), JSON.stringify(tudo, null, 2) + '\n')
console.log('firebase/database.rules.json gerado (Time em Campo + Nosso Time).')
