import { Ajuda } from './Ajuda'
import { BotaoCentral, nomeQuem } from './NaCentral'
import { lerItem, temCentral } from '../lib/central'
import { SeloCobrado } from './SeloCobrado'
import { pedirSenha } from './PedirSenha'
import { Icone } from '../icones'
import { useEffect, useState, type CSSProperties } from 'react'
import {
  aceitarApoio, adicionarApoio, pararRepeticao, iniciarItem, recusarApoio, cancelarItem, cobrar, editarItem, monitorar, repassarItem, comentar, concluirParte, definirPctProjeto, pedirIA, encerrarDiligencia, escutarDiligencia, informarMinhaParte, enviarVarios, excluirItem, fecharItem, informarProgresso, reabrirItem, rejeitarItem, validarProgresso, avancar, registrarEntrega,
} from '../lib/dados'
import { andamento, assinatura, noRadar, podeMarcar, atrasado, ehNucleo, ehResponsavel, nomesResponsaveis, semPct, temResponsavel, falta, fechado, NIVEIS, rotuloItem, percentual, quando, dia, type Item, type Membro, type Nivel, type Registro, type Diligencia } from '../lib/modelo'
import { Anexos, Avatar, Barra, ComArroba, EscolherArquivos, EscolherPessoas, TextoComArroba, marcadosNoTexto, useAcao } from '../ui'
import { BotaoRelatorio, relatorioAuditoria, relatorioItem } from './Relatorio'
import { CarimboCiencia } from './Ciencia'
import { StatusCobrancas } from './Cobranca'
import { darCiencia } from '../lib/ciencia'
import { diaCurto, frase } from '../lib/repeticao'
import { contaEtapas } from '../lib/etapas'
import { EtapasCartoes } from './Etapas'
import { PrazoA } from './MaisPrazo'
import { diasEntre, historicoPrazo, rotuloDias } from '../lib/maisPrazo'
import { decidirPrazo, pedirPrazo, retirarPedidoPrazo } from '../lib/dados'
import { adicionarEtapa, concluirEtapa, desfazerEtapa, gerarEtapas, tirarEtapa } from '../lib/dados'
import { useFeriasOrgao } from '../lib/usarFerias'
import { useAssuntos } from '../lib/usarAssuntos'
import { useGuardado } from '../lib/usarArquivo'
import { FILTRO_ASSUNTO, assuntosDoItem } from '../lib/assuntos'
import { AssuntosNoItem } from './Assuntos'
import { criarAssunto, mudarAssuntosItem } from '../lib/dados'
import { posicao, ultimaPosicao } from '../lib/posicao'
import { LigarAoPlano, RitmoDoMonitoramento } from './RitmoMonitoramento'

const ROTULO: Record<Registro['tipo'], string> = {
  comentario: '💬', progresso: '📈', validacao: '✅ Validou', parte: '☑️ Concluiu a parte', fechamento: '✅ Resolveu', rejeicao: '⛔ Rejeitou',
  cobranca: '⏰ Cobrança', apoio: '🤝', reaberto: '↩️', cancelamento: '🚫 Cancelou:', edicao: '✏️ Editou:', repasse: '🔁', monitorar: '👁️', inicio: '▶️', recusa_apoio: '🙅 Recusou o apoio:', entrega: '📦 Entrega:', parte_pct: 'Informou a parte:', etapa: '✅ Concluiu a etapa:', etapa_desfeita: '↩️ Desfez a etapa:',
  prazo_pedido: '⏳ Pediu mais prazo', prazo_aprovado: '✅ Aprovou o novo prazo', prazo_negado: '⛔ Negou o pedido de prazo', prazo_retirado: '↩️', substituto: 'Substituto nas férias:',
}

type Painel = '' | 'minhaparte' | 'pctprojeto' | 'avanco' | 'entrega' | 'recusar' | 'fechar' | 'rejeitar' | 'apoio' | 'progresso' | 'parte' | 'cobrar' | 'cancelar' | 'editar' | 'repassar'

export function ItemTela({ item, eu, membros, online, veTudo, adm, ir }: { item?: Item; eu: Membro; membros: Membro[]; online: Set<string>; veTudo: boolean; adm: boolean; ir: (h: string) => void }) {
  const [painel, setPainel] = useState<Painel>('')
  const ferias = useFeriasOrgao()
  const todosAssuntos = useAssuntos()
  // sugestão 10: cartão fechado há mais de 90 dias, enquanto o histórico guardado não chega
  const guardado = useGuardado()
  const [mais, setMais] = useState(false)
  const [texto, setTexto] = useState('')
  const [arquivos, setArquivos] = useState<File[]>([])
  const [pct, setPct] = useState(0)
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
  if (!item) return <p className="dica">Carregando… (se não abrir, você não tem acesso a este item)</p>
  const i = item
  const parts = Object.entries(i.participantes ?? {})
  const souPart = Boolean(i.participantes?.[eu.id])
  const souCriador = i.criador === eu.id
  const pode = souPart || souCriador || veTudo || adm
  const aberto = !fechado(i)
  const p = percentual(i)
  // sugestão 5: com etapas, a % vem das etapas com prova (o % à mão some); ajustar: quem criou, responsável, chefe e ADM
  const comEtapas = i.formato !== 'simples' && contaEtapas(i.etapas).total > 0
  const podeAjustarEtapas = aberto && (souCriador || ehResponsavel(i, eu.id) || veTudo || adm)
  const regs = Object.entries(i.registros ?? {}).map(([id, r]) => ({ ...r, id })).sort((a, b) => a.em - b.em)
  const pendentes = regs.filter((r) => r.tipo === 'progresso' && r.pendente)
  const fotos = regs.flatMap((r) => r.anexos ?? []).filter((a) => a.tipo.startsWith('image/'))
  const meuNucleo = ehNucleo(eu.tipo)
  const paraApoio = membros.filter((m) => m.ativo && !i.participantes?.[m.id] && m.id !== i.criador && (meuNucleo || m.tipo === 'setor') && podeMarcar(eu, m))
  const fechar = () => { setPainel(''); setTexto(''); setArquivos([]); setNovos([]); setMais(false) }
  const abrir = (x: Painel) => {
    fechar(); setPainel(x); setPct(x === 'avanco' ? 10 : Math.min(100, (i.progresso ?? 0) + 10))
    if (x === 'editar') setEd({ titulo: i.titulo, descricao: i.descricao ?? '', nivel: i.nivel, prazo: new Date(i.prazo - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) })
    if (x === 'repassar') setDe(souPart ? eu.id : (parts.find(([, y]) => y.papel === 'destino')?.[0] ?? ''))
  }
  // Cancelar / Editar: quem criou, o Chefe Maior e o ADM. Repassar: também quem está executando.
  // B2-16: o chefe do topo visitando a secretaria acompanha, comenta e cobra; editar, cancelar e repassar ficam com quem criou e o Secretário
  const podeGerir = souCriador || (veTudo && !eu.visita) || adm
  const podeRepassar = podeGerir || souPart
  // sugestão 6: quem está no comando (e não pode mudar o prazo) pede; quem mandou, o chefe ou o ADM decide
  const podeDecidirPrazo = aberto && podeGerir
  const podePedirPrazo = aberto && souPart && !podeGerir && !i.pedido_prazo
  // B2-21: no comentário, @ marca quem você pode marcar (quem já está no comando só recebe o alerta)
  const paraArroba = membros.filter((m) => m.ativo && m.id !== eu.id && !m.dono && m.usuario && (meuNucleo || m.tipo === 'setor' || i.participantes?.[m.id] || m.id === i.criador) && (podeMarcar(eu, m) || i.participantes?.[m.id] || m.id === i.criador))
  const paraRepasse = membros.filter((m) => m.ativo && !i.participantes?.[m.id] && (meuNucleo || m.tipo === 'setor') && podeMarcar(eu, m))
  const monitorando = Boolean(i.monitores?.[eu.id])

  return (
    <article className="detalhe">
      <button className="quieto voltar" onClick={() => history.back()}>‹ Voltar</button>
      <div className="l1">
        {i.nivel === 'urgente' && aberto && <span className="tag u">URGENTE</span>}
        {atrasado(i) && <span className="tag a">ATRASADO</span>}
        {i.nivel === 'media' && <span className="tag">Média</span>}
        {/* sugestão 6: pedido de mais prazo aguardando resposta */}
        {aberto && i.pedido_prazo && <span className="tag mp-tag">Pediu +{rotuloDias(diasEntre(i.pedido_prazo.de, i.pedido_prazo.para))}</span>}
        <span className="tag">{rotuloItem(i)}</span>
        {i.status === 'resolvido' && <span className="tag v">Resolvido</span>}
        {i.status === 'rejeitado' && <span className="tag">Rejeitado</span>}
        {i.status === 'cancelado' && <span className="tag">Cancelado</span>}
        {Object.keys(i.monitores ?? {}).length > 0 && <span className="tag">👁️ Monitorado</span>}
      </div>
      <h1 className={i.nivel === 'urgente' && aberto ? 'pisca-texto' : ''}>{i.titulo}</h1>
      <SeloCobrado i={i} />
      <p className="assinatura">{i.criador_assinatura} · {quando(i.criado_em)}</p>
      {/* sugestão 9 (14/12, desenho A): assuntos do cartão; um toque abre as Demandas daquele assunto */}
      <AssuntosNoItem lista={assuntosDoItem(i, todosAssuntos)} todos={todosAssuntos} pode={pode && !eu.visita} texto={`${i.titulo} ${i.descricao ?? ''}`}
        salvar={(ids) => mudarAssuntosItem(i, eu, ids, todosAssuntos)} criar={(nome, cor) => criarAssunto(eu, nome, cor, todosAssuntos)}
        filtrar={(id) => { sessionStorage.setItem(FILTRO_ASSUNTO, id); ir('#caixa/todos') }} />
      {dil?.aberta && (
        <section className="diligencia">
          <p><b>Em diligência de auditoria.</b> {dil.responsavel_nome} (responsável) marcou <b>{dil.pct_responsavel}%</b>; {Object.values(dil.partes).map((x) => `${x.nome} declarou ${x.pct}%`).join(', ')}. Só você (chefe) vê isto.</p>
          <div className="linha-botoes">
            <BotaoRelatorio semPeriodo rotulo="Relatório de auditoria" gerar={() => relatorioAuditoria(i, dil)} />
            <button className="quieto" disabled={ocupado} onClick={() => void executar(() => pedirIA('auditoria', i.id).then(() => undefined))}><Icone n="ia" t={15} />{dil.ia ? 'Pedir nova avaliação' : 'Avaliação do time'}</button><Ajuda chave="ia-diligencia" />
            <button className="quieto" disabled={ocupado} onClick={() => void executar(() => encerrarDiligencia(i.id, eu))}>Encerrar diligência</button>
          </div>
          {dil.ia && <div className="dil-ia"><p className="dil-ia-tit"><b>Avaliação inicial do time</b> · {quando(dil.ia.em)} · só um auxílio, a decisão é sua</p>{dil.ia.texto.split('\n').filter((t) => t.trim()).map((t, k) => <p key={k}>{t}</p>)}</div>}
        </section>
      )}
      {noRadar(i) && <p className="radar-faixa grande"><Icone n="olho" t={16} />Esta tarefa está no radar do(a) {Object.values(i.radar ?? {}).join(', ')}</p>}
      {i.descricao && <p className="descricao"><ComArroba texto={i.descricao} /></p>}
      {/* lote 2 (13/12): prazo, andamento e responsável juntos num resumo; mesmas informações de antes */}
      <section className={'it-resumo' + (i.formato !== 'simples' ? ' com-pct' : '')}>
      <div className="fatos">
        <span>⏱️ Prazo: <b>{quando(i.prazo)}</b> {aberto && <em className={atrasado(i) ? 'alerta' : ''}>({falta(i.prazo)})</em>}</span>
        {i.local && <span>📍 {i.local}</span>}
        {/* sugestão 3 (14/12): comando que se repete; mostra a regra e quando chega o próximo */}
        {i.repetir && <span className="it-repete">🔁 {frase(i.prazo, i.repetir)} · <b>próximo chega em {diaCurto(i.repetir.proxima)}</b>{i.repetir.ate ? ` · até ${diaCurto(i.repetir.ate)}` : ''}</span>}
        {i.iniciado_em && <Cronometro desde={i.iniciado_em} ate={aberto ? 0 : (i.fechamento?.em ?? i.rejeicao?.em ?? i.cancelamento?.em ?? i.atualizado_em ?? 0)} quem={i.iniciado_nome} />}
        {i.formato !== 'simples' && <span>👤 {Object.keys(i.responsaveis ?? {}).length > 1 ? 'Responsáveis' : 'Responsável'}: <b>{nomesResponsaveis(i) || (i.medida ? 'sem responsável (todos do item informam)' : 'sem responsável (cada um conclui sua parte)')}</b></span>}
        {i.medida && <span>{semPct(i) ? '📦 Sem porcentagem (por entregas)' : '📈 Com porcentagem'}</span>}
      </div>
      {i.formato !== 'simples' && (semPct(i)
        ? <div className="pct-grande sem-pct"><b>{andamento(i)}</b></div>
        : <div className="pct-grande" style={{ '--p': p } as CSSProperties} role="img" aria-label={`Andamento ${p}%`}><b>{p}%</b><Barra pct={p} /></div>)}
      </section>
      {/* dono 21/12 (item 9): todo monitoramento mostra o previsto x realizado pela data e avisa antes de atrasar */}
      {i.formato !== 'simples' && aberto && <RitmoDoMonitoramento i={i} />}
      {/* sugestão 6 (14/12, desenho A "prazo na mão"): quem está no comando pede mais prazo; quem mandou, o chefe ou o ADM decide */}
      {aberto && (i.pedido_prazo || podePedirPrazo || regs.some((r) => r.tipo.startsWith('prazo_'))) && (
        <PrazoA prazo={i.prazo} criadoEm={i.criado_em} pedido={i.pedido_prazo} historico={historicoPrazo(regs)}
          quemDecide={i.criador_nome || 'quem mandou'} podePedir={podePedirPrazo} podeDecidir={podeDecidirPrazo} souQuemPediu={i.pedido_prazo?.uid === eu.id}
          pedir={(para, motivo) => pedirPrazo(i, eu, para, motivo)}
          decidir={(ok, t) => decidirPrazo(i, eu, ok, t)}
          retirar={() => retirarPedidoPrazo(i, eu)} />
      )}

      {/* sugestão 5 (14/12, desenho A): etapas do monitoramento montadas pela IA; cada etapa só se conclui com prova */}
      {i.formato !== 'simples' && (comEtapas || podeAjustarEtapas) && (
        <EtapasCartoes etapas={i.etapas} podeMarcar={aberto && pode} podeEditar={podeAjustarEtapas}
          concluir={async (e, t, f) => concluirEtapa(i, eu, e, t, f, i.formato === 'obra' ? await posicao() : undefined)}
          desfazer={(e) => void executar(() => desfazerEtapa(i, eu, e))}
          apagar={(e) => void executar(() => tirarEtapa(i, e))}
          adicionar={(c, t) => void executar(() => adicionarEtapa(i, c, t))}
          refazerIA={() => void executar(async () => { await gerarEtapas(i.id) })} />
      )}

      {i.formato === 'obra' && (fotos.length > 0 || ultimaPosicao(regs)) && (() => {
        // dono 21/12: quem atualiza a obra manda a localização do aparelho; ela vai para o mapa do Plano da gestão
        const u = ultimaPosicao(regs)
        return <section className="bloco"><h2>📸 Fotos da obra</h2>{fotos.length > 0 && <Anexos lista={fotos} />}
          {u && <p className="dica ob-local">📍 Última localização: enviada por {u.nome.split(' ')[0]} em {quando(u.local.em)} (precisão de {u.local.prec} m). Ela marca a obra no mapa do Plano da gestão.</p>}</section>
      })()}

      <section className="bloco">
        <h2>Equipe e apoio</h2>
        <div className="equipe">
          {parts.map(([id, x]) => {
            const m = membros.find((y) => y.id === id)
            return (
              <div key={id} className="pessoa-linha">
                <Avatar nome={x.nome} uid={id} on={online.has(id)} />
                <span>{m ? assinatura(m) : x.nome}<small>{x.substitui_nome ? `no lugar de ${x.substitui_nome}, de férias · ` : ''}{x.papel === 'apoio' ? `apoio${x.aceito ? ' · aceitou (prazo compartilhado)' : x.aceito === false ? ' · recusou: ' + (x.justificativa ?? '') : ' · aguardando aceite'}` : 'destino'}{i.formato !== 'simples' && !i.medida && !i.responsavel ? (x.concluiu ? ' · parte concluída' : ' · parte pendente') : ''}{(i.formato === 'simples' || i.pct_parte) && ehResponsavel(i, id) ? ' · RESPONSÁVEL' : ''}{i.pct_parte && x.parte_pct != null ? ` · parte: ${x.parte_pct}%` : ''}{i.formato === 'simples' && temResponsavel(i) && !ehResponsavel(i, id) && x.concluiu ? ' · concluiu a parte' : ''}</small></span>
              </div>
            )
          })}
        </div>
        {/* B2-04: ciência (carimbo de que viu, não é iniciar) */}
        <CarimboCiencia i={i} />
        <StatusCobrancas item={i} />
        {aberto && souPart && i.criador !== eu.id && !i.ciencias?.[eu.id] && <button className="ci-dar" onClick={() => void darCiencia(eu, [i.id])}>Dar ciência</button>}{aberto && souPart && i.criador !== eu.id && !i.ciencias?.[eu.id] && <Ajuda chave="ciencia" />}
        {aberto && souPart && i.participantes?.[eu.id]?.papel === 'apoio' && i.participantes?.[eu.id]?.aceito == null && (
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado} onClick={() => void executar(() => aceitarApoio(i, eu))}>🤝 Aceitar apoio</button>
            <button className="quieto" disabled={ocupado} onClick={() => abrir('recusar')}>🙅 Recusar apoio</button>
          </div>
        )}
        {aberto && souPart && !i.iniciado_em && i.status === 'aberto' && (
          <button className="primario largo" disabled={ocupado} onClick={() => void executar(() => iniciarItem(i, eu))}>▶️ Iniciar atendimento</button>
        )}
      </section>

      <Mensagens />

      {pendentes.length > 0 && ehResponsavel(i, eu.id) && aberto && (
        <section className="bloco destaque">
          <h2>Validar progresso</h2>
          {pendentes.map((r) => (
            <div key={r.id} className="registro">
              <b>{r.nome}</b> informou <b>{r.inc != null ? `+${r.inc}%` : `${r.pct}%`}</b>{r.texto ? `: ${r.texto}` : ''}<Anexos lista={r.anexos} />
              {validar?.id === r.id ? (
                <>
                  <textarea placeholder="Justificativa da validação" value={validar.texto} onChange={(e) => setValidar({ id: r.id!, texto: e.target.value })} />
                  <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await validarProgresso(i, eu, r.id!, validar.texto); setValidar(null) })}>Validar {r.inc != null ? `+${r.inc}%` : `${r.pct}%`}</button>
                </>
              ) : <button className="mini" onClick={() => setValidar({ id: r.id!, texto: '' })}>Validar</button>}
            </div>
          ))}
        </section>
      )}

      {aberto && !painel && (pode || podeGerir || podeRepassar || veTudo || temCentral(eu)) && (() => {
        // Só o essencial à vista: a ação principal grande; o resto fica em "Mais ações".
        // B2-25: comando com responsável: só o responsável e quem criou fecham; os outros concluem a parte
        const comResp = (i.formato === 'simples' || Boolean(i.pct_parte)) && temResponsavel(i)
        const principal = pode && (comResp ? souCriador || ehResponsavel(i, eu.id) || veTudo : souPart || souCriador)
        const parteCmd = pode && i.formato === 'simples' && comResp && souPart && !ehResponsavel(i, eu.id) && !i.participantes?.[eu.id]?.concluiu
        // B2-27: no monitoramento com % por parte, o responsável define o % do projeto e os outros informam a parte deles
        const pctParte = pode && i.pct_parte ? (ehResponsavel(i, eu.id)
          ? <span className="aj-par"><button onClick={() => { setPct(i.progresso ?? 0); abrir('pctprojeto') }}>Definir o % do projeto</button><Ajuda chave="pct-projeto" /></span>
          : souPart ? <span className="aj-par"><button onClick={() => { setPct(i.participantes?.[eu.id]?.parte_pct ?? 0); abrir('minhaparte') }}>Informar minha parte{i.participantes?.[eu.id]?.parte_pct != null ? ` (hoje ${i.participantes[eu.id].parte_pct}%)` : ''}</button><Ajuda chave="parte-pct" /></span> : null) : null
        const podeAvancar = souPart || souCriador || ehResponsavel(i, eu.id)
        const progresso = comEtapas ? null : pctParte ?? (pode && i.formato !== 'simples' && (i.medida ? podeAvancar && (semPct(i)
          ? <button onClick={() => abrir('entrega')}>📦 Registrar entrega</button>
          : <button onClick={() => abrir('avanco')}>📈 Informar avanço</button>) : i.responsavel ? <button onClick={() => abrir('progresso')}>📈 Informar %</button> : souPart && !i.participantes?.[eu.id]?.concluiu && <button onClick={() => abrir('parte')}>☑️ Concluir minha parte</button>))
        const extras = [
          pode && (souPart || souCriador) && <span key="ap" className="aj-par"><button onClick={() => abrir('apoio')}>🤝 Adicionar apoio</button><Ajuda chave="apoio" /></span>,
          pode && veTudo && (atrasado(i) || Boolean(eu.visita)) && <span key="co" className="aj-par"><button onClick={() => abrir('cobrar')}>⏰ Cobrar</button><Ajuda chave="cobrar" /></span>,
          podeRepassar && <span key="re" className="aj-par"><button onClick={() => abrir('repassar')}>🔁 Repassar</button><Ajuda chave="repassar" /></span>,
          podeGerir && <span key="ed" className="aj-par"><button onClick={() => abrir('editar')}>✏️ Editar</button><Ajuda chave="editar" /></span>,
          veTudo && !souCriador && <span key="mo" className="aj-par"><button className={monitorando ? 'on' : ''} disabled={ocupado} onClick={() => void executar(() => monitorar(i, eu, !monitorando))}>👁️ {monitorando ? 'Monitorando' : 'Quero monitorar'}</button><Ajuda chave="monitorar" /></span>,
          veTudo && i.formato !== 'simples' && !i.plano && <LigarAoPlano key="lp" i={i} />,
          temCentral(eu) && <BotaoCentral key="ct" onde="item" quem={nomeQuem(eu.nome)} ler={() => lerItem(i)}
            base={{ tipo: 'item', ref: i.id, nome: i.titulo, origem: `Prazo ${new Date(i.prazo).toLocaleDateString('pt-BR')}${i.responsavel_nome ? ' · ' + i.responsavel_nome : ''}` }} />,
          pode && (souPart || souCriador) && <button key="rj" className="perigo quieto" onClick={() => abrir('rejeitar')}>⛔ Rejeitar</button>,
          podeGerir && <span key="ca" className="aj-par"><button className="perigo quieto" onClick={() => abrir('cancelar')}>🚫 Cancelar item</button><Ajuda chave="cancelar" /></span>,
        ].filter(Boolean)
        return (
          <div className="acoes-item">
            {principal && <span className="aj-par largo"><button className="primario largo grande" onClick={() => abrir('fechar')}>✅ Fechar como resolvido</button><Ajuda chave="concluir" /></span>}
            {progresso && <div className="acao-unica">{progresso}</div>}
            {parteCmd && <div className="acao-unica"><span className="aj-par"><button onClick={() => abrir('parte')}>Concluí minha parte</button><Ajuda chave="minha-parte" /></span><small className="dica">Quem fecha é {nomesResponsaveis(i)} (responsável).</small></div>}
            {extras.length > 0 && <>
              <button className="quieto mais-acoes" aria-expanded={mais} onClick={() => setMais(!mais)}>{mais ? '▴ Menos ações' : `⋯ Mais ações (${extras.length})`}</button>
              {mais && <div className="acoes secundarias">{extras}</div>}
            </>}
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
      {painel === 'cancelar' && (
        <section className="bloco painel">
          <h2>Cancelar<Ajuda chave="cancelar" /></h2>
          <p className="dica">Fica no histórico com seu nome, a data e o motivo. Todos do item são avisados.</p>
          <textarea placeholder="Motivo do cancelamento (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { await cancelarItem(i, eu, texto); fechar() })}>Cancelar o item</button><button className="quieto" onClick={fechar}>Voltar</button></div>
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
          <EscolherPessoas membros={paraRepasse} escolhidos={novos} mudar={(l) => setNovos(l.slice(-1))} online={online} ferias={ferias} />
          <textarea placeholder="Motivo do repasse (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !novos.length} onClick={() => void executar(async () => {
            const para = paraRepasse.find((m) => m.id === novos[0]); if (!para) return
            await repassarItem(i, eu, de, para, texto); fechar(); if (de === eu.id && !souCriador && !veTudo) ir('#caixa')
          })}>Repassar</button><button className="quieto" onClick={fechar}>Voltar</button></div>
        </section>
      )}
      {painel === 'fechar' && (
        <section className="bloco painel">
          <h2>Fechar como resolvido<Ajuda chave="concluir" /></h2>
          <textarea placeholder="Como foi resolvido (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo (opcional)" />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await fecharItem(i, eu, texto, arquivos); fechar() })}>Fechar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'rejeitar' && (
        <section className="bloco painel">
          <h2>Rejeitar</h2>
          <textarea placeholder="Justificativa (obrigatória)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { await rejeitarItem(i, eu, texto); fechar() })}>Rejeitar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'cobrar' && (
        <section className="bloco painel">
          <h2>Cobrança escrita<Ajuda chave="cobrar" /></h2>
          <textarea placeholder="Escreva a cobrança de follow-up" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await cobrar(i, eu, texto); fechar() })}>Enviar cobrança</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'apoio' && (
        <section className="bloco painel">
          <h2>Adicionar apoio<Ajuda chave="apoio" /></h2>
          <p className="dica">Quem aceitar compartilha o prazo e também pode fechar e adicionar outros.</p>
          <EscolherPessoas membros={paraApoio} escolhidos={novos} mudar={setNovos} online={online} ferias={ferias} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !novos.length} onClick={() => void executar(async () => { await adicionarApoio(i, eu, paraApoio.filter((m) => novos.includes(m.id))); fechar() })}>Adicionar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {(painel === 'minhaparte' || painel === 'pctprojeto') && (
        <section className="bloco painel">
          <h2>{painel === 'pctprojeto' ? 'Definir o % do projeto' : 'Informar minha parte'}<Ajuda chave={painel === 'pctprojeto' ? 'pct-projeto' : 'parte-pct'} /></h2>
          {painel === 'pctprojeto'
            ? <p className="dica">Você é o responsável: vale o % que você marcar, independente do que os outros informaram. Fica registrado.</p>
            : <p className="dica">Quanto da <b>sua parte</b> está pronto. Quem decide o % do projeto é {nomesResponsaveis(i)} (responsável).</p>}
          {painel === 'pctprojeto' && Object.values(i.participantes ?? {}).some((x) => x.parte_pct != null) && (
            <ul className="partes-lista">{Object.entries(i.participantes ?? {}).filter(([, x]) => x.parte_pct != null).map(([id, x]) => <li key={id}>{x.nome}: <b>{x.parte_pct}%</b></li>)}</ul>
          )}
          <label className="campo">Percentual: <b>{pct}%</b><input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} /></label>
          <textarea placeholder="O que foi feito (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo" camera={i.formato === 'obra'} />
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await (painel === 'pctprojeto' ? definirPctProjeto : informarMinhaParte)(i, eu, pct, texto, arquivos); fechar() })}>Enviar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'progresso' && (
        <section className="bloco painel">
          <h2>Informar progresso</h2>
          <label className="campo">Percentual: <b>{pct}%</b><input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} /></label>
          <textarea placeholder={pct > (i.progresso ?? 0) ? 'Justificativa (ou mande foto)' : 'Observação'} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Foto" camera={i.formato === 'obra'} />
          {i.responsavel !== eu.id && <p className="dica">O responsável ({i.responsavel_nome}) vai validar.</p>}
          <div className="linha-botoes"><button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await informarProgresso(i, eu, pct, texto, arquivos); fechar() })}>Enviar</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'avanco' && (
        <section className="bloco painel">
          <h2>Informar avanço</h2>
          <p className="dica">Hoje está em <b>{p}%</b>. Com este avanço vai para <b>{Math.min(100, p + pct)}%</b>.</p>
          {p >= 100 && <p className="dica">Já está em 100%. Feche como resolvido.</p>}
          <div className="opcoes avancos">
            {[5, 10, 15, 20, 25, 30, 50].map((v) => <button type="button" key={v} className={'opcao' + (pct === v ? ' on' : '')} disabled={p >= 100 || (v > 100 - p && v !== 5)} onClick={() => setPct(Math.max(1, Math.min(v, 100 - p)))}>+{v}%</button>)}
          </div>
          <textarea placeholder="O que foi feito neste avanço (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo (opcional)" camera={i.formato === 'obra'} />
          {temResponsavel(i) && !ehResponsavel(i, eu.id) && <p className="dica">Um responsável ({nomesResponsaveis(i)}) vai validar.</p>}
          <div className="linha-botoes"><button className="primario" disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await avancar(i, eu, pct, texto, arquivos, i.formato === 'obra' ? await posicao() : undefined); fechar() })}>Enviar +{pct}%</button><button className="quieto" onClick={fechar}>Cancelar</button></div>
        </section>
      )}
      {painel === 'entrega' && (
        <section className="bloco painel">
          <h2>Registrar entrega</h2>
          <textarea placeholder="Descreva a entrega (obrigatório)" value={texto} onChange={(e) => setTexto(e.target.value)} />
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

      {i.fechamento && i.status === 'resolvido' && <section className="bloco ok-bloco"><h2>Resolvido por {i.fechamento.nome}</h2><p>{i.fechamento.texto}</p><Anexos lista={i.fechamento.anexos} /></section>}
      {i.rejeicao && i.status === 'rejeitado' && <section className="bloco"><h2>Rejeitado por {i.rejeicao.nome}</h2><p>{i.rejeicao.texto}</p></section>}
      {i.cancelamento && i.status === 'cancelado' && <section className="bloco"><h2>Cancelado por {i.cancelamento.nome} · {quando(i.cancelamento.em)}</h2><p>{i.cancelamento.texto}</p></section>}

      <section className="bloco">
        <h2>Histórico</h2>
        {regs.map((r) => (
          <div key={r.id} className={'registro ' + r.tipo}>
            <small>{quando(r.em)} · <b>{r.nome}</b></small>
            <p>{ROTULO[r.tipo]} {r.de && r.para && r.tipo.startsWith('prazo_') && r.tipo !== 'prazo_retirado' ? <b>{dia(r.de)} → {dia(r.para)} (+{rotuloDias(diasEntre(r.de, r.para))}) </b> : null}{r.inc != null ? <b>+{r.inc}%{r.pct != null ? ` (total ${r.pct}%)` : ''} </b> : r.pct != null ? <b>{r.pct}% </b> : null}<ComArroba texto={r.texto} />{r.pendente ? ' (aguardando validação)' : ''}{r.validado_por ? ` (validado por ${r.validado_por})` : ''}</p>
            <Anexos lista={r.anexos} />
          </div>
        ))}
        {i.arquivado && !guardado.has(i.id) ? <p className="dica" role="status" aria-live="polite">Buscando o histórico guardado…</p>
          : !regs.length && <p className="dica">Sem registros ainda.</p>}
        {pode && (
          <div className="comentar">
            <p className="dica aj-linha">Comentar<Ajuda chave="comentar" /> · @ para marcar<Ajuda chave="arroba" /> · anexar<Ajuda chave="anexar" /></p>
            <TextoComArroba placeholder="Escrever um comentário (use @ para marcar alguém)" valor={comentario} mudar={setComentario} rows={2} pessoas={paraArroba} online={online} />
            <EscolherArquivos arquivos={anexosCom} mudar={setAnexosCom} />
            <button disabled={ocupado || (!comentario.trim() && !anexosCom.length)} onClick={() => void executar(async () => {
              const anexos = anexosCom.length ? await enviarVarios(`itens/${i.id}`, anexosCom) : undefined
              await comentar(i, eu, comentario.trim(), anexos, marcadosNoTexto(comentario, paraArroba)); setComentario(''); setAnexosCom([])
            })}>Enviar</button>
          </div>
        )}
      </section>

      <div className="linha-botoes rodape">
        <span className="aj-par"><BotaoRelatorio gerar={() => relatorioItem(i)} semPeriodo /><Ajuda chave="relatorio-item" /></span>
        {!aberto && (souPart || souCriador) && <button onClick={() => void executar(() => reabrirItem(i, eu))}>↩️ Reabrir</button>}
        {/* dois toques: o primeiro pede a confirmação no próprio botão (parar não tem volta: o próximo não é criado) */}
        {i.repetir && podeGerir && <button className={pararConf ? 'perigo' : 'quieto'} disabled={ocupado} onBlur={() => setPararConf(false)} onClick={() => { if (!pararConf) { setPararConf(true); return } void executar(() => pararRepeticao(i, eu)) }}>{pararConf ? 'Confirmar: parar de repetir' : '🔁 Parar de repetir'}</button>}
        {(souCriador || (eu.dono && veTudo)) && <button className="perigo quieto" onClick={() => void pedirSenha(`Excluir "${i.titulo}". Ele vai para a lixeira e o ADM pode restaurar em até 30 dias.`).then((ok) => { if (ok) void executar(async () => { await excluirItem(i); ir('#caixa') }) })}>Excluir</button>}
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
  return <span className="cronometro">⏱️ {ate ? 'Atendido em' : 'Em atendimento há'} <b>{t}</b>{quem ? ` · ${quem}` : ''}</span>
}
