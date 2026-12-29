import { MODOS, modoDe } from './salaVideo'
import type { ModoReuniao } from './modelo'
import { apagarAberto, criarAberto, PRIORIDADES, resolverAberto, type Prioridade } from './abertos'
import { criarAnotacao } from './anotacoes'
import { ativarAlertas, prefs } from './alertas'
import { TEMAS, usarTema } from './banco'
import { darCiencia } from './ciencia'
import {
  aceitarApoio, adicionarApoio, cancelarItem, cobrancasPendentes, cobrar, comentar, concluirParte, criarReuniao, decidirEtapas, decidirPrazo, editarItem, encerrarFerias, enviarMensagem, excluirItem, excluirReuniao, fecharItem, iniciarItem,
  monitorar, mudarReuniao, pedirEtapas, pedirPrazo, reabrirItem, remarcarReuniao, recusarApoio, registrar, registrarEntrega, rejeitarItem, repassarItem, responderReuniao, salvarFerias, verCobranca, type AcaoTimi, type ComandoMontado,
} from './dados'
import { ESTILOS_FONE, escolherEstiloFone, lerEstiloFone, type EstiloFone } from './estiloFone'
import { fimDia, inicioDia } from './ferias'
import { MODELOS_AVISO, guardarModeloAviso, lerModeloAviso, type ModeloAviso } from './fixados'
import { ORG } from './firebase'
import { apagaProjeto, atrasado, cartao, cobreiDesde, fechaOComando, hojeOuAtrasado, doCampo, ehNucleo, ehResponsavel, encerraProjeto, etapasQueFaltam, fechado, NIVEIS, paraCampo, podeIniciarChat, podeMarcar, acimaDe, quando, soAcompanha, temResponsavel, type Formato, type Item, type Membro, type Nivel } from './modelo'
import { contaEtapas } from './etapas'
import { etapasDoTexto, lerPedidas } from './pedirEtapas'
import { reverPrimeiroUso } from './primeiroUso'
import type { VidaTimi } from './timi'

/*
 * O que o Timi faz pela pessoa (dono 26/12 23h26: "ele tem que saber enviar, fazer um formulário antes, saber todas as configurações do app").
 * A IA só diz QUAL ação e com que dados. Aqui vira um formulário pronto na conversa; nada acontece antes de a pessoa tocar no botão dele.
 * Cada ação usa a mesma função e a mesma regra de quem pode do botão da tela: o Timi nunca pode mais do que a pessoa.
 */
export type Campo = { k: string; nome: string; /** anexo: foto ou PDF, como o botão de anexo da tela */ tipo: 'texto' | 'longo' | 'data' | 'dia' | 'pessoa' | 'pessoas' | 'escolha' | 'anexo'; valor: string; opcoes?: [string, string][]; pessoas?: Pessoa[]; /** dono 27/12 22h28: quem está acima aparece na busca só para o aviso */ acima?: Pessoa[]; /** o aviso é o do chat */ acimaChat?: boolean; opcional?: boolean; /** o que a linha diz enquanto está vazia, no lugar de "Sem" */ vazio?: string; /** escolha entre as pessoas já marcadas; some quando há só uma */ dasMarcadas?: boolean }
export type Ficha = { /** a ação que montou este formulário: "não, o mutirão" troca o cartão */ acao?: AcaoTimi; nome: string; titulo: string; alvos?: string[]; aviso?: string; campos: Campo[]; botao: string; senha?: string; /** arquivos: os anexos escolhidos no formulário */ fazer: (v: Record<string, string>, arquivos?: File[]) => Promise<{ diz: string; itens?: string[] }> }
export type Pessoa = Membro & { org?: string; org_nome?: string }
export type Envio = { formato: Formato; nivel: Nivel; titulo: string; descricao: string; prazo: number; destinos: string[]; responsavel: string; local: string; arquivos: File[] }
export type ComQuemAge = { eu: Membro; vida: VidaTimi; veTudo: boolean; adm: boolean; possiveis: Pessoa[]; /** dono 27/12 22h28: quem está acima (não recebe demanda de quem está abaixo) */ acima?: Pessoa[]; nomeTipo: string; arquivos: File[]; /** o Timi do celular: ao criar, o formulário também tem a linha do anexo (dono 28/12) */ celular?: boolean; ir: (h: string) => void; criar: (e: Envio) => Promise<string> }

const ids = (v: string) => v.split(',').filter(Boolean)
const nomes = (l: { nome: string }[]) => l.map((m) => m.nome).join(', ')
const texto = (nome: string, valor = '', opcional = false): Campo => ({ k: 'texto', nome, tipo: 'longo', valor, opcional })
/** Dono 27/12: o Timi fecha do jeito da tela; onde a tela tem anexo, o formulário dele também tem (mesmo nome, mesma regra). */
const anexo = (nome: string, vazio?: string): Campo => ({ k: 'anexo', nome, tipo: 'anexo', valor: '', opcional: true, vazio })
/** Dono 27/12: meta e projeto do Plano da gestão não se fecham pelo Timi ("é coisa de gestão, em tela grande"); ele só avisa. */
export const NO_PLANO = 'é do Plano da gestão: isso se faz na tela grande, na Central'
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios.replace('#', String(n)))

/** O que a pessoa pode em cada cartão: a mesma conta dos botões de src/telas/ItemTela.tsx. */
export function direitos(i: Item, eu: Membro, veTudo: boolean, adm: boolean) {
  const soVe = soAcompanha(i, eu.id), souPart = Boolean(i.participantes?.[eu.id]) && !soVe, souCriador = i.criador === eu.id, aberto = !fechado(i)
  const pode = souPart || souCriador || veTudo || adm, podeGerir = souCriador || (veTudo && !eu.visita) || adm, fora = Boolean(i.org && i.org !== ORG)
  const soChefe = i.formato !== 'simples' && !encerraProjeto(i, eu, veTudo || adm), comResp = (i.formato === 'simples' || Boolean(i.pct_parte)) && temResponsavel(i)
  const fecha = aberto && pode && !soChefe && (i.formato === 'simples' ? fechaOComando(i, eu.id) : comResp ? souCriador || ehResponsavel(i, eu.id) || veTudo : souPart || souCriador) && (podeGerir || !etapasQueFaltam(i))
  return { soVe, souPart, souCriador, aberto, pode, podeGerir, fora, fecha,
    parte: aberto && pode && i.formato === 'simples' && comResp && souPart && !ehResponsavel(i, eu.id) && !i.participantes?.[eu.id]?.concluiu,
    encerra: aberto && !soChefe && (podeGerir || (pode && (souPart || souCriador))) && (!i.plano || apagaProjeto(i, eu.id)) }
}
type Direitos = ReturnType<typeof direitos>
/** Por que esta ação não cabe neste cartão. Vazio = pode. */
function impede(acao: string, i: Item, d: Direitos, eu: Membro, veTudo: boolean): string {
  if (acao === 'reabrir') return d.aberto ? 'ainda está aberto' : d.souPart || d.souCriador ? '' : 'só quem está nele reabre'
  if (acao === 'excluir' && i.plano) return NO_PLANO
  if (acao === 'excluir') return d.fora ? 'está em outra secretaria' : d.souCriador || (eu.dono && veTudo) ? '' : 'só quem criou exclui'
  if (!d.aberto && acao !== 'comentar') return 'já está fechado'
  if (acao === 'cobrar') return d.fora ? (d.souCriador ? '' : 'só quem mandou cobra') : !((d.pode && veTudo) || (d.souCriador && ehNucleo(eu.tipo))) ? 'cobrar é só do chefe ou de quem mandou' : atrasado(i) || (d.souCriador && hojeOuAtrasado(i)) || eu.visita ? '' : 'ainda está no prazo'
  if (acao === 'comentar') return (d.fora ? d.souCriador : d.pode || d.soVe) ? '' : 'você não está nele'
  if (d.fora) return 'está em outra secretaria: abra o cartão'
  if (acao === 'prazo') return d.podeGerir || (d.souPart && !i.pedido_prazo) ? '' : d.souPart ? 'já tem um pedido de prazo esperando resposta' : 'você não está nele'
  if (acao === 'editar') return d.podeGerir ? '' : 'só quem mandou ou o chefe edita'
  if (['concluir', 'encerrar', 'excluir'].includes(acao) && i.plano) return NO_PLANO
  if (acao === 'concluir') return d.fecha || d.parte ? '' : d.souPart && !d.podeGerir && etapasQueFaltam(i) ? 'ainda tem etapa para fazer: abra o cartão e conclua cada uma' : i.formato === 'simples' ? 'quem fecha é quem recebeu o comando; você pode cobrar ou comentar' : 'quem fecha é o responsável ou o chefe'
  if (acao === 'encerrar') return d.encerra ? '' : 'só quem mandou ou o chefe encerra'
  if (acao === 'ciencia') return !d.souPart || d.souCriador ? 'não foi mandado para você' : i.ciencias?.[eu.id] ? 'você já deu ciência' : ''
  if (acao === 'iniciar') return !d.souPart ? 'não está com você' : i.iniciado_em || i.status !== 'aberto' ? 'já começou' : ''
  if (acao === 'registrar') return d.pode && i.formato !== 'simples' && !i.etapas ? '' : i.formato === 'simples' ? 'é um comando simples: comente ou conclua' : 'este anda pelas etapas: abra o cartão e marque a etapa'
  if (acao === 'passar') return d.podeGerir || d.souPart ? '' : 'você não está nele'
  if (acao === 'apoio') return d.pode && (d.souPart || d.souCriador) ? '' : 'você não está nele'
  if (acao === 'aceitar_apoio' || acao === 'recusar_apoio') return d.souPart && i.participantes?.[eu.id]?.papel === 'apoio' && i.participantes[eu.id].aceito == null ? '' : 'não há pedido de apoio esperando você'
  if (acao === 'aprovar_prazo' || acao === 'negar_prazo') return !i.pedido_prazo ? 'não há pedido de prazo' : d.podeGerir ? '' : 'só quem mandou ou o chefe decide'
  if (acao === 'pedir_etapas') return i.formato !== 'simples' || contaEtapas(i.etapas).total ? 'já anda por etapas' : i.pedido_etapas ? 'já tem um pedido de etapas esperando resposta' : d.podeGerir ? 'foi você quem mandou ou você é o chefe: não precisa pedir' : !d.souPart ? 'não está com você' : i.participantes?.[eu.id]?.papel === 'apoio' && i.participantes[eu.id].aceito == null ? 'responda antes ao pedido de apoio' : ''
  if (acao === 'aprovar_etapas' || acao === 'negar_etapas') return !i.pedido_etapas ? 'não há pedido de etapas' : d.podeGerir ? '' : 'só quem mandou ou o chefe decide'
  if (acao === 'monitorar' || acao === 'nao_monitorar') return !veTudo || d.souCriador ? 'você já acompanha o que criou' : Boolean(i.monitores?.[eu.id]) === (acao === 'monitorar') ? 'já está assim' : ''
  return ''
}
/** Para o agente de regras: a mesma regra dos botões, antes de escolher o cartão. */
export const podeFazer = (acao: string, i: Item, eu: Membro, veTudo: boolean, adm: boolean) => !impede(acao, i, direitos(i, eu, veTudo, adm), eu, veTudo)
type AcaoItem = { nome: string; botao: string; feito: string; senha?: boolean; campos?: (a: AcaoTimi, i: Item, d: Direitos, c: ComQuemAge) => Campo[]; faz: (i: Item, v: Record<string, string>, d: Direitos, c: ComQuemAge) => Promise<unknown> }
const chefe = (c: ComQuemAge) => c.veTudo || c.adm
/** A equipe daqui e, para o topo, as pessoas de todas as secretarias (dono 27/12 17h14). No projeto que mora em outra pasta, só quem já é de lá decide. */
const gente = (c: ComQuemAge, i: Item): Pessoa[] => (i.org ? [] : [...c.vida.membros, ...c.possiveis.filter((m) => !c.vida.membros.some((x) => x.id === m.id))])
/** Dono 27/12 22h28: quem está acima de quem passa ou pede apoio aparece na busca, mas não recebe (o toque mostra o aviso). */
const acimaDePassar = (c: ComQuemAge, i: Item) => acimaDe(gente(c, i), c.eu, (m) => (ehNucleo(c.eu.tipo) || m.tipo === 'setor') && podeMarcar(c.eu, m)).filter((m) => !i.participantes?.[m.id])
const alvosDePassar = (c: ComQuemAge, i: Item) => gente(c, i).filter((m) => m.ativo && !i.participantes?.[m.id] && (ehNucleo(c.eu.tipo) || m.tipo === 'setor') && podeMarcar(c.eu, m))
const NOS_CARTOES: Record<string, AcaoItem> = {
  cobrar: { nome: 'Cobrança', botao: 'Enviar cobrança', feito: 'Cobrança enviada', campos: (a, i) => [texto('Mensagem', a.descricao || (a.itens.length > 1 ? 'Preciso da posição deste comando hoje.' : `Preciso da posição de "${i.titulo}" hoje.`))], faz: (i, v, _d, c) => cobrar(i, c.eu, v.texto) },
  prazo: { nome: 'Novo prazo', botao: 'Salvar prazo', feito: 'Prazo resolvido', campos: (a, i) => [{ k: 'prazo', nome: 'Novo prazo', tipo: 'data', valor: paraCampo(a.prazo || i.prazo) }, texto('Motivo', a.descricao)],
    faz: (i, v, d, c) => (d.podeGerir ? editarItem(i, c.eu, { prazo: doCampo(v.prazo) }, v.texto) : pedirPrazo(i, c.eu, doCampo(v.prazo), v.texto)) },
  editar: { nome: 'Editar', botao: 'Salvar', feito: 'Mudança salva', campos: (a, i) => [{ k: 'titulo', nome: 'Assunto', tipo: 'texto', valor: a.titulo || i.titulo }, { k: 'nivel', nome: 'Urgência', tipo: 'escolha', valor: a.valor === 'nivel' ? a.nivel : i.nivel, opcoes: NIVEIS.map((n) => [n.n, n.nome]) }, texto('Motivo da mudança', a.descricao)],
    faz: (i, v, _d, c) => editarItem(i, c.eu, { titulo: v.titulo.trim(), nivel: v.nivel as Nivel }, v.texto) },
  concluir: { nome: 'Concluir', botao: 'Concluir', feito: 'Concluído', campos: (a, _i, d) => (d.fecha ? [texto('Como foi resolvido', a.descricao), anexo('Anexo')] : [texto('Justificativa', a.descricao), anexo('Foto')]), faz: (i, v, d, c) => (d.fecha ? fecharItem(i, c.eu, v.texto, c.arquivos, chefe(c)) : concluirParte(i, c.eu, v.texto, c.arquivos)) },
  encerrar: { nome: 'Encerrar sem resolver', botao: 'Encerrar', feito: 'Encerrado', campos: (a) => [texto('Por que não vai ser feito', a.descricao)], faz: (i, v, d, c) => (d.podeGerir ? cancelarItem(i, c.eu, v.texto) : rejeitarItem(i, c.eu, v.texto, chefe(c))) },
  ciencia: { nome: 'Dar ciência', botao: 'Dar ciência', feito: 'Ciência dada', faz: (i, _v, _d, c) => darCiencia(c.eu, [i.id]) },
  iniciar: { nome: 'Iniciar', botao: 'Iniciar', feito: 'Iniciado', faz: (i, _v, _d, c) => iniciarItem(i, c.eu) },
  comentar: { nome: 'Comentário', botao: 'Comentar', feito: 'Comentário enviado', campos: (a) => [texto('Comentário', a.descricao)], faz: (i, v, d, c) => (d.fora ? registrar(i, c.eu, { tipo: 'comentario', texto: v.texto }, {}, i.org) : comentar(i, c.eu, v.texto)) },
  registrar: { nome: 'Registrar o que foi feito', botao: 'Registrar', feito: 'Registrado', campos: (a) => [texto('O que foi feito', a.descricao), anexo('Anexo')], faz: (i, v, _d, c) => registrarEntrega(i, c.eu, v.texto, c.arquivos) },
  passar: { nome: 'Passar para outra pessoa', botao: 'Passar', feito: 'Repassado', campos: (a, i, _d, c) => { const p = alvosDePassar(c, i); return [{ k: 'pessoa', nome: 'Para', tipo: 'pessoa', valor: a.pessoas.find((x) => p.some((m) => m.id === x)) ?? '', pessoas: p, acima: acimaDePassar(c, i) }, texto('Motivo', a.descricao)] },
    faz: async (i, v, d, c) => { const para = gente(c, i).find((m) => m.id === v.pessoa); if (!para) throw new Error('Escolha para quem vai.'); await repassarItem(i, c.eu, d.souPart ? c.eu.id : (Object.entries(i.participantes ?? {}).find(([, p]) => p.papel === 'destino')?.[0] ?? ''), para, v.texto) } },
  apoio: { nome: 'Pedir apoio', botao: 'Pedir apoio', feito: 'Apoio pedido', campos: (a, i, _d, c) => { const p = alvosDePassar(c, i).filter((m) => m.id !== i.criador); return [{ k: 'pessoas', nome: 'Quem ajuda', tipo: 'pessoas', valor: a.pessoas.filter((x) => p.some((m) => m.id === x)).join(), pessoas: p, acima: acimaDePassar(c, i) }] },
    faz: (i, v, _d, c) => adicionarApoio(i, c.eu, gente(c, i).filter((m) => ids(v.pessoas).includes(m.id))) },
  aceitar_apoio: { nome: 'Aceitar apoio', botao: 'Aceitar', feito: 'Apoio aceito', faz: (i, _v, _d, c) => aceitarApoio(i, c.eu) },
  recusar_apoio: { nome: 'Recusar apoio', botao: 'Recusar', feito: 'Apoio recusado', campos: (a) => [texto('Motivo', a.descricao)], faz: (i, v, _d, c) => recusarApoio(i, c.eu, v.texto) },
  aprovar_prazo: { nome: 'Aprovar novo prazo', botao: 'Aprovar', feito: 'Prazo aprovado', campos: (a) => [texto('Recado', a.descricao, true)], faz: (i, v, _d, c) => decidirPrazo(i, c.eu, true, v.texto) },
  negar_prazo: { nome: 'Negar novo prazo', botao: 'Negar', feito: 'Pedido negado', campos: (a) => [texto('Motivo', a.descricao)], faz: (i, v, _d, c) => decidirPrazo(i, c.eu, false, v.texto) },
  pedir_etapas: { nome: 'Pedir para fazer em etapas', botao: 'Enviar pedido', feito: 'Pedido de etapas enviado', campos: (a) => [texto('Etapas, uma em cada linha', etapasDoTexto(a.descricao ?? '').map((e) => e.texto).join('\n'))], faz: (i, v, _d, c) => pedirEtapas(i, c.eu, etapasDoTexto(v.texto)) },
  aprovar_etapas: { nome: 'Aprovar as etapas', botao: 'Aprovar', feito: 'Etapas aprovadas', campos: (a) => [texto('Recado', a.descricao, true)], faz: (i, v, _d, c) => decidirEtapas(i, c.eu, true, v.texto) },
  negar_etapas: { nome: 'Negar as etapas', botao: 'Negar', feito: 'Pedido negado', campos: (a) => [texto('Motivo', a.descricao)], faz: (i, v, _d, c) => decidirEtapas(i, c.eu, false, v.texto) },
  monitorar: { nome: 'Monitorar', botao: 'Monitorar', feito: 'Você está monitorando', faz: (i, _v, _d, c) => monitorar(i, c.eu, true) },
  nao_monitorar: { nome: 'Deixar de monitorar', botao: 'Deixar de monitorar', feito: 'Você não monitora mais', faz: (i, _v, _d, c) => monitorar(i, c.eu, false) },
  reabrir: { nome: 'Reabrir', botao: 'Reabrir', feito: 'Reaberto', faz: (i, _v, _d, c) => reabrirItem(i, c.eu) },
  excluir: { nome: 'Excluir', botao: 'Excluir', feito: 'Foi para a lixeira', senha: true, faz: (i) => excluirItem(i) },
}
/** Os textos do campo "responder cobrança" e das ações de um toque também passam por aqui: uma resposta para cada cartão. */
function fichaDeCartoes(a: AcaoTimi, c: ComQuemAge): Ficha | string {
  const def = NOS_CARTOES[a.acao], itens = a.itens.map((id) => c.vida.itens.find((i) => i.id === id)).filter((i): i is Item => Boolean(i))
  if (!itens.length) return 'Não achei esse cartão. Diga o nome dele.'
  const olha = itens.map((i) => { const d = direitos(i, c.eu, c.veTudo, c.adm); return { i, d, nao: impede(a.acao, i, d, c.eu, c.veTudo) } }), podem = olha.filter((x) => !x.nao), nao = olha.filter((x) => x.nao)
  const motivos = nao.map((x) => `"${x.i.titulo}": ${x.nao}.`).join('\n')
  if (!podem.length) return `Não dá para fazer isso agora.\n${motivos}`
  // ninguém aprova sem ler: o formulário mostra as etapas pedidas (por isso aprovar tem o Recado: ação sem campo faz na hora, sem formulário)
  const pedidas = /^(?:aprovar|negar)_etapas$/.test(a.acao) ? podem.slice(0, 20).map((x) => (podem.length > 1 ? `${x.i.titulo}:\n` : '') + lerPedidas(x.i.pedido_etapas).map((e, k) => `${k + 1}. ${e.texto}${e.prazo ? ` (até ${new Date(e.prazo).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })})` : ''}`).join('\n')).join('\n') : ''
  const l = podem.slice(0, 20), pede = a.acao === 'prazo' && !l[0].d.podeGerir, i0 = l[0].i
  const nome = pede ? 'Pedir mais prazo' : a.acao === 'concluir' ? (!l[0].d.fecha ? 'Concluir minha parte' : i0.formato === 'simples' ? 'Fechar como resolvido' : 'Concluir o monitoramento') : def.nome
  return { nome, titulo: l.length === 1 ? l[0].i.titulo : `${l.length} cartões`, alvos: l.length > 1 ? l.map((x) => x.i.titulo) : undefined, aviso: [pedidas, motivos ? `Ficam de fora:\n${motivos}` : ''].filter(Boolean).join('\n') || undefined,
    campos: def.campos?.(a, l[0].i, l[0].d, c) ?? [], botao: pede ? 'Enviar pedido' : a.acao === 'concluir' && l[0].d.fecha ? 'Fechar' : def.botao, senha: def.senha ? `Excluir ${plural(l.length, `"${l[0].i.titulo}"`, '# cartões')}. Vai para a lixeira e o ADM pode restaurar em até 30 dias.` : undefined,
    fazer: async (v, arquivos) => { const cc = arquivos ? { ...c, arquivos } : c; let n = 0; for (const x of l) { try { await def.faz(x.i, v, x.d, cc); n++ } catch (e) { if (!n) throw e; return { diz: `${def.feito} em ${n} de ${l.length}. Parou em "${x.i.titulo}": ${(e as Error).message}` } } } return { diz: `${pede ? 'Pedido de prazo enviado' : def.feito}: ${plural(l.length, l[0].i.titulo, '# cartões')}.` } } }
}

function fichaDeReuniao(a: AcaoTimi, c: ComQuemAge): Ficha | string {
  const r = c.vida.reunioes.find((x) => x.id === a.itens[0])
  if (!r) return 'Não achei essa reunião. Diga o assunto ou o dia.'
  const meu = r.participantes?.[c.eu.id], dona = r.criador === c.eu.id || c.adm, base = { titulo: r.assunto, aviso: undefined }
  if (r.status === 'encerrada') return 'Essa reunião já foi encerrada.'
  if (a.acao === 'reuniao_aceitar') return meu ? { ...base, nome: 'Reunião', botao: cartao(r) === 'vermelho' ? 'Dar ciência' : 'Aceitar', campos: [], fazer: async () => { await responderReuniao(r.id, c.eu, cartao(r) === 'vermelho' ? 'ciente' : 'aceito'); return { diz: `Presença confirmada: ${r.assunto}, ${quando(r.quando)}.` } } } : 'Você não foi chamado para essa reunião.'
  if (a.acao === 'reuniao_recusar') return !meu ? 'Você não foi chamado para essa reunião.' : cartao(r) === 'vermelho' ? 'É convocação do Secretário: só dá para dar ciência.' : { ...base, nome: 'Recusar reunião', botao: 'Recusar', campos: [texto('Motivo', a.descricao)], fazer: async (v) => { await responderReuniao(r.id, c.eu, 'recusado', v.texto); return { diz: `Recusada: ${r.assunto}. ${r.criador_nome} vai ver o motivo.` } } }
  if (!dona) return `Só quem chamou a reunião (${r.criador_nome}) pode mudar.`
  if (a.acao === 'reuniao_mudar') return { ...base, nome: 'Mudar reunião', botao: 'Salvar', campos: [{ k: 'quando', nome: 'Quando', tipo: 'data', valor: paraCampo(a.prazo || r.quando) }, { k: 'local', nome: 'Onde', tipo: 'texto', valor: a.local || r.local || '', opcional: true }],
    fazer: async (v) => { await remarcarReuniao(r, c.eu, doCampo(v.quando), { local: v.local.trim() || undefined }); return { diz: `Reunião mudada: ${r.assunto}, ${quando(doCampo(v.quando))}.`, itens: [r.id] } } }
  if (a.acao === 'reuniao_convidar') { const p = c.vida.membros.filter((m) => m.ativo && m.id !== r.criador && !r.participantes?.[m.id]); return { ...base, nome: 'Convidar', botao: 'Convidar', campos: [{ k: 'pessoas', nome: 'Quem', tipo: 'pessoas', valor: a.pessoas.filter((x) => p.some((m) => m.id === x)).join(), pessoas: p }],
    fazer: async (v) => { const q = p.filter((m) => ids(v.pessoas).includes(m.id)); await mudarReuniao(r.id, Object.fromEntries(q.map((m) => [`participantes/${m.id}`, { nome: m.nome, status: 'convidado' }]))); return { diz: `Convidei ${nomes(q)}.` } } } }
  return { ...base, nome: 'Cancelar reunião', botao: 'Cancelar reunião', campos: [], senha: `Excluir a reunião "${r.assunto}". Ela vai para a lixeira e o ADM pode restaurar em até 30 dias.`, fazer: async () => { await excluirReuniao(r.id); return { diz: `Reunião cancelada: ${r.assunto}.` } } }
}

/* ------------------------------------------------------------------ Configurações */
const SIM: [string, string][] = [['sim', 'Ligado'], ['nao', 'Desligado']]
const TELAS_CFG: Record<string, string> = { senha: 'Trocar a senha', duas: 'Entrar em 2 etapas', nome: 'Meu perfil', instalar: 'Instalar o app', alertas: 'Notificações', cores: 'Cores do app', tela: 'Estilo do app', avisos: 'Avisos fixados', ferias: 'Férias e substituto' }
/** Como estão as configurações agora e o que cabe em cada uma. Vai junto da pergunta. */
export function textoDasConfiguracoes(corAgora: string | undefined): string {
  const est = lerEstiloFone()
  return [
    `cor: agora "${TEMAS.find((t) => t.id === (corAgora ?? 'marinho'))?.titulo ?? 'padrão'}". Opções: ${TEMAS.map((t) => `${t.id} = ${t.titulo}`).join('; ')}`,
    `estilo do app: agora "${ESTILOS_FONE.find((e) => e.id === est)?.nome}". Opções: ${ESTILOS_FONE.map((e) => `${e.id} = ${e.nome} (${e.dica})`).join('; ')}`,
    `avisos fixados: agora ${lerModeloAviso()}. Opções: ${MODELOS_AVISO.map((m) => `${m.id} = ${m.desc}`).join('; ')}`,
    `som dos avisos: ${prefs.som ? 'ligado' : 'desligado'}. vibrar: ${prefs.vibrar ? 'ligado' : 'desligado'}. notificações neste celular: ${'Notification' in window && Notification.permission === 'granted' ? 'ligadas' : 'desligadas'}`,
    `telas de Configurações: ${Object.entries(TELAS_CFG).map(([k, n]) => `${k} = ${n}`).join('; ')}`,
  ].join('\n')
}
function fichaDeConfig(a: AcaoTimi, c: ComQuemAge): Ficha | string {
  const [k, x = '', y = ''] = a.valor.split(':'), um = (nome: string, valor: string, opcoes: [string, string][], faz: (v: string) => void | Promise<unknown>): Ficha => ({ nome: 'Configurações', titulo: nome, botao: 'Mudar', campos: [{ k: 'valor', nome: 'Escolha', tipo: 'escolha', valor: opcoes.some(([o]) => o === valor) ? valor : opcoes[0][0], opcoes }],
    fazer: async (v) => { await faz(v.valor); return { diz: `Pronto. ${nome}: ${opcoes.find(([o]) => o === v.valor)?.[1]}.` } } })
  if (k === 'cor') return um('Cor do app', x, TEMAS.map((t) => [t.id, t.titulo]), (v) => usarTema(v))
  if (k === 'estilo') return um('Estilo do app', x, ESTILOS_FONE.map((e) => [e.id, e.nome]), (v) => escolherEstiloFone(c.eu.id, v as EstiloFone))
  if (k === 'avisos') return um('Avisos fixados', x, MODELOS_AVISO.map((m) => [m.id, m.nome.replace(/^\w+\s·\s/, '')]), (v) => guardarModeloAviso(v as ModeloAviso))
  if (k === 'som') return um('Som dos avisos', x, SIM, (v) => { prefs.som = v === 'sim' })
  if (k === 'vibrar') return um('Vibrar', x, SIM, (v) => { prefs.vibrar = v === 'sim' })
  if (k === 'notificacoes') return { nome: 'Configurações', titulo: 'Notificações neste celular', botao: 'Ligar', campos: [], fazer: async () => { await ativarAlertas(); return { diz: 'Notificações ligadas neste celular.' } } }
  if (k === 'apresentacao') return { nome: 'Conhecer o app', titulo: 'Rever a apresentação', botao: 'Começar', campos: [], fazer: async () => { reverPrimeiroUso(); return { diz: 'Vamos lá.' } } }
  if (k === 'ferias_fim') { const f = c.vida.ferias[c.eu.id]; return f && f.ate > Date.now() ? { nome: 'Férias', titulo: 'Encerrar as férias', botao: 'Encerrar', campos: [], fazer: async () => { await encerrarFerias(c.eu, f); return { diz: 'Férias encerradas. Tudo volta a chegar só para você.' } } } : 'Você não tem férias marcadas.' }
  if (k === 'ferias') { const p = c.vida.membros.filter((m) => m.ativo && m.id !== c.eu.id); return { nome: 'Férias', titulo: 'Férias e substituto', botao: 'Marcar férias', campos: [{ k: 'de', nome: 'Primeiro dia', tipo: 'dia', valor: x }, { k: 'ate', nome: 'Último dia', tipo: 'dia', valor: y }, { k: 'pessoa', nome: 'Quem fica no lugar', tipo: 'pessoa', valor: a.pessoas.find((q) => p.some((m) => m.id === q)) ?? '', pessoas: p }],
    fazer: async (v) => { const m = p.find((q) => q.id === v.pessoa); await salvarFerias(c.eu, { de: inicioDia(v.de), ate: fimDia(v.ate), substituto: v.pessoa, substituto_nome: m?.nome ?? '' }); return { diz: `Férias marcadas. ${m?.nome} recebe junto com você.` } } } }
  const tela = k === 'abrir' && TELAS_CFG[x] ? x : ''
  return { nome: 'Configurações', titulo: tela ? TELAS_CFG[tela] : 'Configurações', botao: 'Abrir', campos: [], fazer: async () => { c.ir('#ajustes' + (tela ? '/' + tela : '')); return { diz: 'Abri para você.' } } }
}

/** A ação que o Timi entendeu, em formulário. Texto = por que não dá. */
export function fichaDaAcao(a: AcaoTimi, c: ComQuemAge): Ficha | string { const f = montarFicha(a, c); return typeof f === 'string' ? f : { ...f, acao: a } }
function montarFicha(a: AcaoTimi, c: ComQuemAge): Ficha | string {
  if (NOS_CARTOES[a.acao]) return fichaDeCartoes(a, c)
  if (a.acao.startsWith('reuniao_')) return fichaDeReuniao(a, c)
  if (a.acao === 'configurar') return fichaDeConfig(a, c)
  if (a.acao === 'responder_cobranca') {
    const l = cobrancasPendentes(c.vida.itens, c.eu.id), x = l.find((y) => a.itens.includes(y.item.id)) ?? (l.length === 1 ? l[0] : undefined)
    return x ? { nome: 'Responder à cobrança', titulo: x.item.titulo, botao: 'Enviar resposta', campos: [texto('Resposta', a.descricao)], fazer: async (v) => { await verCobranca(x.item, x.cid, c.eu, v.texto, x.item.org); return { diz: `Resposta enviada a ${x.c.nome}.` } } } : l.length ? 'Qual cobrança? Diga o nome do comando.' : 'Nenhuma cobrança espera resposta sua.'
  }
  if (a.acao === 'mensagem') {
    const p = [...c.possiveis, ...c.vida.membros.filter((m) => m.ativo && !c.possiveis.some((x) => x.id === m.id))].filter((m) => m.id !== c.eu.id && (podeIniciarChat(c.eu, m) || c.vida.conversas.some((x) => x.outro === m.id)))
    return { nome: 'Mensagem', titulo: 'Mensagem no chat', botao: 'Enviar', campos: [{ k: 'pessoa', nome: 'Para', tipo: 'pessoa', valor: a.pessoas.find((x) => p.some((m) => m.id === x)) ?? '', pessoas: p, acima: acimaDe([...c.possiveis, ...c.vida.membros], c.eu, () => false, p).filter((m, k, l) => l.findIndex((x) => x.id === m.id) === k), acimaChat: true }, texto('Mensagem', a.descricao)],
      fazer: async (v) => { const m = p.find((x) => x.id === v.pessoa); if (!m) throw new Error('Escolha para quem vai.'); const org = (m as Pessoa).org ?? c.vida.conversas.find((x) => x.outro === m.id)?.org; await enviarMensagem(c.eu, m, v.texto, undefined, org && org !== ORG ? org : undefined); return { diz: `Mensagem enviada a ${m.nome}.` } } }
  }
  if (a.acao === 'lembrete_feito' || a.acao === 'lembrete_apagar') {
    const l = c.vida.abertos.find((x) => x.id === a.itens[0]), apagar = a.acao === 'lembrete_apagar'
    return l ? { nome: 'Lembrete', titulo: l.titulo, botao: apagar ? 'Apagar' : 'Marcar como feito', campos: [], senha: apagar ? `Apagar o lembrete "${l.titulo}".` : undefined, fazer: async () => { await (apagar ? apagarAberto : resolverAberto)(c.eu.id, l.id); return { diz: apagar ? 'Lembrete apagado.' : 'Lembrete feito.' } } } : 'Não achei esse lembrete.'
  }
  return 'Isso eu ainda não faço por aqui. Diga de outro jeito ou use o botão da tela.'
}

/** O aviso "vence hoje" que a pessoa já respondeu cobrando (dono 29/12): o cartão sai da conversa e não conta como sem resposta.
 *  Se ela mesma tem o que fazer nele, ou há um pedido esperando a decisão dela, o cartão fica. */
export function avisoCobrado(n: { id?: string; item?: string; prazo?: boolean }, v: Pick<VidaTimi, 'eu' | 'itens'>, veTudo: boolean, adm: boolean): boolean {
  const i = n.prazo && n.item ? v.itens.find((x) => x.id === n.item) : undefined
  if (!i || fechado(i) || i.pedido_prazo || i.pedido_etapas || cobrancasPendentes([i], v.eu.id).length || !impede('concluir', i, direitos(i, v.eu, veTudo, adm), v.eu, veTudo)) return false
  const doDia = Date.parse(`${/\d{4}-\d{2}-\d{2}$/.exec(n.id ?? '')?.[0]}T12:00:00-03:00`)
  return cobreiDesde(i, v.eu.id, doDia || Date.now())
}

/** Do aviso que chegou, o que dá para responder ali mesmo (dono 26/12 23h39: "alguém me marcou... na conversa você pode responder"). No máximo dois botões. */
export function respostasDoAviso(n: { /** o de prazo leva o dia: prazo-<cartão>-2026-12-29 */ id?: string; item?: string; reuniao?: string; /** "o prazo vence hoje" */ prazo?: boolean }, v: Pick<VidaTimi, 'eu' | 'itens' | 'reunioes'>, veTudo: boolean, adm: boolean): { nome: string; acao: AcaoTimi }[] {
  const eu = v.eu, faz = (nome: string, acao: string, id: string) => ({ nome, acao: { formato: 'acao' as const, transcricao: '', resposta: '', acao, itens: [id], pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal' as const, local: '', valor: '' } })
  const r = n.reuniao ? v.reunioes.find((x) => x.id === n.reuniao) : undefined
  if (r) return r.status === 'encerrada' || r.participantes?.[eu.id]?.status !== 'convidado' ? [] : cartao(r) === 'vermelho' ? [faz('Dar ciência', 'reuniao_aceitar', r.id)] : [faz('Aceitar', 'reuniao_aceitar', r.id), faz('Recusar', 'reuniao_recusar', r.id)]
  const i = n.item ? v.itens.find((x) => x.id === n.item) : undefined
  if (!i) return []
  const d = direitos(i, eu, veTudo, adm), pode = (a: string) => !impede(a, i, d, eu, veTudo)
  if (cobrancasPendentes([i], eu.id).length) return [faz('Responder', 'responder_cobranca', i.id)]
  if (pode('aceitar_apoio')) return [faz('Aceitar', 'aceitar_apoio', i.id), faz('Recusar', 'recusar_apoio', i.id)]
  if (pode('aprovar_prazo')) return [faz('Aprovar prazo', 'aprovar_prazo', i.id), faz('Negar', 'negar_prazo', i.id)]
  if (pode('aprovar_etapas')) return [faz('Aprovar', 'aprovar_etapas', i.id), faz('Negar', 'negar_etapas', i.id)]
  // dono 27/12: no aviso de prazo, o que fecha de verdade (como a tela) e o pedido de mais prazo; meta e Plano só avisam
  if (avisoCobrado(n, v, veTudo, adm)) return []
  if (n.prazo && d.aberto) return [...(!pode('concluir') && pode('cobrar') ? [faz('Cobrar', 'cobrar', i.id)] : []), ...(pode('concluir') ? [faz(d.fecha ? (i.formato === 'simples' ? 'Fechar agora' : 'Concluir agora') : 'Concluir minha parte', 'concluir', i.id)] : []), ...(pode('prazo') && !d.podeGerir ? [faz('Pedir mais prazo', 'prazo', i.id)] : []), ...(pode('comentar') ? [faz('Comentar', 'comentar', i.id)] : [])]
  return [...(pode('ciencia') ? [faz('Dar ciência', 'ciencia', i.id)] : []), ...(d.aberto && pode('comentar') ? [faz('Responder', 'comentar', i.id)] : [])]
}

/** Aviso que ainda espera a pessoa: cobrança, convite, apoio, prazo ou ciência. "Responder" num cartão comum é só um atalho. */
export const esperaResposta = (l: { acao: AcaoTimi }[]) => l.some((r) => r.acao.acao !== 'comentar')

/** O que o Timi montou para criar: comando, monitoramento, obra, reunião ou lembrete. */
export function fichaDeCriar(j: ComandoMontado, c: ComQuemAge): Ficha {
  // dono 28/12 ("Faltando opção de anexo"): no celular, conferir o comando ou o lembrete também deixa anexar, como na tela de criar
  const comAnexo = (f: Ficha): Ficha => (c.celular ? { ...f, campos: [...f.campos, anexo('Anexo', 'Foto ou PDF')] } : f)
  if (j.formato === 'reuniao') {
    // dono 27/12 22h29: "quem marca a reunião é o chefe para o subordinado": quem está acima aparece, mas não se convida
    const p = c.vida.membros.filter((m) => m.ativo && m.id !== c.eu.id && !m.dono && podeMarcar(c.eu, m)), acimaR = acimaDe(c.vida.membros, c.eu, () => false, p), dentro = j.pessoas.filter((x) => p.some((m) => m.id === x)), fora = j.pessoas.length - dentro.length
    return { nome: 'Reunião', titulo: 'Nova reunião', botao: 'Marcar reunião', aviso: fora ? plural(fora, 'Uma pessoa é de outra secretaria e não entra nesta reunião.', '# pessoas são de outra secretaria e não entram nesta reunião.') : j.duvida || undefined,
      campos: [{ k: 'titulo', nome: 'Assunto', tipo: 'texto', valor: j.titulo }, { k: 'pessoas', nome: 'Com', tipo: 'pessoas', valor: dentro.join(), pessoas: p, acima: acimaR }, { k: 'prazo', nome: 'Quando', tipo: 'data', valor: paraCampo(j.prazo || Date.now() + 864e5) }, { k: 'local', nome: 'Onde', tipo: 'texto', valor: j.local || j.link || '', opcional: true }, { k: 'modo', nome: 'Como vai ser', tipo: 'escolha', valor: modoDe({ modo: j.modo, link: j.link, local: j.local }), opcoes: MODOS.map((m) => [m.id, m.nome]) }, { ...texto('Pauta', j.descricao, true) }],
      fazer: async (v) => { const q = p.filter((m) => ids(v.pessoas).includes(m.id)), link = /^https:\/\//.test(v.local.trim()) ? v.local.trim() : j.link || undefined; await criarReuniao(c.eu, { assunto: v.titulo.trim(), pauta: v.texto.trim() || undefined, quando: doCampo(v.prazo), modo: v.modo as ModoReuniao, local: v.local.trim() && v.local.trim() !== link ? v.local.trim() : undefined, link }, q); return { diz: `Reunião marcada para ${quando(doCampo(v.prazo))} com ${nomes(q)}.` } } }
  }
  // Minhas anotações (dono 27/12 22h20): o Timi mostra como vai guardar e a pessoa toca em Guardar. Só ela vê, também no banco
  if (j.formato === 'anotacao') return { nome: 'Anotação', titulo: 'Guardar nas Minhas anotações', botao: 'Guardar',
    campos: [texto('Anotação', j.descricao || j.titulo)],
    fazer: async (v) => { await criarAnotacao(c.eu.id, v.texto, 'timi'); return { diz: 'Guardei nas suas anotações. Só você vê.' } } }
  if (j.formato === 'lembrete') return comAnexo({ nome: 'Lembrete', titulo: 'Novo lembrete', botao: 'Salvar lembrete',
    campos: [{ k: 'titulo', nome: 'Lembrar de', tipo: 'texto', valor: j.titulo }, { k: 'dia', nome: 'Dia', tipo: 'dia', valor: paraCampo(j.prazo || Date.now()).slice(0, 10) }, { k: 'nivel', nome: 'Prioridade', tipo: 'escolha', valor: j.prioridade || 'normal', opcoes: PRIORIDADES.map((x) => [x.p, x.nome]) }],
    fazer: async (v, arquivos = c.arquivos) => { await criarAberto(c.eu.id, { titulo: v.titulo.trim(), descricao: j.descricao && j.descricao !== v.titulo ? j.descricao : undefined, prioridade: v.nivel as Prioridade, data: inicioDia(v.dia) }, arquivos); return { diz: `Lembrete salvo: ${v.titulo.trim()}.` } } })
  // dono 27/12: monitoramento e obra viraram meta; o Timi só cria comando ou tarefa
  const formato: Formato = 'simples', resp = j.pessoas.length === 1 ? j.pessoas[0] : j.pessoas.includes(j.responsavel) ? j.responsavel : '' /* dono 27/12: várias pessoas, ninguém vira responsável sozinho */
  return comAnexo({ nome: c.nomeTipo, titulo: `Nov${c.nomeTipo === 'Tarefa' ? 'a' : 'o'} ${c.nomeTipo.toLowerCase()}`, botao: 'Enviar', aviso: j.pessoas.length ? undefined : j.duvida || undefined,
    campos: [{ k: 'titulo', nome: 'Assunto', tipo: 'texto', valor: j.titulo }, { k: 'pessoas', nome: 'Para', tipo: 'pessoas', valor: j.pessoas.join(), pessoas: c.possiveis, acima: c.acima }, { k: 'responsavel', nome: 'Responsável', tipo: 'escolha', valor: resp, dasMarcadas: true, opcional: true, pessoas: c.possiveis }, { k: 'prazo', nome: 'Prazo', tipo: 'data', valor: j.prazo ? paraCampo(j.prazo) : `${paraCampo(Date.now() + 2 * 864e5).slice(0, 10)}T18:00` }, { k: 'nivel', nome: 'Urgência', tipo: 'escolha', valor: j.nivel, opcoes: NIVEIS.map((n) => [n.n, n.nome]) },
      texto('Descrição', j.descricao, true)] /* dono 27/12: "Coloque então descrição" (mesmo nome da tela de comando) */,
    fazer: async (v, arquivos = c.arquivos) => { const l = ids(v.pessoas); const id = await c.criar({ formato, nivel: v.nivel as Nivel, titulo: v.titulo.trim(), descricao: v.texto.trim(), prazo: doCampo(v.prazo), destinos: l, responsavel: respDaFicha(l, v.responsavel), local: (v.local ?? '').trim(), arquivos }); return { diz: `Enviado para ${nomes(c.possiveis.filter((m) => l.includes(m.id)))}. Prazo: ${quando(doCampo(v.prazo))}.`, itens: id ? [id] : [] } } })
}
/** Dono 27/12: uma pessoa marcada é a responsável; várias, só a que foi escolhida (quem fecha o comando). */
export function respDaFicha(l: string[], resp: string): string {
  if (l.length === 1) return l[0]
  if (!l.includes(resp)) throw new Error('Escolha o responsável. Só ele fecha o comando.')
  return resp
}
/** Mais de uma pessoa marcada e o responsável ainda não escolhido (ou saiu da lista). */
export const faltaResponsavel = (f: Ficha, v: Record<string, string>) => {
  const l = (v.pessoas ?? '').split(',').filter(Boolean)
  return l.length > 1 && f.campos.some((x) => x.dasMarcadas && !l.includes(v[x.k] ?? ''))
}
/** Falta algo no formulário? Vazio = pode ir. */
export function faltaNaFicha(f: Ficha, v: Record<string, string>): string {
  const c = f.campos.find((x) => !x.opcional && !String(v[x.k] ?? '').trim())
  if (c) return `Falta preencher: ${c.nome.toLowerCase()}.`
  if (faltaResponsavel(f, v)) return 'Escolha o responsável. Só ele fecha o comando.'
  const d = f.campos.find((x) => x.tipo === 'data' && !(doCampo(v[x.k]) > Date.now()))
  return d ? 'Escolha uma data daqui para a frente.' : ''
}
