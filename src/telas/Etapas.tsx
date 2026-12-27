import { abrirNaFoto, filmeDaEtapa, noToque } from '../lib/filmeFotos'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { contaEtapas, listaCartoes, MIN_PROVA, pctCartao, situacaoIA, type EtapaV, type Etapas, type Prova } from '../lib/etapas'
import { Icone } from '../icones'
import './etapas.css'

/*
 * Etapas do monitoramento (sugestão 5, dono 14/12: desenho A, "cartões com etapas"). Vale para todo monitoramento,
 * de qualquer assunto (e para o de obras). A IA monta os cartões e as etapas a partir do assunto; uma etapa só se
 * conclui com um texto ou uma foto; a prova fica à vista na etapa. Quem pode ajustar põe ou tira etapas e pede à IA
 * para refazer (só enquanto nenhuma etapa tem prova).
 */
export type PEtapas = {
  etapas?: Etapas
  podeMarcar: boolean
  podeEditar: boolean
  concluir: (e: EtapaV, texto: string, fotos: File[]) => Promise<void>
  desfazer: (e: EtapaV) => void
  /** sem ela (projeto da Central), as etapas são só da equipe: nada é criado sozinho */
  refazerIA?: () => void
  mover: (e: EtapaV, para: -1 | 1) => void
  adicionar: (cartao: string, texto: string) => void
  apagar: (e: EtapaV) => void
  /** dono 24/12: o texto da etapa e o nome do cartão também se mudam em "Ajustar etapas" */
  mudarTexto: (e: EtapaV, texto: string) => void
  mudarCartao: (cartao: string, titulo: string) => void
}

/** O dia combinado de uma etapa ainda por fazer (comando em etapas, dono 27/12); vermelho quando passou. */
const Dia = ({ e }: { e: EtapaV }) => (e.prazo && !e.feito ? <b className={'eta-dia' + (e.prazo < Date.now() ? ' passou' : '')}>até {new Date(e.prazo).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Maceio' })}</b> : null)
const hora = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })
const primeiro = (n: string) => n.trim().split(/\s+/)[0]
const IcCheck = ({ t = 14 }: { t?: number }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="et-traco" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
const IcIA = ({ t = 14 }: { t?: number }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9zM18.5 15l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" /></svg>

/* ------------------------------------------------------------------ peças comuns */

/** Linha da IA no alto: lendo o assunto, pronta (com Refazer) ou sem resposta (Tentar de novo). */
function FaixaIA({ etapas, podeEditar, refazerIA }: Pick<PEtapas, 'etapas' | 'podeEditar' | 'refazerIA'>) {
  const sit = situacaoIA(etapas), temFeita = contaEtapas(etapas).feitas > 0
  const [conf, setConf] = useState(false)
  useEffect(() => { if (!conf) return; const t = setTimeout(() => setConf(false), 3500); return () => clearTimeout(t) }, [conf])
  if (!sit || (!refazerIA && sit !== 'montando')) return null
  if (sit === 'montando') return <p className="et-ia lendo" role="status"><IcIA />Lendo o assunto e montando os cartões e as etapas…</p>
  if (sit === 'erro') return (
    <div className="et-ia erro" role="alert"><span><IcIA />{(etapas?.ia?.estado === 'erro' && etapas.ia.erro) || 'Não foi possível montar as etapas agora.'}</span>{podeEditar && refazerIA && !temFeita && <button type="button" className="et-link" onClick={refazerIA}>Tentar de novo</button>}</div>
  )
  return (
    <div className="et-ia"><span><IcIA />Criadas a partir do assunto</span>
      {podeEditar && refazerIA && !temFeita && <button type="button" className={'et-link' + (conf ? ' conf' : '')} onClick={() => (conf ? (setConf(false), refazerIA()) : setConf(true))}>{conf ? 'Refazer tudo?' : 'Refazer'}</button>}
    </div>
  )
}

/** Esqueleto enquanto a IA monta (mostra o formato que vai chegar). */
function Esqueleto() {
  return <div className="et-esq" aria-hidden="true">{[0, 1].map((k) => <div key={k}><i className="t" /><i /><i /><i className="c" /></div>)}</div>
}

/** Miniaturas das fotos escolhidas (antes de enviar). */
/** Miniatura da foto escolhida desenhada num canvas (sem endereço de arquivo na página, como no Comando por voz). */
function Miniatura({ f, n }: { f: File; n: number }) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let vivo = true
    void createImageBitmap(f).then((b) => {
      const el = c.current; if (!vivo || !el) { b.close(); return }
      const k = Math.max(128 / b.width, 128 / b.height)
      el.getContext('2d')?.drawImage(b, (128 - b.width * k) / 2, (128 - b.height * k) / 2, b.width * k, b.height * k)
      b.close()
    }).catch(() => undefined)
    return () => { vivo = false }
  }, [f])
  return <canvas ref={c} width={128} height={128} role="img" aria-label={`Foto ${n} escolhida`} />
}

/** Prova da etapa: texto e/ou foto. O botão só acende quando há prova. */
function FormProva({ etapa, concluir, fechar, auto = true }: { etapa: EtapaV; concluir: PEtapas['concluir']; fechar?: () => void; auto?: boolean }) {
  const [txt, setTxt] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [estado, setEstado] = useState<'' | 'enviando' | 'erro'>('')
  const campo = useRef<HTMLTextAreaElement>(null), dica = useId()
  useEffect(() => { if (auto) campo.current?.focus({ preventScroll: true }) }, [auto])
  const falta = MIN_PROVA - txt.trim().length
  const ok = fotos.length > 0 || falta <= 0
  async function enviar() {
    if (!ok || estado === 'enviando') return
    setEstado('enviando')
    try { await concluir(etapa, txt.trim(), fotos) } catch { setEstado('erro'); return }
    setEstado('')
  }
  return (
    <div className="et-prova-form" onKeyDown={(e) => { if (e.key === 'Escape' && fechar) { e.stopPropagation(); fechar() } }}>
      <textarea ref={campo} rows={2} maxLength={1000} value={txt} placeholder="O que foi feito nesta etapa?" aria-label={`Prova da etapa ${etapa.n}: o que foi feito`} aria-describedby={dica}
        onChange={(e) => setTxt(e.target.value)} disabled={estado === 'enviando'} />
      {fotos.length > 0 && <div className="et-minis">{fotos.map((f, k) => (
        <span key={`${f.name}-${f.size}-${f.lastModified}-${k}`}><Miniatura f={f} n={k + 1} /><button type="button" aria-label={`Tirar a foto ${k + 1}`} onClick={() => setFotos(fotos.filter((_, j) => j !== k))}>×</button></span>
      ))}</div>}
      <div className="et-prova-acoes">
        <label className="et-foto"><Icone n="camera" t={18} />Foto
          <input type="file" hidden multiple accept="image/*" capture="environment" disabled={estado === 'enviando'}
            onChange={(e) => { setFotos([...fotos, ...Array.from(e.target.files ?? [])].slice(0, 6)); e.target.value = '' }} />
        </label>
        {fechar && <button type="button" className="et-cancelar" onClick={fechar}>Cancelar</button>}
        <button type="button" className="primario et-concluir" disabled={!ok || estado === 'enviando'} aria-disabled={!ok} onClick={enviar}>
          {estado === 'enviando' ? <><i className="et-gira" aria-hidden="true" />Enviando…</> : <><IcCheck t={16} />Concluir etapa</>}
        </button>
      </div>
      <p id={dica} className={'et-dica' + (estado === 'erro' ? ' erro' : ok ? ' ok' : '')} aria-live="polite">
        {estado === 'erro' ? 'Não foi possível enviar. Confira a internet e tente de novo.'
          : ok ? 'Pronto para concluir.' : txt.trim() ? `Escreva mais ${falta} ${falta === 1 ? 'letra' : 'letras'} ou anexe uma foto.` : 'Para concluir, escreva o que foi feito ou anexe uma foto.'}
      </p>
    </div>
  )
}

/** A prova à vista na etapa feita: fotos, texto e quem concluiu. */
function VerProva({ e, compacta }: { e: EtapaV; compacta?: boolean }) {
  if (!e.feito) return null
  const p: Prova = e.feito.prova ?? {}
  const fotos = (p.anexos ?? []).filter((a) => typeof a.tipo === 'string' && a.tipo.startsWith('image/') && /^https:\/\//.test(a.url))
  return (
    <div className={'et-prova' + (compacta ? ' compacta' : '')}>
      {fotos.length > 0 && <div className="et-prova-fotos">{fotos.slice(0, compacta ? 3 : 6).map((a, k) => (
        <a key={k} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir a foto ${k + 1} da prova`} onClick={noToque(() => abrirNaFoto('Prova da etapa', [filmeDaEtapa(e)], a.url))}><img src={a.url} alt="" loading="lazy" /></a>
      ))}{compacta && fotos.length > 3 && <span className="mais">+{fotos.length - 3}</span>}</div>}
      {p.texto && <q>{p.texto}</q>}
      <small><IcCheck t={11} />{primeiro(e.feito.nome)} · {hora(e.feito.em)}</small>
    </div>
  )
}

/** Desfazer ou tirar: dois toques (o segundo confirma). */
export function DoisToques({ rotulo, conf: confTxt, acao, className = '', texto = 'Desfazer' }: { rotulo: string; conf: string; acao: () => void; className?: string; texto?: string }) {
  const [conf, setConf] = useState(false)
  useEffect(() => { if (!conf) return; const t = setTimeout(() => setConf(false), 3000); return () => clearTimeout(t) }, [conf])
  return <button type="button" className={'et-2t ' + className + (conf ? ' conf' : '')} aria-label={conf ? `Confirmar: ${rotulo}` : rotulo} onClick={() => (conf ? acao() : setConf(true))}>{conf ? confTxt : className.includes('x') ? '×' : texto}</button>
}

/** Pôr etapa nova num cartão (Enter grava). */
function NovaEtapa({ cartao, adicionar, rotulo = 'Adicionar etapa' }: { cartao: string; adicionar: PEtapas['adicionar']; rotulo?: string }) {
  const [aberto, setAberto] = useState(false)
  const [txt, setTxt] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (aberto) campo.current?.focus() }, [aberto])
  const gravar = () => { const t = txt.trim(); if (!t) return; adicionar(cartao, t.slice(0, 200)); setTxt(''); campo.current?.focus() }
  if (!aberto) return <button type="button" className="et-nova-bt" onClick={() => setAberto(true)}><Icone n="mais" t={16} />{rotulo}</button>
  return (
    <div className="et-nova">
      <input ref={campo} value={txt} maxLength={200} aria-label="Nova etapa" placeholder="Escreva a etapa" onChange={(e) => setTxt(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); gravar() } if (e.key === 'Escape') { setTxt(''); setAberto(false) } }} />
      <button type="button" className="primario" disabled={!txt.trim()} onClick={gravar}>Pôr</button>
    </div>
  )
}

/** Texto que se muda ali mesmo: vale ao sair do campo ou no Enter; Esc desfaz. */
export function Mudavel({ valor, rotulo, max, mudar }: { valor: string; rotulo: string; max: number; mudar: (t: string) => void }) {
  const [t, setT] = useState(valor), desfez = useRef(false)
  useEffect(() => setT(valor), [valor])
  const sair = () => { if (desfez.current || !t.trim()) { desfez.current = false; setT(valor) } else if (t.trim() !== valor) mudar(t.trim()) }
  return <input className="eta-edita" value={t} maxLength={max} aria-label={rotulo} onChange={(e) => setT(e.target.value)} onBlur={sair}
    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } if (e.key === 'Escape') { e.stopPropagation(); desfez.current = true; e.currentTarget.blur() } }} />
}

/** Subir ou descer a etapa uma casa. */
export function Mover({ e, n, total, mover }: { e: EtapaV; n: number; total: number; mover: PEtapas['mover'] }) {
  return <span className="et-mover">
    <button type="button" aria-label={`Subir a etapa ${e.texto}`} disabled={n === 0} onClick={() => mover(e, -1)}><Icone n="seta" t={16} /></button>
    <button type="button" aria-label={`Descer a etapa ${e.texto}`} disabled={n === total - 1} onClick={() => mover(e, 1)}><Icone n="seta" t={16} /></button>
  </span>
}

/** Botão "Ajustar etapas" (só quem pode editar). */
function Ajustar({ on, mudar }: { on: boolean; mudar: (v: boolean) => void }) {
  return <button type="button" className={'et-ajustar' + (on ? ' on' : '')} aria-pressed={on} onClick={() => mudar(!on)}>{on ? 'Pronto' : 'Ajustar etapas'}</button>
}

/** Casca comum: título, faixa da IA, esqueleto e vazio. */
function Casca({ cls, etapas, podeEditar, refazerIA, adicionar, direita, children }: { cls: string; direita?: ReactNode; children: ReactNode } & Pick<PEtapas, 'etapas' | 'podeEditar' | 'refazerIA' | 'adicionar'>) {
  const tit = useId(), gerando = situacaoIA(etapas) === 'montando', vazio = !listaCartoes(etapas).length
  return (
    <section className={'bloco et ' + cls} aria-labelledby={tit} aria-busy={gerando}>
      <header className="et-cab"><h2 id={tit}>O que precisa ser feito</h2>{direita}</header>
      <FaixaIA etapas={etapas} podeEditar={podeEditar} refazerIA={refazerIA} />
      {gerando ? <Esqueleto /> : !vazio ? children : podeEditar ? (
        <div className="et-vazio">
          {!etapas?.ia && refazerIA && <button type="button" className="et-criar" onClick={refazerIA}><IcIA t={16} />Criar as etapas automaticamente</button>}
          <NovaEtapa cartao="" adicionar={adicionar} rotulo={!refazerIA ? 'Pôr a primeira etapa' : etapas?.ia ? 'Pôr as etapas à mão' : 'Ou pôr as etapas à mão'} />
        </div>
      ) : <p className="dica">Ainda não há etapas.</p>}
    </section>
  )
}

/* ------------------------------------------------------------------ A · Cartões com etapas */
export function EtapasCartoes(p: PEtapas) {
  const cs = listaCartoes(p.etapas), c = contaEtapas(p.etapas)
  const [aberta, setAberta] = useState('')
  const [ajuste, setAjuste] = useState(false)
  return (
    <Casca cls="eta" etapas={p.etapas} podeEditar={p.podeEditar} refazerIA={p.refazerIA} adicionar={p.adicionar}
      direita={<span className="eta-topo">{c.total > 0 && <small><b>{c.feitas}</b> de {c.total}</small>}{p.podeEditar && c.total > 0 && <Ajustar on={ajuste} mudar={setAjuste} />}</span>}>
      {c.proxima && <div className="eta-como">
        <p>{p.podeMarcar ? <>Fez uma etapa? <b>Toque nela, escreva uma frase ou mande uma foto e aperte Concluir.</b> O andamento sobe sozinho.</> : 'Cada etapa é concluída por quem está fazendo, com uma frase ou uma foto.'}</p>
        {p.podeMarcar && !ajuste && !aberta && <button type="button" className="eta-prox" onClick={() => setAberta(c.proxima!.id)}><small>Próxima etapa</small><b>{c.proxima.texto}</b></button>}
      </div>}
      <div className="eta-pilha">
        {cs.map((cv) => (
          <article key={cv.id} className={'eta-cartao' + (cv.feitas === cv.etapas.length && cv.etapas.length ? ' completo' : '')} style={{ '--p': pctCartao(cv) } as CSSProperties}>
            <header>{ajuste ? <Mudavel valor={cv.titulo} rotulo={`Nome do cartão ${cv.titulo}`} max={80} mudar={(t) => p.mudarCartao(cv.id, t)} /> : <h3>{cv.titulo}</h3>}<span className="eta-n">{cv.feitas}/{cv.etapas.length}</span><i className="eta-barra" aria-hidden="true" /></header>
            <ul>
              {cv.etapas.map((e) => {
                const aqui = aberta === e.id
                return (
                  <li key={e.id} className={(e.feito ? 'feita' : '') + (aqui ? ' aberta' : '')}>
                    <div className="eta-linha">
                      {e.feito ? <span className="et-ok" aria-hidden="true"><IcCheck /></span> : <span className="et-trava" aria-hidden="true" />}
                      {ajuste && !e.feito ? <Mudavel valor={e.texto} rotulo={`Texto da etapa ${e.n}`} max={200} mudar={(t) => p.mudarTexto(e, t)} />
                        : !e.feito && p.podeMarcar && !ajuste
                        ? <button type="button" className="eta-txt" aria-expanded={aqui} onClick={() => setAberta(aqui ? '' : e.id)}><span>{e.texto}</span><small><Dia e={e} />{aqui ? 'Escreva uma frase ou mande uma foto' : 'Toque quando estiver feita'}</small></button>
                        : <span className="eta-txt"><span>{e.texto}</span>{!e.feito && <small><Dia e={e} />Ainda não foi feita</small>}</span>}
                      {e.feito && p.podeEditar && !ajuste && <DoisToques rotulo={`Desfazer a etapa ${e.texto}`} conf="Desfazer?" acao={() => p.desfazer(e)} />}
                      {ajuste && <Mover e={e} n={cv.etapas.indexOf(e)} total={cv.etapas.length} mover={p.mover} />}
                      {ajuste && !e.feito && <DoisToques className="x" rotulo={`Tirar a etapa ${e.texto}`} conf="Tirar?" acao={() => p.apagar(e)} />}
                    </div>
                    {e.feito && <VerProva e={e} compacta />}
                    {aqui && !e.feito && <FormProva etapa={e} concluir={async (x, t, f) => { await p.concluir(x, t, f); setAberta('') }} fechar={() => setAberta('')} />}
                  </li>
                )
              })}
            </ul>
            {ajuste && <NovaEtapa cartao={cv.id} adicionar={p.adicionar} />}
          </article>
        ))}
      </div>
    </Casca>
  )
}
