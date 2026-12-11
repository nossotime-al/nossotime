import { useEffect, useMemo, useState } from 'react'
import {
  aceitarPedido, anotarNucleo, cobrarPedido, desmarcarNoPedido, escutarMeusPedidos, escutarOrgGovernanca, escutarPedidosExternos, escutarPedidosMarcados,
  escutarPedidosSaida, escutarSecretarias, fecharPedido, marcarNoPedido, monitorarPedido, pedidoAberto, pessoasDe, recusarPedido, type PedidoExterno, type PedidoNoBanco,
} from '../lib/dados'
import { ORG } from '../lib/firebase'
import { ehNucleo, quando, type Membro } from '../lib/modelo'
import { EscolherPessoas, useAcao } from '../ui'
import { BotaoRelatorio } from './Relatorio'

/**
 * Pedidos entre secretarias (dono, 11/12): o pedido aparece para os dois secretários (de quem pediu e de quem recebe) e para as
 * pessoas marcadas. Os dois secretários marcam gente das duas secretarias, cobram, fecham e monitoram. Pedido vindo da
 * super secretaria (os olhos do chefe) fica em destaque e entra sozinho nas prioridades de quem recebe.
 */
export function usePedidosEntreSecretarias(eu: Membro) {
  const nucleo = ehNucleo(eu.tipo)
  const [entrada, setEntrada] = useState<PedidoExterno[]>([])
  const [saida, setSaida] = useState<PedidoNoBanco[]>([])
  const [marcados, setMarcados] = useState<PedidoNoBanco[]>([])
  const [gov, setGov] = useState('')
  const [nomes, setNomes] = useState<Record<string, string>>({})
  useEffect(() => (nucleo ? escutarPedidosExternos(setEntrada) : undefined), [nucleo])
  useEffect(() => (nucleo ? escutarPedidosSaida(setSaida) : undefined), [nucleo])
  useEffect(() => escutarPedidosMarcados(eu.id, setMarcados), [eu.id])
  useEffect(() => escutarOrgGovernanca(setGov), [])
  useEffect(() => escutarSecretarias((l) => setNomes(Object.fromEntries(l.map((x) => [x.org, x.nome])))), [])
  useEffect(() => { if (nucleo) void anotarNucleo(eu.id) }, [nucleo, eu.id])
  const todos = useMemo(() => {
    const m = new Map<string, PedidoNoBanco>()
    for (const p of [...entrada.map((p) => ({ ...p, dest: ORG })), ...saida, ...marcados]) m.set(p.dest + '/' + p.id, p)
    return [...m.values()]
  }, [entrada, saida, marcados])
  const daSuper = (p: PedidoExterno) => Boolean(gov) && p.de_org === gov
  // secretário de um dos dois lados do pedido
  const souNucleoDe = (p: PedidoNoBanco) => nucleo && (p.dest === ORG || p.de_org === ORG)
  // nas prioridades do painel: o que eu monitoro e, para quem recebe, o que veio da super secretaria
  const prioridades = todos.filter((p) => pedidoAberto(p) && souNucleoDe(p) && (Boolean(p.monitores?.[eu.id]) || (p.dest === ORG && daSuper(p))))
    .sort((a, b) => Number(daSuper(b)) - Number(daSuper(a)) || b.criado_em - a.criado_em)
  const nomeOrg = (org: string, p?: PedidoExterno) => nomes[org] || (p && org === p.de_org ? p.de_nome : p?.dest_nome) || 'Secretaria'
  return { todos, daSuper, souNucleoDe, prioridades, nomeOrg }
}

type Modo = 'recusar' | 'marcar' | 'cobrar' | 'fechar'

/** Modo Prefeitura: chamados que outras secretarias mandaram para cá, os que eu acompanho e os que eu mandei para outras. */
export function PedidosExternos({ eu, ir }: { eu: Membro; ir: (h: string) => void }) {
  const [meus, setMeus] = useState<(PedidoExterno & { dest: string })[]>([])
  const [aberto, setAberto] = useState<{ chave: string; modo: Modo } | null>(null)
  const [texto, setTexto] = useState('')
  const [pessoas, setPessoas] = useState<(Membro & { org: string; org_nome: string })[] | null>(null)
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const { ocupado, executar, Mensagens } = useAcao()
  const nucleo = ehNucleo(eu.tipo)
  const { todos, daSuper, souNucleoDe, nomeOrg } = usePedidosEntreSecretarias(eu)
  useEffect(() => escutarMeusPedidos(eu.id, setMeus), [eu.id])
  const chave = (p: PedidoNoBanco) => p.dest + '/' + p.id
  const ordem = (a: PedidoNoBanco, b: PedidoNoBanco) => Number(daSuper(b)) - Number(daSuper(a)) || Number(Boolean(b.monitores?.[eu.id])) - Number(Boolean(a.monitores?.[eu.id])) || b.criado_em - a.criado_em
  // chegou para mim: secretário de quem recebe, ou a pessoa marcada para resolver
  const minhaVez = (p: PedidoNoBanco) => p.dest === ORG && p.status === 'novo' && (nucleo || p.marcados?.[eu.id]?.lado === 'destino')
  const novos = todos.filter(minhaVez).sort(ordem)
  const acompanho = todos.filter((p) => !minhaVez(p) && pedidoAberto(p) && (souNucleoDe(p) || Boolean(p.marcados?.[eu.id]))).sort(ordem)
  const abertosMeus = meus.filter((p) => p.status === 'novo' || Date.now() - p.criado_em < 7 * 864e5)
  // B3-08 (dono 07/12): o cartão fica sempre na tela (arrasta, ajusta, muda cor) e as listas têm limite
  const [maisN, setMaisN] = useState(false)
  const [maisA, setMaisA] = useState(false)
  const [maisM, setMaisM] = useState(false)
  const LIMITE = 5, LIMITE_ABERTO = 10
  const novosV = novos.slice(0, maisN ? LIMITE_ABERTO : LIMITE)
  const acompanhoV = acompanho.slice(0, maisA ? LIMITE_ABERTO : LIMITE)
  const meusV = abertosMeus.slice(0, maisM ? LIMITE_ABERTO : LIMITE)
  const mais = (n: number, ab: boolean, set: (v: boolean) => void) => n > LIMITE && <>
    <div className="mesa-pe"><button type="button" className="quieto" onClick={() => set(!ab)}>{ab ? 'Mostrar menos' : `Ver mais (${Math.min(n, LIMITE_ABERTO) - LIMITE})`}</button></div>
    {ab && n > LIMITE_ABERTO && <p className="dica">E mais {n - LIMITE_ABERTO}. Veja todos no relatório.</p>}
  </>
  const abrir = (p: PedidoNoBanco, modo: Modo) => {
    setAberto({ chave: chave(p), modo }); setTexto('')
    if (modo === 'marcar') {
      setEscolhidos(Object.keys(p.marcados ?? {})); setPessoas(null)
      void Promise.all([pessoasDe(p.de_org, nomeOrg(p.de_org, p)), pessoasDe(p.dest, nomeOrg(p.dest, p))])
        .then(([a, b]) => setPessoas([...a, ...b])).catch(() => setPessoas([]))
    }
  }
  const fechar = () => setAberto(null)
  const salvarMarcados = (p: PedidoNoBanco) => executar(async () => {
    const atuais = Object.keys(p.marcados ?? {})
    const novas = (pessoas ?? []).filter((m) => escolhidos.includes(m.id) && !atuais.includes(m.id)).map((m) => ({ id: m.id, nome: m.nome, org: m.org }))
    await marcarNoPedido(p, eu, novas)
    for (const uid of atuais.filter((u) => !escolhidos.includes(u))) await desmarcarNoPedido(p, uid)
    fechar()
  })
  const situacao = (p: PedidoExterno) => p.status === 'novo' ? '⏳ aguardando resposta' : p.status === 'aceito' ? `✅ aceito por ${p.respondido_por}` : p.status === 'recusado' ? `⛔ recusado: ${p.resposta}` : p.status === 'cancelado' ? 'cancelado por quem pediu' : `fechado por ${p.fechado?.por}`

  const linha = (p: PedidoNoBanco, chegou: boolean) => {
    const meu = aberto?.chave === chave(p) ? aberto.modo : null
    const daqui = p.de_org === ORG && p.dest !== ORG
    const nomesMarcados = Object.values(p.marcados ?? {}).map((m) => m.nome)
    const monitoro = Boolean(p.monitores?.[eu.id])
    const cobrancas = Object.keys(p.cobrancas ?? {}).length
    return (
      <div key={chave(p)} className={'pedido-ext' + (daSuper(p) ? ' pe-super' : '')}>
        <p>
          {daSuper(p) && <span className="tag u">Super secretaria</span>}{daSuper(p) && ' '}
          <b>{p.titulo}</b>
          <small> · {daqui ? nomeOrg(p.dest, p) : p.de_nome} · {daqui ? p.criador_nome : p.criador_assinatura}{p.para_nome ? ` · aos cuidados de ${p.para_nome}` : ''} · prazo {quando(p.prazo)}</small>
        </p>
        {daqui && nucleo && <p className="dica">Da sua equipe, {p.criador_nome} enviou um pedido à {nomeOrg(p.dest, p)}{p.para_nome ? ` aos cuidados de ${p.para_nome}` : ''}.</p>}
        {p.descricao && <p className="dica">{p.descricao}</p>}
        {!chegou && <p className="dica">{situacao(p)}{nomesMarcados.length ? ` · marcados: ${nomesMarcados.join(', ')}` : ''}{cobrancas ? ` · ${cobrancas} ${cobrancas === 1 ? 'cobrança' : 'cobranças'}` : ''}</p>}
        {meu === 'recusar' && <>
          <textarea placeholder="Justificativa (obrigatória)" aria-label="Justificativa da recusa" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes">
            <button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { await recusarPedido(p, eu, texto); fechar() })}>Recusar</button>
            <button className="quieto" onClick={fechar}>Voltar</button>
          </div>
        </>}
        {meu === 'marcar' && <>
          {pessoas === null ? <p className="dica" role="status">Carregando as pessoas das duas secretarias…</p>
            : <EscolherPessoas membros={pessoas} escolhidos={escolhidos} mudar={setEscolhidos} />}
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado || pessoas === null} onClick={() => void salvarMarcados(p)}>{ocupado ? 'Salvando…' : 'Salvar marcados'}</button>
            <button className="quieto" onClick={fechar}>Voltar</button>
          </div>
        </>}
        {meu === 'cobrar' && <>
          <textarea placeholder="O que você cobra (opcional)" aria-label="Texto da cobrança" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await cobrarPedido(p, eu, texto); fechar() })}>{ocupado ? 'Cobrando…' : 'Cobrar'}</button>
            <button className="quieto" onClick={fechar}>Voltar</button>
          </div>
        </>}
        {meu === 'fechar' && <>
          <textarea placeholder="Como ficou (opcional)" aria-label="Como ficou o pedido" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await fecharPedido(p, eu, texto); fechar() })}>{ocupado ? 'Fechando…' : 'Fechar pedido'}</button>
            <button className="quieto" onClick={fechar}>Voltar</button>
          </div>
        </>}
        {!meu && <div className="linha-botoes">
          {chegou && <>
            <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { ir('#item/' + await aceitarPedido(p, eu)) })}>✅ Aceitar e resolver</button>
            <button className="quieto" disabled={ocupado} onClick={() => abrir(p, 'recusar')}>Recusar</button>
          </>}
          {souNucleoDe(p) && pedidoAberto(p) && <>
            <button className="quieto" disabled={ocupado} onClick={() => abrir(p, 'marcar')}>Marcar pessoas</button>
            <button className="quieto" disabled={ocupado} onClick={() => abrir(p, 'cobrar')}>Cobrar</button>
            <button className="quieto" disabled={ocupado} aria-pressed={monitoro} onClick={() => void executar(() => monitorarPedido(p, eu, !monitoro))}>{monitoro ? 'Parar de monitorar' : 'Monitorar'}</button>
            <button className="quieto" disabled={ocupado} onClick={() => abrir(p, 'fechar')}>Fechar</button>
          </>}
        </div>}
      </div>
    )
  }

  return (
    <section id="pedidos-externos" className={'bloco' + (novos.length ? ' destaque' : '')}>
      <h2 tabIndex={-1}>Pedidos de outras secretarias{novos.length ? ` (${novos.length})` : ''}</h2>
      <Mensagens />
      {!novos.length && !acompanho.length && !abertosMeus.length && <p className="dica">Nenhum pedido de outra secretaria agora.</p>}
      {novos.length > 0 && <>
        <h3 className="pe-sub">Chegaram para você</h3>
          {novosV.map((p) => linha(p, true))}
          {mais(novos.length, maisN, setMaisN)}
      </>}
      {acompanho.length > 0 && <>
        <h3 className="pe-sub">Em andamento</h3>
          {acompanhoV.map((p) => linha(p, false))}
          {mais(acompanho.length, maisA, setMaisA)}
      </>}
      {abertosMeus.length > 0 && <>
        <h3 className="pe-sub">Que você mandou</h3>
          <BotaoRelatorio gerar={(d) => {
            const recebidos = todos.filter((p) => p.dest === ORG)
            const l = [...meus.map((p) => ({ ...p, sentido: 'Enviado' })), ...recebidos.map((p) => ({ ...p, sentido: 'Recebido' }))].filter((p) => !d || p.criado_em >= d)
            const st = (p: PedidoExterno) => (p.status === 'novo' ? 'Aguardando' : p.status === 'aceito' ? (p.resolvido ? 'Resolvido' : 'Aceito') : p.status === 'cancelado' ? 'Cancelado por quem pediu' : p.status === 'fechado' ? 'Fechado' : 'Recusado')
            return {
              titulo: 'Tarefas entre secretarias',
              numeros: [{ rotulo: 'Enviados', valor: l.filter((p) => p.sentido === 'Enviado').length }, { rotulo: 'Recebidos', valor: l.filter((p) => p.sentido === 'Recebido').length }, { rotulo: 'Aguardando', valor: l.filter((p) => p.status === 'novo').length, cor: 'ouro' }, { rotulo: 'Recusados', valor: l.filter((p) => p.status === 'recusado').length, cor: 'vermelho' }],
              secoes: [{ titulo: 'Lista', colunas: ['Assunto', 'Enviado/Recebido', 'De', 'Situação', 'Resposta', 'Criado em'], linhas: l.map((p) => [p.titulo, p.sentido, p.de_nome, st(p), p.resposta ?? p.fechado?.texto ?? p.respondido_por ?? '-', quando(p.criado_em)]) }],
            }
          }} />
          {meusV.map((p) => (
            <p key={p.id} className="pedido-ext"><b>{p.titulo}</b><small> · {situacao(p)}</small></p>
          ))}
          {mais(abertosMeus.length, maisM, setMaisM)}
      </>}
    </section>
  )
}
