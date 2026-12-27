/*
 * A tela do Timi (dono 26/12, modelos 8-3 e 8-4; 22h54: "simplificar o máximo"). Abre com o Timi, uma frase e onde falar.
 * O que ele sabe fazer, foto, arquivo e formulário ficam a um toque. Depois do primeiro pedido vira conversa.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { type Item } from '../../lib/modelo'
import { conceitosDe, type Conceito } from '../../lib/primeiroUso'
import { TELAS_TIMI, type Fala } from '../../lib/timi'
import type { Tipo } from '../../lib/modelo'
import { tempoDoItem } from './Orbita'
import timi from '../../assets/timi/timi.webp'
import pronto from '../../assets/timi/rosto-pronto.webp'
import pensando from '../../assets/timi/rosto-pensando.webp'
import ouvindo from '../../assets/timi/rosto-ouvindo.webp'
import './timi.css'

/** O rosto no botão do meio da barra de baixo. */
export const RostoTimi = () => <img className="tm-rosto" src={pronto} alt="" />

const ICONE: Record<string, string> = { Comando: 'enviar', Tarefa: 'enviar', Monitoramento: 'grafico', Obra: 'obra', 'Reunião': 'reunioes', Lembrete: 'relogio' }
export type Montado = { tipo: string; titulo: string; linhas: [string, string][]; botao: string; enviar: () => void; mudar?: () => void; falta?: string }

export function ConversaTimi({ tipo, falas, itens, abrirItem, ir, formulario, texto, setTexto, mandar, pensa, grava, segundos, mic, montado, treino, extras, miniaturas, avisos, recomecar, explicar }: {
  tipo?: Tipo; falas: Fala[]; itens: Item[]; abrirItem: (id: string) => void; ir: (h: string) => void; formulario: () => void
  texto: string; setTexto: (t: string) => void; mandar: () => void; pensa: boolean; grava: boolean; segundos: number; mic: ReactNode
  montado?: Montado; treino: boolean; extras: ReactNode; miniaturas: ReactNode; avisos: ReactNode; recomecar: () => void; /** tocou em um da lista: a explicação já está no app, sai na hora */ explicar: (c: Conceito) => void
}) {
  const [mais, setMais] = useState(false), [sabe, setSabe] = useState(false)
  const fim = useRef<HTMLDivElement>(null), n = falas.length
  useEffect(() => { if (n) fim.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [n, pensa])
  const rosto = grava ? ouvindo : pensa ? pensando : pronto, ultima = n - 1
  return (
    <div className="tm">
      {!n ? <section className="tm-inicio">
        <img className="tm-corpo" src={timi} alt="Timi" />
        <h1>{grava ? <>Estou <em>ouvindo.</em></> : treino ? <>Vamos <em>treinar.</em></> : <>Fale. <em>O Timi resolve.</em></>}</h1>
        {treino ? <p>Ninguém recebe nada. Toque em enviar.</p> : <button type="button" className="tm-sei" aria-expanded={sabe} onClick={() => setSabe(!sabe)}>O que eu sei fazer</button>}
        {sabe && !treino && <ul className="tm-lista">{conceitosDe(tipo).map((c) => <li key={c.nome}><button type="button" onClick={() => { setSabe(false); explicar(c) }}><Icone n={ICONE[c.nome] ?? 'demandas'} t={22} /><span><b>{c.nome}</b><small>{c.frase}</small></span></button></li>)}</ul>}
      </section> : <>
        <header className="tm-cab"><img src={rosto} alt="" /><h1>Timi</h1><button type="button" onClick={recomecar}>Nova conversa</button></header>
        <div className="tm-falas" role="log" aria-live="polite">
          {falas.map((f, k) => {
            const achados = (f.itens ?? []).map((id) => itens.find((i) => i.id === id)).filter((i): i is Item => Boolean(i))
            return <div key={k} className={'tm-f ' + f.de}>
              <p>{f.texto}</p>
              {achados.length > 0 && <div className="tm-achados">{achados.length > 1 && <small>{achados.length} no total</small>}{achados.map((i) => { const t = tempoDoItem(i); return <button key={i.id} type="button" onClick={() => abrirItem(i.id)}><span>{i.titulo}</span><b className={'c-' + t.cor}>{t.grande}</b></button> })}</div>}
              {f.abrir && TELAS_TIMI[f.abrir] && <button type="button" className="tm-abrir" onClick={() => (f.abrir === 'formulario' ? formulario() : ir(TELAS_TIMI[f.abrir!][1]))}>{TELAS_TIMI[f.abrir][0]}</button>}
              {f.montou && k === ultima && montado && <div className="tm-montado"><small>{montado.tipo}</small><b>{montado.titulo}</b><dl>{montado.linhas.filter(([, v]) => v).map(([a, v]) => <div key={a}><dt>{a}</dt><dd>{v}</dd></div>)}</dl>
                {montado.falta && <p className="tm-falta">{montado.falta}</p>}
                <span><button type="button" className="tm-ok" disabled={pensa} onClick={montado.falta && montado.mudar ? montado.mudar : montado.enviar}>{montado.falta && montado.mudar ? 'Completar' : montado.botao}</button>{montado.mudar && !montado.falta && <button type="button" onClick={montado.mudar}>Mudar</button>}</span></div>}
            </div>
          })}
          {pensa && <div className="tm-f timi tm-pensa" role="status" aria-label="O Timi está pensando"><i /><i /><i /></div>}
        </div>
      </>}
      <div ref={fim} className="tm-fim" />
      <div className="tm-barra">
        {avisos}{miniaturas}
        {mais && <div className="tm-extras" onClick={() => setMais(false)}>{extras}<button type="button" onClick={formulario}><Icone n="lapis" />Formulário</button></div>}
        <form className={'tm-campo' + (grava ? ' on' : '')} onSubmit={(e) => { e.preventDefault(); setMais(false); mandar() }}>
          <button type="button" className="tm-mais" aria-label="Foto, arquivo ou formulário" aria-expanded={mais} onClick={() => setMais(!mais)}><Icone n={mais ? 'fechar' : 'mais'} t={22} /></button>
          {grava ? <span className="tm-gravando" role="status">Ouvindo {segundos}s. Toque para enviar</span> : <textarea className="tm-escreve" rows={Math.min(4, Math.max(1, Math.ceil(texto.length / 26)))} value={texto} maxLength={3000} placeholder="Escreva ou fale" aria-label="Escreva ao Timi" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar() } }} />}
          {texto.trim() && !grava ? <button type="submit" className="tm-vai" aria-label="Mandar ao Timi" disabled={pensa}><Icone n="enviar" t={22} /></button> : mic}
        </form>
      </div>
    </div>
  )
}
