import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import type { Editado } from '../lib/dados'
import './editar-ia.css'

/*
 * Dono 24/12: "Não é o que ele escrever é lei, eu tenho que revisar antes. Se eu não concordar, se eu quiser acrescentar ou
 * mudar ou apagar, tem que ter essa opção." Vale para tudo que o Nosso Time escreve. Duas peças:
 *  - JanelaEditar: a análise e o resumo da reunião, parte por parte (o mesmo jeito do "Ajustar o conteúdo" da apresentação).
 *  - TextoEditavel: respostas corridas (avaliação da diligência, previsão, pauta, perguntas).
 * O original sempre fica guardado e dá para voltar a ele.
 */
type Linha = Record<string, unknown>
type Coluna = { k: string; t: string; ops?: [string, string][]; larga?: boolean }
export type CampoEd = { k: string; t: string; dica?: string } & ({ tipo: 'texto'; linhas?: number } | { tipo: 'opcao'; ops: [string, string][] } | { tipo: 'frases' } | { tipo: 'tabela'; cols: Coluna[]; ordem?: boolean; novo?: Linha })

const DIRECAO: [string, string][] = [['melhorou', 'Melhorou'], ['piorou', 'Piorou'], ['igual', 'Igual']]
const URGENCIA: [string, string][] = [['urgente', 'Urgente'], ['alta', 'Alta'], ['normal', 'Normal']]
export const CAMPOS_ANALISE: CampoEd[] = [
  { k: 'situacao', t: 'Situação', tipo: 'opcao', ops: [['bom', 'Bom'], ['atencao', 'Atenção'], ['critico', 'Crítico']] },
  { k: 'resumo', t: 'Resumo', tipo: 'texto', linhas: 3 },
  { k: 'prazo', t: 'Prazo antes de virar problema maior', tipo: 'texto' },
  { k: 'numeros', t: 'Números', tipo: 'tabela', dica: 'Acrescentar número', cols: [{ k: 'indicador', t: 'Indicador', larga: true }, { k: 'valor', t: 'Valor' }] },
  { k: 'mudou', t: 'O que mudou', tipo: 'tabela', dica: 'Acrescentar mudança', novo: { direcao: 'igual' }, cols: [{ k: 'indicador', t: 'Indicador', larga: true }, { k: 'antes', t: 'Antes' }, { k: 'agora', t: 'Agora' }, { k: 'direcao', t: 'Direção', ops: DIRECAO }] },
  { k: 'melhorar', t: 'O que melhorar e como', tipo: 'tabela', dica: 'Acrescentar ponto', cols: [{ k: 'ponto', t: 'O que melhorar' }, { k: 'como', t: 'Como', larga: true }] },
  { k: 'se_nao_melhorar', t: 'Se não melhorar', tipo: 'texto', linhas: 2 },
  { k: 'impacto.resolver', t: 'Impacto: resolvendo', tipo: 'texto', linhas: 2 },
  { k: 'impacto.deixar', t: 'Impacto: deixando como está', tipo: 'texto', linhas: 2 },
  { k: 'prioridades', t: 'Prioridades, em ordem', tipo: 'tabela', ordem: true, dica: 'Acrescentar prioridade', novo: { urgencia: 'normal' }, cols: [{ k: 'titulo', t: 'Prioridade', larga: true }, { k: 'urgencia', t: 'Urgência', ops: URGENCIA }] },
  { k: 'cobrar', t: 'O que cobrar', tipo: 'tabela', dica: 'Acrescentar cobrança', cols: [{ k: 'quem', t: 'De quem' }, { k: 'oque', t: 'O quê', larga: true }, { k: 'ate', t: 'Até' }] },
]
export const CAMPOS_REUNIAO: CampoEd[] = [
  { k: 'quadro_atual', t: 'Quadro atual', tipo: 'texto', linhas: 3 },
  { k: 'manter', t: 'Dando certo (manter)', tipo: 'frases' },
  { k: 'corrigir', t: 'Dando errado (corrigir)', tipo: 'frases' },
  { k: 'nao_esperar', t: 'Não pode ficar para depois', tipo: 'frases' },
  { k: 'acoes', t: 'Ações para cada técnico', tipo: 'tabela', dica: 'Acrescentar ação', cols: [{ k: 'tecnico', t: 'Técnico' }, { k: 'acao', t: 'Ação', larga: true }, { k: 'prazo', t: 'Prazo' }] },
  { k: 'cobrar_proxima', t: 'O que cobrar na próxima reunião', tipo: 'frases' },
]

const pega = (o: Linha, k: string): unknown => k.split('.').reduce<unknown>((x, p) => (x as Linha | undefined)?.[p], o)
const poe = (o: Linha, k: string, v: unknown): Linha => { const [a, ...r] = k.split('.'); return { ...o, [a]: r.length ? poe((o[a] ?? {}) as Linha, r.join('.'), v) : v } }
const emLista = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === 'string' ? (v.trim() ? [v] : []) : v && typeof v === 'object' ? Object.values(v) : [])
const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
export const revisadoPor = (e?: Editado | null) => (e ? `Revisado por ${e.nome} em ${quando(e.em)}` : '')

/** Cada linha leva um número só dela: apagar uma do meio não embaralha as outras. */
let conta = 0
const comId = (x: Linha): Linha => ({ ...x, _id: ++conta })
function abrir(campos: CampoEd[], d: Linha): Linha {
  return campos.reduce<Linha>((o, c) => {
    const v = pega(d, c.k)
    if (c.tipo === 'frases') return poe(o, c.k, emLista(v).map((x) => comId({ t: String(x ?? '') })))
    if (c.tipo === 'tabela') { const l = emLista(v).filter((x) => x && typeof x === 'object') as Linha[]; return poe(o, c.k, (c.ordem ? [...l].sort((a, b) => Number(a.ordem) - Number(b.ordem)) : l).map(comId)) }
    return poe(o, c.k, String(v ?? (c.tipo === 'opcao' ? c.ops[Math.min(1, c.ops.length - 1)][0] : '')))
  }, {})
}
function fechar(campos: CampoEd[], d: Linha): Linha {
  return campos.reduce<Linha>((o, c) => {
    const v = pega(d, c.k)
    if (c.tipo === 'frases') return poe(o, c.k, (v as Linha[]).map((x) => String(x.t).trim()).filter(Boolean))
    if (c.tipo === 'tabela') return poe(o, c.k, (v as Linha[]).filter((x) => c.cols.some((y) => !y.ops && String(x[y.k] ?? '').trim())).map(({ _id, ...x }, i) => ({ ...x, ...(c.ordem ? { ordem: i + 1 } : {}) })))
    return poe(o, c.k, String(v ?? '').trim())
  }, {})
}

/** Janela "Editar": tudo aberto para mudar; nada vale antes do Salvar. */
export function JanelaEditar({ titulo, sub, campos, dados, editado, salvar, original, apagar, rotuloApagar, fechar: sair }: {
  titulo: string; sub: string; campos: CampoEd[]; dados: Linha; editado?: Editado | null
  salvar: (d: Linha) => Promise<unknown>; original?: () => Promise<unknown>; apagar?: () => Promise<boolean>; rotuloApagar?: string; fechar: () => void
}) {
  const [d, setD] = useState(() => abrir(campos, dados))
  const [inicio] = useState(() => JSON.stringify(d))
  const [ocupado, setOcupado] = useState(''), [erro, setErro] = useState(''), [conf, setConf] = useState<'' | 'sair' | 'original'>('')
  const mudou = JSON.stringify(d) !== inicio
  const caixa = useRef<HTMLDivElement>(null)
  const tentarSair = () => { if (ocupado) return; if (mudou && conf !== 'sair') { setConf('sair'); return } sair() }
  const sairRef = useRef(tentarSair); sairRef.current = tentarSair
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    // a tecla Esc é desta janela enquanto ela está aberta (atrás dela a análise também fecha com Esc)
    const f = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.senha-fundo')) return; e.preventDefault(); e.stopImmediatePropagation(); sairRef.current() }
    addEventListener('keydown', f, true)
    return () => { removeEventListener('keydown', f, true); antes?.focus?.() }
  }, [])
  const fazer = async (nome: string, f: () => Promise<unknown>) => { setOcupado(nome); setErro(''); try { if ((await f()) !== false) sair(); else setOcupado('') } catch (e) { setErro((e as Error).message || 'Não deu para salvar agora. Tente de novo.'); setOcupado('') } }
  const por = (k: string, v: unknown) => { setConf(''); setD((x) => poe(x, k, v)) }
  return createPortal(
    <div className="ini-veu ed-veu">
      <div ref={caixa} tabIndex={-1} className="ini-janela ed-janela" role="dialog" aria-modal="true" aria-label={titulo}>
        <header><div><b>{titulo}</b><small>{sub}</small></div><button type="button" className="ini-x" aria-label="Fechar" onClick={tentarSair}><Icone n="fechar" t={20} /></button></header>
        <div className="ed-corpo">
          <p className="ed-dica">Mude, apague ou acrescente o que quiser. Só vale depois de Salvar, e o texto original fica guardado.</p>
          {editado && <p className="ed-selo"><Icone n="lapis" t={15} />{revisadoPor(editado)}</p>}
          {campos.map((c) => { const v = pega(d, c.k); return (
            <section key={c.k} className="ed-bl">
              <h4>{c.t}</h4>
              {c.tipo === 'texto' ? <textarea rows={c.linhas ?? 1} aria-label={c.t} value={String(v)} onChange={(e) => por(c.k, e.target.value)} />
                : c.tipo === 'opcao' ? <div className="ed-ops" role="radiogroup" aria-label={c.t}>{c.ops.map(([o, t]) => <button key={o} type="button" role="radio" aria-checked={v === o} className={v === o ? 'on' : ''} onClick={() => por(c.k, o)}>{t}</button>)}</div>
                : <Linhas c={c} l={v as Linha[]} mudar={(l) => por(c.k, l)} />}
            </section>) })}
        </div>
        <footer>
          {erro && <p className="ed-erro" role="alert">{erro}</p>}
          {conf === 'sair' && <p className="ed-erro" role="alert">Você mudou o texto e ainda não salvou. Toque em Sair sem salvar para perder as mudanças.</p>}
          <div className="ed-pe">
            <span>
              {original && editado && <button type="button" className="quieto" disabled={Boolean(ocupado)} onClick={() => (conf === 'original' ? void fazer('original', original) : setConf('original'))}>{ocupado === 'original' ? 'Voltando…' : conf === 'original' ? 'Toque de novo para voltar ao original' : 'Voltar ao texto original'}</button>}
              {apagar && <button type="button" className="quieto perigo" disabled={Boolean(ocupado)} onClick={() => void fazer('apagar', apagar)}><Icone n="lixo" t={16} />{ocupado === 'apagar' ? 'Apagando…' : rotuloApagar ?? 'Apagar'}</button>}
            </span>
            <span>
              <button type="button" disabled={Boolean(ocupado)} onClick={tentarSair}>{conf === 'sair' ? 'Sair sem salvar' : 'Cancelar'}</button>
              <button type="button" className="primario" disabled={!mudou || Boolean(ocupado)} aria-busy={ocupado === 'salvar'} onClick={() => void fazer('salvar', () => salvar(fechar(campos, d)))}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
            </span>
          </div>
        </footer>
      </div>
    </div>, document.body)
}

function Linhas({ c, l, mudar }: { c: Extract<CampoEd, { tipo: 'frases' | 'tabela' }>; l: Linha[]; mudar: (l: Linha[]) => void }) {
  const cols: Coluna[] = c.tipo === 'frases' ? [{ k: 't', t: c.t, larga: true }] : c.cols, ordem = c.tipo === 'tabela' && c.ordem
  const raiz = useRef<HTMLDivElement>(null), focar = useRef(false)
  useEffect(() => { if (!focar.current) return; focar.current = false; raiz.current?.querySelector<HTMLElement>('.ed-li:last-of-type textarea')?.focus() }, [l.length])
  const troca = (i: number, j: number) => { const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; mudar(n) }
  return (
    <div ref={raiz} className="ed-linhas">
      {l.map((x, i) => (
        <div key={String(x._id)} className="ed-li">
          {ordem && <span className="ed-ordem"><b>{i + 1}</b><button type="button" disabled={!i} aria-label={`Subir ${c.t} ${i + 1}`} onClick={() => troca(i, i - 1)}>▲</button><button type="button" disabled={i === l.length - 1} aria-label={`Descer ${c.t} ${i + 1}`} onClick={() => troca(i, i + 1)}>▼</button></span>}
          <div className="ed-cols">{cols.map((y) => (
            <label key={y.k} className={y.larga ? 'larga' : ''}>{cols.length > 1 && <span>{y.t}</span>}
              {y.ops ? <select value={String(x[y.k] ?? y.ops[y.ops.length - 1][0])} onChange={(e) => mudar(l.map((z) => (z === x ? { ...z, [y.k]: e.target.value } : z)))}>{y.ops.map(([o, t]) => <option key={o} value={o}>{t}</option>)}</select>
                : <textarea rows={1} aria-label={`${cols.length > 1 ? y.t : c.t} ${i + 1}`} value={String(x[y.k] ?? '')} onChange={(e) => mudar(l.map((z) => (z === x ? { ...z, [y.k]: e.target.value } : z)))} />}
            </label>))}</div>
          <button type="button" className="ed-x" aria-label={`Apagar de ${c.t}: linha ${i + 1}`} title="Apagar" onClick={() => mudar(l.filter((z) => z !== x))}><Icone n="lixo" t={17} /></button>
        </div>
      ))}
      <button type="button" className="ed-mais" onClick={() => { focar.current = true; mudar([...l, comId(c.tipo === 'tabela' ? { ...c.novo } : { t: '' })]) }}><Icone n="mais" t={16} />{c.dica ?? 'Acrescentar'}</button>
    </div>
  )
}

/** Texto corrido que o Nosso Time escreveu: mostra como sempre e, embaixo, Editar e Apagar. */
export function TextoEditavel({ texto, editado, temOriginal, salvar, original, apagar, children }: {
  texto: string; editado?: Editado | null; temOriginal?: boolean; salvar: (t: string) => Promise<unknown> | void; original?: () => Promise<unknown> | void; apagar: () => Promise<unknown> | void; children: ReactNode
}) {
  const [t, setT] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [conf, setConf] = useState(false)
  useEffect(() => { if (!conf) return; const x = setTimeout(() => setConf(false), 3500); return () => clearTimeout(x) }, [conf])
  const fazer = async (f: () => Promise<unknown> | void) => { setOcupado(true); setErro(''); try { await f(); setT(null); setConf(false) } catch (e) { setErro((e as Error).message || 'Não deu para salvar agora. Tente de novo.') } finally { setOcupado(false) } }
  return (
    <div className="ed-txt">
      {t === null ? children : <textarea autoFocus rows={5} maxLength={6000} aria-label="Editar o texto" value={t} disabled={ocupado} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setT(null) } }} />}
      {t === null && editado && <small className="ed-selo"><Icone n="lapis" t={13} />{revisadoPor(editado)}</small>}
      {erro && <p className="ed-erro" role="alert">{erro}</p>}
      <div className="ed-txt-bts">{t === null ? <>
        <button type="button" disabled={ocupado} onClick={() => { setErro(''); setT(texto) }}><Icone n="lapis" t={15} />Editar</button>
        <button type="button" disabled={ocupado} className={conf ? 'conf' : ''} onClick={() => (conf ? void fazer(apagar) : setConf(true))}><Icone n="lixo" t={15} />{conf ? 'Apagar mesmo?' : 'Apagar'}</button>
      </> : <>
        <button type="button" className="ok" disabled={ocupado || !t.trim() || t.trim() === texto.trim()} onClick={() => void fazer(() => salvar(t.trim()))}><Icone n="ok" t={15} />{ocupado ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" disabled={ocupado} onClick={() => setT(null)}>Cancelar</button>
        {temOriginal && original && <button type="button" disabled={ocupado} onClick={() => void fazer(original)}>Voltar ao original</button>}
      </>}</div>
    </div>
  )
}
