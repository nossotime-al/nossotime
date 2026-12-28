/*
 * Escolher uma pessoa digitando (dono 25/12: "tem que ser fácil a busca para marcar alguém em tudo, em projetos, em metas, em comandos").
 * Tocar no campo mostra todo mundo; digitar qualquer parte do nome, com ou sem acento, filtra. A lista abre por cima da tela e não empurra nada.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { acharPessoas } from '../lib/achaPessoa'
import './busca-pessoa.css'

export type PessoaDaBusca = { id: string; nome: string; usuario?: string; /** setor, cargo ou secretaria: aparece embaixo do nome e também serve para achar */ sub?: string }

export function BuscaPessoa({ pessoas, valor = '', escolher, rotulo, vazio, limpar, trava, foco, varias }: {
  pessoas: PessoaDaBusca[]; valor?: string; escolher: (id: string) => void; rotulo: string
  /** o que o campo diz sem ninguém escolhido */ vazio: string
  /** a linha que tira a escolha (ex.: "Eu mesmo faço a ata") */ limpar?: string
  trava?: boolean; foco?: boolean; /** dono 28/12: escolher várias seguidas; a lista continua aberta */ varias?: boolean }) {
  const [aberta, setAberta] = useState(false), [q, setQ] = useState(''), [k, setK] = useState(0), [lugar, setLugar] = useState<CSSProperties>({})
  const campo = useRef<HTMLInputElement>(null), lista = useRef<HTMLDivElement>(null), id = useId()
  const atual = pessoas.find((m) => m.id === valor), achadas = acharPessoas(pessoas, q, (m) => (m.sub ? [m.sub] : []))
  const linhas: PessoaDaBusca[] = [...(limpar && !q.trim() ? [{ id: '', nome: limpar }] : []), ...achadas]
  const fechar = () => { setAberta(false); setQ(''); setK(0) }
  const pegar = (m?: PessoaDaBusca) => { if (!m) return; escolher(m.id); if (varias && pessoas.length > 1) { setQ(''); setK(0) } else { fechar(); campo.current?.blur() } }

  useLayoutEffect(() => {
    if (!aberta) return
    const el = lista.current
    try { el?.showPopover?.() } catch { /* já aberta */ }
    const medir = () => {
      const c = campo.current?.getBoundingClientRect(), v = window.visualViewport
      if (!c) return
      const topo = v?.offsetTop ?? 0, fim = topo + (v?.height ?? innerHeight), embaixo = fim - c.bottom - 14, emCima = c.top - topo - 14, sobe = embaixo < 200 && emCima > embaixo
      // dono 27/12: a Central e o telão usam zoom, e a lista abria deslocada, saindo da tela: as medidas voltam para a régua do campo
      const z = (campo.current!.offsetWidth && c.width / campo.current!.offsetWidth) || 1
      setLugar({ left: c.left / z, width: c.width / z, maxHeight: Math.max(120, Math.min(320, (sobe ? emCima : embaixo) / z)), ...(sobe ? { bottom: (innerHeight - c.top + 6) / z } : { top: (c.bottom + 6) / z }) })
    }
    medir()
    addEventListener('scroll', medir, true); addEventListener('resize', medir); window.visualViewport?.addEventListener('resize', medir)
    return () => { removeEventListener('scroll', medir, true); removeEventListener('resize', medir); window.visualViewport?.removeEventListener('resize', medir) }
  }, [aberta, pessoas.length]) // cada nome escolhido empurra o campo: a lista acompanha
  useEffect(() => { if (aberta) lista.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [k, aberta])

  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!aberta) setAberta(true); else setK((x) => Math.max(0, Math.min(linhas.length - 1, x + (e.key === 'ArrowDown' ? 1 : -1)))) }
    else if (e.key === 'Enter' && aberta) { e.preventDefault(); pegar(linhas[k]) }
    else if (e.key === 'Escape' && aberta) { e.stopPropagation(); fechar() }
  }
  return (
    <div className="bp">
      <input ref={campo} className="bp-campo" type="text" role="combobox" aria-label={rotulo} aria-expanded={aberta} aria-controls={id} aria-autocomplete="list" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
        value={aberta ? q : atual?.nome ?? ''} placeholder={aberta ? 'Digite o nome' : vazio} disabled={trava} autoFocus={foco}
        onFocus={() => setAberta(true)} onClick={() => setAberta(true)} onBlur={fechar} onChange={(e) => { setQ(e.target.value); setK(0); setAberta(true) }} onKeyDown={tecla} />
      {aberta && <div ref={lista} id={id} className="bp-lista" role="listbox" aria-label={rotulo} popover="manual" style={lugar} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}>
        {varias && !q.trim() && linhas.length > 1 && <p>Toque em quantas pessoas quiser.</p>}
        {linhas.map((m, n) => <button type="button" key={m.id} role="option" aria-selected={n === k} tabIndex={-1} onClick={() => pegar(m)}><b>{m.nome}</b>{m.sub && <small>{m.sub}</small>}</button>)}
        {!linhas.length && <p>Ninguém com esse nome entre quem você pode escolher.</p>}
      </div>}
    </div>
  )
}
