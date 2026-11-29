import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import logoNT from '../assets/nosso-time.svg'
import { marcaGuardada } from '../lib/marcaApp'
import { atrasado, fechado, quando, type Item, type Reuniao } from '../lib/modelo'

/*
 * Relatório em qualquer tela, para todos os perfis: o botão "📄 Relatório" abre uma folha pronta para
 * salvar em PDF (Imprimir › Salvar como PDF) ou mandar o resumo pelo WhatsApp.
 * Cada pessoa só vê no relatório o que já pode ver no app.
 */

export type Secao = { titulo: string; colunas: string[]; linhas: (string | number)[][]; vazio?: string }
export type DadosRelatorio = { titulo: string; sub?: string; numeros: { rotulo: string; valor: string | number; cor?: string }[]; secoes: Secao[] }
export type Periodo = 7 | 30 | 90 | 0
const PERIODOS: { p: Periodo; t: string }[] = [{ p: 7, t: '7 dias' }, { p: 30, t: '30 dias' }, { p: 90, t: '90 dias' }, { p: 0, t: 'Tudo' }]
export const desdeDe = (p: Periodo) => (p ? Date.now() - p * 864e5 : 0)
const nomePeriodo = (p: Periodo) => (p ? `Últimos ${p} dias` : 'Todo o período')

export function textoWhatsApp(d: DadosRelatorio, p: Periodo) {
  const linhas = [`*${d.titulo}*`, d.sub ?? '', `${nomePeriodo(p)} · gerado em ${quando(Date.now())}`, '']
  d.numeros.forEach((n) => linhas.push(`• ${n.rotulo}: *${n.valor}*`))
  d.secoes.forEach((s) => {
    if (!s.linhas.length) return
    linhas.push('', `*${s.titulo}*`)
    s.linhas.slice(0, 10).forEach((l) => linhas.push(`- ${l.filter((x) => x !== '' && x != null).join(' · ')}`))
    if (s.linhas.length > 10) linhas.push(`(+${s.linhas.length - 10} no PDF)`)
  })
  linhas.push('', '_Nosso Time_')
  return linhas.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}

/** Botão + folha do relatório. `gerar` recebe a data inicial do período escolhido (0 = tudo). */
export function BotaoRelatorio({ gerar, rotulo = '📄 Relatório', classe = '', semPeriodo }: { gerar: (desde: number) => DadosRelatorio; rotulo?: ReactNode; classe?: string; semPeriodo?: boolean }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button className={'botao-relatorio ' + classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && <FolhaRelatorio gerar={gerar} fechar={() => setAberto(false)} semPeriodo={semPeriodo} />}
    </>
  )
}

function FolhaRelatorio({ gerar, fechar, semPeriodo }: { gerar: (desde: number) => DadosRelatorio; fechar: () => void; semPeriodo?: boolean }) {
  const [p, setP] = useState<Periodo>(semPeriodo ? 0 : 30)
  const d = gerar(desdeDe(p))
  useEffect(() => {
    document.body.classList.add('com-relatorio')
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    addEventListener('keydown', esc)
    return () => { document.body.classList.remove('com-relatorio'); removeEventListener('keydown', esc) }
  }, [fechar])
  const pdf = () => { const t = document.title; document.title = `${d.titulo} - ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}`; print(); document.title = t }
  const zap = () => open('https://wa.me/?text=' + encodeURIComponent(textoWhatsApp(d, p)), '_blank', 'noopener')
  return createPortal(
    <div className="rel-overlay" role="dialog" aria-modal="true" aria-label={d.titulo}>
      <div className="rel-acoes">
        <button className="primario" onClick={pdf}>📄 Salvar PDF</button>
        <button onClick={zap}>💬 WhatsApp</button>
        <button className="quieto" onClick={fechar} aria-label="Fechar">✕</button>
      </div>
      {!semPeriodo && <div className="filtros rel-periodo">{PERIODOS.map((x) => <button key={x.p} className={'pilula' + (x.p === p ? ' on' : '')} onClick={() => setP(x.p)}>{x.t}</button>)}</div>}
      <article className="rel-folha">
        <header className="rel-cab">
          <img src={logoNT} alt="Nosso Time" />
          <div><b>{marcaGuardada() || 'Nosso Time'}</b><small>{nomePeriodo(p)} · gerado em {quando(Date.now())}</small></div>
        </header>
        <h1>{d.titulo}</h1>
        {d.sub && <p className="rel-sub">{d.sub}</p>}
        {d.numeros.length > 0 && <div className="rel-numeros">{d.numeros.map((n) => <div key={n.rotulo} className={n.cor ?? ''}><b>{n.valor}</b><span>{n.rotulo}</span></div>)}</div>}
        {d.secoes.map((s) => (
          <section key={s.titulo}>
            <h2>{s.titulo} <small>{s.linhas.length}</small></h2>
            {s.linhas.length ? (
              <table><thead><tr>{s.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{s.linhas.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table>
            ) : <p className="dica">{s.vazio ?? 'Nada neste período.'}</p>}
          </section>
        ))}
        <footer>Nosso Time · relatório gerado pelo app, sem edição manual.</footer>
      </article>
    </div>,
    document.body,
  )
}

/* ---------------------------------------------------------------- relatórios prontos */
const SITUACAO: Record<string, string> = { aberto: 'Aberto', andamento: 'Em andamento', resolvido: 'Resolvido', rejeitado: 'Rejeitado', cancelado: 'Cancelado' }
export const situacaoItem = (i: Item) => (atrasado(i) ? 'Atrasado' : SITUACAO[i.status] ?? i.status)
const quem = (i: Item) => Object.values(i.participantes ?? {}).filter((p) => p.papel === 'destino').map((p) => p.nome).join(', ') || i.responsavel_nome || '-'
const dia = (n?: number) => (n ? new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '-')

/** Comandos e chamados: números, atrasados, por pessoa e a lista. */
export function relatorioItens(itens: Item[], desde: number, titulo = 'Comandos e Chamados', sub?: string): DadosRelatorio {
  const doPeriodo = itens.filter((i) => !desde || i.criado_em >= desde || (!fechado(i)) || (i.atualizado_em ?? 0) >= desde)
  const abertos = doPeriodo.filter((i) => !fechado(i))
  const atras = doPeriodo.filter((i) => atrasado(i))
  const resolvidos = doPeriodo.filter((i) => i.status === 'resolvido')
  const porPessoa = new Map<string, { a: number; t: number; r: number }>()
  doPeriodo.forEach((i) => Object.values(i.participantes ?? {}).forEach((p) => {
    const x = porPessoa.get(p.nome) ?? { a: 0, t: 0, r: 0 }
    if (!fechado(i)) x.a++
    if (atrasado(i)) x.t++
    if (i.status === 'resolvido') x.r++
    porPessoa.set(p.nome, x)
  }))
  const pessoas = [...porPessoa.entries()].sort((a, b) => b[1].t - a[1].t || b[1].a - a[1].a)
  const linha = (i: Item) => [i.titulo, i.tipo === 'comando' ? 'Comando' : 'Chamado', situacaoItem(i), dia(i.prazo), quem(i), dia(i.criado_em)]
  const col = ['Assunto', 'Tipo', 'Situação', 'Prazo', 'Com quem', 'Criado em']
  return {
    titulo, sub,
    numeros: [
      { rotulo: 'No período', valor: doPeriodo.length },
      { rotulo: 'Em aberto', valor: abertos.length, cor: 'azul' },
      { rotulo: 'Atrasados', valor: atras.length, cor: 'vermelho' },
      { rotulo: 'Resolvidos', valor: resolvidos.length, cor: 'verde' },
      { rotulo: 'Urgentes abertos', valor: abertos.filter((i) => i.nivel === 'urgente').length, cor: 'ouro' },
    ],
    secoes: [
      { titulo: '⏰ Atrasados', colunas: col, linhas: atras.sort((a, b) => a.prazo - b.prazo).map(linha), vazio: 'Nenhum atrasado. 👏' },
      { titulo: '👥 Por pessoa', colunas: ['Pessoa', 'Abertos', 'Atrasados', 'Resolvidos'], linhas: pessoas.map(([n, x]) => [n, x.a, x.t, x.r]) },
      { titulo: '📋 Em aberto', colunas: col, linhas: abertos.filter((i) => !atrasado(i)).sort((a, b) => a.prazo - b.prazo).map(linha) },
      { titulo: '✅ Resolvidos', colunas: ['Assunto', 'Resolvido por', 'Em', 'Como'], linhas: resolvidos.map((i) => [i.titulo, i.fechamento?.nome ?? '-', dia(i.fechamento?.em), (i.fechamento?.texto ?? '').slice(0, 120)]) },
    ],
  }
}

/** Um item: dados, equipe e histórico completo. */
export function relatorioItem(i: Item): DadosRelatorio {
  const regs = Object.values(i.registros ?? {}).sort((a, b) => a.em - b.em)
  return {
    titulo: i.titulo,
    sub: `${i.tipo === 'comando' ? 'Comando' : 'Chamado'} · ${situacaoItem(i)} · criado por ${i.criador_assinatura} em ${quando(i.criado_em)}`,
    numeros: [
      { rotulo: 'Prazo', valor: dia(i.prazo) },
      { rotulo: 'Situação', valor: situacaoItem(i), cor: atrasado(i) ? 'vermelho' : i.status === 'resolvido' ? 'verde' : 'azul' },
      ...(i.formato !== 'simples' ? [{ rotulo: 'Progresso', valor: `${i.progresso ?? 0}%` }] : []),
      { rotulo: 'Registros', valor: regs.length },
    ],
    secoes: [
      { titulo: 'Descrição', colunas: ['Texto'], linhas: i.descricao ? [[i.descricao]] : [], vazio: 'Sem descrição.' },
      { titulo: 'Equipe', colunas: ['Pessoa', 'Papel', 'Situação'], linhas: Object.values(i.participantes ?? {}).map((p) => [p.nome, p.papel === 'apoio' ? 'Apoio' : 'Destino', p.concluiu ? 'Concluiu' : p.aceito === false ? 'Recusou' : '-']) },
      { titulo: 'Histórico', colunas: ['Quando', 'Quem', 'O quê'], linhas: regs.map((r) => [quando(r.em), r.nome, `${r.pct != null ? r.pct + '% ' : ''}${r.texto ?? ''}`]) },
      ...(i.fechamento ? [{ titulo: 'Fechamento', colunas: ['Quem', 'Quando', 'Como foi resolvido'], linhas: [[i.fechamento.nome, quando(i.fechamento.em), i.fechamento.texto]] }] : []),
    ],
  }
}

/** Reuniões: agenda, presença e atas. */
export function relatorioReunioes(rs: Reuniao[], desde: number): DadosRelatorio {
  const l = rs.filter((r) => !desde || r.quando >= desde || r.status !== 'encerrada').sort((a, b) => a.quando - b.quando)
  const part = (r: Reuniao) => Object.values(r.participantes ?? {})
  return {
    titulo: 'Reuniões',
    numeros: [
      { rotulo: 'No período', valor: l.length },
      { rotulo: 'Agendadas', valor: l.filter((r) => r.status === 'agendada').length, cor: 'azul' },
      { rotulo: 'Ativas', valor: l.filter((r) => r.status === 'ativa').length, cor: 'ouro' },
      { rotulo: 'Encerradas', valor: l.filter((r) => r.status === 'encerrada').length, cor: 'verde' },
      { rotulo: 'Com ata', valor: l.filter((r) => r.ata).length },
    ],
    secoes: [
      { titulo: 'Agenda', colunas: ['Assunto', 'Quando', 'Situação', 'Confirmados', 'Recusas'], linhas: l.map((r) => [r.assunto, quando(r.quando), r.status === 'agendada' ? 'Agendada' : r.status === 'ativa' ? 'Ativa' : 'Encerrada', part(r).filter((p) => ['aceito', 'participando', 'ciente'].includes(p.status)).length, part(r).filter((p) => p.status === 'recusado').length]) },
      { titulo: 'Atas', colunas: ['Assunto', 'Ata'], linhas: l.filter((r) => r.ata).map((r) => [r.assunto, (r.ata?.texto ?? '').slice(0, 300)]) },
    ],
  }
}
