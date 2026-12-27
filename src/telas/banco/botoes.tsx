import { OndeReuniao } from '../OndeReuniao'
import type { ModoReuniao } from '../../lib/modelo'
import { useEffect, useState, type ReactNode } from 'react'
import { numBR } from '../../lib/numero'
import { auth, INST, ORG } from '../../lib/firebase'
import { avisar, cobrar, criarReuniao } from '../../lib/dados'
import { atrasado, fechado, type Item } from '../../lib/modelo'
import { indice as idx } from '../../lib/notaVistoria'
import { cienciaDoItem } from '../../lib/ciencia'
import { lerMesAtras, mesBanco, trocarPeriodo } from '../../lib/banco'
import { mudarPainel, useMeuPainel } from '../../lib/meuPainel'
import { BotaoRelatorio, relatorioItens } from '../Relatorio'
import { useBanco, useDosOrgaos, useIndicador, useMesAtras, type ItemOrg } from './dados'
import { PerguntarIA } from './ia'
import { Ajuda } from '../Ajuda'

/*
 * B3-10: os 16 botões inteligentes do banco. Cada um mostra ANTES o que vai fazer ("Vai acontecer:") e só faz no "Confirmar".
 */
const DIA = 864e5
const curto = (t: string, n = 40) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
const orgDe = (i: ItemOrg) => (i.org === ORG ? undefined : i.org)
const respIds = (i: Item) => [...new Set([...Object.keys(i.responsaveis ?? {}), ...(i.responsavel ? [i.responsavel] : []), ...Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel === 'destino').map(([u]) => u)])]
const fimEm = (i: Item) => i.fechamento?.em ?? (i.status === 'resolvido' ? i.atualizado_em ?? i.criado_em : 0)
const meus = (i: Item, uid: string) => i.criador === uid || Boolean(i.monitores?.[uid]) || Boolean(i.radar?.[uid])

function Acao({ titulo, cor, icone, vai, fazer, vazio, depois }: { titulo: string; cor: string; icone: string; vai: string[]; fazer: () => Promise<string>; vazio: string; depois?: ReactNode }) {
  const [passo, setPasso] = useState<'' | 'ver' | 'feito'>('')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const ir = async () => { setOcupado(true); try { setMsg(await fazer()); setPasso('feito') } catch (e) { setMsg((e as Error).message); setPasso('feito') } finally { setOcupado(false) } }
  return (
    <div className="bk-acao">
      <button type="button" className={'bk-botao ' + cor} disabled={ocupado} onClick={() => { setMsg(''); setPasso(passo === 'ver' ? '' : 'ver') }}><i>{icone}</i>{titulo}<Ajuda chave="g7-bk-acao" /></button>
      {passo === 'ver' && (vai.length ? <div className="bk-vai"><b>Vai acontecer:</b><ul>{vai.slice(0, 6).map((v, k) => <li key={k}>{v}</li>)}</ul>{vai.length > 6 && <small>e mais {vai.length - 6}</small>}
        <div className="bk-vai-b"><button type="button" className="primario" disabled={ocupado} onClick={() => void ir()}>{ocupado ? 'Fazendo…' : 'Confirmar'}</button><button type="button" className="quieto" onClick={() => setPasso('')}>Cancelar</button></div></div>
        : <p className="bk-vazio">{vazio}</p>)}
      {passo === 'feito' && <p className="bk-ok">{msg}</p>}
      {depois}
    </div>
  )
}

function Cobrar() {
  const { todosItens, eu } = useBanco()
  const l = todosItens.filter((i) => atrasado(i) && meus(i, eu.id) && Object.keys(i.participantes ?? {}).some((u) => u !== eu.id))
  return <Acao titulo="Cobrar todos os atrasados" cor="verm" icone="!" vazio="Nenhum comando seu atrasado agora." vai={l.map((i) => `Cobrar "${curto(i.titulo)}" (${Object.values(i.responsaveis ?? {})[0] ?? 'equipe'})`)}
    fazer={async () => { for (const i of l) await cobrar(i, eu, 'O prazo venceu. Me dê um retorno, por favor.', orgDe(i)); return `${l.length} cobrança(s) enviada(s).` }} />
}
function PedirCiencia() {
  const { todosItens, eu } = useBanco()
  const l = todosItens.filter((i) => i.criador === eu.id && !fechado(i)).flatMap((i) => Object.entries(i.participantes ?? {}).filter(([u, p]) => (p.papel === 'destino' || p.papel === 'apoio') && !i.ciencias?.[u]).map(([u, p]) => ({ i, u, nome: p.nome })))
  return <Acao titulo="Pedir ciência de quem falta" cor="ouro" icone="✓" vazio="Todos já deram ciência nos seus comandos." vai={l.map((x) => `Avisar ${x.nome} sobre "${curto(x.i.titulo, 30)}"`)}
    fazer={async () => { for (const x of l) await avisar(x.u, `Falta sua ciência: ${x.i.titulo}`, `${eu.nome} pede que você dê ciência neste comando.`, x.i.id, false, undefined, orgDe(x.i)); return `${l.length} aviso(s) enviado(s).` }} />
}
type Sinan = { acima?: string[]; doencas?: Record<string, { nome: string }> }
function useAlertas() {
  const { area } = useBanco()
  const pn = useIndicador<{ valor: number }>('pni'), sc = useIndicador<{ minimos?: { saude?: { aplicado: number } | null; educacao?: { aplicado: number } | null } }>('siconfi'), sn = useIndicador<Sinan>('sinan')
  const l: { t: string; d: string }[] = []
  if (pn && pn.valor < 95 && (!area || area === 'saude')) l.push({ t: `Vacinação em ${numBR(pn.valor)}% (meta 95%)`, d: 'A cobertura de vacinação está abaixo da meta de 95%.' })
  if (sc?.minimos?.saude && sc.minimos.saude.aplicado < 15 && (!area || area === 'saude')) l.push({ t: `Saúde: ${numBR(sc.minimos.saude.aplicado)}% aplicado (mínimo 15%)`, d: 'O gasto com saúde está abaixo do mínimo da lei.' })
  if (sc?.minimos?.educacao && sc.minimos.educacao.aplicado < 25 && (!area || area === 'educacao')) l.push({ t: `Educação: ${numBR(sc.minimos.educacao.aplicado)}% aplicado (mínimo 25%)`, d: 'O gasto com educação está abaixo do mínimo da lei.' })
  if (!area || area === 'saude') for (const k of sn?.acima ?? []) l.push({ t: `${sn?.doencas?.[k]?.nome ?? k} acima da média`, d: 'Casos acima da média (SINAN).' })
  return l
}
function ComandoDado() {
  const { ir } = useBanco()
  const l = useAlertas()
  const [k, setK] = useState(0)
  if (!l.length) return <div className="bk-acao"><button type="button" className="bk-botao azul" disabled><i>→</i>Comando a partir de um dado</button><p className="bk-vazio">Nenhum alerta nos dados públicos agora.</p></div>
  return <div className="bk-acao"><select className="bk-sel" value={k} onChange={(e) => setK(Number(e.target.value))} aria-label="Alerta">{l.map((x, n) => <option key={n} value={n}>{x.t}</option>)}</select>
    <button type="button" className="bk-botao azul" onClick={() => { try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: l[k].t.slice(0, 80), descricao: `${l[k].d} Pedido a partir dos Dados públicos.` })) } catch { /* */ } ir('#novo') }}><i>→</i>Criar o comando<Ajuda chave="g7-bk-comando-dado" /></button>
    <p className="bk-dica">Abre o Novo comando já preenchido. Você escolhe para quem.</p></div>
}
function Monitorar() {
  const cfg = useMeuPainel()
  const pn = useIndicador<{ valor: number }>('pni'), sc = useIndicador<{ minimos?: { saude?: { aplicado: number } | null; educacao?: { aplicado: number } | null } }>('siconfi'), sn = useIndicador<Sinan>('sinan'), cu = useIndicador<{ ultimo?: { extrema_pobreza: number } }>('cadunico')
  const { area } = useBanco()
  const ops = ([
    { k: 'pni', nome: 'Cobertura de vacinação', v: pn?.valor, fmt: (v) => `${numBR(v)}%`, areas: 'saude' },
    { k: 'saude15', nome: 'Gasto com saúde', v: sc?.minimos?.saude?.aplicado, fmt: (v) => `${numBR(v)}%`, areas: 'saude' },
    { k: 'educ25', nome: 'Gasto com educação', v: sc?.minimos?.educacao?.aplicado, fmt: (v) => `${numBR(v)}%`, areas: 'educacao' },
    { k: 'doencas', nome: 'Doenças acima da média', v: sn ? (sn.acima ?? []).length : undefined, fmt: (v) => String(v), areas: 'saude' },
    { k: 'extrema', nome: 'Pessoas em extrema pobreza', v: cu?.ultimo?.extrema_pobreza, fmt: (v) => numBR(v), areas: 'assistencia-social' },
  ] as { k: string; nome: string; v: number | undefined; fmt: (v: number) => string; areas?: string }[]).filter((o) => o.v != null && (!area || o.areas === area))
  const mon = cfg.monitorados ?? {}
  const { eu } = useBanco()
  // "avisa quando mudar": um aviso no sino por mudança (guardado nesta máquina para não repetir)
  useEffect(() => {
    for (const [id, m] of Object.entries(mon)) {
      const o = ops.find((x) => x.k === id); if (!o || o.v === m.valor) continue
      const chave = `nt-mon-${id}-${o.v}`
      try { if (localStorage.getItem(chave)) continue; localStorage.setItem(chave, '1') } catch { /* */ }
      void avisar(eu.id, `Número monitorado mudou: ${m.nome}`, `Era ${m.texto}, agora é ${o.fmt(o.v!)}.`)
    }
  })
  const [k, setK] = useState('')
  const escolhido = ops.find((o) => o.k === (k || ops[0]?.k))
  return <div className="bk-acao">
    {Object.entries(mon).length > 0 && <div className="bk-lista">{Object.entries(mon).map(([id, m]) => { const o = ops.find((x) => x.k === id); const mudou = o && o.v !== m.valor; return (
      <div key={id} className={'bk-li ' + (mudou ? 'verm' : 'azul')}><i /><span><b>{m.nome}</b><small>{mudou ? `mudou de ${m.texto} para ${o!.fmt(o!.v!)}` : `sem mudança desde ${new Date(m.em).toLocaleDateString('pt-BR')}`}</small></span>
        <em><button type="button" className="mini" onClick={() => mudarPainel((c) => { const x = { ...(c.monitorados ?? {}) }; if (mudou && o) x[id] = { nome: o.nome, valor: o.v!, em: Date.now(), texto: o.fmt(o.v!) }; else delete x[id]; return { ...c, monitorados: x } })}>{mudou ? 'Ciente' : 'Parar'}</button></em></div>) })}</div>}
    {ops.length ? <><select className="bk-sel" value={escolhido?.k} onChange={(e) => setK(e.target.value)} aria-label="Indicador">{ops.map((o) => <option key={o.k} value={o.k}>{o.nome} ({o.fmt(o.v!)})</option>)}</select>
      <button type="button" className="bk-botao ciano" onClick={() => escolhido && mudarPainel((c) => ({ ...c, monitorados: { ...(c.monitorados ?? {}), [escolhido.k]: { nome: escolhido.nome, valor: escolhido.v!, em: Date.now(), texto: escolhido.fmt(escolhido.v!) } } }))}><i>◉</i>Monitorar este número<Ajuda chave="g7-bk-monitorar" /></button></>
      : <p className="bk-vazio">Os números aparecem depois da primeira coleta dos dados públicos.</p>}
  </div>
}
type VisB = { unit_id: number; status: string; inspected_on: string; rooms?: { situacao?: string }[]; summary?: { nivel?: string; pontos?: number } }
function Vistoria() {
  const { ir } = useBanco()
  const vs = useDosOrgaos<VisB>('inspecoes'), us = useDosOrgaos<{ name?: string }>('unidades')
  const por = new Map<string, VisB[]>()
  for (const v of (vs ?? []).filter((x) => x.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))) { const k = v.org + '|' + v.unit_id; por.set(k, [...(por.get(k) ?? []), v]) }
  const nome = (k: string) => { const [o, u] = k.split('|'); return us?.find((x) => x.org === o && x._id === u)?.name || `Unidade ${u}` }
  // primeiro as que pioraram desde a vistoria anterior, depois as péssimas
  const l = [...por].map(([k, x]) => ({ k, n: idx(x[0]), a: x[1] ? idx(x[1]) : null })).filter((x) => (x.a != null && x.n > x.a + 5) || x.n > 50).sort((a, b) => (b.a != null ? b.n - b.a : 0) - (a.a != null ? a.n - a.a : 0) || b.n - a.n)
  const [k, setK] = useState(0)
  const u = l[k]
  if (!vs) return <p className="bk-vazio">Carregando as vistorias…</p>
  if (!u) return <div className="bk-acao"><button type="button" className="bk-botao verde" disabled><i>⌂</i>Mandar vistoria agora</button><p className="bk-vazio">Nenhuma unidade piorou ou está péssima agora.</p></div>
  return <div className="bk-acao"><select className="bk-sel" value={k} onChange={(e) => setK(Number(e.target.value))} aria-label="Unidade">{l.map((x, n) => <option key={x.k} value={n}>{nome(x.k)}{x.a != null && x.n > x.a + 5 ? ' · piorou' : ' · péssima'}</option>)}</select>
    <button type="button" className="bk-botao verde" onClick={() => { try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: `Vistoriar ${nome(u.k)}`.slice(0, 80), descricao: `Fazer nova vistoria em ${nome(u.k)} pelo Time em Campo (com foto de chegada e GPS). Motivo: ${u.a != null && u.n > u.a + 5 ? 'a nota piorou desde a vistoria anterior' : 'a última vistoria deu péssima'}.` })) } catch { /* */ } ir('#novo') }}><i>⌂</i>Mandar vistoria agora<Ajuda chave="g7-bk-vistoria" /></button>
    <p className="bk-dica">Abre o comando de vistoria já preenchido. Você escolhe o vistoriador.</p></div>
}
function Relampago() {
  const [modo, setModo] = useState<ModoReuniao>('presencial')
  const { todosItens, todosMembros, eu, ir } = useBanco()
  const l = todosItens.filter((i) => i.org === ORG && atrasado(i) && meus(i, eu.id))
  const [k, setK] = useState(0)
  const i = l[k]
  const conv = i ? respIds(i).map((u) => todosMembros.find((m) => m.id === u)).filter((m): m is NonNullable<typeof m> => Boolean(m) && m!.id !== eu.id) : []
  return <div className="bk-acao">{l.length > 1 && <select className="bk-sel" value={k} onChange={(e) => setK(Number(e.target.value))} aria-label="Assunto">{l.map((x, n) => <option key={x.id} value={n}>{curto(x.titulo)}</option>)}</select>}
    {i && <OndeReuniao valor={modo} mudar={setModo} />}
    <Acao titulo="Reunião relâmpago" cor="violeta" icone="⏱" vazio="Nenhum comando seu atrasado para tratar." vai={i ? [`Reunião de 15 minutos daqui a 10 minutos: "${curto(i.titulo)}"`, `Convidados: ${conv.map((m) => m.nome).join(', ') || 'ninguém'}`] : []}
      fazer={async () => { await criarReuniao(eu, { assunto: `Reunião relâmpago: ${curto(i.titulo, 60)}`, pauta: `15 minutos para destravar o comando "${i.titulo}" (atrasado).`, quando: Date.now() + 10 * 6e4, modo }, conv); setTimeout(() => ir('#reunioes'), 800); return 'Reunião marcada. Os convidados foram avisados.' }} /></div>
}
function WhatsApp() {
  const { todosItens, nomeOrg } = useBanco()
  const h = new Date(); h.setHours(0, 0, 0, 0)
  const ab = todosItens.filter((i) => !fechado(i)).length, at = todosItens.filter((i) => atrasado(i)).length, hj = todosItens.filter((i) => i.status === 'resolvido' && fimEm(i) >= h.getTime()).length
  const texto = `*${nomeOrg}* · ${new Date().toLocaleDateString('pt-BR')}\n• ${ab} comandos em aberto\n• ${at} atrasados\n• ${hj} entregues hoje\nNosso Time`
  const [ok, setOk] = useState(false)
  return <div className="bk-acao"><pre className="bk-pre">{texto}</pre>
    <button type="button" className="bk-botao verde" onClick={() => { void navigator.clipboard?.writeText(texto).then(() => setOk(true)).catch(() => setOk(false)) }}><i>✉</i>{ok ? 'Copiado! É só colar no WhatsApp' : 'Copiar o resumo'}<Ajuda chave="g7-bk-whats" /></button></div>
}
function Relatorio() {
  const { todosItens, nomeOrg } = useBanco()
  return <div className="bk-acao"><BotaoRelatorio semPeriodo classe="bk-botao cinza" rotulo={<><i>▤</i>Relatório da semana</>} gerar={() => relatorioItens(todosItens, Date.now() - 7 * DIA, 'Relatório da semana', nomeOrg)} /><p className="bk-dica">PDF com tudo dos últimos 7 dias.</p></div>
}
function Elogiar() {
  const { todosItens, eu } = useBanco()
  const desde = Date.now() - 7 * DIA
  const p = new Map<string, { nome: string; n: number; org?: string }>()
  for (const i of todosItens) if (i.status === 'resolvido' && fimEm(i) >= desde && fimEm(i) <= i.prazo) for (const u of respIds(i)) if (u !== eu.id) { const x = p.get(u) ?? { nome: i.participantes?.[u]?.nome ?? i.responsaveis?.[u] ?? 'Pessoa', n: 0, org: orgDe(i) }; x.n++; p.set(u, x) }
  const l = [...p]
  return <Acao titulo="Elogiar a equipe" cor="ouro" icone="★" vazio="Ninguém entregou no prazo nesta semana ainda." vai={l.map(([, x]) => `Parabéns para ${x.nome} (${x.n} no prazo)`)}
    fazer={async () => { for (const [u, x] of l) await avisar(u, 'Parabéns pela entrega no prazo!', `${eu.nome}: obrigado pelas ${x.n} entrega(s) no prazo nesta semana.`, undefined, false, undefined, x.org); return `${l.length} parabéns enviado(s).` }} />
}
function FecharDia() {
  const { todosItens, ir } = useBanco()
  const [ver, setVer] = useState(false)
  const h = new Date(); h.setHours(0, 0, 0, 0)
  const feitos = todosItens.filter((i) => i.status === 'resolvido' && fimEm(i) >= h.getTime())
  const amanha = todosItens.filter((i) => !fechado(i) && i.prazo < h.getTime() + 2 * DIA).sort((a, b) => a.prazo - b.prazo)
  return <div className="bk-acao"><button type="button" className="bk-botao cinza" onClick={() => setVer(!ver)}><i>☾</i>Fechar o dia<Ajuda chave="g7-bk-fechar-dia" /></button>
    {ver && <div className="bk-vai"><b>Feito hoje ({feitos.length})</b><ul>{feitos.slice(0, 5).map((i) => <li key={i.id}>{curto(i.titulo)}</li>)}{!feitos.length && <li>Nada fechado hoje.</li>}</ul>
      <b>Fica para amanhã ({amanha.length})</b><ul>{amanha.slice(0, 5).map((i) => <li key={i.id}><button type="button" className="bk-link" onClick={() => ir('#item/' + i.id)}>{curto(i.titulo)}</button>{atrasado(i) ? ' · atrasado' : ''}</li>)}{!amanha.length && <li>Nada vencendo.</li>}</ul></div>}</div>
}
function Apresentacao() {
  return <div className="bk-acao"><button type="button" className="bk-botao azul" onClick={() => window.dispatchEvent(new Event('nt-apresentar'))}><i>▶</i>Modo apresentação<Ajuda chave="g7-bk-apresentacao" /></button><button type="button" className="bk-botao cinza" onClick={() => window.dispatchEvent(new CustomEvent('nt-apresentar', { detail: 'diferente' }))}><i>⇄</i>Fazer diferente</button><p className="bk-dica">Tela cheia, passando as páginas a cada 20 segundos. “Fazer diferente” muda as cores, a letra e o movimento, cada vez de um jeito. Toque em qualquer lugar para parar.</p></div>
}
function Foco() {
  const cfg = useMeuPainel()
  return <div className="bk-acao"><button type="button" className={'bk-botao ' + (cfg.foco ? 'ouro' : 'verde-escuro')} onClick={() => mudarPainel((c) => ({ ...c, foco: c.foco ? undefined : true }))}><i>◎</i>{cfg.foco ? 'Sair do foco' : 'Foco'}<Ajuda chave="g7-bk-foco" /></button><p className="bk-dica">{cfg.foco ? 'Só os cartões que pedem ação estão na tela.' : 'Esconde tudo, menos o que pede ação agora.'}</p></div>
}
function Periodo() {
  const atras = useMesAtras()
  return <div className="bk-acao"><button type="button" className="bk-botao violeta" onClick={trocarPeriodo}><i>⇄</i>{atras ? `Voltar para ${mesBanco(0).nome}` : `Ver ${mesBanco(1).nome}`}<Ajuda chave="g7-bk-periodo" /></button><p className="bk-dica">Os cartões do banco estão mostrando <b>{mesBanco(lerMesAtras()).nome}</b>.</p></div>
}
function Atualizar() {
  const { area } = useBanco()
  const QUADROS = ['ibge', 'emendas', 'siconfi', 'repasses', ...(!area || area === 'educacao' ? ['educacao'] : []), ...(!area || area === 'saude' ? ['datasus'] : []), ...(!area || area === 'assistencia-social' ? ['assistencia'] : [])]
  return <Acao titulo="Atualizar tudo" cor="azul" icone="↻" vazio="" vai={['Buscar de novo os dados públicos de todos os quadros', 'Recarregar a página']}
    fazer={async () => {
      const token = await auth.currentUser?.getIdToken()
      let ok = 0
      for (const q of QUADROS) { try { const r = await fetch('https://southamerica-east1-timeoperacao-eb6d2.cloudfunctions.net/atualizarDados', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ inst: INST, quadro: q }) }); if (r.ok) ok++ } catch { /* segue */ } }
      setTimeout(() => location.reload(), 1500)
      return `${ok} de ${QUADROS.length} quadros atualizados. Recarregando…`
    }} />
}

export const BOTAO: Record<string, () => ReactNode> = {
  'b-cobrar': Cobrar, 'b-ciencia': PedirCiencia, 'b-comando-dado': ComandoDado, 'b-monitorar': Monitorar, 'b-vistoria': Vistoria, 'b-relampago': Relampago,
  'b-whatsapp': WhatsApp, 'b-relatorio': Relatorio, 'b-elogiar': Elogiar, 'b-fechar-dia': FecharDia, 'b-apresentacao': Apresentacao, 'b-foco': Foco,
  'b-periodo': Periodo, 'b-pauta': () => <PerguntarIA tipo="pauta" rotulo="Preparar reunião com técnicos" dica="Monta a pauta com os comandos e os dados da secretaria." />,
  'b-explicar': () => <PerguntarIA tipo="explicar" rotulo="Explicar esta página" dica="Resume o momento da secretaria em poucas linhas." />,
  'b-atualizar': Atualizar,
}
export const cienciaUsada = cienciaDoItem
