import { AJUDA } from '../lib/ajuda'
import { paraCampo, prazoDoTexto } from '../lib/modelo'
import { vaiSair } from '../lib/paginaDado'
import { useEffect, useRef, useState } from 'react'
import { limitToLast, onValue, orderByKey, query, ref, set } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { editarAnalise, pedirAnalise, pedirReuniao, type Editado } from '../lib/dados'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { BotaoRelatorioTela } from './Relatorio'
import { BriefingApresentacao, quadrosDaReuniao } from './Apresentacao'
import { CAMPOS_ANALISE, CAMPOS_REUNIAO, JanelaEditar, revisadoPor } from './EditarIA'
import { pedirSenha } from './PedirSenha'
import { esquecerVolta, guardarVolta, lerVolta, linhasFeitas, marcarFeitas, pegarReabrir, voltar } from '../lib/voltaAnalise'
import { ApresViva, fatiar, useVistaApres, type Quadro } from './inicio/ApresViva'

/*
 * B3-20 (pedido do dono 06/12, Modelo B escolhido): em cada quadro de Dados públicos, "Veja a nossa análise" (dossiê da IA)
 * e "Reunião com o time de técnicos" (travado até abrir a análise). A IA só roda (e gasta crédito) quando o chefe aperta:
 * se já existe análise de hoje, abre ela; uma nova só com "Gerar nova análise". Robô da memória: o servidor manda a análise
 * anterior junto e a IA compara (functions/ia.js). Histórico em "Análises anteriores".
 */
type Mudou = { indicador: string; antes: string; agora: string; direcao: 'melhorou' | 'piorou' | 'igual' }
type Reuniao = { quadro_atual?: string; manter?: string[]; corrigir?: string[]; acoes?: { tecnico: string; acao: string; prazo: string }[]; cobrar_proxima?: string[]; nao_esperar?: string[]; em: number; /** dono 24/12: o chefe revisou o texto */ editado?: Editado }
export type Analise = {
  id: string; em: number; anterior_em?: number | null; situacao?: 'bom' | 'atencao' | 'critico'; resumo?: string; prazo?: string
  numeros?: { indicador: string; valor: string }[]; mudou?: Mudou[]; melhorar?: { ponto: string; como: string }[]; se_nao_melhorar?: string
  impacto?: { resolver?: string; deixar?: string }; prioridades?: { ordem: number; titulo: string; urgencia?: string }[]
  cobrar?: { quem: string; oque: string; ate: string }[]; reuniao?: Reuniao
  /** dono 24/12: o chefe revisou o texto (o original fica guardado) ou apagou a análise */ editado?: Editado; apagada?: Editado
}
const dia = (t?: number | null) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const hora = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const hoje = (t?: number) => dia(t) === dia(Date.now())
// a IA às vezes manda um texto em vez de lista: vira um item só (antes Object.values quebrava o texto em uma letra por linha)
const lista = <T,>(v: T[] | Record<string, T> | string | undefined): T[] => (Array.isArray(v) ? v : typeof v === 'string' ? (v.trim() ? [v as unknown as T] : []) : v && typeof v === 'object' ? Object.values(v) : [])

function useAnalises(escopo: string, quadro: string) {
  const [l, setL] = useState<Analise[] | null>(null)
  useEffect(() => onValue(query(ref(db, `instituicoes_extensoes/${INST}/analises_ia/${escopo}/${quadro}`), orderByKey(), limitToLast(20)),
    (s) => { const v = (s.val() ?? {}) as Record<string, Omit<Analise, 'id'>>; setL(Object.entries(v).map(([id, a]) => ({ ...a, id })).filter((a) => !a.apagada).sort((a, b) => b.em - a.em)) }, () => setL([])), [escopo, quadro])
  return l
}
function useVista(escopo: string, quadro: string) {
  const uid = auth.currentUser?.uid
  const [v, setV] = useState<number | null>(null)
  useEffect(() => (uid ? onValue(ref(db, `instituicoes_extensoes/${INST}/analises_vistas/${uid}/${escopo}_${quadro}`), (s) => setV(s.val() as number | null), () => setV(null)) : undefined), [uid, escopo, quadro])
  return v
}
const marcarVista = (escopo: string, quadro: string, em: number) => {
  const uid = auth.currentUser?.uid
  if (uid) void set(ref(db, `instituicoes_extensoes/${INST}/analises_vistas/${uid}/${escopo}_${quadro}`), em).catch(() => undefined)
}

/**
 * Análise do time no topo da tela do dado (dono 22/12: "meio que se repete a mesma informação, falo do veja análise do time").
 * É um botão só, com a data da última embaixo do nome; a reunião fica ao lado e libera depois de abrir a análise.
 */
export function BotoesAnalise({ quadro, nomeQuadro, area, ir }: { quadro: string; nomeQuadro: string; area: string | null; ir: (h: string) => void }) {
  const escopo = area ?? 'todas'
  const analises = useAnalises(escopo, quadro)
  const vista = useVista(escopo, quadro)
  // dono 21/12: voltando de um comando criado daqui, a janela abre de novo na mesma aba
  const [aberta, setAberta] = useState<null | 'analise' | 'reuniao'>(() => pegarReabrir(quadro, escopo))
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const ultima = analises?.[0]
  const gerar = async () => {
    setOcupado(true); setErro('')
    try { await pedirAnalise(quadro, escopo); setAberta('analise') } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const veja = () => {
    if (ultima && hoje(ultima.em)) { marcarVista(escopo, quadro, ultima.em); setAberta('analise') } else void gerar()
  }
  const liberada = Boolean(vista)
  // dono 22/12: botão "selo luminoso" (proposta A). Nome completo fica no leitor de tela; a data da última vai no balão do mouse.
  const deHoje = Boolean(ultima && hoje(ultima.em))
  const nova = deHoje && !ocupado && (vista ?? 0) < (ultima?.em ?? 0)
  const nome = ocupado ? 'Analisando…' : deHoje ? 'Ver a análise do time de hoje' : 'Veja a análise do time'
  return (
    <div className="ai-botoes ai-topo">
      <button className="ai-bt ai-selo" disabled={ocupado || analises === null} aria-busy={ocupado} onClick={veja} aria-label={nome} title={AJUDA.analise + (ultima ? ` Última: ${dia(ultima.em)}.` : '')}>
        <span className="ai-selo-ic"><Icone n="ia" t={16} /></span>{nova && <i className="ai-selo-nova" aria-hidden="true" />}<span>{ocupado ? 'Analisando…' : 'Análise do time'}</span>
      </button>
      <button className={'ai-bt g' + (liberada ? '' : ' trava')} disabled={!liberada || !ultima} onClick={() => setAberta('reuniao')} title={liberada ? AJUDA['reuniao-tecnicos'] : 'Reunião com o time de técnicos: libera depois que você abrir a análise deste quadro'} aria-label="Reunião com o time de técnicos">
        <Icone n={liberada ? 'equipe' : 'cadeado'} t={17} /><span>Reunião</span>
      </button>
      {erro && <small className="ai-dica" role="alert">{erro}</small>}
      {aberta && analises && <JanelaAnalise quadro={quadro} nomeQuadro={nomeQuadro} escopo={escopo} analises={analises} aba={aberta} setAba={setAberta} gerar={gerar} ocupado={ocupado} erro={erro} ir={ir} />}
    </div>
  )
}

const chaveLinha = (quem: string, oque: string) => quem + '|' + oque
// dono 21/12: guarda de onde o comando veio, para o formulário e o comando criado mostrarem "Voltar"
// dono 27/12: o prazo da linha vai para o campo de prazo, não só para o texto (antes ficava o padrão de 2 dias e o Timi dizia "vence hoje")
const virarComando = (ir: (h: string) => void, titulo: string, descricao: string, ate: string, volta: { quadro: string; escopo: string; aba: 'analise' | 'reuniao'; nome: string; analise: string; linha: string }) => {
  const p = prazoDoTexto(ate)
  try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: titulo.slice(0, 80), descricao, ...(p ? { prazo: paraCampo(p) } : {}) })) } catch { /* */ }
  guardarVolta({ ...volta, hash: location.hash || '#painel', saude: volta.quadro.startsWith('datasus_') ? volta.quadro.slice(8) : null })
  ir('#novo')
}
const SIT = { bom: ['Bom', 'verde'], atencao: ['Atenção', 'laranja'], critico: ['Crítico', 'vermelho'] } as const

function JanelaAnalise({ quadro, nomeQuadro, escopo, analises, aba, setAba, gerar, ocupado, erro, ir }: {
  quadro: string; nomeQuadro: string; escopo: string; analises: Analise[]; aba: 'analise' | 'reuniao'; setAba: (a: null | 'analise' | 'reuniao') => void
  gerar: () => Promise<void>; ocupado: boolean; erro: string; ir: (h: string) => void
}) {
  const [qual, setQual] = useState(0)
  const [hist, setHist] = useState(false)
  const [gerandoR, setGerandoR] = useState(false)
  const [erroR, setErroR] = useState('')
  const corpo = useRef<HTMLDivElement>(null)
  const a = analises[Math.min(qual, analises.length - 1)]
  useEffect(() => { if (a) marcarVista(escopo, quadro, a.em) }, [a?.id])
  // dono 24/12: "não é o que ele escrever é lei, eu tenho que revisar antes": a análise e o resumo da reunião se editam aqui
  const [editando, setEditando] = useState<null | 'analise' | 'reuniao'>(null)
  const [refazer, setRefazer] = useState(false)
  useEffect(() => setRefazer(false), [aba, qual])
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.ed-veu, .senha-fundo')) setAba(null) }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [])
  const vista = useVistaApres(), [k, setK] = useState(0), [tudo, setTudo] = useState(false)
  useEffect(() => setK(0), [aba, qual])
  if (!a) return null
  const anterior = analises[qual + 1]
  const [sitNome, sitCor] = SIT[a.situacao ?? 'atencao'] ?? SIT.atencao
  const r = a.reuniao
  // o resumo revisado pelo chefe só é trocado por outro depois de um segundo toque
  const pedirR = async () => { if (r?.editado && !refazer) { setRefazer(true); setErroR('Você revisou este resumo. Toque de novo em Preparar para trocar pelo texto novo.'); return } setRefazer(false); setGerandoR(true); setErroR(''); try { await pedirReuniao(quadro, a.id, escopo) } catch (e) { setErroR((e as Error).message) } finally { setGerandoR(false) } }
  const feitas = linhasFeitas(a.id)
  const comando = (quem: string, oque: string, ate: string) => virarComando(ir, oque,
    `${aba === 'reuniao' ? 'Da reunião com o time de técnicos' : 'Da análise do time'} de ${nomeQuadro} (${dia(a.em)}): ${oque}. ${aba === 'reuniao' ? 'Técnico' : 'Cobrar de'}: ${quem}. ${aba === 'reuniao' ? 'Prazo' : 'Até'}: ${ate}.`, ate,
    { quadro, escopo, aba, nome: nomeQuadro, analise: a.id, linha: chaveLinha(quem, oque) })
  const botaoCmd = (quem: string, oque: string, ate: string) => feitas.has(chaveLinha(quem, oque))
    ? <button className="ai-cmd feito" title="Já virou comando. Toque para criar outro." onClick={() => comando(quem, oque, ate)}>✓ Já virou comando</button>
    : <button className="ai-cmd" onClick={() => comando(quem, oque, ate)}>Virar comando</button>
  // dono 24/12 9h42: "a análise do time também, no estilo daquele modelo; reunião com o time de técnicos também"
  const quadros = aba === 'analise' ? quadrosDaAnalise(a, nomeQuadro) : r ? quadrosDaReuniao({ id: a.id, em: r.em, quadro, escopo, nome: nomeQuadro, analise: a, reuniao: r } as Parameters<typeof quadrosDaReuniao>[0]) : []
  const nomeAba = aba === 'reuniao' ? 'Reunião com o time de técnicos' : 'Análise do time'
  const onde = { quadro, escopo, id: a.id }
  const partes = { analise: { nome: 'análise', d: a, campos: CAMPOS_ANALISE }, reuniao: { nome: 'resumo da reunião', d: r, campos: CAMPOS_REUNIAO } }
  const pe = editando && partes[editando].d ? partes[editando] : null
  // a linha que já virou comando continua marcada quando o chefe muda o texto dela
  const chaveEd = (x: Record<string, unknown>) => (editando === 'reuniao' ? chaveLinha(String(x.tecnico ?? ''), String(x.acao ?? '')) : chaveLinha(String(x.quem ?? ''), String(x.oque ?? '')))
  const marcadas = (l: unknown) => lista(l as Record<string, unknown>[]).map((x) => ({ ...x, _de: chaveEd(x) }))
  const listaCmd = editando === 'reuniao' ? 'acoes' : 'cobrar'
  const salvarEd = async (d: Record<string, unknown>) => {
    const novas = (d[listaCmd] as Record<string, unknown>[]).filter((x) => feitas.has(String(x._de))).map(chaveEd)
    await editarAnalise(editando!, 'salvar', onde, { ...d, [listaCmd]: (d[listaCmd] as Record<string, unknown>[]).map(({ _de, ...x }) => x) })
    if (novas.length) marcarFeitas(a.id, novas)
  }
  const apagarEd = async () => {
    if (!await pedirSenha(`Apagar ${editando === 'reuniao' ? 'o resumo da reunião' : 'a análise'} de ${nomeQuadro}, de ${hora(a.em)}.`)) return false
    await editarAnalise(editando!, 'apagar', onde)
    if (editando === 'analise') { setQual(0); if (analises.length < 2) setAba(null) }
    return true
  }
  // dono 27/12 (foto): o X e o Cancelar não fechavam. A key era igual à da ApresViva, irmã dela no fim desta tela, e o React deixava a janela presa
  const janelaEd = pe && <JanelaEditar key={'editar-' + editando + a.id} titulo={editando === 'reuniao' ? 'Editar o resumo da reunião' : 'Editar a análise do time'} sub={`${nomeQuadro}, ${hora(editando === 'reuniao' ? r?.em : a.em)}`}
    campos={pe.campos} dados={{ ...pe.d, [listaCmd]: marcadas((pe.d as Record<string, unknown>)[listaCmd]) }} editado={pe.d!.editado}
    salvar={salvarEd} original={() => editarAnalise(editando!, 'original', onde)} apagar={apagarEd} rotuloApagar={editando === 'reuniao' ? 'Apagar o resumo' : 'Apagar a análise'} fechar={() => setEditando(null)} />
  const podeEditar = aba === 'analise' || Boolean(r)
  const selo = revisadoPor(aba === 'reuniao' ? r?.editado : a.editado)
  const emCena = vista && !tudo && (quadros.length > 0 || aba === 'reuniao')
  const janela = (
    <div className={'ai-veu cheia' + (emCena ? ' ai-fora' : '')} inert={Boolean(emCena)} aria-hidden={emCena ? true : undefined} role="dialog" aria-modal={emCena ? undefined : 'true'} aria-label={'Análise do time: ' + nomeQuadro}>
      <div className="ai-janela">
        {/* dono 08/12 e 22/12: a análise ocupa a tela toda, sempre com Voltar (para o dado) e Sair (para o painel) */}
        <header className="ai-cab">
          <button className="ai-mini" onClick={() => (vista ? setTudo(false) : setAba(null))}><Icone n="voltar" t={16} />Voltar</button>
          <div><small className="ai-sobre">ANÁLISE DO TIME</small><b>{nomeQuadro}</b><small>{hora(a.em)}{qual > 0 ? ' · análise anterior' : ''}{selo && ' · ' + selo}</small></div>
          <nav className="ai-abas">
            <button className={aba === 'analise' ? 'on' : ''} onClick={() => setAba('analise')}>Análise</button>
            <button className={aba === 'reuniao' ? 'on g' : 'g'} onClick={() => setAba('reuniao')}>Reunião com o time de técnicos</button>
          </nav>
          <div className="ai-acoes">
            {podeEditar && <button className="ai-mini" onClick={() => setEditando(aba)}><Icone n="lapis" t={15} />Editar</button>}
            <button className="ai-mini" onClick={() => setHist(!hist)}><Icone n="relogio" t={15} />Análises anteriores ({analises.length})</button>
            <BotaoRelatorioTela classe="ai-mini" rotulo={<><Icone n="documento" t={15} />Relatório</>} alvo={() => corpo.current} titulo={`${aba === 'reuniao' ? 'Reunião com o time de técnicos' : 'Análise do time'} · ${nomeQuadro}`} sub={hora(a.em)} />
            <button className="ai-mini" disabled={ocupado} onClick={() => { setQual(0); void gerar() }}><Icone n="ia" t={15} />{ocupado ? 'Analisando…' : 'Gerar nova análise'}</button>
            <button className="ai-mini" onClick={() => { setAba(null); vaiSair(); ir('#painel') }}><Icone n="fechar" t={15} />Sair</button>
          </div>
        </header>
        {hist && <div className="ai-hist">{analises.map((x, k) => <button key={x.id} className={k === qual ? 'on' : ''} onClick={() => { setQual(k); setHist(false) }}><b>{hora(x.em)}</b><span>{x.resumo?.slice(0, 90)}</span></button>)}</div>}
        {erro && <p className="ai-erro">{erro}</p>}
        <div ref={corpo} className="ai-corpo">
          {aba === 'analise' ? (
            <div className="ai-grade">
              <section className={'ai-c ai-sit ' + sitCor}><h3>SITUAÇÃO</h3><div className="ai-sem"><i /><span><b>{sitNome}</b><small>{a.resumo}</small></span></div>
                {a.prazo && <><h3>PRAZO</h3><p className="ai-prazo">{a.prazo}</p><small>antes de virar problema maior</small></>}</section>
              <section className="ai-c ai-l2"><h3>LINHA DO TEMPO (ROBÔ DA MEMÓRIA)</h3>
                {lista(a.mudou).length ? <div className="ai-tempo">
                  <div><small>{dia(a.anterior_em ?? anterior?.em) || 'antes'}</small>{lista(a.mudou).map((m) => <p key={m.indicador}>{m.indicador}: {m.antes}</p>)}</div>
                  <div><small className="ouro">Hoje</small>{lista(a.mudou).map((m) => <p key={m.indicador}>{m.indicador}: <b className={m.direcao === 'melhorou' ? 'sobe' : m.direcao === 'piorou' ? 'desce' : ''}>{m.agora} {m.direcao === 'melhorou' ? '▲' : m.direcao === 'piorou' ? '▼' : '='}</b></p>)}</div>
                  <div><small className="verm">Se não melhorar</small><p>{a.se_nao_melhorar}</p></div>
                </div> : <div className="ai-tempo">
                  <div><small className="ouro">Hoje · primeira análise</small>{lista(a.numeros).slice(0, 6).map((n) => <p key={n.indicador}>{n.indicador}: <b>{n.valor}</b></p>)}</div>
                  <div style={{ gridColumn: 'span 2' }}><small className="verm">Se não melhorar</small><p>{a.se_nao_melhorar}</p></div>
                </div>}
              </section>
              <section className="ai-c"><h3>O QUE MELHORAR E COMO</h3>{lista(a.melhorar).map((m) => <p key={m.ponto}><b>{m.ponto}:</b> {m.como}</p>)}</section>
              <section className="ai-c"><h3>IMPACTO</h3><p className="sobe">Resolvendo: {a.impacto?.resolver}</p><p className="desce">Deixando como está: {a.impacto?.deixar}</p></section>
              <section className="ai-c"><h3>PRIORIDADES</h3>{lista(a.prioridades).sort((x, y) => x.ordem - y.ordem).map((p) => <div key={p.ordem} className="ai-pr"><span className={'n ' + (p.urgencia === 'urgente' ? 'r' : p.urgencia === 'alta' ? 'o' : 'b')}>{p.ordem}</span><p>{p.titulo}</p></div>)}</section>
              <section className="ai-c ai-l3"><h3>O QUE COBRAR</h3>
                <table><thead><tr><th>De quem</th><th>O quê</th><th>Até</th><th /></tr></thead>
                  <tbody>{lista(a.cobrar).map((c) => <tr key={c.quem + c.oque}><td>{c.quem}</td><td>{c.oque}</td><td>{c.ate}</td><td>{botaoCmd(c.quem, c.oque, c.ate)}</td></tr>)}</tbody></table>
                <p className="ai-aviso">A análise é um auxílio. A decisão é do chefe.</p></section>
            </div>
          ) : !r ? (
            <div className="ai-c ai-vazio"><h3>RESUMO PARA A REUNIÃO</h3><p>O resumo é preparado com os dados desta análise ({hora(a.em)}): quadro atual, o que manter, o que corrigir, ações para cada técnico com prazo, o que cobrar na próxima reunião e o que não pode esperar.</p>
              <button className="ai-bt g" disabled={gerandoR} onClick={() => void pedirR()}><Icone n="equipe" t={16} />{gerandoR ? 'Preparando…' : 'Preparar o resumo da reunião'}<Ajuda chave="reuniao-tecnicos" /></button>{erroR && <p className="ai-erro">{erroR}</p>}</div>
          ) : (
            <div className="ai-grade">
              {/* dono 21/12: o primeiro quadro da reunião é o briefing da apresentação especial */}
              <BriefingApresentacao key={`${a.id}${a.editado?.em ?? ''}${r.em}${r.editado?.em ?? ''}`} a={a} r={r} quadro={quadro} escopo={escopo} nome={nomeQuadro} ir={ir} />
              <section className="ai-c ai-l3"><h3>QUADRO ATUAL</h3><p>{r.quadro_atual}</p></section>
              <section className="ai-c"><h3>O QUE ESTÁ DANDO CERTO (MANTER)</h3>{lista(r.manter).map((t) => <p key={t} className="sobe">{t}</p>)}</section>
              <section className="ai-c"><h3>O QUE ESTÁ DANDO ERRADO (CORRIGIR)</h3>{lista(r.corrigir).map((t) => <p key={t} className="desce">{t}</p>)}</section>
              <section className="ai-c"><h3>NÃO PODE FICAR PARA DEPOIS</h3>{lista(r.nao_esperar).map((t) => <p key={t}><b>{t}</b></p>)}</section>
              <section className="ai-c ai-l3"><h3>AÇÕES PARA CADA TÉCNICO</h3>
                <table><thead><tr><th>Técnico</th><th>Ação</th><th>Prazo</th><th /></tr></thead>
                  <tbody>{lista(r.acoes).map((x) => <tr key={x.tecnico + x.acao}><td>{x.tecnico}</td><td>{x.acao}</td><td>{x.prazo}</td><td>{botaoCmd(x.tecnico, x.acao, x.prazo)}</td></tr>)}</tbody></table></section>
              <section className="ai-c ai-l3"><h3>O QUE COBRAR NA PRÓXIMA REUNIÃO</h3>{lista(r.cobrar_proxima).map((t) => <p key={t}>{t}</p>)}
                <p className="ai-aviso">Preparado em {hora(r.em)}. <button className="ai-link" disabled={gerandoR} onClick={() => void pedirR()}>{gerandoR ? 'Preparando…' : 'Preparar de novo'}</button>{erroR && ' ' + erroR}</p></section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
  if (!emCena || !vista) return <>{janela}{janelaEd}</>
  const semResumo: Quadro[] = [{ k: 'sem', olho: 'Reunião com o time de técnicos', titulo: 'O resumo da reunião ainda não foi preparado', apoio: `Ele usa os dados desta análise (${hora(a.em)}): quadro atual, o que manter, o que corrigir, ações para cada técnico com prazo e o que não pode esperar.`, tom: '' }]
  return <>
    {janela}{janelaEd}
    <ApresViva key={aba + a.id} vista={vista} tipo="tecnicos" titulo={`${nomeAba}: ${nomeQuadro}`} quadros={quadros.length ? quadros : semResumo} k={k} ir={setK} fechar={() => setAba(null)}
      botao={([quem, oque, ate]) => { const feito = feitas.has(chaveLinha(quem, oque)); return <button type="button" className={'ini-bt av-cmd' + (feito ? '' : ' forte')} onClick={() => comando(quem, oque, ate)}>{feito && <Icone n="ok" t={16} />}{feito ? 'Já virou comando' : 'Virar comando'}</button> }}
      controles={<>
        <button type="button" className="ini-bt" onClick={() => setAba(aba === 'analise' ? 'reuniao' : 'analise')}><Icone n={aba === 'analise' ? 'equipe' : 'ia'} t={18} />{aba === 'analise' ? 'Reunião com os técnicos' : 'Ver a análise'}</button>
        {aba === 'reuniao' && <button type="button" className={'ini-bt' + (r ? '' : ' cheio')} disabled={gerandoR} onClick={() => (r ? setTudo(true) : void pedirR())}><Icone n="tv" t={18} />{gerandoR ? 'Preparando…' : r ? 'Preparar a apresentação' : 'Preparar o resumo'}</button>}
        {podeEditar && <button type="button" className="ini-bt" aria-haspopup="dialog" onClick={() => setEditando(aba)}><Icone n="lapis" t={18} />Editar</button>}
        <button type="button" className="ini-bt" aria-haspopup="dialog" onClick={() => setHist(true)}><Icone n="menu" t={18} />Mais</button>
        <button type="button" className="ini-bt" onClick={() => setAba(null)}><Icone n="voltar" t={18} />Voltar</button>
      </>}
      extra={<>
        {(erro || erroR) && <p className="av-erro" role="alert">{erro || erroR}</p>}
        {hist && <div className="ini-veu alto" onClick={() => setHist(false)}><div className="ini-janela ini-escolha" role="dialog" aria-label={nomeAba} onClick={(e) => e.stopPropagation()}>
          <header><b>{nomeAba}</b><button type="button" className="ini-x" aria-label="Fechar" onClick={() => setHist(false)}><Icone n="fechar" t={20} /></button></header>
          {selo && <p className="ini-sub">{selo}</p>}
          <div className="av-mais">
            <button type="button" className="ini-bt forte" onClick={() => { setHist(false); setTudo(true) }}><Icone n="painel" t={18} />Ver tudo numa página</button>
            <BotaoRelatorioTela classe="ini-bt forte" rotulo={<><Icone n="documento" t={18} />Relatório</>} alvo={() => corpo.current} titulo={`${nomeAba} · ${nomeQuadro}`} sub={hora(a.em)} />
            <button type="button" className="ini-bt forte" disabled={ocupado} onClick={() => { setHist(false); setQual(0); void gerar() }}><Icone n="ia" t={18} />{ocupado ? 'Analisando…' : 'Gerar nova análise'}</button>
            {r && aba === 'reuniao' && <button type="button" className="ini-bt forte" disabled={gerandoR} onClick={() => { setHist(false); void pedirR() }}>{gerandoR ? 'Preparando…' : 'Preparar o resumo de novo'}</button>}
            <button type="button" className="ini-bt forte" onClick={() => { setAba(null); vaiSair(); ir('#painel') }}><Icone n="fechar" t={18} />Sair para o painel</button>
          </div>
          <p className="ini-sub">Análises anteriores ({analises.length})</p>
          <div className="av-hist">{analises.map((x, i) => <button key={x.id} type="button" className={i === qual ? 'on' : ''} onClick={() => { setQual(i); setHist(false) }}><b>{hora(x.em)}</b><span>{x.resumo?.slice(0, 110)}</span></button>)}</div>
        </div></div>}
      </>} />
  </>
}

/** A Análise do time em cena: os mesmos quadros da página, um assunto por vez, com a cor da situação. */
function quadrosDaAnalise(a: Analise, nome: string): Quadro[] {
  const tom = a.situacao === 'bom' ? 'bom' as const : a.situacao === 'critico' ? 'ruim' as const : 'atencao' as const, mudou = lista(a.mudou)
  type It = NonNullable<Quadro['itens']>
  const varios = (k: string, q: Omit<Quadro, 'k' | 'itens'>, l: It): Quadro[] => { const p = fatiar(l, (x) => x.nome + (x.detalhe ?? '')); return p.map((itens, i) => ({ ...q, k: k + i, olho: q.olho + (p.length > 1 ? `, ${i + 1} de ${p.length}` : ''), itens })) }
  return [
    { k: 'sit', olho: nome, titulo: a.resumo ?? '', curto: 'Situação', valor: SIT[a.situacao ?? 'atencao']?.[0] ?? 'Atenção', tom, ...(a.prazo ? { apoio: `Prazo: ${a.prazo}, antes de virar problema maior.` } : {}) },
    ...varios('hoje', { olho: mudou.length ? `O que mudou desde ${dia(a.anterior_em) || 'a última análise'}` : 'Hoje, primeira análise', titulo: a.se_nao_melhorar ? `Se não melhorar: ${a.se_nao_melhorar}` : 'Como está hoje', curto: mudou.length ? 'O que mudou' : 'Os números', tom: mudou.some((m) => m.direcao === 'piorou') ? 'ruim' : tom },
      mudou.length ? mudou.map((m) => ({ nome: m.indicador, valor: m.agora, detalhe: `antes: ${m.antes}`, tom: m.direcao === 'melhorou' ? 'bom' : m.direcao === 'piorou' ? 'ruim' : '' })) : lista(a.numeros).map((n) => ({ nome: n.indicador, valor: n.valor }))),
    ...varios('melhorar', { olho: 'O que melhorar e como', titulo: 'O que fazer', curto: 'O que melhorar', tom: '' }, lista(a.melhorar).map((m) => ({ nome: m.ponto, detalhe: m.como }))),
    ...(a.impacto?.resolver || a.impacto?.deixar ? [{ k: 'impacto', olho: 'Impacto', titulo: 'O que muda se resolver', curto: 'Impacto', tom: 'atencao' as const, itens: [...(a.impacto.resolver ? [{ nome: 'Resolvendo', detalhe: a.impacto.resolver, tom: 'bom' as const }] : []), ...(a.impacto.deixar ? [{ nome: 'Deixando como está', detalhe: a.impacto.deixar, tom: 'ruim' as const }] : [])] }] : []),
    ...varios('prioridades', { olho: 'Prioridades', titulo: 'Por onde começar', curto: 'Prioridades', tom: 'atencao' }, [...lista(a.prioridades)].sort((x, y) => x.ordem - y.ordem).map((p) => ({ nome: p.titulo, valor: `${p.ordem}º`, tom: p.urgencia === 'urgente' ? 'ruim' : p.urgencia === 'alta' ? 'atencao' : '' }))),
    ...varios('cobrar', { olho: 'O que cobrar', titulo: 'De quem e até quando', curto: 'O que cobrar', tom: '', apoio: 'A análise é um auxílio. A decisão é do chefe.' }, lista(a.cobrar).map((c) => ({ nome: c.quem, valor: c.ate, detalhe: c.oque, cmd: [c.quem, c.oque, c.ate] as [string, string, string] }))),
  ]
}

/**
 * Dono 21/12: faixa "Voltar" no formulário do comando e no comando criado, quando ele veio do "Virar comando"
 * da Análise do time ou da Reunião com o time de técnicos. Volta e reabre a janela, para criar os outros comandos.
 */
export function FaixaVoltaAnalise({ rota, ir }: { rota: string; ir: (h: string) => void }) {
  const [v, setV] = useState(() => lerVolta())
  useEffect(() => {
    const atual = lerVolta()
    // saiu para outra tela sem voltar: esquece a volta
    // o Pente-fino é outra tela, com senha: a volta para ele segue junto em qualquer tela, até a pessoa voltar ou fechar
    if (atual && atual.aba !== 'pente' && !['novo', 'item', 'fora'].includes(rota)) { esquecerVolta(); setV(null) } else setV(atual)
  }, [rota])
  if (v?.aba === 'pente') return (
    <div className={'volta-analise' + (['novo', 'item', 'fora'].includes(rota) ? '' : rota === 'sala' ? ' solta na-sala' : ' solta')} role="region" aria-label="Voltar ao pente-fino">
      <Icone n="busca" t={20} />
      <span><b>{rota === 'novo' && !v.criado ? 'Este comando vem do Pente-fino.' : 'Você veio do Pente-fino.'}</b><small>{v.nome}</small></span>
      <div className="volta-analise-bts">
        <button onClick={() => voltar(ir)}><Icone n="voltar" t={16} />Voltar ao pente-fino</button>
        <button className="x" aria-label="Fechar" onClick={() => { esquecerVolta(); setV(null) }}><Icone n="fechar" t={16} /></button>
      </div>
    </div>
  )
  if (!v || (rota !== 'novo' && !v.criado)) return null
  // dono 23/12: "tem que ter essa opção de voltar para onde você estava"
  if (v.aba === 'numero') return (
    <div className="volta-analise" role="region" aria-label="Voltar para o número">
      <Icone n="grafico" t={20} />
      <span><b>{v.criado ? 'Cobrança enviada.' : 'Esta cobrança vem de um dado público.'}</b><small>{v.nome}</small></span>
      <div className="volta-analise-bts"><button onClick={() => voltar(ir)}><Icone n="voltar" t={16} />{v.linha ? 'Voltar ao número' : 'Voltar às cobranças'}</button></div>
    </div>
  )
  const deReuniao = v.aba === 'reuniao'
  const origem = deReuniao ? 'Reunião com o time de técnicos' : 'Análise do time'
  return (
    <div className="volta-analise" role="region" aria-label="Voltar para a análise">
      <Icone n={deReuniao ? 'equipe' : 'ia'} t={20} />
      <span><b>{v.criado ? 'Comando criado.' : `Este comando vem da ${origem}.`}</b><small>{v.nome}{v.criado ? ' · volte para criar os outros comandos' : ''}</small></span>
      <div className="volta-analise-bts">
        {deReuniao && <button onClick={() => voltar(ir, 'reuniao')}><Icone n="voltar" t={16} />Voltar à reunião</button>}
        <button className={deReuniao ? 'sec' : ''} onClick={() => voltar(ir, 'analise')}><Icone n="voltar" t={16} />Voltar à análise</button>
        <button className="x" aria-label="Fechar" onClick={() => { esquecerVolta(); setV(null) }}><Icone n="fechar" t={16} /></button>
      </div>
    </div>
  )
}
