import { filmeDoComando } from '../lib/filmeFotos'
import { Ajuda } from './Ajuda'
import { AJUDA } from '../lib/ajuda'
import { temCentral } from '../lib/central'
import { SeloCobrado } from './SeloCobrado'
import { pedirSenha } from './PedirSenha'
import { Icone } from '../icones'
import { useEffect, useRef, useState } from 'react'
import { FatosDoItem, TopoDoItem } from './fone/Telas'
import { AbasDoItem, LinhaDoItem, type AbaItem } from './fone/Completa'
import { AcoesEmIcones, OpcoesDoItem } from './fone/Escolha'
import { CHAVE_COBRAR, primeiroNome, useOrbita, veioCobrar, Sinal } from './fone/Orbita'
import {
  aceitarApoio, adicionarApoio, pararRepeticao, iniciarItem, recusarApoio, cancelarItem, cobrar, editarItem, monitorar, repassarItem, comentar, concluirParte, pedirIA, encerrarDiligencia, escutarDiligencia, enviarVarios, excluirItem, fecharItem, reabrirItem, rejeitarItem, validarProgresso, registrarEntrega,
} from '../lib/dados'
import { outrosDoItem, pessoasDoItem, acimaDe, apagaProjeto, assinatura, fechaOComando, hojeOuAtrasado, soAcompanha, noRadar, podeMarcar, atrasado, ehNucleo, ehResponsavel, encerraProjeto, etapasQueFaltam, nomesResponsaveis, temResponsavel, falta, euTopo, fechado, NIVEIS, rotuloItem, quando, dia, type Item, type Reuniao, type Membro, type Nivel, type Registro, type Diligencia } from '../lib/modelo'
import { Anexos, Avatar, ComArroba, EscolherArquivos, EscolherPessoas, TextoComArroba, useAcao } from '../ui'
import { marcadosNoTexto } from '../lib/arroba'
import { BotaoRelatorio, relatorioAuditoria, relatorioItem } from './Relatorio'
import { CarimboCiencia } from './Ciencia'
import { StatusCobrancas } from './Cobranca'
import { darCiencia } from '../lib/ciencia'
import { diaCurto, frase } from '../lib/repeticao'
import { contaEtapas } from '../lib/etapas'
import { EtapasCartoes } from './Etapas'
import { PrazoA } from './MaisPrazo'
import { ouvirFazer, registrarPodeAqui, type Fazer } from '../lib/fazerAqui'
import { CenaDoItem } from './CenaDoItem'
import { ORG } from '../lib/firebase'
import { usePessoas } from './Responsaveis'
import { diasEntre, historicoPrazo, rotuloDias } from '../lib/maisPrazo'
import { decidirEtapas, decidirPrazo, pedirEtapas, pedirPrazo, retirarPedidoEtapas, retirarPedidoPrazo } from '../lib/dados'
import { PedirEtapas } from './PedirEtapas'
import { ultimaNegada } from '../lib/pedirEtapas'
import { adicionarEtapa, concluirEtapa, desfazerEtapa, editarAvaliacao, gerarEtapas, moverEtapa, mudarNomeCartao, mudarTextoEtapa, tirarEtapa } from '../lib/dados'
import { EtapaDoTime } from './EtapaDoTime'
import { ehDoTime } from '../lib/etapaTime'
import { TextoEditavel } from './EditarIA'
import { useFeriasOrgao } from '../lib/usarFerias'
import { useAssuntos } from '../lib/usarAssuntos'
import { useGuardado } from '../lib/usarArquivo'
import { FILTRO_ASSUNTO, assuntosDoItem } from '../lib/assuntos'
import { AssuntosNoItem } from './Assuntos'
import { ReunioesDaMeta } from './ApresDaReuniao'
import { GastoDoProjeto } from './GastoDoProjeto'
import { criarAssunto, mudarAssuntosItem } from '../lib/dados'
import { posicao, ultimaPosicao } from '../lib/posicao'
import { LigarAoPlano, RitmoDoMonitoramento } from './RitmoMonitoramento'
import { rolarTela } from '../lib/rolarTela'

const ROTULO: Record<Registro['tipo'], string> = {
  comentario: '💬', progresso: 'Avançou:', validacao: '✅ Validou', parte: '☑️ Concluiu a parte', fechamento: '✅ Resolveu', rejeicao: '⛔ Rejeitou',
  cobranca: '⏰ Cobrança', apoio: '🤝', reaberto: '↩️', cancelamento: '🚫 Cancelou:', edicao: '✏️ Editou:', repasse: '🔁', monitorar: '👁️', inicio: '▶️', recusa_apoio: '🙅 Recusou o apoio:', entrega: 'Fez:', parte_pct: 'Informou a sua parte:', etapa: '✅ Concluiu a etapa:', etapa_desfeita: '↩️ Desfez a etapa:',
  prazo_pedido: '⏳ Pediu mais prazo', prazo_aprovado: '✅ Aprovou o novo prazo', prazo_negado: '⛔ Negou o pedido de prazo', prazo_retirado: '↩️', etapas_pedidas: '⏳ Pediu para fazer em etapas:', etapas_aprovadas: '✅ Aprovou o pedido:', etapas_negadas: '⛔ Negou o pedido de etapas:', etapas_retiradas: '↩️', etapa_nota: 'Escreveu na tarefa', etapa_nova: 'Começou a etapa:', indice: 'Índice da meta.', substituto: 'Substituto nas férias:',
}

type Painel = '' | 'entrega' | 'recusar' | 'fechar' | 'encerrar' | 'gente' | 'apoio' | 'parte' | 'cobrar' | 'editar' | 'repassar'

/** No celular o histórico diz em palavras o que aconteceu, sem figura (dono: ícones sérios). */
const SO_FIGURA: Partial<Record<Registro['tipo'], string>> = { comentario: 'Comentou:', apoio: 'Apoio:', reaberto: 'Reabriu:', repasse: 'Repasse:', monitorar: 'Monitoramento:', inicio: 'Atendimento:' }
const rotuloFone = (t: Registro['tipo']) => SO_FIGURA[t] ?? (ROTULO[t] ?? '').replace(/^[^\p{L}]+/u, '')

export function ItemTela({ reunioes, item, eu, membros, online, veTudo: chefeDaqui, adm: admDaqui, ir }: { reunioes?: Reuniao[]; item?: Item; eu: Membro; membros: Membro[]; online: Set<string>; veTudo: boolean; adm: boolean; ir: (h: string) => void }) {
  // dono 27/12: projeto que mora em outra secretaria: a pessoa trabalha nele, mas quem manda é a pasta de lá
  const deLa = Boolean(item?.org && item.org !== ORG), veTudo = chefeDaqui && !deLa, adm = admDaqui && !deLa
  const [painel, setPainel] = useState<Painel>(''), orbita = useOrbita(), idCarregado = item?.id
  // celular: "Cobrar" no Painel já chega na cobrança escrita, e o que se abre numa tela comprida vem para a vista
  // o Timi também manda cobrar com o comando já aberto
  useEffect(() => { const f = () => { if (idCarregado && veioCobrar(idCarregado)) setPainel('cobrar') }; f(); addEventListener(CHAVE_COBRAR, f); return () => removeEventListener(CHAVE_COBRAR, f) }, [idCarregado])
  // dono 27/12: o balão do Timi ("Fechar agora", "Pedir mais prazo") abre o passo aqui; a tela diz ao balão o que a pessoa pode fazer
  const fazerAgora = useRef<(f: Fazer) => void>(undefined), [pedirPrazoJa, setPedirPrazoJa] = useState(0)
  useEffect(() => (idCarregado ? ouvirFazer(({ id, f }) => { if (id === idCarregado) fazerAgora.current?.(f) }) : undefined), [idCarregado])
  useEffect(() => () => registrarPodeAqui(null), [])
  useEffect(() => { if (painel && (orbita || painel === 'cobrar')) document.querySelector('.detalhe .painel')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [painel, orbita])
  const ferias = useFeriasOrgao()
  const todosAssuntos = useAssuntos()
  // sugestão 10: cartão fechado há mais de 90 dias, enquanto o histórico guardado não chega
  const guardado = useGuardado()
  const [mais, setMais] = useState(false), [aba, setAba] = useState<AbaItem>('')
  useEffect(() => { if (orbita && aba && aba !== 'comentar') rolarTela({ top: 0 }) }, [aba, orbita])
  const [texto, setTexto] = useState('')
  const [arquivos, setArquivos] = useState<File[]>([])
  const [novos, setNovos] = useState<string[]>([])
  const [validar, setValidar] = useState<{ id: string; texto: string } | null>(null)
  const [comentario, setComentario] = useState('')
  const [anexosCom, setAnexosCom] = useState<File[]>([])
  const [ed, setEd] = useState<{ titulo: string; descricao: string; nivel: Nivel; prazo: string }>({ titulo: '', descricao: '', nivel: 'normal', prazo: '' })
  const [de, setDe] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const [pararConf, setPararConf] = useState(false)
  // B2-27: diligência de auditoria (as regras só deixam o chefe ler; para os outros fica vazio)
  const [dil, setDil] = useState<Diligencia | null>(null)
  useEffect(() => (item?.pct_parte && item.responsavel !== eu.id ? escutarDiligencia(item.id, setDil) : undefined), [item?.id, item?.pct_parte, item?.responsavel, eu.id])
  // dono 27/12 17h14: o Governador e o Prefeito marcam qualquer pessoa, de qualquer secretaria
  const doGoverno = usePessoas(eu, membros, euTopo(eu) && !deLa && Boolean(item) && !fechado(item!))
  if (!item) return <p className="dica">Carregando… (se não abrir, você não tem acesso a este item)</p>
  const i = item
  const parts = Object.entries(i.participantes ?? {})
  // dono 25/12: quem só acompanha vê cada passo, recebe os avisos e comenta; não marca etapa, não repassa nem encerra
  const soVe = soAcompanha(i, eu.id), souPart = Boolean(i.participantes?.[eu.id]) && !soVe
  const souCriador = i.criador === eu.id
  const pode = souPart || souCriador || veTudo || adm
  const aberto = !fechado(i)
  // sugestão 5: o monitoramento anda pelas etapas concluídas com prova; ajustar: quem criou, responsável, chefe e ADM
  const comEtapas = contaEtapas(i.etapas).total > 0
  // comando em etapas (dono 27/12): a lista foi aprovada pelo chefe, então só quem mandou ou o chefe mexe nela depois
  const podeAjustarEtapas = aberto && (i.formato === 'simples' ? souCriador || (veTudo && !eu.visita) || adm : souCriador || ehResponsavel(i, eu.id) || veTudo || adm)
  const regs = Object.entries(i.registros ?? {}).map(([id, r]) => ({ ...r, id })).sort((a, b) => a.em - b.em)
  const pendentes = regs.filter((r) => r.tipo === 'progresso' && r.pendente)
  const fotos = regs.flatMap((r) => r.anexos ?? []).filter((a) => a.tipo.startsWith('image/'))
  const meuNucleo = ehNucleo(eu.tipo), deLonge = doGoverno.filter((m) => m.org && !i.participantes?.[m.id] && m.id !== i.criador)
  const paraApoio = [...membros.filter((m) => m.ativo && !i.participantes?.[m.id] && m.id !== i.criador && (meuNucleo || m.tipo === 'setor') && podeMarcar(eu, m)), ...deLonge]
  const fechar = () => { setPainel(''); setTexto(''); setArquivos([]); setNovos([]); setMais(false); setAba('') }
  const ciencia = aberto && souPart && i.criador !== eu.id && !i.ciencias?.[eu.id]
  const podeIniciar = aberto && souPart && !i.iniciado_em && i.status === 'aberto'
  const convite = aberto && souPart && i.participantes?.[eu.id]?.papel === 'apoio' && i.participantes?.[eu.id]?.aceito == null
  // celular (dono 26/12 23h45, "simplificar ao máximo"): um botão, o do momento; os outros continuam em "Mais opções"
  // dono 27/12: o colega marcado vê quem é o responsável e cobra dele o fechamento quando atrasar (a cobrança vai só para o responsável)
  const colegaCobra = aberto && souPart && !soAcompanha(i, eu.id) && !souCriador && (i.formato === 'simples' || Boolean(i.pct_parte)) && temResponsavel(i) && !ehResponsavel(i, eu.id) && atrasado(i)
  // dono 27/12: quem mandou não fecha; no dia do prazo e depois, cobra (o chefe, ou quem mandou sendo do núcleo, que o banco deixa cobrar)
  const podeCobrarJa = aberto && pode && ((veTudo && (atrasado(i) || Boolean(eu.visita))) || (souCriador && (veTudo || ehNucleo(eu.tipo)) && hojeOuAtrasado(i)) || colegaCobra)
  const abrir = (x: Painel) => {
    fechar(); setPainel(x)
    if (x === 'editar') setEd({ titulo: i.titulo, descricao: i.descricao ?? '', nivel: i.nivel, prazo: new Date(i.prazo - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) })
    if (x === 'repassar') setDe(souPart ? eu.id : (parts.find(([, y]) => y.papel === 'destino')?.[0] ?? ''))
  }
  // Cancelar / Editar: quem criou, o Chefe Maior e o ADM. Repassar: também quem está executando.
  // B2-16: o chefe do topo visitando a secretaria acompanha, comenta e cobra; editar, cancelar e repassar ficam com quem criou e o Secretário
  const podeGerir = souCriador || (veTudo && !eu.visita) || adm
  // dono 23/12: projeto e obra só o chefe encerra (quem criou, o chefe da pasta e o ADM); quem executa marca etapas e manda provas
  const soChefe = i.formato !== 'simples' && !encerraProjeto(i, eu, veTudo || adm)
  const podeRepassar = !deLa && (podeGerir || souPart)
  // sugestão 6: quem está no comando (e não pode mudar o prazo) pede; quem mandou, o chefe ou o ADM decide
  const podeDecidirPrazo = aberto && podeGerir
  const podePedirPrazo = aberto && souPart && !podeGerir && !i.pedido_prazo
  // dono 27/12: quem recebeu o comando pede para fazer em etapas; quem mandou, o chefe ou o ADM aprova ou nega
  const podePedirEtapas = aberto && souPart && !podeGerir && i.formato === 'simples' && !comEtapas && !i.pedido_etapas && !convite
  const faltamEtapas = podeGerir ? 0 : etapasQueFaltam(i)
  const doTime = ehDoTime(i)
  const parteEtapas = i.formato === 'simples' && aberto && Boolean(i.pedido_etapas || podePedirEtapas)
  const agora = !aberto ? '' : podeDecidirPrazo && i.pedido_prazo ? 'prazo' : podeGerir && i.pedido_etapas ? 'pedido-etapas' : convite ? 'convite' : ciencia ? 'ciencia' : podeCobrarJa ? 'cobrar' : comEtapas || ehDoTime(i) ? 'etapas' : ''
  // B2-21: no comentário, @ marca quem você pode marcar (quem já está no comando só recebe o alerta)
  const paraArroba = membros.filter((m) => m.ativo && m.id !== eu.id && !m.dono && (meuNucleo || m.tipo === 'setor' || i.participantes?.[m.id] || m.id === i.criador) && (podeMarcar(eu, m) || i.participantes?.[m.id] || m.id === i.criador)).concat(deLonge)
  const paraRepasse = [...membros.filter((m) => m.ativo && !i.participantes?.[m.id] && (meuNucleo || m.tipo === 'setor') && podeMarcar(eu, m)), ...deLonge]
  // dono 27/12 22h28: quem está acima aparece na busca do repasse e do apoio, mas não recebe (o toque mostra o texto aprovado)
  const acimaAqui = acimaDe(membros, eu, (m) => (meuNucleo || m.tipo === 'setor') && podeMarcar(eu, m)).filter((m) => !i.participantes?.[m.id] && !deLonge.some((x) => x.id === m.id))
  const monitorando = Boolean(i.monitores?.[eu.id])

  // Datas, Etapas, Equipe e Histórico ficam com a tela só para eles; o Voltar devolve ao comando
  const descer = (onde: string) => document.querySelector('.detalhe ' + onde)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  // B2-25: comando com responsável: só o responsável e quem criou fecham; os outros concluem a parte
  const comResp = (i.formato === 'simples' || Boolean(i.pct_parte)) && temResponsavel(i)
  const principal = pode && !soChefe && (i.formato === 'simples' ? fechaOComando(i, eu.id) : comResp ? souCriador || ehResponsavel(i, eu.id) || veTudo : souPart || souCriador) && !faltamEtapas
  // na tela grande, quando nada pede a vez, o botão do alto é o de fechar
  const fechaAqui = !orbita && aberto && principal && !agora
  // dono 27/12: meta e projeto do Plano não se fecham pelo Timi (é gestão, na tela grande): o balão não oferece fechar
  const timiFecha = aberto && principal && !i.plano
  registrarPodeAqui({ id: i.id, fechar: timiFecha, prazo: podePedirPrazo })
  fazerAgora.current = (f) => { if (f === 'fechar' && timiFecha) abrir('fechar'); else if (f === 'prazo' && podePedirPrazo) { fechar(); setPedirPrazoJa((n) => n + 1) } }
  const marcas = <>
        {i.nivel === 'urgente' && aberto && <span className="tag u">URGENTE</span>}
                {i.nivel === 'media' && <span className="tag">Média</span>}
        {/* sugestão 6: pedido de mais prazo aguardando resposta */}
        {aberto && i.pedido_prazo && <span className="tag mp-tag">Pediu +{rotuloDias(diasEntre(i.pedido_prazo.de, i.pedido_prazo.para))}</span>}
        {aberto && i.pedido_etapas && <span className="tag mp-tag">Pediu etapas</span>}
        {(!orbita || i.formato !== 'simples') && <span className="tag">{rotuloItem(i)}</span>}
        {i.status === 'resolvido' && <span className="tag v">Resolvido</span>}
        {i.status === 'rejeitado' && <span className="tag">Rejeitado</span>}
        {i.status === 'cancelado' && <span className="tag">Cancelado</span>}
        {Object.keys(i.monitores ?? {}).length > 0 && <span className="tag"><Sinal icone="olho" sempre="👁️" /> Monitorado</span>}
      </>
  const botaoDoMomento = agora && agora !== 'prazo' && agora !== 'pedido-etapas' && !painel && <div className="it-agora">
        {agora === 'convite' && <><button type="button" className="orb-bt cheio" disabled={ocupado} onClick={() => void executar(() => aceitarApoio(i, eu))}>Aceitar apoio</button><button type="button" className="orb-bt" disabled={ocupado} onClick={() => abrir('recusar')}>Recusar apoio</button></>}
        {agora === 'ciencia' && <span className="aj-par largo"><button type="button" className="orb-bt cheio" disabled={ocupado} onClick={() => void executar(() => darCiencia(eu, [i.id]))}>Dar ciência</button><Ajuda chave="ciencia" /></span>}
        {agora === 'cobrar' && <span className="aj-par largo"><button type="button" className="orb-bt cheio" onClick={() => abrir('cobrar')}>Cobrar {primeiroNome(i.responsavel_nome)}</button><Ajuda chave="cobrar" /></span>}
        {agora === 'etapas' && <button type="button" className="orb-bt cheio" onClick={() => (orbita ? setAba('etapas') : descer('.et'))}>Ver as etapas</button>}
      </div>
  const equipe = <section className="bloco it-equipe">
        <h2>Equipe e apoio</h2>
        <div className="equipe">
          {parts.map(([id, x]) => {
            const m = membros.find((y) => y.id === id)
            return (
              <div key={id} className="pessoa-linha">
                <Avatar nome={x.nome} uid={id} on={online.has(id)} />
                <span>{m ? assinatura(m) : x.nome}<small>{x.substitui_nome ? `no lugar de ${x.substitui_nome}, de férias · ` : ''}{x.papel === 'apoio' ? `apoio${x.aceito ? ' · aceitou (prazo compartilhado)' : x.aceito === false ? ' · recusou: ' + (x.justificativa ?? '') : ' · aguardando aceite'}` : x.papel === 'acompanha' ? 'acompanha' : 'destino'}{x.papel !== 'acompanha' && i.formato !== 'simples' && !i.medida && !i.responsavel ? (x.concluiu ? ' · parte concluída' : ' · parte pendente') : ''}{(i.formato === 'simples' || i.pct_parte) && ehResponsavel(i, id) ? ' · RESPONSÁVEL' : ''}{i.formato === 'simples' && temResponsavel(i) && !ehResponsavel(i, id) && x.concluiu ? ' · concluiu a parte' : ''}</small></span>
              </div>
            )
          })}
        </div>
        {/* B2-04: ciência (carimbo de que viu, não é iniciar) */}
        <CarimboCiencia i={i} />
        <StatusCobrancas item={i} />
              </section>
  const emFoco = orbita && !painel && Boolean(aba) && aba !== 'comentar'
  // dono 27/12 22h06, proposta A ("Número em destaque"): no celular o comando tem uma tela só, sem "Mais opções" e sem segunda tela para fechar
  const cmd = orbita && i.formato === 'simples'
  // o texto obrigatório e o anexo opcional vêm da caixa que já está na tela (a mesma regra da tela de fechar)
  const fecharComACaixa = () => void executar(async () => {
    if (!comentario.trim()) { document.querySelector<HTMLTextAreaElement>('.detalhe .comentar textarea')?.focus(); throw new Error('Escreva na caixa como foi resolvido.') }
    await fecharItem(i, eu, comentario.trim(), anexosCom, veTudo || adm); setComentario(''); setAnexosCom([])
  })
  const etapasNaTela = comEtapas || doTime || parteEtapas || (i.formato !== 'simples' && podeAjustarEtapas)

  return (
    <article className="detalhe" data-aba={orbita ? aba : aba || 'historico'} data-cena={orbita ? undefined : ''} data-foco={emFoco ? '' : undefined} data-pede={orbita && podeDecidirPrazo && i.pedido_prazo ? '' : undefined} data-pede-etapas={orbita && aberto && podeGerir && i.pedido_etapas ? '' : undefined} data-cmd={cmd ? '' : undefined}>
      <button className="quieto voltar" onClick={() => (emFoco ? setAba('') : history.back())}>‹ Voltar</button>
      {/* na tela grande dos estilos novos, o comando de um lado e o histórico do outro; no resto, estas duas caixas não mudam nada */}
      <div className="it-a">
      {orbita && <div className="l1">{marcas}</div>}
      {orbita ? <><TopoDoItem i={i} prazo={cmd ? () => setAba('pedido') : undefined} />
        {!painel && (cmd && !emFoco ? <><LinhaDoItem mudar={setAba} etapas={etapasNaTela} equipe={parts.length} historico={regs.length} quem={outrosDoItem(i) ? pessoasDoItem(i, true) : undefined} /><AcoesEmIcones /></>
          : <AbasDoItem aba={aba} mudar={setAba} etapas={etapasNaTela} equipe={parts.length} historico={regs.length} />)}
        <FatosDoItem i={i} /></> : <>
        <CenaDoItem i={i} marcas={<>{marcas}<SeloCobrado i={i} /></>} botoes={!painel && <>{agora === 'prazo' && <button type="button" className="orb-bt cheio" onClick={() => descer('.mpa-card:not(.pe-card)')}>Ver o pedido de prazo</button>}{agora === 'pedido-etapas' && <button type="button" className="orb-bt cheio" onClick={() => descer('.pe-card')}>Ver o pedido de etapas</button>}{botaoDoMomento}{fechaAqui && <span className="aj-par"><button type="button" className="orb-bt cheio" onClick={() => abrir('fechar')}>{i.formato === 'simples' ? 'Fechar como resolvido' : 'Concluir o monitoramento'}</button><Ajuda chave="concluir" /></span>}<button type="button" className="orb-bt" aria-haspopup="dialog" onClick={() => setMais(true)}>Mais opções</button></>} /></>}
      {/* sugestão 9 (14/12, desenho A): assuntos do cartão; um toque abre as Demandas daquele assunto. Dono 28/12: só em comando e tarefa, saiu do projeto */}
      {i.formato === 'simples' && <AssuntosNoItem lista={assuntosDoItem(i, todosAssuntos)} todos={todosAssuntos} pode={pode && !eu.visita} texto={`${i.titulo} ${i.descricao ?? ''}`}
        salvar={(ids) => mudarAssuntosItem(i, eu, ids, todosAssuntos)} criar={(nome, cor) => criarAssunto(eu, nome, cor, todosAssuntos)}
        filtrar={(id) => { sessionStorage.setItem(FILTRO_ASSUNTO, id); ir('#caixa/todos') }} />}
      {dil?.aberta && (
        <section className="diligencia">
          <p><b>Em diligência de auditoria.</b> {dil.responsavel_nome} (responsável) marcou <b>{dil.pct_responsavel}%</b>; {Object.values(dil.partes).map((x) => `${x.nome} declarou ${x.pct}%`).join(', ')}. Só você (chefe) vê isto.</p>
          <div className="linha-botoes">
            <BotaoRelatorio semPeriodo rotulo="Relatório de auditoria" gerar={() => relatorioAuditoria(i, dil)} />
            <button className="quieto" disabled={ocupado} onClick={() => void executar(() => pedirIA('auditoria', i.id).then(() => undefined))}><Icone n="ia" t={15} />{dil.ia ? 'Pedir nova avaliação' : 'Avaliação do time'}</button><Ajuda chave="ia-diligencia" />
            <button className="quieto" disabled={ocupado} onClick={() => void executar(() => encerrarDiligencia(i.id, eu))}>Encerrar diligência <Ajuda chave="g4-encerrar-diligencia" /></button>
          </div>
          {dil.ia && <div className="dil-ia"><p className="dil-ia-tit"><b>Avaliação inicial do time</b> · {quando(dil.ia.em)} · só um auxílio, a decisão é sua</p>
            <TextoEditavel texto={dil.ia.texto} editado={dil.ia.editado} temOriginal={Boolean(dil.ia.original)} salvar={(t) => editarAvaliacao(i.id, eu, dil.ia!, 'salvar', t)} original={() => editarAvaliacao(i.id, eu, dil.ia!, 'original')} apagar={() => editarAvaliacao(i.id, eu, dil.ia!, 'apagar')}>
              <div>{dil.ia.texto.split('\n').filter((t) => t.trim()).map((t, k) => <p key={k}>{t}</p>)}</div>
            </TextoEditavel></div>}
        </section>
      )}
      {noRadar(i) && <p className="radar-faixa grande"><Icone n="olho" t={16} />Esta tarefa está no radar do(a) {Object.values(i.radar ?? {}).join(', ')}</p>}
      {i.descricao && <p className="descricao"><ComArroba texto={i.descricao} /></p>}
      {/* lote 2 (13/12): prazo, andamento e responsável juntos num resumo; mesmas informações de antes */}
      <section className="it-resumo">
      <div className="fatos">
        {orbita && <span>⏱️ Prazo: <b>{quando(i.prazo)}</b> {aberto && <em className={atrasado(i) ? 'alerta' : ''}>({falta(i.prazo)})</em>}</span>}
        {i.local && <span><Sinal icone="alvo" sempre="📍" /> {i.local}</span>}
        {/* sugestão 3 (14/12): comando que se repete; mostra a regra e quando chega o próximo */}
        {i.repetir && <span className="it-repete"><Sinal icone="atualizar" sempre="🔁" /> {frase(i.prazo, i.repetir)} · <b>próximo chega em {diaCurto(i.repetir.proxima)}</b>{i.repetir.ate ? ` · até ${diaCurto(i.repetir.ate)}` : ''}</span>}
        {i.iniciado_em && <Cronometro desde={i.iniciado_em} ate={aberto ? 0 : (i.fechamento?.em ?? i.rejeicao?.em ?? i.cancelamento?.em ?? i.atualizado_em ?? 0)} quem={i.iniciado_nome} />}
        {orbita && (i.formato !== 'simples' || (temResponsavel(i) && Object.keys(i.participantes ?? {}).length > 1)) && <span><Sinal icone="pessoa" sempre="👤" /> {Object.keys(i.responsaveis ?? {}).length > 1 ? 'Responsáveis' : 'Responsável'}: <b>{nomesResponsaveis(i) || 'sem responsável'}</b>{i.formato === 'simples' && temResponsavel(i) ? ' · quem fecha' : ''}{outrosDoItem(i) ? <>, com <b>{outrosDoItem(i)}</b></> : null}</span>}
      </div>
      </section>
      {/* dono 21/12 (item 9): todo monitoramento mostra o previsto x realizado pela data e avisa antes de atrasar */}
      {i.formato !== 'simples' && <RitmoDoMonitoramento i={i} />}
      {/* sugestão 6 (14/12, desenho A "prazo na mão"): quem está no comando pede mais prazo; quem mandou, o chefe ou o ADM decide */}
      {aberto && (i.pedido_prazo || podePedirPrazo || regs.some((r) => r.tipo.startsWith('prazo_'))) && (
        <PrazoA prazo={i.prazo} criadoEm={i.criado_em} pedido={i.pedido_prazo} historico={historicoPrazo(regs)}
          quemDecide={i.criador_nome || 'quem mandou'} podePedir={podePedirPrazo} podeDecidir={podeDecidirPrazo} souQuemPediu={i.pedido_prazo?.uid === eu.id}
          pedir={(para, motivo) => pedirPrazo(i, eu, para, motivo)}
          decidir={(ok, t) => decidirPrazo(i, eu, ok, t)}
          retirar={() => retirarPedidoPrazo(i, eu)} abrirJa={pedirPrazoJa} />
      )}

      {/* sugestão 5 (14/12, desenho A): etapas do monitoramento montadas pela IA; cada etapa só se conclui com prova */}
      {parteEtapas && <PedirEtapas prazo={i.prazo} pedido={i.pedido_etapas} negada={ultimaNegada(regs)} quemDecide={i.criador_nome || 'quem mandou'}
        podePedir={podePedirEtapas} podeDecidir={podeGerir} souQuemPediu={i.pedido_etapas?.uid === eu.id}
        pedir={(l) => pedirEtapas(i, eu, l)} decidir={(ok, t) => decidirEtapas(i, eu, ok, t)} retirar={() => retirarPedidoEtapas(i, eu)} />}
      {/* dono 27/12, modelo A: no projeto da Central cada responsável tem as suas tarefas em cada etapa */}
      {doTime ? <EtapaDoTime item={i} eu={eu} membros={membros} manda={podeGerir} /> : (comEtapas || (i.formato !== 'simples' && podeAjustarEtapas)) && (
        <EtapasCartoes etapas={i.etapas} podeMarcar={aberto && pode} podeEditar={podeAjustarEtapas}
          concluir={async (e, t, f) => concluirEtapa(i, eu, e, t, f, i.formato === 'obra' ? await posicao() : undefined)}
          desfazer={(e) => void executar(() => desfazerEtapa(i, eu, e))}
          apagar={(e) => void executar(() => tirarEtapa(i, e))}
          adicionar={(c, t) => void executar(() => adicionarEtapa(i, c, t))}
          mudarTexto={(e, t) => void executar(() => mudarTextoEtapa(i, e, t))}
          mudarCartao={(c, t) => void executar(() => mudarNomeCartao(i, c, t))}
          mover={(e, para) => void executar(() => moverEtapa(i, e, para))}
          refazerIA={i.plano?.pid ? undefined : i.formato === 'simples' ? undefined : () => void executar(async () => { await gerarEtapas(i.id) })} />
      )}

      {/* dono 28/12: quanto o projeto já custou, lançado pelo responsável financeiro */}
      {doTime && <div className="bloco"><GastoDoProjeto item={i} eu={eu} /></div>}
      {/* dono 28/12: cada reunião da meta fica na gestão do projeto, com a apresentação dela */}
      {doTime && i.plano?.pid && !i.org && <div className="bloco"><ReunioesDaMeta reunioes={reunioes ?? []} pid={i.plano.pid} eu={eu} ir={ir} /></div>}

      {i.formato === 'obra' && (fotos.length > 0 || ultimaPosicao(regs)) && (() => {
        // dono 21/12: quem atualiza a obra manda a localização do aparelho; ela vai para o mapa do Plano da gestão
        const u = ultimaPosicao(regs)
        return <section className="bloco"><h2>Fotos da obra</h2>{fotos.length > 0 && <Anexos lista={fotos} filme={() => filmeDoComando(i)} titulo="Fotos da obra" />}
          {u && <p className="dica ob-local">Última localização: enviada por {u.nome.split(' ')[0]} em {quando(u.local.em)} (precisão de {u.local.prec} m). Ela marca a obra no mapa da Central.</p>}</section>
      })()}

      {orbita && equipe}

      <Mensagens />

      {pendentes.length > 0 && ehResponsavel(i, eu.id) && aberto && (
        <section className="bloco destaque">
          <h2>Validar o avanço</h2>
          {pendentes.map((r) => (
            <div key={r.id} className="registro">
              <b>{r.nome}</b> informou um avanço{r.texto ? `: ${r.texto}` : ''}<Anexos lista={r.anexos} filme={() => filmeDoComando(i)} titulo={i.tipo === 'comando' ? 'Fotos do comando' : 'Fotos da tarefa'} />
              {validar?.id === r.id ? (
                <>
                  <textarea placeholder="Justificativa da validação" value={validar.texto} onChange={(e) => setValidar({ id: r.id!, texto: e.target.value })} />
                  <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await validarProgresso(i, eu, r.id!, validar.texto); setValidar(null) })}>Validar</button>
                </>
              ) : <button className="mini" onClick={() => setValidar({ id: r.id!, texto: '' })}>Validar</button>}
            </div>
          ))}
        </section>
      )}

      {orbita && botaoDoMomento}
      {aberto && soVe && !pode && <p className="dica">Você acompanha este projeto: vê cada etapa, recebe os avisos e pode comentar.</p>}
      {aberto && !painel && (pode || podeGerir || podeRepassar || veTudo) && (() => {
        // Só o essencial à vista: a ação principal grande; o resto fica em "Mais ações".
        const parteCmd = pode && i.formato === 'simples' && comResp && souPart && !ehResponsavel(i, eu.id) && !i.participantes?.[eu.id]?.concluiu
        // dono 23/12: monitoramento anda pelas etapas; sem etapas ainda, uma ação só: registrar o que foi feito
        const registrar = pode && i.formato !== 'simples' && !comEtapas && !doTime && (souPart || souCriador || ehResponsavel(i, eu.id))
        const podeApoio = !deLa && pode && (souPart || souCriador)
        // dono 25/12: projeto da Central só quem criou apaga ou cancela
        const podeEncerrar = !soChefe && (podeGerir || podeApoio) && (!i.plano || apagaProjeto(i, eu.id))
        // dono 23/12: poucas ações e com nome claro. Apoio e repasse numa só; rejeitar e cancelar viraram "Encerrar sem resolver".
        const extras = [
          podeIniciar && <button key="in" disabled={ocupado} onClick={() => void executar(() => iniciarItem(i, eu))}><Icone n="play" t={18} />Iniciar atendimento</button>,
          podeCobrarJa && agora !== 'cobrar' && <button key="co" onClick={() => abrir('cobrar')}><Icone n="avisos" t={18} />Cobrar</button>,
          // monitoramento e obra já vão sozinhos para a Central (dono 23/12): o botão é só para comando e tarefa
          veTudo && i.formato !== 'simples' && !i.plano && <LigarAoPlano key="lp" i={i} />,
          (podeRepassar || podeApoio) && <button key="ge" onClick={() => abrir('gente')}><Icone n="equipe" t={18} />Passar ou pedir apoio</button>,
          podeGerir && <button key="ed" onClick={() => abrir('editar')}><Icone n="lapis" t={18} />Dar prazo ou editar</button>,
          veTudo && !souCriador && (monitorando || !temCentral(eu)) && <button key="mo" data-fica="" aria-pressed={monitorando} className={monitorando ? 'on' : ''} disabled={ocupado} onClick={() => void executar(() => monitorar(i, eu, !monitorando))}><Icone n="olho" t={18} />{monitorando ? 'Deixar de monitorar' : 'Quero monitorar'}</button>,
          podeEncerrar && <button key="en" className="perigo quieto" onClick={() => abrir('encerrar')}><Icone n="fechar" t={18} />Encerrar sem resolver</button>,
        ].filter(Boolean)
        return (
          <div className="acoes-item" data-depois={agora || !orbita ? '' : undefined}>
            {principal && !fechaAqui && <span className={'aj-par largo' + (cmd ? ' it-fechar' : '')}><button className="primario largo grande" onClick={() => (cmd ? fecharComACaixa() : abrir('fechar'))}>{i.formato === 'simples' ? 'Fechar como resolvido' : 'Concluir o monitoramento'}</button><Ajuda chave="concluir" /></span>}
            {soChefe && souPart && <small className="dica">Marque as etapas e mande fotos, relatórios e resultados até o prazo. Quem encerra é o chefe.</small>}
            {faltamEtapas > 0 && souPart && <small className="dica">{faltamEtapas === 1 ? 'Falta 1 etapa' : `Faltam ${faltamEtapas} etapas`} para poder fechar.</small>}
            {registrar && <div className="acao-unica"><button onClick={() => abrir('entrega')}>Registrar o que foi feito <Ajuda chave="g4-registrar-feito" /></button></div>}
            {parteCmd && <div className="acao-unica"><span className="aj-par"><button onClick={() => abrir('parte')}>Concluí minha parte</button><Ajuda chave="minha-parte" /></span><small className="dica">{atrasado(i) ? 'Está atrasado. ' : ''}Quem fecha é {nomesResponsaveis(i)} (responsável).</small></div>}
            {extras.length > 0 && <div className="acoes secundarias it-lista">{extras}<Ajuda chave="g4-item-mais" /></div>}
          </div>
        )
      })()}
      {painel === 'recusar' && (
        <section className="bloco painel">
          <h2>Recusar apoio</h2>
          <p className="dica">A justificativa é obrigatória. Quem pediu o apoio é avisado.</p>
          <textarea placeholder="Por que você não pode apoiar? (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { await recusarApoio(i, eu, texto); fechar() })}>Recusar apoio</button><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'editar' && (
        <section className="bloco painel">
          <h2>Editar<Ajuda chave="editar" /></h2>
          <label className="campo">Assunto<input value={ed.titulo} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} /></label>
          <label className="campo">Descrição<textarea value={ed.descricao} onChange={(e) => setEd({ ...ed, descricao: e.target.value })} rows={3} /></label>
          <div className="filtros">{NIVEIS.map((n) => <button key={n.n} className={'pilula' + (ed.nivel === n.n ? ' on' : '')} onClick={() => setEd({ ...ed, nivel: n.n })}>{n.nome}</button>)}</div>
          <label className="campo">Prazo<input type="date" value={ed.prazo} onChange={(e) => setEd({ ...ed, prazo: e.target.value })} /></label>
          <textarea placeholder="Motivo da edição (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => {
            const [a, m, d] = ed.prazo.split('-').map(Number)
            const prazo = ed.prazo ? new Date(a, m - 1, d, 23, 59).getTime() : i.prazo
            await editarItem(i, eu, { titulo: ed.titulo.trim(), descricao: ed.descricao.trim() || undefined, nivel: ed.nivel, prazo: new Date(prazo).toDateString() === new Date(i.prazo).toDateString() ? i.prazo : prazo }, texto); fechar()
          })}>Salvar</button><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'repassar' && (
        <section className="bloco painel">
          <h2>Repassar<Ajuda chave="repassar" /></h2>
          <p className="dica">O prazo continua o mesmo ({quando(i.prazo)}). Fica no histórico com seu nome, a data e o motivo.</p>
          {!souPart && parts.length > 0 && (
            <label className="campo">Tirar de<select value={de} onChange={(e) => setDe(e.target.value)}>{parts.map(([id, x]) => <option key={id} value={id}>{x.nome}</option>)}</select></label>
          )}
          <p className="rot">Passar para</p>
          <EscolherPessoas membros={paraRepasse} acima={acimaAqui} escolhidos={novos} mudar={(l) => setNovos(l.slice(-1))} online={online} ferias={ferias} />
          <textarea placeholder="Motivo do repasse (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !novos.length} onClick={() => void executar(async () => {
            const para = paraRepasse.find((m) => m.id === novos[0]); if (!para) return
            await repassarItem(i, eu, de, para, texto); fechar(); if (de === eu.id && !souCriador && !veTudo) ir('#caixa')
          })}>Repassar</button><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'fechar' && (
        <section className="bloco painel">
          <h2>{i.formato === 'simples' ? 'Fechar como resolvido' : 'Concluir o monitoramento'}<Ajuda chave="concluir" /></h2>
          <textarea placeholder="Como foi resolvido (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo (opcional)" />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await fecharItem(i, eu, texto, arquivos, veTudo || adm); fechar() })}>Fechar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'encerrar' && (
        <section className="bloco painel">
          <h2>Encerrar sem resolver<Ajuda chave="encerrar" /></h2>
          <p className="dica">Use quando não vai mais ser feito. Fica no histórico com seu nome, a data e o motivo, e todos são avisados.</p>
          <textarea placeholder="Por que não vai ser feito? (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="perigo" disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await (podeGerir ? cancelarItem(i, eu, texto) : rejeitarItem(i, eu, texto, veTudo || adm)); fechar() })}>Encerrar</button><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'gente' && (
        <section className="bloco painel">
          <h2>Passar ou pedir apoio</h2>
          <div className="it-gente">
            {pode && (souPart || souCriador) && <button type="button" onClick={() => abrir('apoio')}><b>Pedir apoio</b><small>Outra pessoa ajuda. Quem já está continua.</small></button>}
            {podeRepassar && <button type="button" onClick={() => abrir('repassar')}><b>Passar para outra pessoa</b><small>Sai de uma pessoa e vai para outra, com o mesmo prazo.</small></button>}
          </div>
          <div className="linha-botoes"><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'cobrar' && (
        <section className="bloco painel">
          <h2>Cobrança escrita<Ajuda chave="cobrar" /></h2>
          {colegaCobra && <small className="dica">Vai só para {nomesResponsaveis(i)}, o responsável que fecha o comando.</small>}
          <textarea placeholder="Escreva a cobrança" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await cobrar(i, eu, texto); fechar() })}>Enviar cobrança</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'apoio' && (
        <section className="bloco painel">
          <h2>Adicionar apoio<Ajuda chave="apoio" /></h2>
          <p className="dica">Quem aceitar compartilha o prazo e também pode fechar e adicionar outros.</p>
          <EscolherPessoas membros={paraApoio} acima={acimaAqui.filter((m) => m.id !== i.criador)} escolhidos={novos} mudar={setNovos} online={online} ferias={ferias} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !novos.length} onClick={() => void executar(async () => { await adicionarApoio(i, eu, paraApoio.filter((m) => novos.includes(m.id))); fechar() })}>Adicionar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'entrega' && (
        <section className="bloco painel">
          <h2>Registrar o que foi feito</h2>
          <p className="dica">Escreva em uma frase e, se puder, mande uma foto. Quem criou é avisado.</p>
          <textarea placeholder="O que foi feito? (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo" camera={i.formato === 'obra'} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await registrarEntrega(i, eu, texto, arquivos, i.formato === 'obra' ? await posicao() : undefined); fechar() })}>Registrar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'parte' && (
        <section className="bloco painel">
          <h2>Concluir minha parte<Ajuda chave="minha-parte" /></h2>
          <textarea placeholder="Justificativa (obrigatória)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Foto (opcional)" />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await concluirParte(i, eu, texto, arquivos); fechar() })}>Concluir</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}

      {i.fechamento && i.status === 'resolvido' && <section className="bloco ok-bloco"><h2>Resolvido por {i.fechamento.nome}</h2><p>{i.fechamento.texto}</p><Anexos lista={i.fechamento.anexos} filme={() => filmeDoComando(i)} titulo={i.tipo === 'comando' ? 'Fotos do comando' : 'Fotos da tarefa'} /></section>}
      {i.rejeicao && i.status === 'rejeitado' && <section className="bloco"><h2>Rejeitado por {i.rejeicao.nome}</h2><p>{i.rejeicao.texto}</p></section>}
      {i.cancelamento && i.status === 'cancelado' && <section className="bloco"><h2>Cancelado por {i.cancelamento.nome} · {quando(i.cancelamento.em)}</h2><p>{i.cancelamento.texto}</p></section>}

      </div>
      <div className="it-b">
      {!orbita && <><div className="it-lados" role="group" aria-label="O que ver">{([['historico', 'Histórico', regs.length], ['equipe', 'Equipe', parts.length]] as [AbaItem, string, number][]).map(([id, t, n]) => <button key={id} type="button" aria-pressed={(aba || 'historico') === id} onClick={() => setAba(id)}>{t}{n > 0 && <i>{n}</i>}</button>)}</div>{equipe}</>}
      <section className="bloco it-hist">
        <h2>Histórico</h2>
        {regs.map((r) => (
          <div key={r.id} className={'registro ' + r.tipo}>
            <small>{quando(r.em)} · <b>{r.nome}</b></small>
            <p>{rotuloFone(r.tipo)} {r.de && r.para && r.tipo.startsWith('prazo_') && r.tipo !== 'prazo_retirado' ? <b>{dia(r.de)} → {dia(r.para)} (+{rotuloDias(diasEntre(r.de, r.para))}) </b> : null}<ComArroba texto={r.texto} />{r.pendente ? ' (aguardando validação)' : ''}{r.validado_por ? ` (validado por ${r.validado_por})` : ''}</p>
            <Anexos lista={r.anexos} filme={() => filmeDoComando(i)} titulo={i.tipo === 'comando' ? 'Fotos do comando' : 'Fotos da tarefa'} />
          </div>
        ))}
        {i.arquivado && !guardado.has(i.id) ? <p className="dica" role="status" aria-live="polite">Buscando o histórico guardado…</p>
          : !regs.length && <p className="dica">Sem registros ainda.</p>}
        {orbita && !cmd && !painel && (pode || soVe) && aba !== 'comentar' && <button type="button" className="orb-bt it-responder" onClick={() => setAba('comentar')}><Icone n="chat" t={18} />Responder <Ajuda chave="g4-responder" /></button>}
        {(pode || soVe) && (!orbita || ((aba === 'comentar' || (cmd && !aba)) && !painel)) && (
          <div className="comentar">
            {!cmd && <p className="dica aj-linha">Comentar<Ajuda texto={`${AJUDA.comentar} ${AJUDA.arroba} ${AJUDA.anexar}`} /></p>}
            <TextoComArroba placeholder={orbita ? 'Escreva aqui' : 'Escreva aqui. Use @ para marcar alguém'} valor={comentario} mudar={setComentario} rows={2} pessoas={paraArroba} online={online} />
            {/* dono 27/12: no projeto da Central foto e documento ficam dentro da tarefa da etapa, nunca soltos */}
            {doTime ? <small className="dica">Foto e documento vão dentro da sua tarefa, na etapa.</small> : <EscolherArquivos arquivos={anexosCom} mudar={setAnexosCom} rotulo={cmd ? '' : undefined} />}
            <button aria-label={cmd ? 'Enviar' : undefined} disabled={ocupado || (!comentario.trim() && !anexosCom.length)} onClick={() => void executar(async () => {
              const anexos = anexosCom.length ? await enviarVarios(`itens/${i.id}`, anexosCom) : undefined
              await comentar(i, eu, comentario.trim(), anexos, marcadosNoTexto(comentario, paraArroba)); setComentario(''); setAnexosCom([]); if (orbita && !cmd) setAba('historico')
            })}>{cmd ? <Icone n="seta" t={20} /> : 'Enviar'}</button>
          </div>
        )}
      </section>

      {orbita && !cmd && !painel && !emFoco && <button type="button" className="fo-mais" aria-haspopup="dialog" onClick={() => { setMais(true); setAba('') }}>Mais opções</button>}
      {mais && !painel && <OpcoesDoItem fechar={() => { setMais(false); setPararConf(false) }} />}
      <div className="linha-botoes rodape">
        <span className="aj-par"><BotaoRelatorio gerar={() => relatorioItem(i)} semPeriodo rotulo="Gerar relatório" /><Ajuda chave="relatorio-item" /></span>
        {!aberto && (souPart || souCriador) && <button onClick={() => void executar(() => reabrirItem(i, eu))}>Reabrir</button>}
        {/* dois toques: o primeiro pede a confirmação no próprio botão (parar não tem volta: o próximo não é criado) */}
        {i.repetir && podeGerir && <button data-fica="" className={pararConf ? 'perigo' : 'quieto'} disabled={ocupado} onBlur={() => setPararConf(false)} onClick={() => { if (!pararConf) { setPararConf(true); return } void executar(() => pararRepeticao(i, eu)) }}>{pararConf ? 'Confirmar: parar de repetir' : 'Parar de repetir'}</button>}
        {(souCriador || (eu.dono && veTudo)) && <button className="perigo quieto" onClick={() => void pedirSenha(`Excluir "${i.titulo}". Ele vai para a lixeira e o ADM pode restaurar em até 30 dias.`).then((ok) => { if (ok) void executar(async () => { await excluirItem(i); ir('#caixa') }) })}>Excluir</button>}
      </div>
      </div>
    </article>
  )
}

/** Cronômetro do atendimento: conta desde "Iniciar" até fechar. */
function Cronometro({ desde, ate, quem }: { desde: number; ate: number; quem?: string }) {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => { if (ate) return; const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t) }, [ate])
  const ms = Math.max(0, (ate || agora) - desde)
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60
  const t = d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m}min`
  return <span className="cronometro"><Sinal icone="relogio" sempre="⏱️" /> {ate ? 'Atendido em' : 'Em atendimento há'} <b>{t}</b>{quem ? ` · ${quem}` : ''}</span>
}
