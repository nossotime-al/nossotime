/*
 * Escolher o que mostrar (dono 27/12 1h45, sobre o menu cinza do iPhone: "Melhore isso, cinematográfico").
 * No lugar do menu do aparelho, a tela inteira: um arco de luz com uma parada para cada opção e o número grande. Só no celular.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'
import { Ajuda } from '../Ajuda'
import { Marca } from './Completa'
import type { CorOrbita } from './Orbita'
import './escolha.css'

export type OpcaoDaEscolha = { /** o que está escolhido hoje nela ("Normal") */ agora?: string; id: string; nome: string; n?: number; cor?: CorOrbita; /** com ícone, é uma ação: o ícone vai no lugar do número grande */ icone?: string; ajuda?: string; parada?: boolean; /** já está valendo (Vigiando, por exemplo) */ valendo?: boolean }

/** Onde o arco passa, em % da largura, na altura y (0 a 1). */
const noArco = (y: number) => 3 + 17 * Math.sqrt(Math.max(0, 1 - ((y - 0.5) / 0.56) ** 2))
const trecho = (de: number, ate: number) => Array.from({ length: 13 }, (_, k) => { const y = de + ((ate - de) * k) / 12; return `${k ? 'L' : 'M'}${noArco(y).toFixed(2)} ${(y * 100).toFixed(2)}` }).join('')

export function Escolha({ nome, valor, opcoes, escolher }: { /** o que está sendo escolhido */ nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void }) {
  const [aberta, setAberta] = useState(false), botao = useRef<HTMLButtonElement>(null), atual = opcoes.find((o) => o.id === valor) ?? opcoes[0]
  const fechar = () => { setAberta(false); botao.current?.focus({ preventScroll: true }) }
  return <>
    <button ref={botao} type="button" className="es-abre" aria-haspopup="dialog" aria-label={`${nome}: ${atual?.nome}${atual?.n === undefined ? '' : `, ${atual.n}`}`} onClick={() => setAberta(true)}>{atual?.n !== undefined && <b>{atual.n}</b>}<span>{atual?.nome}</span></button>
    {aberta && createPortal(<Cena nome={nome} valor={atual?.id ?? ''} opcoes={opcoes} fechar={fechar} escolher={(id) => { fechar(); if (id !== valor) escolher(id) }} />, document.body)}
  </>
}

function Cena({ nome, valor, opcoes, escolher, fechar, notas = [] }: { /** frases que acompanham as opções */ notas?: string[]; nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void; fechar: () => void }) {
  const el = useRef<HTMLDivElement>(null), sair = useRef(fechar), [vai, setVai] = useState(valor), indo = useRef<number>(undefined)
  sair.current = fechar
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const primeiro = el.current?.querySelector<HTMLElement>('[aria-checked=true]') ?? el.current
    primeiro?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); return sair.current() }
      const b = [...(el.current?.querySelectorAll<HTMLElement>('button') ?? [])], k = b.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Tab') { e.preventDefault(); b[(k + (e.shiftKey ? b.length - 1 : 1)) % b.length]?.focus() }
    }
    addEventListener('keydown', tecla, true)
    return () => { document.body.style.overflow = antes; removeEventListener('keydown', tecla, true); clearTimeout(indo.current) }
  }, [])
  // a luz chega na opção tocada e a tela sai
  const tocar = (id: string) => { setVai(id); clearTimeout(indo.current); indo.current = window.setTimeout(() => { escolher(id); if (acoes) setVai('') }, id === valor ? 0 : 220) }
  const acoes = opcoes.some((o) => o.icone), N = opcoes.length, folga = 0.09 / N
  return (
    <div ref={el} className={'es' + (acoes ? ' es-acoes' : '')} tabIndex={-1} role="dialog" aria-modal="true" aria-label={nome}>
      <header><Marca /><button type="button" className="es-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={24} /></button></header>
      <div className="es-rola"><div className="es-palco" role={acoes ? 'group' : 'radiogroup'} aria-label={nome} style={{ minHeight: N * 62 }}>
        {/* a mesma fita duas vezes: a de trás, larga e desfocada, é o brilho */}
        {['es-brilho', 'es-fita'].map((camada) => <svg key={camada} className={camada} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{opcoes.map((o, k) => <path key={o.id} d={trecho(k / N + folga, (k + 1) / N - folga)}
          className={`orb-${o.n === 0 ? 'apagada' : o.cor ?? 'azul'}${o.id === vai || o.valendo ? ' on' : ''}`} style={{ animationDelay: `${k * 45}ms` }} />)}</svg>)}
        {opcoes.map((o, k) => <button key={o.id} type="button" {...(acoes ? { 'aria-pressed': o.valendo } : { role: 'radio', 'aria-checked': o.id === vai })} disabled={o.parada} aria-label={o.n === undefined ? o.nome : `${o.nome}, ${o.n}`}
          className={`es-op${o.n === 0 ? ' vazia' : ''}${o.id === vai || o.valendo ? ' on' : ''}`} style={{ paddingLeft: `calc(${noArco((k + 0.5) / N).toFixed(2)}% + ${acoes ? 26 : 30}px)`, animationDelay: `${80 + k * 45}ms` }} onClick={() => tocar(o.id)}>
          {o.icone ? <i className={`orb-${o.cor ?? 'azul'}`}><Icone n={o.icone} t={25} /></i> : o.n !== undefined && <b className={o.n === 0 ? '' : `orb-${o.cor ?? 'azul'}`}>{o.n}</b>}<span>{o.nome}{o.agora && <small>{o.agora}</small>}</span>{o.icone && o.n ? <em>{o.n}</em> : null}{o.ajuda && <Ajuda texto={o.ajuda} />}</button>)}
      </div>{notas.map((t) => <p key={t} className="es-nota">{t}</p>)}</div>
    </div>
  )
}

/** "Mais opções" de um formulário (dono 27/12 1h59): cada campo guardado é uma parada do arco; o toque traz o campo para a tela. */
export const OpcoesDoFormulario = ({ opcoes, escolher, fechar }: { opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void; fechar: () => void }) =>
  createPortal(<Cena nome="Mais opções" valor="" opcoes={opcoes} fechar={fechar} escolher={(id) => { fechar(); escolher(id) }} />, document.body)

/** Leva a tela ao campo que acabou de aparecer; se for de escrever, já abre o teclado. */
export const irAoCampo = (parte: string) => setTimeout(() => {
  const c = document.querySelector<HTMLElement>(`.nv [data-parte="${parte}"]`)
  c?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); c?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true })
}, 60)

/** A fita de luz ao lado do formulário: um trecho para cada campo à vista, aceso quando está preenchido. Mede os campos de verdade. */
export function FitaDoFormulario() {
  const el = useRef<SVGSVGElement>(null), [t, setT] = useState<{ d: string; cheio: boolean; aqui: boolean }[]>([])
  useEffect(() => {
    const form = el.current?.closest('form'); if (!form) return
    const medir = () => {
      const base = form.getBoundingClientRect(), partes = [...form.querySelectorAll<HTMLElement>('[data-fita]')].filter((x) => x.offsetHeight).map((x) => ({ x, r: x.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top)
      if (!partes.length) return setT([])
      const topo = partes[0].r.top - base.top, alto = partes[partes.length - 1].r.bottom - base.top - topo
      const curva = (y: number) => 3 + 15 * Math.sqrt(Math.max(0, 1 - (((y - topo) / alto - 0.5) / 0.53) ** 2))
      setT(partes.map(({ x, r }, k) => {
        const de = r.top - base.top + 5, ate = (partes[k + 1]?.r.top ?? r.bottom) - base.top - 9
        x.style.setProperty('--fita', `${curva((de + ate) / 2).toFixed(1)}px`)
        return { cheio: x.dataset.fita === 'cheio', aqui: x.contains(document.activeElement), d: Array.from({ length: 13 }, (_, i) => { const y = de + ((ate - de) * i) / 12; return `${i ? 'L' : 'M'}${curva(y).toFixed(1)} ${y.toFixed(1)}` }).join('') }
      }))
    }
    const olha = new ResizeObserver(medir), muda = new MutationObserver(medir)
    olha.observe(form); muda.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-fita', 'class'] }); form.addEventListener('focusin', medir); form.addEventListener('focusout', medir); medir()
    return () => { olha.disconnect(); muda.disconnect(); form.removeEventListener('focusin', medir); form.removeEventListener('focusout', medir) }
  }, [])
  return <svg ref={el} className="fita" aria-hidden="true">{['es-brilho', 'es-fita'].map((c) => <g key={c} className={c}>{t.map((p, k) => <path key={k} d={p.d} className={`${p.cheio ? 'orb-bom' : 'orb-azul'}${p.aqui ? ' on' : ''}`} />)}</g>)}</svg>
}

/** O ícone de cada botão do comando. Botão novo, sem nome aqui, ganha a seta. */
const ICONES: [RegExp, string][] = [[/^Datas/, 'reunioes'], [/^Etapas/, 'ok'], [/^Equipe/, 'equipe'], [/^Histórico/, 'relogio'], [/^Iniciar/, 'play'], [/^Cobrar/, 'avisos'], [/^(Vigi|Quero mon|Deixar de mon)/, 'olho'], [/^Ligar a uma meta/, 'alvo'],
  [/^Passar/, 'trocar'], [/^(Dar prazo|Editar|Registrar)/, 'lapis'], [/^(Encerrar|Confirmar)/, 'fechar'], [/^(Gerar r|R)elatório/, 'documento'], [/^(Reabrir|Parar de repetir)/, 'atualizar'], [/^Excluir/, 'lixeira'], [/^(Fechar|Concl)/, 'ok']]
/** Onde estão os botões que "Mais opções" mostra. Eles continuam no comando, com a mesma regra e a mesma ação de sempre. */
const BOTOES = '.it-abas > button, .it-lista > button, .rodape > button, .rodape > .aj-par > button, .acoes-item[data-depois] > .aj-par > button, .acoes-item[data-depois] > .acao-unica button'
const FICA = 'fica' // data-fica: o toque muda o próprio botão, e a tela continua aberta para a pessoa ver

/** "Mais opções" do comando aberto (dono 27/12 1h54: "Cinematográfica aqui"): lê os botões que o comando tem e mostra todos no arco. Tocar aqui é tocar neles. */
export function OpcoesDoItem({ fechar }: { fechar: () => void }) {
  const ler = useCallback(() => {
    const alvos = [...document.querySelectorAll<HTMLButtonElement>('.detalhe ' + BOTOES.split(', ').join(', .detalhe '))]
    return { alvos, notas: [...document.querySelectorAll('.detalhe .acoes-item[data-depois] small')].map((x) => x.textContent ?? '').filter(Boolean), opcoes: alvos.map((b, k): OpcaoDaEscolha => {
      const nome = b.dataset.nome ?? (b.textContent ?? '').trim()
      return { id: String(k), nome, n: Number(b.dataset.n) || undefined, icone: ICONES.find(([re]) => re.test(nome))?.[1] ?? 'seta', cor: b.classList.contains('perigo') ? 'ruim' : b.dataset.parte || b.closest('.rodape') ? 'azul' : 'atencao',
        ajuda: b.closest('.aj-par')?.querySelector<HTMLElement>('.aj-b')?.dataset.texto, parada: b.disabled, valendo: b.getAttribute('aria-pressed') === 'true' }
    }) }
  }, [])
  const [agora, setAgora] = useState(ler)
  useEffect(() => {
    const cartao = document.querySelector('.detalhe'); if (!cartao) return
    const olha = new MutationObserver(() => setAgora(ler()))
    olha.observe(cartao, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-pressed', 'class'] })
    return () => olha.disconnect()
  }, [ler])
  return createPortal(<Cena nome="Mais opções" valor="" opcoes={agora.opcoes} notas={agora.notas} fechar={fechar} escolher={(id) => {
    const b = agora.alvos[Number(id)]
    if (b?.dataset[FICA] === undefined) fechar()
    b?.click()
  }} />, document.body)
}
