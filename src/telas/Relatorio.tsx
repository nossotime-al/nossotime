import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { get } from 'firebase/database'
import { buscandoGuardado, pedirGuardado } from '../lib/usarArquivo'
import logoNT from '../assets/nosso-time.svg'
import { no, noInst } from '../lib/firebase'
import { marcaGuardada } from '../lib/marcaApp'
import { atrasado, fechado, quando, type Diligencia, type Item, type Reuniao } from '../lib/modelo'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { entregarArquivo } from '../lib/entregarArquivo'
import { nomeDoPdf, pdfDaFolha } from '../lib/pdfDaFolha'
import { abrirNaFoto, filmeDasFotos, noToque } from '../lib/filmeFotos'
import type { Filme, Tom } from '../lib/filmeVistoria'
import { carimboDeQuem, fundoMarcaDagua, quemEsta } from '../lib/quemGerou'
import { contarPorAssunto, type Assunto } from '../lib/assuntos'
import { BotaoPlanilha, paraPlanilha } from './Planilha'
import { assuntosAgora } from '../lib/usarAssuntos'

/*
 * Relatório em qualquer tela, para todos os perfis: o botão "📄 Relatório" abre uma folha pronta para
 * salvar em PDF (Imprimir › Salvar como PDF) ou mandar o resumo pelo WhatsApp.
 * Cada pessoa só vê no relatório o que já pode ver no app.
 */

/** barra = índice da coluna numérica que vira barra (gráfico dentro da tabela). */
export type Secao = { titulo: string; colunas: string[]; linhas: (string | number)[][]; vazio?: string; barra?: number }
export type Fatia = { rotulo: string; valor: number; cor: string }
/** B2-02: foto anexada no cartão, com a data e quem anexou. grupo = de qual cartão (relatórios com vários). */
export type FotoRelatorio = { url: string; legenda: string; quando: number; quem: string; grupo?: string; /** foto de vistoria: a situação do ambiente, com a cor, e o dia como veio do Time em Campo */ situacao?: string; tom?: Tom; dia?: string; texto?: string }
/** html (B2-19): retrato da tela (quadros de dados, gráficos), copiado do que a pessoa está vendo, sem os botões. */
export type DadosRelatorio = { titulo: string; sub?: string; numeros: { rotulo: string; valor: string | number; cor?: string }[]; secoes: Secao[]; grafico?: { titulo: string; fatias: Fatia[] }; resumo?: string; fotos?: FotoRelatorio[]; html?: string; texto?: string[] }
/** Máximo de fotos num relatório de vários cartões (o PDF não fica gigante); o resto fica no app. */
export const LIMITE_FOTOS = 60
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
  if (d.texto?.length) { linhas.push(''); d.texto.slice(0, 40).forEach((t) => linhas.push(t)); if (d.texto.length > 40) linhas.push('(continua no PDF)') }
  linhas.push('', '_Nosso Time_')
  return linhas.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}

/** Botão + folha do relatório. `gerar` recebe a data inicial do período escolhido (0 = tudo). */
export function BotaoRelatorio({ gerar, rotulo = '📄 Gerar relatório', classe = '', semPeriodo, aria: rotuloAria }: { gerar: (desde: number) => DadosRelatorio; rotulo?: ReactNode; classe?: string; semPeriodo?: boolean; /** botão só de ícone: o nome que o leitor de tela fala */ aria?: string }) {
  const aria = typeof rotulo === 'string' ? undefined : rotuloAria ?? 'Gerar relatório'
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button className={'botao-relatorio ' + classe} aria-label={aria} title={aria} onClick={() => setAberto(true)}>{rotulo}{typeof rotulo === 'string' && <Ajuda chave="relatorio" />}</button>
      {aberto && <FolhaRelatorio gerar={gerar} fechar={() => setAberto(false)} semPeriodo={semPeriodo} />}
    </>
  )
}

/*
 * B2-19 (dono, 06/12): "tudo gera relatório, sem exceção". Para telas de dados (quadros, gráficos), o relatório é o
 * retrato do que a pessoa está vendo: copia a parte da tela, tira botões e campos, e põe na folha do PDF.
 * Como só copia o que já está na tela, cada perfil só leva no relatório o que já pode ver.
 */
export function retratoDaTela(el: HTMLElement | null, titulo: string, sub?: string): DadosRelatorio {
  if (!el) return { titulo, sub, numeros: [], secoes: [], resumo: 'Nada na tela para o relatório.' }
  const c = el.cloneNode(true) as HTMLElement
  c.querySelectorAll('button, input, textarea, select, [data-sem-relatorio], .dp-grade, .dp-cab, .rel-canto, .botao-relatorio').forEach((x) => x.remove())
  c.querySelectorAll('[style*="position: fixed"], [style*="position:fixed"]').forEach((x) => x.removeAttribute('style'))
  const texto = (el.innerText || '').split('\n').map((t) => t.trim()).filter((t) => t && t.length < 200)
  return { titulo, sub, numeros: [], secoes: [], html: c.innerHTML, texto: texto.filter((t, i) => t !== texto[i - 1]) }
}
/** Botão Relatório para uma tela de dados: gera o retrato da parte da tela (alvo). */
/**
 * B2-27: relatório de auditoria (só o chefe gera). Entrega por entrega: quem disse quanto, texto e anexos. A IA (Gemini)
 * dá uma avaliação inicial como auxílio, nunca a palavra final; ela liga na finalização (chave da IA).
 */
export function relatorioAuditoria(i: Item, d: Diligencia): DadosRelatorio {
  const regs = Object.values(i.registros ?? {}).filter((r) => r.tipo === 'progresso' || r.tipo === 'parte_pct' || r.tipo === 'fechamento').sort((a, b) => a.em - b.em)
  const maior = Math.max(0, ...Object.values(d.partes).map((x) => x.pct))
  return {
    titulo: 'Relatório de auditoria', sub: `${i.titulo} · diligência aberta em ${quando(d.em)}`,
    numeros: [{ rotulo: '% do responsável', valor: `${d.pct_responsavel}%`, cor: '#ff5a5a' }, { rotulo: 'Maior % declarado', valor: `${maior}%` }, { rotulo: 'Registros', valor: regs.length }],
    secoes: [
      { titulo: 'Partes declaradas x decisão do responsável', colunas: ['Pessoa', 'Declarou', 'Responsável marcou', 'Diferença'],
        linhas: Object.values(d.partes).map((x) => [x.nome, `${x.pct}%`, `${d.pct_responsavel}%`, `${x.pct - d.pct_responsavel} pontos`]) },
      { titulo: 'Entrega por entrega', colunas: ['Data', 'Quem', 'O quê', '%', 'Texto', 'Anexos'],
        linhas: regs.map((r) => [quando(r.em), r.nome, r.tipo === 'parte_pct' ? 'Parte informada' : r.tipo === 'fechamento' ? 'Fechamento' : 'Projeto (responsável)', r.pct != null ? `${r.pct}%` : '-', r.texto ?? '-', r.anexos?.length ?? 0]), vazio: 'Sem registros.' },
    ],
    texto: d.ia?.texto
      ? [`Avaliação inicial do time (${quando(d.ia.em)}${d.ia.editado ? `, texto revisado por ${d.ia.editado.nome} em ${quando(d.ia.editado.em)}` : ''}), só um auxílio para a decisão do chefe, não a palavra final:`, ...d.ia.texto.split('\n').filter((t) => t.trim())]
      : ['Avaliação inicial do time: ainda não pedida. Toque em "Avaliação do time" no comando para gerar. Ela é só um auxílio para a decisão do chefe, não a palavra final.'],
  }
}
export function BotaoRelatorioTela({ alvo, titulo, sub, rotulo, classe }: { alvo: () => HTMLElement | null; titulo: string; sub?: string; rotulo?: ReactNode; classe?: string }) {
  return <BotaoRelatorio semPeriodo rotulo={rotulo ?? <><Icone n="documento" t={15} /> Relatório</>} classe={classe} gerar={() => retratoDaTela(alvo(), titulo, sub)} />
}

/** Relatório da semana (aberto pelo alerta de segunda-feira): a mesma folha, já nos últimos 7 dias. */
export function RelatorioSemanal({ gerar, fechar }: { gerar: (desde: number) => DadosRelatorio; fechar: () => void }) {
  return <FolhaRelatorio gerar={gerar} fechar={fechar} inicial={7} />
}

function FolhaRelatorio({ gerar, fechar, semPeriodo, inicial }: { gerar: (desde: number) => DadosRelatorio; fechar: () => void; semPeriodo?: boolean; inicial?: Periodo }) {
  const [p, setP] = useState<Periodo>(inicial ?? (semPeriodo ? 0 : 30))
  const [cli, setCli] = useState<{ logo: string; org: string }>({ logo: '', org: '' })
  useEffect(() => {
    void Promise.all([get(noInst('config', 'logo_url')).catch(() => null), get(no('config', 'nome')).catch(() => null)])
      .then(([l, o]) => setCli({ logo: (l?.val() as string) || '', org: (o?.val() as string) || '' }))
  }, [])
  const d = gerar(desdeDe(p))
  // dono 15/12: nome e e-mail de quem gerou (vai nas bordas do PDF e da planilha)
  const quemGerou = quemEsta()
  // hora fixa da abertura: assim a planilha só é montada de novo quando os dados ou o período mudam
  const [geradoEm] = useState(Date.now)
  const carimbo = carimboDeQuem(geradoEm, quemGerou)
  const planilha = paraPlanilha(d, semPeriodo ? 'Como está na tela agora' : nomePeriodo(p), quemGerou, geradoEm)
  const totalG = d.grafico ? d.grafico.fatias.reduce((n, f) => n + f.valor, 0) : 0
  useEffect(() => {
    document.body.classList.add('com-relatorio')
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    addEventListener('keydown', esc)
    return () => { document.body.classList.remove('com-relatorio'); removeEventListener('keydown', esc) }
  }, [fechar])
  // Salvar PDF gera o arquivo PDF de verdade (14/12): no iPhone a impressão não gerava arquivo. Só se falhar, cai na impressão.
  const folha = useRef<HTMLElement>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  // dono 15/12: a impressão do aparelho está bloqueada (sairia sem quem gerou nas bordas); se o PDF falhar, avisa
  const [erroPdf, setErroPdf] = useState('')
  const pdf = async () => {
    if (gerandoPdf || !folha.current) return
    setGerandoPdf(true); setErroPdf('')
    try { await entregarArquivo(await pdfDaFolha(folha.current, d.titulo, carimbo), nomeDoPdf(d.titulo), 'application/pdf') }
    catch (e) { console.error(e); setErroPdf('Não deu para gerar o PDF agora. Tente de novo em instantes.') }
    finally { setGerandoPdf(false) }
  }
  const zap = () => open('https://wa.me/?text=' + encodeURIComponent(textoWhatsApp(d, p)), '_blank', 'noopener')
  return createPortal(
    <div className="rel-overlay" role="dialog" aria-modal="true" aria-label={d.titulo}>
      <div className="rel-acoes">
        <button className={'primario' + (gerandoPdf ? ' rel-gerando' : '')} onClick={() => void pdf()} disabled={gerandoPdf} aria-busy={gerandoPdf}>📄 Salvar PDF</button>
        <BotaoPlanilha dados={planilha} />
        <button onClick={zap}>💬 WhatsApp</button>
        <Ajuda chave="g2-rel-acoes" />
        <button className="quieto" onClick={fechar} aria-label="Fechar">✕</button>
      </div>
      {erroPdf && <p className="erro rel-erro-pdf" role="alert">{erroPdf}</p>}
      {!semPeriodo && <div className="filtros rel-periodo">{PERIODOS.map((x) => <button key={x.p} className={'pilula' + (x.p === p ? ' on' : '')} onClick={() => setP(x.p)}>{x.t}</button>)}</div>}
      <article className="rel-folha" ref={folha}>
        {/* dono 15/12: quem gerou nas 4 bordas e marca d'água por cima de toda a folha (qualquer print do relatório identifica a pessoa).
            Ao gerar o PDF estas camadas somem da foto: o próprio PDF desenha bordas e marca d'água em cada página. */}
        <div className="rel-marca-dagua" aria-hidden="true" style={{ backgroundImage: fundoMarcaDagua(carimbo, 0.22) }} />
        <div className="rel-borda-id rel-bi-topo" aria-hidden="true">{carimbo}</div>
        <div className="rel-borda-id rel-bi-base" aria-hidden="true">{carimbo}</div>
        <div className="rel-borda-id rel-bi-esq" aria-hidden="true">{carimbo}</div>
        <div className="rel-borda-id rel-bi-dir" aria-hidden="true">{carimbo}</div>
        <header className="rel-capa">
          <div className="rel-marcas"><img src={logoNT} alt="Nosso Time" className="rel-nt" />{cli.logo && <img src={cli.logo} alt="Logo" className="rel-cli" />}</div>
          <p className="rel-org">{[marcaGuardada() && `Nosso Time ${marcaGuardada()}`, cli.org].filter(Boolean).join(' · ') || 'Nosso Time'}</p>
          <h1>{d.titulo}</h1>
          {d.sub && <p className="rel-sub">{d.sub}</p>}
          <p className="rel-meta">📅 {d.html ? 'Como está na tela agora' : nomePeriodo(p)} · 🕒 gerado em {quando(Date.now())}{quemGerou ? ` · 👤 ${quemGerou}` : ''}</p>
        </header>
        {d.resumo && <p className="rel-resumo">{d.resumo}</p>}
        {d.numeros.length > 0 && <div className="rel-numeros">{d.numeros.map((n) => <div key={n.rotulo} className={n.cor ?? ''}><b>{n.valor}</b><span>{n.rotulo}</span></div>)}</div>}
        {d.grafico && totalG > 0 && (
          <section className="rel-grafico">
            <h2>{d.grafico.titulo}</h2>
            <div className="rel-pilha">{d.grafico.fatias.filter((f) => f.valor).map((f) => <span key={f.rotulo} style={{ width: `${(f.valor / totalG) * 100}%`, background: f.cor }} title={`${f.rotulo}: ${f.valor}`} />)}</div>
            <div className="rel-legenda">{d.grafico.fatias.map((f) => <span key={f.rotulo}><i style={{ background: f.cor }} />{f.rotulo}: <b>{f.valor}</b> ({Math.round((f.valor / totalG) * 100)}%)</span>)}</div>
          </section>
        )}
        {d.secoes.map((s) => {
          const max = s.barra != null ? Math.max(1, ...s.linhas.map((l) => Number(l[s.barra!]) || 0)) : 1
          return (
            <section key={s.titulo}>
              <h2>{s.titulo} <small>{s.linhas.length}</small></h2>
              {s.linhas.length ? (
                <table><thead><tr>{s.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{s.linhas.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j}>{j === s.barra ? <span className="rel-barra"><i style={{ width: `${((Number(x) || 0) / max) * 100}%` }} /><b>{x}</b></span> : x}</td>)}</tr>)}</tbody></table>
              ) : <p className="dica">{s.vazio ?? 'Nada neste período.'}</p>}
            </section>
          )
        })}
        {d.html && <div className="rel-tela" dangerouslySetInnerHTML={{ __html: d.html }} />}
        {!!d.fotos?.length && <FotosRelatorio fotos={d.fotos} titulo={d.titulo} />}
        <footer><img src={logoNT} alt="" /> Relatório gerado pelo Nosso Time a partir dos registros do app, sem edição manual · {quando(Date.now())}</footer>
      </article>
    </div>,
    document.body,
  )
}

/**
 * As fotos no modelo do relatório do Time em Campo (dono 27/12): numeradas, cada grupo com o nome do que é e a situação. Tocar abre em
 * tela cheia, no layout escolhido, na foto tocada.
 * B2-02: fotos do cartão em grade. Até 6 fotos: 2 por linha, grandes; mais que isso: miniaturas, 4 por linha. */
function FotosRelatorio({ fotos, titulo }: { fotos: FotoRelatorio[]; titulo: string }) {
  const mostrar = fotos.slice(0, LIMITE_FOTOS)
  const grupos = new Map<string, FotoRelatorio[]>()
  mostrar.forEach((f) => grupos.set(f.grupo ?? '', [...(grupos.get(f.grupo ?? '') ?? []), f]))
  const mini = mostrar.length > 6, daVistoria = fotos.some((f) => f.situacao)
  // o número é o da ordem no papel: quem lê "Foto 3" acha a mesma foto na tela
  const numero = new Map([...grupos.values()].flat().map((f, k) => [f, k + 1]))
  const filmes = () => [...grupos.entries()].map(([g, fs]) => filmeDasFotos(fs.map((f) => ({ url: f.url, onde: f.legenda, quando: f.quando || undefined, dia: f.dia, texto: f.texto, quem: f.quem, situacao: f.situacao, tom: f.tom })), { chave: g || titulo, nome: g || titulo }))
  return (
    <section className="rel-fotos">
      <h2>{daVistoria ? 'Registro fotográfico' : 'Fotos anexadas'} <small>{fotos.length}</small></h2>
      {[...grupos.entries()].map(([g, fs]) => (
        <div key={g || '-'} className="rel-fotos-grupo">
          {g && <h3>{g}</h3>}
          <div className={'rel-fotos-grade' + (mini ? ' mini' : '')}>
            {fs.map((f, k) => (
              <figure key={f.url + k}>
                <a href={f.url} target="_blank" rel="noopener noreferrer" title="Ver em tela cheia" onClick={noToque(() => abrirNaFoto(titulo, filmes(), f.url))}><img src={f.url} alt={f.legenda} loading="eager" /><i className="rel-foto-n">Foto {numero.get(f)}</i></a>
                <figcaption><b>{f.legenda}</b>{f.situacao && <em className={f.tom}>{f.situacao}</em>}<span>{[f.dia ?? quando(f.quando), f.quem].filter(Boolean).join(' · ')}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      ))}
      {fotos.length > LIMITE_FOTOS && <p className="dica">Mais {fotos.length - LIMITE_FOTOS} foto(s) no app. {daVistoria ? 'Toque na unidade, no cartão, para ver todas.' : 'Gere o relatório de cada cartão para ver todas.'}</p>}
    </section>
  )
}

/** As fotos das vistorias do Time em Campo no relatório: primeiro as dos ambientes péssimos, depois as dos regulares e as outras. */
export function fotosDasVistorias(filmes: Filme[]): FotoRelatorio[] {
  const ordem: Tom[] = ['verm', 'ouro', 'verde', 'azul']
  const l = filmes.flatMap((f) => f.cenas.filter((c) => c.url).map((c) => ({ url: c.url!, legenda: c.ambiente, quando: 0, dia: c.quando ?? f.data, quem: f.quem ?? '', grupo: `${f.nome} · ${f.nota}`, situacao: c.situacao, tom: c.tom, texto: c.texto })))
  return ordem.flatMap((t) => l.filter((x) => x.tom === t))
}
const ehImagem = (a: { tipo?: string; nome?: string; url?: string }) => /^image\//.test(a.tipo ?? '') || /\.(jpe?g|png|webp|gif|heic)$/i.test(a.nome ?? '')
/** B2-02: todas as fotos anexadas num cartão (pedido, registros, entregas e fechamento), com data e quem anexou. */
export function fotosDoItem(i: Item, grupo?: string): FotoRelatorio[] {
  const fotos: FotoRelatorio[] = []
  Object.values(i.registros ?? {}).forEach((r) => (r.anexos ?? []).filter(ehImagem).forEach((a) => fotos.push({ url: a.url, legenda: (r.texto || a.nome || 'Foto').slice(0, 80), quando: r.em, quem: r.nome, grupo })))
  ;(i.fechamento?.anexos ?? []).filter(ehImagem).forEach((a) => fotos.push({ url: a.url, legenda: 'Fechamento: ' + (a.nome || 'foto'), quando: i.fechamento!.em, quem: i.fechamento!.nome, grupo }))
  const vistos = new Set<string>()
  return fotos.filter((f) => (vistos.has(f.url) ? false : (vistos.add(f.url), true))).sort((a, b) => a.quando - b.quando)
}

/* ---------------------------------------------------------------- relatórios prontos */
const SITUACAO: Record<string, string> = { aberto: 'Aberto', andamento: 'Em andamento', resolvido: 'Resolvido', rejeitado: 'Rejeitado', cancelado: 'Cancelado' }
export const situacaoItem = (i: Item) => (atrasado(i) ? 'Atrasado' : SITUACAO[i.status] ?? i.status)
const quem = (i: Item) => Object.values(i.participantes ?? {}).filter((p) => p.papel === 'destino').map((p) => p.nome).join(', ') || i.responsavel_nome || '-'
const dia = (n?: number) => (n ? new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '-')

/** Comandos e chamados: números, atrasados, por pessoa e a lista. */
export function relatorioItens(itens: Item[], desde: number, titulo = 'Comandos e Tarefas', sub?: string, assuntos: Assunto[] = assuntosAgora()): DadosRelatorio {
  const doPeriodo = itens.filter((i) => !desde || i.criado_em >= desde || (!fechado(i)) || (i.atualizado_em ?? 0) >= desde)
  // sugestão 10: cartão fechado há mais de 90 dias traz o histórico guardado (cobranças e fotos) antes de entrar no relatório
  pedirGuardado(doPeriodo)
  const buscando = buscandoGuardado(doPeriodo)
  if (buscando) sub = `${sub ? sub + ' · ' : ''}buscando o histórico guardado de ${buscando} cartão(ões)`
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
  // Cobrança séria (dono, 06/12): quantas cobranças cada pessoa recebeu e quanto tempo levou para ver
  const cob = new Map<string, { n: number; v: number; ms: number }>()
  doPeriodo.forEach((i) => Object.values(i.cobrancas ?? {}).forEach((c) => Object.entries(c.para ?? {}).forEach(([u, nome]) => {
    const x = cob.get(nome) ?? { n: 0, v: 0, ms: 0 }; x.n++
    const v = c.vistas?.[u]; if (v) { x.v++; x.ms += Math.max(0, v.em - c.em) }
    cob.set(nome, x)
  })))
  const tempo = (x: { v: number; ms: number }) => { if (!x.v) return '—'; const m = Math.round(x.ms / x.v / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` }
  const totalCob = [...cob.values()].reduce((a, x) => a + x.n, 0)
  const pessoas = [...porPessoa.entries()].sort((a, b) => b[1].t - a[1].t || b[1].a - a[1].a)
  const linha = (i: Item) => [i.titulo, i.tipo === 'comando' ? 'Comando' : 'Tarefa', situacaoItem(i), dia(i.prazo), quem(i), dia(i.criado_em)]
  const col = ['Título', 'Tipo', 'Situação', 'Prazo', 'Com quem', 'Criado em']
  // sugestão 9 (14/12): quadro por assunto (só aparece quando algum cartão do período tem assunto)
  const porAssunto = contarPorAssunto(doPeriodo)
  const linhasAssunto = [...assuntos.filter((a) => porAssunto.has(a.id)).map((a) => [a.nome, porAssunto.get(a.id)!] as const),
    ...(porAssunto.has('') ? [['Sem assunto', porAssunto.get('')!] as const] : [])].sort((a, b) => b[1].total - a[1].total)
    .map(([n, x]) => [n, x.total, x.abertos, x.atrasados, x.resolvidos])
  return {
    titulo, sub,
    fotos: doPeriodo.flatMap((i) => fotosDoItem(i, i.titulo)),
    resumo: `No período há ${doPeriodo.length} comando(s)/tarefa(s): ${abertos.length} em aberto, ${atras.length} atrasado(s) e ${resolvidos.length} resolvido(s).${atras.length ? ` Atenção: ${atras.length} passou(aram) do prazo.` : ' Nenhum atraso.'}`,
    grafico: { titulo: '📊 Situação no período', fatias: [
      { rotulo: 'Atrasados', valor: atras.length, cor: '#dc2626' },
      { rotulo: 'Em dia', valor: abertos.length - atras.length, cor: '#2563eb' },
      { rotulo: 'Resolvidos', valor: resolvidos.length, cor: '#16a34a' },
      { rotulo: 'Rejeitados/cancelados', valor: doPeriodo.filter((i) => i.status === 'rejeitado' || i.status === 'cancelado').length, cor: '#94a3b8' },
    ] },
    numeros: [
      { rotulo: 'No período', valor: doPeriodo.length },
      { rotulo: 'Em aberto', valor: abertos.length, cor: 'azul' },
      { rotulo: 'Atrasados', valor: atras.length, cor: 'vermelho' },
      { rotulo: 'Resolvidos', valor: resolvidos.length, cor: 'verde' },
      { rotulo: 'Urgentes abertos', valor: abertos.filter((i) => i.nivel === 'urgente').length, cor: 'ouro' },
      ...(totalCob ? [{ rotulo: 'Cobranças', valor: totalCob, cor: 'vermelho' as const }] : []),
    ],
    secoes: [
      { titulo: '⏰ Atrasados', colunas: col, linhas: atras.sort((a, b) => a.prazo - b.prazo).map(linha), vazio: 'Nenhum atrasado. 👏' },
      ...(cob.size ? [{ titulo: 'Cobranças por pessoa', colunas: ['Pessoa', 'Cobranças', 'Vistas', 'Sem ver', 'Tempo até ver'], linhas: [...cob.entries()].sort((a, b) => b[1].n - a[1].n).map(([n, x]) => [n, x.n, x.v, x.n - x.v, tempo(x)]) }] : []),
      ...(linhasAssunto.length > 1 || (linhasAssunto.length === 1 && linhasAssunto[0][0] !== 'Sem assunto') ? [{ titulo: '🏷️ Por assunto', colunas: ['Assunto', 'Total', 'Em aberto', 'Atrasados', 'Resolvidos'], linhas: linhasAssunto, barra: 1 }] : []),
      { titulo: '👥 Por pessoa', colunas: ['Pessoa', 'Abertos', 'Atrasados', 'Resolvidos'], linhas: pessoas.map(([n, x]) => [n, x.a, x.t, x.r]), barra: 1 },
      { titulo: '📋 Em aberto', colunas: col, linhas: abertos.filter((i) => !atrasado(i)).sort((a, b) => a.prazo - b.prazo).map(linha) },
      { titulo: '✅ Resolvidos', colunas: ['Título', 'Resolvido por', 'Em', 'Como'], linhas: resolvidos.map((i) => [i.titulo, i.fechamento?.nome ?? '-', dia(i.fechamento?.em), (i.fechamento?.texto ?? '').slice(0, 120)]) },
    ],
  }
}

/** Um item: dados, equipe e histórico completo. */
export function relatorioItem(i: Item): DadosRelatorio {
  const regs = Object.values(i.registros ?? {}).sort((a, b) => a.em - b.em)
  return {
    titulo: i.titulo,
    fotos: fotosDoItem(i),
    sub: `${i.tipo === 'comando' ? 'Comando' : 'Tarefa'} · ${situacaoItem(i)} · criado por ${i.criador_assinatura} em ${quando(i.criado_em)}`,
    numeros: [
      { rotulo: 'Prazo', valor: dia(i.prazo) },
      { rotulo: 'Situação', valor: situacaoItem(i), cor: atrasado(i) ? 'vermelho' : i.status === 'resolvido' ? 'verde' : 'azul' },
      ...(i.formato !== 'simples' ? [{ rotulo: 'Progresso', valor: `${i.progresso ?? 0}%` }] : []),
      { rotulo: 'Registros', valor: regs.length },
    ],
    secoes: [
      { titulo: 'Descrição', colunas: ['Texto'], linhas: i.descricao ? [[i.descricao]] : [], vazio: 'Sem descrição.' },
      { titulo: 'Equipe', colunas: ['Pessoa', 'Papel', 'Situação'], linhas: Object.values(i.participantes ?? {}).map((p) => [p.nome, p.papel === 'apoio' ? 'Apoio' : p.papel === 'acompanha' ? 'Acompanha' : 'Destino', p.concluiu ? 'Concluiu' : p.aceito === false ? 'Recusou' : '-']) },
      { titulo: 'Histórico', colunas: ['Quando', 'Quem', 'O quê'], linhas: regs.map((r) => [quando(r.em), r.nome, r.texto ?? '']) },
      // B2-19: cobranças do comando (quem foi cobrado, quando viu e o que respondeu)
      ...(Object.keys(i.cobrancas ?? {}).length ? [{ titulo: 'Cobranças', colunas: ['Quando', 'Quem cobrou', 'Para', 'Viu', 'Resposta'], linhas: Object.values(i.cobrancas ?? {}).sort((a, b) => a.em - b.em).flatMap((c) => Object.entries(c.para ?? {}).map(([u, nome]) => [quando(c.em), c.nome, nome, c.vistas?.[u] ? quando(c.vistas[u].em) : 'Ainda não viu', c.vistas?.[u]?.resposta ?? '-'])) }] : []),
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
