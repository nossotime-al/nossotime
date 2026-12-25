/*
 * Nova meta (dono 23/12 21h57: "meta primeiro, gestão depois"). Quatro passos, um por vez, cada um com Voltar:
 *  1. A meta: dado público, número do aplicativo, escrita à mão ou obra. Dá para guardar só ela.
 *  2. O que vamos fazer: os projetos que o Nosso Time sugere e os que a pessoa monta com a equipe, tudo editável, com a origem à vista.
 *  3. Quem cuida: um responsável em cada projeto.
 *  4. Reuniões: várias, nos dias que o chefe escolher, até o prazo.
 * Cada projeto é um Monitoramento do app (etapas e prova de sempre). A mesma tela abre de novo numa meta que já existe, para
 * acrescentar projetos. Os textos não falam em "IA" (quem analisa é o Nosso Time) nem em cargo fixo: há vários clientes.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { criarItem, criarReuniao, gerarEtapas, montarPlano } from '../lib/dados'
import { aprovarPlano, arquivarPlano, guardarMetaNova, mudarMeta, novoPid, type Plano as TPlano, type ProgramaProposto, type ProjetoProposto } from '../lib/plano'
import { alvoDe, datasAte, fraseDaMeta, mostrar, noMes, type MetaDoPlano, type Numero } from '../lib/metaCentral'
import { listaCartoes, type CartaoEtapas } from '../lib/etapas'
import { doCampo, paraCampo, type Membro } from '../lib/modelo'
import { ORG } from '../lib/firebase'
import { sugerirPessoa } from '../lib/responsaveis'
import { SeletorPessoas, usePessoas } from './Responsaveis'
import { JanelaCentral } from './CentralCaminho'
import { numeroDoPre, type PreMeta } from './LevarParaCentral'
import { useResumo } from '../lib/leituraDado'
import { BotaoLayoutCentral } from './inicio/CenaMetas'
import { tomDoNumero, type Tom } from '../lib/tomDoNumero'
import { preDoResumo } from './LeituraDado'
import './leitura-dado.css'
import { Paginas } from './TelaFixa'
import './plano.css'

const DIA = 864e5
const iso = (t: number) => paraCampo(t).slice(0, 10)
const doDia = (d: string) => new Date(d + 'T18:00:00').getTime()
const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
const quando = (t: number) => new Date(t).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\./g, '')
const lerNumero = (t: string) => { const v = Number(t.trim().replace(/\s|R\$|%/g, '').replace(/\./g, '').replace(',', '.')); return t.trim() && Number.isFinite(v) ? v : null }
const FASES_OBRA = ['Projeto e licitação', 'Fundação e estrutura', 'Instalações', 'Acabamento', 'Entrega']
const PASSOS = ['A meta', 'O que vamos fazer', 'Quem cuida', 'Reuniões'] as const
type Fonte = MetaDoPlano['de']
const FONTES: { k: Fonte; n: string; t: string; s: string }[] = [
  { k: 'publico', n: 'grafico', t: 'Dado público', s: 'O número se atualiza sozinho.' }, { k: 'app', n: 'painel', t: 'Número do aplicativo', s: 'Comandos, projetos e obras.' },
  { k: 'mao', n: 'lapis', t: 'Escrever a minha', s: 'Qualquer meta, com o número que você tiver.' }, { k: 'obra', n: 'obra', t: 'Uma obra', s: 'Com fases, fotos, local e dinheiro.' },
]
// o número escolhido no dado público fica guardado enquanto a criação da meta está aberta (a tela pode se montar mais de uma vez) e some ao sair dela
const lerPre = (): PreMeta | null => { try { return JSON.parse(sessionStorage.getItem('pre_meta') || 'null') as PreMeta | null } catch { return null } }
window.addEventListener('hashchange', () => { if (location.hash !== '#painel/central/nova') try { sessionStorage.removeItem('pre_meta') } catch { /* sem sessão */ } })
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const casasDe = (v: number) => (Number.isInteger(v) ? 0 : 1)

/* ------------------------------------------------------------------ 1. a meta */
type Precisa = { n: Numero; mostra: string; por: string; tom: Tom; /** número do próprio aplicativo */ app?: boolean }
export type MetaPronta = { objetivo: string; prazo: number; meta: MetaDoPlano }
function PassoMeta({ area, numeros: publicos, paginas, doApp, pre, guardar, ocupado, erro }: { /** área de quem vê; null = os chefes */ area: string | null; numeros: Numero[]; /** páginas de dados que a pessoa vê */ paginas: string[]; doApp: Numero[]; pre: PreMeta | null; guardar: (m: MetaPronta, continuar: boolean) => void; ocupado: boolean; erro: string }) {
  // número lido na tela do dado, que não está na lista das Metas: entra nela e também se atualiza sozinho
  // (se já está na lista, com o mesmo nome e valor, usa o da lista: a mesma meta não aparece duas vezes)
  const lido = numeroDoPre(pre), igual = lido && publicos.find((x) => x.id === lido.id || (semAcento(x.nome) === semAcento(lido.nome) && x.atual === lido.atual)), doDado = igual ?? lido, numeros = lido && !igual ? [lido, ...publicos] : publicos
  const doPre = pre && !pre.procurar ? numeros.find((x) => x.id === (doDado?.id ?? pre.k) || (x.nome === pre.nome && x.atual != null)) : undefined
  // dono 24/12 9h24: "tem que aparecer ali o que está precisando de mim", com os números que estão ruins. A mesma lista dos Dados públicos
  const resumo = useResumo(area), daArea = useMemo(() => new Set(paginas), [paginas])
  const precisa = useMemo((): Precisa[] => {
    const l = (resumo ?? []).filter((i) => daArea.has(i.pagina)).flatMap((i): Precisa[] => { const n = numeroDoPre(preDoResumo(i)); return n ? [{ n, mostra: i.mostra, por: i.forte.replace(/:$/, ''), tom: i.tom === 'neutro' ? '' : i.tom }] : [] })
    const app = doApp.filter((x) => x.sentido === 'descer' && (x.atual ?? 0) > 0).map((x): Precisa => ({ n: x, mostra: mostrar(x, x.atual!), por: 'Do aplicativo', tom: 'ruim', app: true }))
    const peso = { ruim: 0, atencao: 1, '': 2, bom: 3 }
    return [...l, ...app].filter((x) => x.tom !== 'bom').sort((a, b) => peso[a.tom] - peso[b.tom])
  }, [resumo, daArea, doApp])
  const tomDe = (x: Numero): Tom => precisa.find((y) => y.n.id === x.id || (semAcento(y.n.nome) === semAcento(x.nome) && y.n.atual === x.atual))?.tom ?? (x.id === doDado?.id ? pre?.tom : undefined) ?? tomDoNumero({ nome: x.nome, valor: mostrar(x, x.atual ?? 0) })
  const [de, setDe] = useState<Fonte>(pre && !doPre && !pre.procurar ? 'mao' : 'publico')
  const [id, setId] = useState(doPre?.id ?? '')
  const [q, setQ] = useState(() => (pre?.procurar && publicos.some((x) => semAcento(`${x.nome} ${x.grupo} ${x.fonte}`).includes(semAcento(pre.procurar!))) ? pre.procurar : ''))
  const [nome, setNome] = useState(pre && !doPre ? pre.nome : ''), [hoje, setHoje] = useState(pre?.valor != null && !doPre ? String(pre.valor).replace('.', ',') : '')
  const [u, setU] = useState<MetaDoPlano['u']>(pre?.u ?? '')
  const [jeito, setJeito] = useState<'chegar' | 'baixar' | 'subir'>('chegar')
  const [valor, setValor] = useState('')
  const [dia, setDia] = useState(() => iso(Date.now() + 365 * DIA))
  const [local, setLocal] = useState(''), [dinheiro, setDinheiro] = useState('')
  const [titulo, setTitulo] = useState<string | null>(null)
  const lista = de === 'app' ? doApp : [...numeros, ...precisa.filter((x) => !x.app && !numeros.some((y) => y.id === x.n.id)).map((x) => x.n)]
  // a lista das Metas pode chegar depois da tela aberta: o número lido no dado passa a ser o dela, sem perder a escolha
  const n = lista.find((x) => x.id === (id === lido?.id ? doDado?.id : id))
  const busca = semAcento(q.trim())
  const vistos = lista.filter((x) => x.atual != null && (!busca || semAcento(`${x.nome} ${x.grupo} ${x.fonte}`).includes(busca))).slice(0, de === 'app' ? 8 : 6)
  const pedem = de === 'publico' && !busca ? precisa.slice(0, 6) : []
  const tomN: Tom = n ? tomDe(n) : pre && de === 'mao' ? pre.tom ?? '' : ''
  const base = de === 'mao' ? lerNumero(hoje) : n?.atual ?? null, v = lerNumero(valor), prazo = dia ? doDia(dia) : 0
  const uni = de === 'mao' ? u : n?.u ?? '', casas = de === 'mao' ? Math.max(casasDe(base ?? 0), casasDe(v ?? 0)) : n?.casas ?? 0
  const alvo = base != null && v != null ? alvoDe(base, jeito, v, Math.max(casas, 1)) : null
  const obra = de === 'obra', tema = obra || de === 'mao' ? nome.trim() : n?.nome ?? ''
  const meta: MetaDoPlano | null = obra ? (tema.length >= 4 ? { de, nome: tema, u: '%', casas: 0, sentido: 'subir', base: 0, meta: 100, desde: Date.now(), local: local.trim() || undefined, dinheiro: lerNumero(dinheiro) ?? undefined } : null)
    : tema.length >= 3 && base != null && alvo != null ? { de, k: de === 'mao' ? undefined : n?.id, nome: de === 'mao' ? tema : n!.nome, u: uni, casas: jeito === 'chegar' ? casas : Math.max(casas, casasDe(alvo)), sentido: alvo < base ? 'descer' : 'subir', base, meta: alvo, desde: Date.now(), ...(de === 'mao' ? { atual: base, atual_em: Date.now() } : {}) } : null
  const falta = obra ? (tema.length < 4 ? 'Escreva o nome da obra.' : '') : de !== 'mao' && !n ? 'Escolha o número.' : tema.length < 3 ? 'Escreva o que você quer mudar.' : base == null ? 'Escreva quanto é hoje.' : v == null ? 'Escreva aonde quer chegar.' : alvo === base ? 'A meta precisa ser diferente de hoje.' : ''
  const semData = !(prazo > Date.now()) ? 'Escolha um prazo que ainda não passou.' : ''
  const frase = titulo ?? (meta ? fraseDaMeta(meta) : ''), ok = Boolean(meta) && !falta && !semData && frase.trim().length >= 8
  const pronta = (): MetaPronta => ({ objetivo: frase.trim(), prazo, meta: meta! })
  const trocar = (k: Fonte) => { setDe(k); setId(''); setTitulo(null); setQ('') }
  return (
    <form className="nmt-meta" onSubmit={(e) => { e.preventDefault(); if (ok && !ocupado) guardar(pronta(), true) }}>
      <div className="nmt-fontes" role="radiogroup" aria-label="De onde vem a meta">
        {FONTES.map((f) => <button key={f.k} type="button" role="radio" aria-checked={de === f.k} className={de === f.k ? 'on' : ''} onClick={() => trocar(f.k)}><Icone n={f.n} t={20} /><b>{f.t}</b><small>{f.s}</small></button>)}
      </div>
      <div className="nmt-duas">
        <div className="nmt-campos">
          {(de === 'publico' || de === 'app') && (n
            ? <div className="nmt-escolhido"><span><small>{n.grupo === n.fonte ? n.grupo : `${n.grupo}, ${n.fonte}`}</small><b>{n.nome}</b></span><strong data-cor={tomN || undefined}>{mostrar(n, n.atual ?? 0)}</strong><button type="button" className="gs-link" onClick={() => { setId(''); setTitulo(null) }}>Trocar</button></div>
            : <><input className="gs-campo" aria-label="Procurar o número" placeholder="Procure: homicídios, vacina, IDEB…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              {pedem.length > 0 && <h2 className="nmt-pede">Precisa de você hoje</h2>}
              <div className="nmt-lista">{pedem.length > 0 ? pedem.map((x) => <button key={x.n.id} type="button" className={'pede t-' + (x.tom || 'neutro')} onClick={() => { if (x.app) setDe('app'); setId(x.n.id); setTitulo(null) }}><span><b>{x.n.nome}</b><small>{x.por}</small></span><strong data-cor={x.tom || undefined}>{x.mostra}</strong></button>) : vistos.map((x) => <button key={x.id} type="button" onClick={() => { setId(x.id); setTitulo(null) }}><span><b>{x.nome}</b><small>{x.grupo}, {x.fonte}</small></span><strong data-cor={tomDe(x) || undefined}>{mostrar(x, x.atual!)}</strong></button>)}{!vistos.length && !pedem.length && <p className="gs-mut">{lista.some((x) => x.atual != null) ? 'Nenhum número com esse nome. Você também pode escrever a sua meta.' : 'Os números ainda não chegaram. Você pode escrever a sua meta à mão.'}</p>}</div></>)}
          {de === 'mao' && <>
            <label className="nmt-c"><span>O que você quer mudar?</span><input className="gs-campo" value={nome} maxLength={120} placeholder="Ex.: pessoas na fila de exames" onChange={(e) => { setNome(e.target.value); setTitulo(null) }} autoFocus /></label>
            <div className="nmt-lado"><label className="nmt-c"><span>Quanto é hoje</span><input className="gs-campo" inputMode="decimal" value={hoje} placeholder="Ex.: 4.200" onChange={(e) => { setHoje(e.target.value); setTitulo(null) }} /></label>
              <label className="nmt-c"><span>Medido em</span><select className="gs-campo" value={u} onChange={(e) => setU(e.target.value as MetaDoPlano['u'])}><option value="">Número</option><option value="%">Porcentagem</option><option value="R$">Reais</option></select></label></div></>}
          {obra && <>
            <label className="nmt-c"><span>Que obra é?</span><input className="gs-campo" value={nome} maxLength={120} placeholder="Ex.: Reforma do hospital HC" onChange={(e) => { setNome(e.target.value); setTitulo(null) }} autoFocus /></label>
            <div className="nmt-lado"><label className="nmt-c"><span>Onde fica</span><input className="gs-campo" value={local} maxLength={120} placeholder="Bairro ou endereço" onChange={(e) => setLocal(e.target.value)} /></label>
              <label className="nmt-c"><span>Dinheiro previsto</span><input className="gs-campo" inputMode="decimal" value={dinheiro} placeholder="Ex.: 1.200.000" onChange={(e) => setDinheiro(e.target.value)} /></label></div></>}
          {!obra && (n || de === 'mao') && <div className="nmt-lado"><label className="nmt-c"><span>Quero</span><select className="gs-campo" value={jeito} onChange={(e) => { setJeito(e.target.value as typeof jeito); setTitulo(null) }}><option value="chegar">chegar a</option><option value="baixar">baixar, em %</option><option value="subir">subir, em %</option></select></label>
            <label className="nmt-c"><span>{jeito === 'chegar' ? 'Aonde quer chegar' : 'Quantos por cento'}</span><input className="gs-campo nmt-grande" inputMode="decimal" value={valor} placeholder="13" onChange={(e) => { setValor(e.target.value); setTitulo(null) }} /></label></div>}
          <label className="nmt-c nmt-dia"><span>{obra ? 'Pronta até' : 'Até quando'}</span><input className="gs-campo" type="date" value={dia} min={iso(Date.now() + DIA)} onChange={(e) => setDia(e.target.value)} /></label>
        </div>
        <div className="nmt-ver" aria-live="polite">
          {ok ? <>
            <label><span>Vai aparecer assim</span><textarea rows={3} value={frase} maxLength={200} aria-label="Nome da meta" onChange={(e) => setTitulo(e.target.value)} /></label>
            <div className="nmt-linha"><i className="gv-fita" /><s className="gv-pontos" /><Icone n="alvo" t={22} /></div>
            <div className="nmt-pontas"><span><small>Hoje</small><b data-cor={tomN || undefined}>{obra ? '0%' : mostrar(meta!, meta!.base)}</b></span><span><small>{noMes(prazo)}</small><b>{obra ? 'Pronta' : mostrar(meta!, meta!.meta)}</b></span></div>
          </> : <>{!obra && base != null && <div className="nmt-agora"><small>Hoje</small><strong data-cor={tomN || undefined}>{mostrar({ u: uni, casas }, base)}</strong><b>{tema}</b></div>}<p className="nmt-falta">{falta || semData}</p></>}
        </div>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="nmt-pe"><button type="button" className="gs-link" disabled={!ok || ocupado} onClick={() => guardar(pronta(), false)}>Guardar só a meta</button><button type="submit" className="gs-prim" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Guardando…' : 'Guardar e montar a gestão'}</button></div>
    </form>
  )
}

/* ------------------------------------------------------------------ 2. o que vamos fazer */
type Rascunho = ProjetoProposto & { id: number; grupo: string; setor?: string; /** as fases que a obra tinha antes da sugestão */ fasesAntes?: Record<string, CartaoEtapas> }
let conta = 0
const fasesVazias = (nomes: string[]): Record<string, CartaoEtapas> => Object.fromEntries(nomes.map((t, k) => ['c' + k, { titulo: t, ordem: k, etapas: { e0: { texto: `Concluir: ${t.toLowerCase()}`, ordem: 0 } } }]))
const deProposta = (l: ProgramaProposto[]): Rascunho[] => l.flatMap((g) => g.projetos.map((j) => ({ ...j, veio: 'sugestao' as const, setor: j.responsavel, grupo: g.nome, id: ++conta })))
/** A obra da meta, já com o que a pessoa disse nela (nome, lugar, dinheiro e prazo). */
const daObra = (p: TPlano): Rascunho => ({ id: ++conta, veio: 'equipe', titulo: p.meta!.nome, grupo: 'Obra', inicio: Date.now(), fim: p.prazo, cartoes: fasesVazias(FASES_OBRA), formato: 'obra', local: p.meta!.local, orcamento: p.meta!.dinheiro })
/** Dono 24/12 9h55: "o cartão tem que entender que já é uma obra". A sugestão da própria obra entra no cartão dela (só as fases); o resto vira projeto ao lado. */
const juntarSugestoes = (a: Rascunho[], sug: Rascunho[], p?: TPlano): Rascunho[] => {
  if (p?.meta?.de !== 'obra') return [...a, ...sug]
  const s = sug.find((x) => x.formato === 'obra'), base = a.length ? a : Object.keys(p.programas ?? {}).length ? [] : [daObra(p)], alvo = base.find((x) => x.formato === 'obra')
  return [...(s && alvo ? base.map((x) => (x.id === alvo.id ? { ...x, cartoes: s.cartoes, setor: s.setor, por_que: s.por_que, fasesAntes: x.cartoes } : x)) : base), ...sug.filter((x) => x !== s).map((x) => ({ ...x, grupo: 'Obra' }))]
}
const emGrupos = (l: Rascunho[]): ProgramaProposto[] => [...new Set(l.map((x) => x.grupo.trim() || 'Projetos'))].map((nome) => ({ nome, projetos: l.filter((x) => (x.grupo.trim() || 'Projetos') === nome).map(({ id: _i, grupo: _g, setor, fasesAntes: _f, ...j }) => ({ ...j, responsavel: setor, titulo: j.titulo.trim() || 'Projeto' })) }))
const ordenados = (l: Rascunho[]) => { const g = [...new Set(l.map((x) => x.grupo.trim() || 'Projetos'))]; return g.flatMap((n) => l.filter((x) => (x.grupo.trim() || 'Projetos') === n)) }

function EtapasDoProjeto({ x, mudar, fechar }: { x: Rascunho; mudar: (c: Record<string, CartaoEtapas>) => void; fechar: () => void }) {
  const [l, setL] = useState(() => listaCartoes({ cartoes: x.cartoes }).map((c) => ({ t: c.titulo, e: c.etapas.map((y) => y.texto).join('\n') })))
  const guardar = () => { mudar(Object.fromEntries(l.filter((f) => f.t.trim()).map((f, k) => ['c' + k, { titulo: f.t.trim().slice(0, 60), ordem: k, etapas: Object.fromEntries((f.e.split('\n').map((y) => y.trim()).filter(Boolean).slice(0, 12).concat(f.e.trim() ? [] : [`Concluir: ${f.t.trim().toLowerCase()}`])).map((y, i) => ['e' + i, { texto: y.slice(0, 160), ordem: i }])) }]))); fechar() }
  return (
    <JanelaCentral titulo={`Etapas de ${x.titulo || 'este projeto'}`} fechar={fechar}>
      <p className="gs-mut">Escreva uma etapa em cada linha. Quem cuida marca cada uma com uma foto ou uma frase.</p>
      {l.map((f, k) => <div key={k} className="nmt-fase"><input className="gs-campo" aria-label={`Nome da fase ${k + 1}`} value={f.t} maxLength={60} placeholder="Nome da fase" onChange={(e) => setL(l.map((y, i) => (i === k ? { ...y, t: e.target.value } : y)))} /><button type="button" className="gs-x" aria-label={`Tirar a fase ${f.t}`} onClick={() => setL(l.filter((_, i) => i !== k))}><Icone n="lixo" t={16} /></button>
        <textarea className="gs-campo" rows={Math.min(5, Math.max(2, f.e.split('\n').length))} aria-label={`Etapas da fase ${f.t || k + 1}`} value={f.e} onChange={(e) => setL(l.map((y, i) => (i === k ? { ...y, e: e.target.value } : y)))} /></div>)}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={guardar}>Guardar as etapas</button><button type="button" className="gs-sec" onClick={() => setL([...l, { t: '', e: '' }])}><Icone n="mais" t={15} />Fase</button></div>
    </JanelaCentral>
  )
}
function PassoProjetos({ p, l, setL, pedir, pedindo, erro }: { p: TPlano; l: Rascunho[]; setL: (l: Rascunho[]) => void; pedir: () => void; pedindo: boolean; erro: string }) {
  const [etapas, setEtapas] = useState<number | null>(null)
  const muda = (id: number, c: Partial<Rascunho>) => setL(l.map((x) => (x.id === id ? { ...x, ...c } : x)))
  const novo = (obra = false) => setL([...l, { id: ++conta, veio: 'equipe', titulo: '', grupo: l[l.length - 1]?.grupo ?? 'Projetos', inicio: Date.now(), fim: Math.min(p.prazo, Date.now() + 90 * DIA), cartoes: obra ? fasesVazias(FASES_OBRA) : {}, formato: obra ? 'obra' : 'monitoramento' }])
  const grupos = [...new Set([...Object.values(p.programas ?? {}).map((g) => g.nome), ...l.map((x) => x.grupo)])].filter(Boolean)
  const aberto = l.find((x) => x.id === etapas), obra = p.meta?.de === 'obra'
  return (
    <>
      <div className="nmt-acoes">
        <button type="button" className="gs-sec" onClick={pedir} disabled={pedindo} aria-busy={pedindo}><Icone n="alvo" t={17} />{pedindo ? 'O Nosso Time está pensando…' : obra ? 'Pedir sugestões para esta obra' : 'Pedir sugestões ao Nosso Time'}</button>
        <button type="button" className="gs-sec" onClick={() => novo()}><Icone n="mais" t={17} />{obra ? 'Outro projeto para a obra' : 'Montar o meu projeto'}</button>
        {!obra && <button type="button" className="gs-sec" onClick={() => novo(true)}><Icone n="obra" t={17} />Pôr uma obra</button>}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <datalist id="nmt-grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
      {!l.length ? <div className="nmt-vazio"><b>{pedindo ? 'As sugestões chegam em menos de um minuto.' : obra ? 'O que mais esta obra precisa para ficar pronta?' : 'O que precisa acontecer para a meta chegar?'}</b><p>{pedindo ? 'Enquanto isso, você já pode montar o seu projeto.' : 'Aprove o que o Nosso Time sugerir, monte com a sua equipe ou junte os dois. Tudo pode ser mudado.'}</p></div>
        : <Paginas niveis={1} nome="Páginas dos projetos"><div className="nmt-projs">{l.map((x) => { const c = listaCartoes({ cartoes: x.cartoes }), ne = c.reduce((s, y) => s + y.etapas.length, 0); return (
          <article key={x.id} className="nmt-proj">
            <div className="nmt-proj-cab"><small className={x.veio === 'sugestao' ? 'sug' : ''}>{x.veio === 'sugestao' ? (x.formato === 'obra' ? 'Obra sugerida pelo Nosso Time' : 'Sugerido pelo Nosso Time') : x.formato === 'obra' ? (obra ? 'A sua obra' : 'Obra posta por você') : 'Montado por você'}</small><button type="button" className="gs-x" aria-label={`Tirar ${x.titulo || 'este projeto'}`} onClick={() => setL(l.filter((y) => y.id !== x.id))}><Icone n="lixo" t={16} /></button></div>
            <input className="nmt-tit" aria-label="Nome do projeto" value={x.titulo} maxLength={120} placeholder={x.formato === 'obra' ? 'Nome da obra' : 'Nome do projeto'} onChange={(e) => muda(x.id, { titulo: e.target.value })} autoFocus={!x.titulo} />
            {x.por_que && <p>{x.por_que}</p>}
            <div className="nmt-lado">
              <label className="nmt-c"><span>Começa</span><input className="gs-campo" type="date" value={iso(x.inicio)} onChange={(e) => e.target.value && muda(x.id, { inicio: doDia(e.target.value) })} /></label>
              <label className="nmt-c"><span>Termina</span><input className="gs-campo" type="date" value={iso(x.fim)} onChange={(e) => e.target.value && muda(x.id, { fim: doDia(e.target.value) })} /></label>
              <label className="nmt-c"><span>Grupo</span><input className="gs-campo" list="nmt-grupos" value={x.grupo} maxLength={60} onChange={(e) => muda(x.id, { grupo: e.target.value })} /></label>
              <label className="nmt-c"><span>Dinheiro (R$)</span><input className="gs-campo" inputMode="decimal" defaultValue={x.orcamento ? x.orcamento.toLocaleString('pt-BR') : ''} onChange={(e) => muda(x.id, { orcamento: lerNumero(e.target.value) ?? undefined })} /></label>
              {x.formato === 'obra' && <label className="nmt-c nmt-toda"><span>Onde fica</span><input className="gs-campo" value={x.local ?? ''} maxLength={120} onChange={(e) => muda(x.id, { local: e.target.value })} /></label>}
            </div>
            {x.fasesAntes && <p className="nmt-nova">Fases sugeridas para esta obra. <button type="button" className="gs-link" onClick={() => muda(x.id, { cartoes: x.fasesAntes!, fasesAntes: undefined, por_que: undefined })}>Voltar às de antes</button></p>}
            <button type="button" className="gs-link" onClick={() => setEtapas(x.id)}>{ne ? `${c.length} ${c.length === 1 ? 'fase' : 'fases'}, ${ne} ${ne === 1 ? 'etapa' : 'etapas'}. Ver e mudar` : 'Escrever as etapas (se deixar em branco, elas são criadas sozinhas)'}</button>
          </article>) })}</div></Paginas>}
      {aberto && <EtapasDoProjeto x={aberto} mudar={(c) => muda(aberto.id, { cartoes: c })} fechar={() => setEtapas(null)} />}
    </>
  )
}

/* ------------------------------------------------------------------ 4. reuniões */
type Encontro = { id: number; q: string }
function PassoReunioes({ prazo, l, setL }: { prazo: number; l: Encontro[]; setL: (l: Encontro[]) => void }) {
  const [q, setQ] = useState(''), [cada, setCada] = useState(30)
  const t = q ? doCampo(q) ?? 0 : 0
  const por = () => { const ja = new Set(l.map((x) => x.q)); setL([...l, ...datasAte(t, cada, prazo).map(paraCampo).filter((x) => !ja.has(x)).map((x) => ({ id: ++conta, q: x }))].sort((a, b) => a.q.localeCompare(b.q))); setQ('') }
  return (
    <>
      <div className="nmt-reun">
        <label className="nmt-c"><span>Primeira reunião</span><input className="gs-campo" type="datetime-local" value={q} min={paraCampo(Date.now())} onChange={(e) => setQ(e.target.value)} /></label>
        <label className="nmt-c"><span>Repetir</span><select className="gs-campo" value={cada} onChange={(e) => setCada(Number(e.target.value))}><option value={0}>Só esta</option><option value={7}>Toda semana</option><option value={15}>A cada 15 dias</option><option value={30}>A cada 30 dias</option><option value={60}>A cada 60 dias</option></select></label>
        <button type="button" className="gs-sec" disabled={!(t > Date.now())} onClick={por}>{cada ? 'Pôr até o prazo' : 'Pôr esta reunião'}</button>
      </div>
      {!l.length ? <div className="nmt-vazio"><b>Quando vocês vão se reunir?</b><p>Os dias e as horas são seus. Você pode mudar, tirar e pôr outros quando quiser. A pauta de cada reunião se arruma na aba Reunião.</p></div>
        : <Paginas niveis={1} nome="Páginas das reuniões"><div className="nmt-datas">{l.map((x) => <div key={x.id} className="nmt-data"><b>{quando(doCampo(x.q) ?? 0)}</b><input type="datetime-local" className="gs-campo" aria-label={`Dia e hora da reunião de ${quando(doCampo(x.q) ?? 0)}`} value={x.q} onChange={(e) => e.target.value && setL(l.map((y) => (y.id === x.id ? { ...y, q: e.target.value } : y)))} /><button type="button" className="gs-x" aria-label="Tirar esta reunião" onClick={() => setL(l.filter((y) => y.id !== x.id))}><Icone n="lixo" t={16} /></button></div>)}</div></Paginas>}
    </>
  )
}

/* ------------------------------------------------------------------ a tela */
export function PlanoTela({ area, eu, membros, topo, planos, numeros, paginas, doApp, pid, porMetaPublica, abrir, sair }: { area: string | null; eu: Membro; membros: Membro[]; topo: boolean; planos: TPlano[]; numeros: Numero[]; paginas: string[]; doApp: Numero[]
  /** meta que já existe: a tela começa nos projetos */ pid?: string
  /** põe a mesma meta nas Metas dos Dados públicos, para quem pode */ porMetaPublica?: (k: string, m: MetaPronta) => Promise<void>
  abrir: (pid: string) => void; sair: () => void }) {
  const [pre] = useState(lerPre)
  const [feita, setFeita] = useState<string | undefined>(pid)
  // proposta de antes desta tela, ainda sem aprovação: é aprovada nela mesma
  const p = planos.find((x) => x.id === feita)
  const pendente = planos.find((x) => x.estado === 'proposta' && (x.para === feita || x.id === feita) && x.proposta?.programas?.length)
  const [passo, setPasso] = useState(pid ? 1 : 0)
  const [l, setL] = useState<Rascunho[]>([])
  const [quem, setQuem] = useState<Record<number, string[]>>({})
  const [datas, setDatas] = useState<Encontro[]>([])
  const [ocupado, setOcupado] = useState(false), [pedindo, setPedindo] = useState(false), [erro, setErro] = useState('')
  const pessoas = usePessoas(eu, membros, topo)
  // as sugestões que chegam entram na lista uma vez só
  const usadas = useRef(new Set<string>()), rascunho = useRef(''), posObra = useRef(false)
  useEffect(() => { if (!pendente || usadas.current.has(pendente.id + pendente.em)) return; usadas.current.add(pendente.id + pendente.em); rascunho.current = pendente.id; setL((a) => juntarSugestoes(a, deProposta(pendente.proposta!.programas), p ?? pendente)); if (p?.meta?.de === 'obra') posObra.current = true }, [pendente, p])
  // a obra já vem com o projeto dela pronto para arrumar
  useEffect(() => { if (!p?.meta || p.meta.de !== 'obra' || posObra.current || Object.keys(p.programas ?? {}).length) return; posObra.current = true
    setL((a) => (a.length ? a : [daObra(p)])) }, [p])
  const ordem = useMemo(() => ordenados(l), [l])
  useEffect(() => { if (passo !== 2) return; setQuem((q) => ({ ...Object.fromEntries(ordem.map((x) => { const s = sugerirPessoa(x.setor, pessoas); return [x.id, s ? [s] : []] })), ...Object.fromEntries(Object.entries(q).filter(([, v]) => v.length)) })) }, [passo, pessoas, ordem])
  const guardar = async (m: MetaPronta, continuar: boolean) => {
    setOcupado(true); setErro('')
    try {
      const id = await guardarMetaNova(m.objetivo, m.prazo, m.meta)
      if (m.meta.de === 'publico' && m.meta.k && !m.meta.k.includes(':')) await porMetaPublica?.(m.meta.k, m).catch(() => undefined)
      if (!continuar) { abrir(id); return }
      setFeita(id); setPasso(1)
    } catch (e) { setErro((e as Error).message || 'Não deu para guardar agora. Tente de novo.') } finally { setOcupado(false) }
  }
  const pedir = async () => {
    if (!p) return
    setPedindo(true); setErro('')
    const id = novoPid()
    try { await mudarMeta(id, { objetivo: p.objetivo, prazo: p.prazo, por: eu.id, em: Date.now(), estado: 'erro', para: p.id }); await montarPlano(p.objetivo, p.prazo, id) }
    catch (e) { setErro((e as Error).message || 'O Nosso Time não conseguiu sugerir agora. Tente de novo ou monte o seu projeto.'); void mudarMeta(id, { estado: 'arquivado' }).catch(() => undefined) } finally { setPedindo(false) }
  }
  const concluir = async () => {
    if (!p) return
    setOcupado(true); setErro('')
    try {
      if (ordem.length) {
        const de = rascunho.current ? planos.find((x) => x.id === rascunho.current) ?? p : p
        await aprovarPlano(de, eu, emGrupos(ordem), async (titulo, descricao, fim, k, j) => {
          // chefe de outra pasta: o projeto nasce lá, para ele marcar as etapas (a Central do topo lê de volta)
          const ms = pessoas.filter((x) => quem[ordem[k].id]?.includes(x.id)), org = ms[0]?.org
          const id = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: j.formato ?? 'monitoramento', titulo, descricao, prazo: fim, local: j.local?.trim() || undefined, responsaveis: ms.map((m) => m.id) }, ms, [], org)
          if (!Object.keys(j.cartoes).length) void gerarEtapas(id, org).catch(() => undefined)
          return { id, org }
        }, p.estado === 'valendo' ? p : undefined)
        setL([]); rascunho.current = ''
      }
      // as pessoas daqui que cuidam de algum projeto são convidadas; o aviso vai só na primeira reunião
      const conv = membros.filter((m) => m.id !== eu.id && ordem.some((x) => quem[x.id]?.includes(m.id) && (!pessoas.find((y) => y.id === m.id)?.org || pessoas.find((y) => y.id === m.id)?.org === ORG)))
      for (const [k, d] of datas.entries()) await criarReuniao(eu, { assunto: `Reunião de monitoramento: ${p.objetivo}`.slice(0, 140), quando: doCampo(d.q) ?? 0, pauta: '', local: '', link: '', meta: p.id }, conv, k > 0)
      abrir(p.id)
    } catch (e) { setErro((e as Error).message || 'Não deu para concluir agora. O que já foi criado está na meta.') } finally { setOcupado(false) }
  }
  const voltar = () => { setErro(''); if (passo > (pid ? 1 : 0) && !(passo === 1 && feita)) setPasso(passo - 1); else if (feita) abrir(feita); else sair() }
  const ruins = ordem.filter((x) => !x.titulo.trim() || x.fim <= x.inicio)
  const seguir = () => { if (passo === 1 && ruins.length) { setErro(ruins.some((x) => !x.titulo.trim()) ? 'Dê um nome a cada projeto.' : 'Confira as datas: o fim precisa ser depois do começo.'); return } setErro(''); setPasso(passo === 1 && !ordem.length ? 3 : passo + 1) }
  const sem = ordem.filter((x) => !quem[x.id]?.length).length
  const obra = p?.meta?.de === 'obra', nomePasso = (t: string) => (obra && t === PASSOS[0] ? 'A obra' : obra && t === PASSOS[1] ? 'As fases' : t)
  const tit = passo === 0 ? 'Qual é a sua meta?' : passo === 1 ? (obra ? 'Como vai ser a obra?' : 'O que vamos fazer?') : passo === 2 ? (obra && ordem.length < 2 ? 'Quem cuida da obra?' : 'Quem cuida de cada projeto?') : 'Quando vamos nos reunir?'
  return (
    <section className="nmt" data-tela="plano" aria-label="Nova meta">
      <header className="nmt-cab"><div><button type="button" className="gv-voltar" onClick={voltar}><Icone n="voltar" t={18} />{passo === 0 ? 'Voltar' : passo === 1 ? (pid || feita ? (obra ? 'Voltar à obra' : 'Voltar à meta') : 'Voltar') : nomePasso(PASSOS[passo === 3 && !ordem.length ? 1 : passo - 1])}</button><h1>{tit}</h1>{p && passo > 0 && <p>{p.objetivo}, até {dataCurta(p.prazo)}</p>}</div>
        <ol className="nmt-passos">{PASSOS.map((t, k) => <li key={t} aria-current={k === passo ? 'step' : undefined} className={k < passo ? 'feito' : k === passo ? 'on' : ''}><i>{k < passo ? <Icone n="ok" t={14} /> : k + 1}</i>{nomePasso(t)}</li>)}</ol><BotaoLayoutCentral /></header>
      {passo === 0 ? <PassoMeta area={area} numeros={numeros} paginas={paginas} doApp={doApp} pre={pre} guardar={(m, c) => void guardar(m, c)} ocupado={ocupado} erro={erro} />
        : !p ? <p className="gs-mut gs-vazio">Carregando a meta…</p>
        : <>
          <div className="nmt-corpo">
            {passo === 1 ? <PassoProjetos p={p} l={l} setL={setL} pedir={() => void pedir()} pedindo={pedindo} erro={erro} />
              : passo === 2 ? <><p className="gs-mut">Escolha uma ou várias pessoas para cada projeto. Elas recebem no celular, acompanham, marcam as etapas e põem foto, relatório e resultado até o prazo. Só o chefe encerra, e só você apaga.</p>
                <Paginas niveis={1} nome="Páginas de quem cuida"><div className="nmt-quem">{ordem.map((x) => <div key={x.id}><span><b>{x.titulo}</b><small>{x.grupo}, até {dataCurta(x.fim)}{x.setor ? `. Sugestão: ${x.setor}` : ''}</small></span><SeletorPessoas pessoas={pessoas} ids={quem[x.id] ?? []} rotulo={`Responsáveis por ${x.titulo}`} trava={ocupado} mudar={(v) => setQuem((q) => ({ ...q, [x.id]: v }))} /></div>)}</div></Paginas></>
              : <PassoReunioes prazo={p.prazo} l={datas} setL={setDatas} />}
          </div>
          {erro && passo > 1 && <p className="erro" role="alert">{erro}</p>}
          <div className="nmt-pe">
            {passo === 1 && pendente && rascunho.current === pendente.id && <button type="button" className="gs-link" onClick={() => { void arquivarPlano(pendente); rascunho.current = ''; setL(l.filter((x) => x.veio !== 'sugestao')) }}>Descartar as sugestões</button>}
            {passo === 2 && sem > 0 && <span className="gs-mut">{sem === 1 ? 'Um projeto está sem responsável.' : `${sem} projetos estão sem responsável.`} Dá para escolher depois.</span>}
            {passo < 3 ? <button type="button" className="gs-prim" onClick={seguir} disabled={ocupado}>{passo === 1 ? (obra && ordem.length === 1 ? 'Continuar' : ordem.length ? `Continuar com ${ordem.length} ${ordem.length === 1 ? 'projeto' : 'projetos'}` : 'Continuar sem projetos') : 'Continuar'}</button>
              : <button type="button" className="gs-prim" onClick={() => void concluir()} disabled={ocupado || (!ordem.length && !datas.length)} aria-busy={ocupado}>{ocupado ? 'Criando tudo…' : datas.length ? (ordem.length ? 'Concluir e avisar a equipe' : 'Marcar as reuniões') : 'Concluir sem reunião'}</button>}
          </div>
        </>}
    </section>
  )
}
