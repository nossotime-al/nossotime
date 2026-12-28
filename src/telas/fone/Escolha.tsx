/*
 * Escolher o que mostrar (dono 27/12 1h45, sobre o menu cinza do iPhone: "Melhore isso, cinematográfico").
 * Dono 27/12 9h19 e 9h20, sobre o arco na tela inteira: "modernizou demais, a tela sai e fica meio que perdido depois" e "já faça o mesmo conserto" nas outras.
 * Filtros e "Mais opções" abrem de baixo, numa lista, com a tela de antes aparecendo atrás. Só no celular.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'
import { Ajuda } from '../Ajuda'
import type { CorOrbita } from './Orbita'
import './escolha.css'

export type OpcaoDaEscolha = { /** o que está escolhido hoje nela ("Normal") */ agora?: string; id: string; nome: string; n?: number; cor?: CorOrbita; /** com ícone, é uma ação: o ícone vai no lugar do número grande */ icone?: string; ajuda?: string; parada?: boolean; /** já está valendo (Vigiando, por exemplo) */ valendo?: boolean }

export function Escolha({ nome, valor, opcoes, escolher }: { /** o que está sendo escolhido */ nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void }) {
  const [aberta, setAberta] = useState(false), botao = useRef<HTMLButtonElement>(null), atual = opcoes.find((o) => o.id === valor) ?? opcoes[0]
  const fechar = () => { setAberta(false); botao.current?.focus({ preventScroll: true }) }
  return <>
    <button ref={botao} type="button" className="es-abre" aria-haspopup="dialog" aria-label={`${nome}: ${atual?.nome}${atual?.n === undefined ? '' : `, ${atual.n}`}`} onClick={() => setAberta(true)}>{atual?.n !== undefined && <b>{atual.n}</b>}<span>{atual?.nome}</span></button>
    {aberta && createPortal(<Cena nome={nome} valor={atual?.id ?? ''} opcoes={opcoes} fechar={fechar} escolher={(id) => { fechar(); if (id !== valor) escolher(id) }} />, document.body)}
  </>
}

function Cena({ nome, valor, opcoes, escolher, fechar, notas = [] }: {  /** frases que acompanham as opções */ notas?: string[]; nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void; fechar: () => void }) {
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
  // a opção tocada acende e a lista desce
  const tocar = (id: string) => { setVai(id); clearTimeout(indo.current); indo.current = window.setTimeout(() => { escolher(id); if (acoes) setVai('') }, id === valor ? 0 : 220) }
  const acoes = opcoes.some((o) => o.icone)
  return (
    <div className="esf-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <div ref={el} className="esf" tabIndex={-1} role="dialog" aria-modal="true" aria-label={nome}>
        <header><h2>{nome}</h2><button type="button" className="esf-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={22} /></button></header>
        <div className="esf-l">
          <div role={acoes ? 'group' : 'radiogroup'} aria-label={nome}>{opcoes.map((o) => <button key={o.id} type="button" {...(acoes ? { 'aria-pressed': o.valendo } : { role: 'radio', 'aria-checked': o.id === vai })} disabled={o.parada} aria-label={o.n === undefined ? o.nome : `${o.nome}, ${o.n}`}
            className={[o.n === 0 && 'vazia', (o.id === vai || o.valendo) && 'on', o.cor === 'ruim' && o.icone && 'ruim'].filter(Boolean).join(' ') || undefined} onClick={() => tocar(o.id)}>
            {o.icone ? <i className={`orb-${o.cor ?? 'azul'}`}><Icone n={o.icone} t={21} /></i> : o.n !== undefined && <b className={o.n === 0 ? undefined : `orb-${o.cor ?? 'azul'}`}>{o.n}</b>}
            <span>{o.nome}{o.agora && <small>{o.agora}</small>}</span>{o.icone && o.n ? <em>{o.n}</em> : null}{(o.id === vai || o.valendo) && <Icone n="ok" t={22} />}{o.ajuda && <Ajuda texto={o.ajuda} />}</button>)}</div>
          {notas.map((t) => <p key={t} className="esf-nota">{t}</p>)}
        </div>
      </div>
    </div>
  )
}

/** "Mais opções" de um formulário (dono 27/12 1h59): cada campo guardado é uma linha; o toque traz o campo para a tela. */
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

/** O nome que o botão mostra, sem o "?" de ajuda que mora dentro dele (dono 27/12: "Gerar relatório?" aparecia com o "?" no nome). */
export function nomeDoBotao(b: HTMLElement): string {
  const c = b.cloneNode(true) as HTMLElement
  c.querySelectorAll('.aj-b, .aj-balao').forEach((x) => { x.textContent = '' }) // só na cópia: o botão de verdade fica como está
  return (c.textContent ?? '').replace(/\s+/g, ' ').trim()
}
/** "Mais opções" do comando aberto (dono 27/12 1h54: "Cinematográfica aqui"): lê os botões que o comando tem e mostra todos na lista. Tocar aqui é tocar neles. */
export function OpcoesDoItem({ fechar }: { fechar: () => void }) {
  const ler = useCallback(() => {
    const alvos = [...document.querySelectorAll<HTMLButtonElement>('.detalhe ' + BOTOES.split(', ').join(', .detalhe '))]
    return { alvos, notas: [...document.querySelectorAll('.detalhe .acoes-item[data-depois] small')].map((x) => x.textContent ?? '').filter(Boolean), opcoes: alvos.map((b, k): OpcaoDaEscolha => {
      const nome = b.dataset.nome ?? nomeDoBotao(b)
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

/*
 * Comando aberto no celular, proposta A (dono 27/12 22h06, "Número em destaque", aprovada sem o olho do Vigiar):
 * sem "Mais opções". As ações do comando ficam à vista numa fileira de ícones, sem texto; o "?" diz o que é cada um.
 * Lê os mesmos botões do comando (a mesma regra e a mesma ação de sempre) e tocar no ícone é tocar neles.
 * Datas, Equipe, Histórico e Etapas não entram aqui: ficam no prazo e na linha pequena. O Vigiar não entra (dono: "Tire isso").
 */
const ACOES = '.it-lista > button, .rodape > button, .rodape > .aj-par > button, .acoes-item[data-depois] > .aj-par:not(.it-fechar) > button, .acoes-item[data-depois] > .acao-unica button'
export const FICA_FORA = /^Vigi/
export function AcoesEmIcones() {
  const ler = useCallback(() => {
    const alvos = [...document.querySelectorAll<HTMLButtonElement>('.detalhe ' + ACOES.split(', ').join(', .detalhe '))].filter((b) => !FICA_FORA.test(nomeDoBotao(b)))
    return { alvos, chave: alvos.map((b) => `${nomeDoBotao(b)}|${b.disabled}|${b.getAttribute('aria-pressed')}|${b.classList.contains('perigo')}`).join('·') }
  }, [])
  const [agora, setAgora] = useState<{ alvos: HTMLButtonElement[]; chave: string }>({ alvos: [], chave: '' })
  useEffect(() => {
    const cartao = document.querySelector('.detalhe'); if (!cartao) return
    const ver = () => { const n = ler(); setAgora((a) => (a.chave === n.chave ? a : n)) }
    ver()
    const olha = new MutationObserver(ver)
    olha.observe(cartao, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-pressed', 'class'] })
    return () => olha.disconnect()
  }, [ler])
  if (!agora.alvos.length) return null
  const nomes = agora.alvos.map(nomeDoBotao)
  return (
    <div className="it-icones" role="group" aria-label="Ações do comando">
      {agora.alvos.map((b, k) => <button key={nomes[k] + k} type="button" className={b.classList.contains('perigo') ? 'perigo' : undefined} aria-label={nomes[k]} title={nomes[k]} disabled={b.disabled}
        aria-pressed={b.getAttribute('aria-pressed') === 'true' ? true : undefined} onClick={() => b.click()}><Icone n={ICONES.find(([re]) => re.test(nomes[k]))?.[1] ?? 'seta'} t={21} /></button>)}
      <Ajuda texto={`Os ícones, da esquerda para a direita: ${nomes.join(', ')}.`} />
    </div>
  )
}
