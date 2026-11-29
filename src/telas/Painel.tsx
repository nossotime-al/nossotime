import { useState } from 'react'
import { cobrar, responderReuniao } from '../lib/dados'
import { atrasado, cartao, tituloChefe, fechado, nomeFormato, percentual, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { Avatar, Barra, CartaoItem, Titulo, useAcao } from '../ui'
import { InspecaoResumo } from './InspecaoResumo'
import { PedidosExternos } from './PedidosExternos'
import { TimeOperacao } from './TimeOperacao'
import { estiloDoModelo, MeusBlocos, TopoPainel } from './PainelEstilo'
import { modeloAtual } from './Ajustes'
import { BotaoRelatorio, relatorioItens, relatorioReunioes } from './Relatorio'

type P = { eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; reunioes: Reuniao[]; ir: (h: string) => void; premium?: boolean; veTudo: boolean }

/** Ordem fixa: urgente primeiro, depois atrasado, depois prazo mais perto. */
export const ordenar = (a: Item, b: Item) =>
  Number(fechado(a)) - Number(fechado(b)) || Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || Number(atrasado(b)) - Number(atrasado(a)) || a.prazo - b.prazo

/** Reuniões que pedem resposta minha agora (cartão vermelho ou amarelo). */
export function pendentesDeResposta(eu: Membro, rs: Reuniao[]) {
  return rs.filter((r) => r.status !== 'encerrada' && r.participantes?.[eu.id]?.status === 'convidado')
}

export function CartaoReuniao({ r, eu, ir }: { r: Reuniao; eu: Membro; ir: (h: string) => void }) {
  const [recusa, setRecusa] = useState(false)
  const [just, setJust] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const cor = cartao(r)
  return (
    <div className={'reuniao ' + cor}>
      <p className="sobre">{cor === 'vermelho' ? 'CONVOCAÇÃO DO SECRETÁRIO' : 'CONVITE DE REUNIÃO'}</p>
      <button className="link" onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong></button>
      <small>{quando(r.quando)}{r.local ? ' · ' + r.local : ''}{r.link ? ' · online' : ''} · {r.criador_nome}</small>
      <Mensagens />
      {cor === 'vermelho'
        ? <button className="perigo largo" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'ciente'))}>Ciente</button>
        : recusa ? (
          <div className="recusa">
            <textarea placeholder="Justificativa (obrigatória)" value={just} onChange={(e) => setJust(e.target.value)} />
            <div className="linha-botoes">
              <button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { if (!just.trim()) throw new Error('Escreva a justificativa.'); await responderReuniao(r.id, eu, 'recusado', just) })}>Recusar</button>
              <button className="quieto" onClick={() => setRecusa(false)}>Voltar</button>
            </div>
          </div>
        ) : (
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'aceito'))}>Aceitar</button>
            <button disabled={ocupado} onClick={() => setRecusa(true)}>Recusar</button>
          </div>
        )}
    </div>
  )
}

function Radar({ eu, itens, ir }: { eu: Membro; itens: Item[]; ir: (h: string) => void }) {
  const atr = itens.filter((i) => atrasado(i)).sort((a, b) => a.prazo - b.prazo)
  const [aberto, setAberto] = useState('')
  const [texto, setTexto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  if (!atr.length) return null
  return (
    <section className="bloco radar">
      <h2>🎯 Radar do {tituloChefe(eu)} · atrasados</h2>
      <Mensagens />
      {atr.map((i) => (
        <div key={i.id} className="radar-linha">
          <button className="link" onClick={() => ir('#item/' + i.id)}><strong>{i.titulo}</strong></button>
          <small>{nomeFormato(i)} · prazo {quando(i.prazo)} · {Object.values(i.participantes ?? {}).map((p) => p.nome.split(' ')[0]).join(', ')}{i.ultima_cobranca ? ` · última cobrança ${quando(i.ultima_cobranca)}` : ''}</small>
          {aberto === i.id ? (
            <>
              <textarea placeholder="Cobrança escrita de follow-up" value={texto} onChange={(e) => setTexto(e.target.value)} />
              <div className="linha-botoes">
                <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await cobrar(i, eu, texto); setTexto(''); setAberto('') })}>Enviar cobrança</button>
                <button className="quieto" onClick={() => setAberto('')}>Cancelar</button>
              </div>
            </>
          ) : <button className="mini" onClick={() => setAberto(i.id)}>✍️ Cobrar</button>}
        </div>
      ))}
    </section>
  )
}

export function Painel({ eu, itens, membros, online, reunioes, ir, premium, veTudo }: P) {
  const agora = Date.now()
  const estilo = premium ? null : estiloDoModelo(modeloAtual())
  const abertos = itens.filter((i) => !fechado(i))
  const atrasados = abertos.filter((i) => atrasado(i, agora))
  const andamento = abertos.filter((i) => !atrasado(i, agora))
  const ativas = reunioes.filter((r) => r.status === 'ativa' || (r.status === 'agendada' && Math.abs(r.quando - agora) < 3 * 3600e3))
  const pendentes = pendentesDeResposta(eu, reunioes)
  const on = membros.filter((m) => m.ativo && online.has(m.id))
  const obras = itens.filter((i) => i.formato === 'obra' && !fechado(i))
  const hora = Number(new Date().toLocaleString('en-US', { timeZone: 'America/Maceio', hour: 'numeric', hour12: false }))
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const setores = new Map<string, { abertos: number; atrasados: number; resolvidos: number }>()
  if (premium) for (const i of itens) for (const pid of Object.keys(i.participantes ?? {})) {
    const m = membros.find((x) => x.id === pid); const s = m ? (m.tipo === 'setor' ? m.setor_nome || 'Setor' : 'Núcleo') : '—'
    const v = setores.get(s) ?? { abertos: 0, atrasados: 0, resolvidos: 0 }
    if (i.status === 'resolvido') v.resolvidos++; else if (!fechado(i)) { v.abertos++; if (atrasado(i)) v.atrasados++ }
    setores.set(s, v)
  }
  return (
    <div className={premium ? 'premium' : ''}>
      {premium ? <div className="sala-cab"><Titulo sobre="SÓ NO COMPUTADOR" titulo="Sala de Comando" /><span className="linha-botoes"><a href="#sala" className="btn">📺 Cockpit</a><a href="#telao" className="btn primario">⛶ Tela cheia (telão)</a></span></div>
        : estilo ? <TopoPainel eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} veTudo={veTudo} pendentes={pendentes.length} titulo={tituloChefe(eu)} estilo={estilo} />
        : <p className="ola">{saud},<b>{eu.nome ? (eu.tipo === 'setor' ? `${eu.setor_nome} - ${eu.nome.split(' ')[0]}` : eu.nome) : ''}</b></p>}
      {(premium || !estilo) && <div className="kpis">
        <button className="kpi vermelho" onClick={() => ir('#caixa/atrasados')}><span>Atrasados</span><b>{atrasados.length}</b></button>
        <button className="kpi azul" onClick={() => ir('#caixa/abertos')}><span>Em andamento</span><b>{andamento.length}</b></button>
        <button className="kpi verde" onClick={() => ir('#chat')}><span>Online agora</span><b>{on.length}</b></button>
        <button className="kpi ouro" onClick={() => ir('#reunioes')}><span>Reuniões ativas</span><b>{ativas.length}</b></button>
      </div>}
      <BotaoRelatorio classe="largo" rotulo="📄 Gerar relatório geral" gerar={(d) => {
        const r = relatorioItens(itens, d, premium ? 'Relatório da Sala de Comando' : 'Relatório geral', `${tituloChefe(eu)}${eu.nome ? ' · ' + eu.nome : ''}`)
        const rr = relatorioReunioes(reunioes, d)
        return { ...r, numeros: [...r.numeros, { rotulo: 'Reuniões', valor: rr.numeros[0].valor }], secoes: [...r.secoes, ...rr.secoes] }
      }} />
      {!premium && <PedidosExternos eu={eu} ir={ir} />}
      {pendentes.map((r) => <CartaoReuniao key={r.id} r={r} eu={eu} ir={ir} />)}
      <MeusBlocos eu={eu} />
      <div className={premium ? 'colunas' : ''}>
        <div>
          {veTudo && !estilo && <Radar eu={eu} itens={itens} ir={ir} />}
          {veTudo && <TimeOperacao premium={premium} />}
          {veTudo && <InspecaoResumo premium={premium} />}
          <section className="bloco">
            <h2>Comandos e Chamados</h2>
            {!abertos.length && <p className="dica">Nada em aberto. Toque no botão do meio para criar.</p>}
            {[...abertos].sort(ordenar).slice(0, premium ? 50 : 12).map((i) => <CartaoItem key={i.id} i={i} abrir={() => ir('#item/' + i.id)} />)}
            {abertos.length > 12 && !premium && <button className="quieto largo" onClick={() => ir('#caixa/abertos')}>Ver todos ({abertos.length})</button>}
          </section>
        </div>
        <div>
          {!estilo && <section className="bloco">
            <h2>Online</h2>
            <div className="online">{on.length ? on.map((m) => <Avatar key={m.id} nome={m.nome} on />) : <span className="dica">Ninguém online agora.</span>}</div>
          </section>}
          {ativas.length > 0 && (
            <section className="bloco">
              <h2>Reuniões ativas</h2>
              {ativas.map((r) => <button key={r.id} className={'item reuniao-mini ' + cartao(r)} onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong><small>{quando(r.quando)} · {r.criador_nome}</small></button>)}
            </section>
          )}
          {obras.length > 0 && (
            <section className="bloco">
              <h2>🏗️ Obras em destaque</h2>
              {obras.slice(0, premium ? 20 : 3).map((i) => (
                <button key={i.id} className="item obra" onClick={() => ir('#item/' + i.id)}>
                  <strong>{i.titulo}</strong><small>{i.local ? i.local + ' · ' : ''}Resp.: {i.responsavel_nome} · {percentual(i)}%</small><Barra pct={percentual(i)} />
                </button>
              ))}
            </section>
          )}
          {premium && setores.size > 0 && (
            <section className="bloco">
              <h2>Por setor</h2>
              <table className="tabela"><thead><tr><th>Setor</th><th>Abertos</th><th>Atrasados</th><th>Resolvidos</th></tr></thead>
                <tbody>{[...setores].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([s, v]) => <tr key={s}><td>{s}</td><td>{v.abertos}</td><td className={v.atrasados ? 'alerta' : ''}>{v.atrasados}</td><td>{v.resolvidos}</td></tr>)}</tbody></table>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
