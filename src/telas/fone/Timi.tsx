/*
 * A tela do Timi (dono 26/12, modelos 8-3 e 8-4; 22h54: "simplificar o máximo"). Abre com o Timi, uma frase e onde falar.
 * O que ele sabe fazer, foto, arquivo e formulário ficam a um toque. Depois do primeiro pedido vira conversa.
 */
import { Fragment, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { Ajuda } from '../Ajuda'
import { esperaResposta, faltaNaFicha, faltaResponsavel, type Campo, type Ficha } from '../../lib/acoesTimi'
import type { AcaoTimi } from '../../lib/dados'
import { EscolherArquivos, EscolherPessoas } from '../../ui'
import { doCampo, quando, textoChatFechado, type Item, type Reuniao } from '../../lib/modelo'
import { rotaItem } from '../../lib/foraDoPlano'
import { ORG } from '../../lib/firebase'
import { useDispositivo } from '../../lib/bloqueio'
import { cartaoDadoPng, nomeDoCartao, quadroDoTexto } from '../../lib/cartaoDado'
import { entregarArquivo } from '../../lib/entregarArquivo'
import { conceitosDe, GESTAO, type Conceito } from '../../lib/primeiroUso'
import type { QuadroTimi } from '../../lib/agente/dados'
import { telaDoTimi, type Fala } from '../../lib/timi'
import type { Tipo } from '../../lib/modelo'
import { tempoDoItem } from './Orbita'
import { humorDe } from '../../lib/humor'
import type { Notificacao } from '../../lib/notificacoes'
import { gestoDoHumor, RostoVivo, TimiVivo, useGesto } from './TimiVivo'
import './timi.css'
import { caixaDaTela, rolarTela } from '../../lib/rolarTela'

/** O rosto no botão do meio da barra de baixo: com aviso novo, ele chama com a cara da notícia. */
export const RostoTimi = ({ avisos }: { avisos: Notificacao[] }) => <RostoVivo gesto={avisos.length ? gestoDoHumor(humorDe(avisos), 'aviso') : 'parado'} />

const ICONE: Record<string, string> = { Comando: 'enviar', Tarefa: 'enviar', Monitoramento: 'grafico', Obra: 'obra', 'Reunião': 'reunioes', Lembrete: 'relogio', [GESTAO.nome]: 'alvo' }

/** A caixa que rola esta conversa: só a parte das falas na tela grande (o campo de escrever fica fora dela) ou a própria janela no celular. */
export function caixaQueRola(el: HTMLElement): HTMLElement {
  const lado = el.closest<HTMLElement>('.timi-lado'); if (lado) return lado.querySelector<HTMLElement>('.tm-rola') ?? lado
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p }
  return caixaDaTela()
}
/** Até o fim de verdade: a última fala inteira e o campo de escrever logo depois dela, em qualquer tamanho de tela. */
export function paraOFim(el: HTMLElement | null, suave: boolean) {
  if (!el) return
  const c = caixaQueRola(el), vai = () => c.scrollTo({ top: c.scrollHeight, behavior: suave ? 'smooth' : 'auto' })
  vai(); requestAnimationFrame(() => { if (!suave) vai() })
}
const comoFica = (c: Campo, v: string, arquivos: File[] = []) => (c.tipo === 'anexo' ? (arquivos.length ? (arquivos.length === 1 ? arquivos[0].name : `${arquivos.length} arquivos`) : '') : c.tipo === 'data' ? (doCampo(v) ? quando(doCampo(v)) : '') : c.tipo === 'dia' ? v.split('-').reverse().join('/') : c.opcoes ? c.opcoes.find(([o]) => o === v)?.[1] ?? '' : c.pessoas ? c.pessoas.filter((p) => v.split(',').includes(p.id)).map((p) => p.nome).join(', ') : v)
/** O formulário na conversa (dono 26/12 23h26: "fazer um formulário antes"): o Timi preenche, a pessoa toca na linha que quer mudar e só o botão faz. */
function FichaTimi({ escrito, ficha, confirmar, desistir, ocupado, online, treino, arquivos = [], mudarArquivos }: { /** os anexos da conversa: o campo Anexo usa os mesmos */ arquivos?: File[]; mudarArquivos?: (f: File[]) => void; /** como o formulário está agora, para a conversa poder mexer nele */ escrito: MutableRefObject<Record<string, string>>; ficha: Ficha; confirmar: (v: Record<string, string>) => void; desistir: () => void; ocupado: boolean; online: Set<string>; treino: boolean }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(ficha.campos.map((c) => [c.k, c.valor])))
  const [aberto, setAberto] = useState(() => ficha.campos.find((c) => !c.opcional && !c.valor.trim())?.k ?? (faltaResponsavel(ficha, Object.fromEntries(ficha.campos.map((c) => [c.k, c.valor]))) ? ficha.campos.find((c) => c.dasMarcadas)?.k : '') ?? ''), [todos, setTodos] = useState(false)
  useEffect(() => { escrito.current = v; return () => { escrito.current = {} } }, [v])
  const falta = faltaNaFicha(ficha, v), muda = (k: string, x: string) => setV((a) => ({ ...a, [k]: x })), marcadas = (v.pessoas ?? '').split(',').filter(Boolean)
  return (
    <div className="tm-montado"><small>{ficha.nome}</small><b>{ficha.titulo}</b>
      {ficha.alvos && <p className="tm-alvos">{ficha.alvos.slice(0, todos ? undefined : 3).map((a, k) => <span key={k}>{a}</span>)}{!todos && ficha.alvos.length > 3 && <button type="button" onClick={() => setTodos(true)}>Ver mais {ficha.alvos.length - 3}</button>}</p>}
      <div className="tm-ficha">{ficha.campos.filter((c) => !c.dasMarcadas || marcadas.length > 1).map((c) => {
        const val = v[c.k] ?? '', opcoes: [string, string][] = c.dasMarcadas ? (c.pessoas ?? []).filter((p) => marcadas.includes(p.id)).map((p) => [p.id, p.nome]) : c.opcoes ?? []
        return <div key={c.k} className={aberto === c.k ? 'on' : ''}>
          <button type="button" aria-expanded={aberto === c.k} onClick={() => setAberto(aberto === c.k ? '' : c.k)}><span>{c.nome}</span><b className={c.tipo === 'longo' ? (val.includes('\n') ? 'longo linhas' : 'longo') : ''}>{comoFica(c, val, arquivos) || (c.opcional && !c.dasMarcadas ? c.vazio ?? 'Sem' : 'Falta')}</b></button>
          {aberto === c.k && (c.tipo === 'anexo' ? (mudarArquivos ? <EscolherArquivos arquivos={arquivos} mudar={mudarArquivos} /> : null) : c.tipo === 'longo' ? <textarea rows={3} value={val} maxLength={1500} aria-label={c.nome} onChange={(e) => muda(c.k, e.target.value)} />
            : c.tipo === 'data' || c.tipo === 'dia' ? <input type={c.tipo === 'data' ? 'datetime-local' : 'date'} value={val} aria-label={c.nome} onChange={(e) => muda(c.k, e.target.value)} />
              : c.tipo === 'escolha' ? <select value={c.dasMarcadas && !marcadas.includes(val) ? '' : val} aria-label={c.nome} onChange={(e) => { muda(c.k, e.target.value); setAberto('') }}>{c.dasMarcadas && !marcadas.includes(val) && <option value="">Escolha quem fecha…</option>}{opcoes.map(([o, n]) => <option key={o} value={o}>{n}</option>)}</select>
                : c.tipo === 'pessoa' || c.tipo === 'pessoas' ? <EscolherPessoas membros={c.pessoas ?? []} acima={c.acima} avisoAcima={c.acimaChat ? textoChatFechado : undefined} escolhidos={val.split(',').filter(Boolean)} mudar={(l) => muda(c.k, l.join())} online={online} soUma={c.tipo === 'pessoa'} />
                  : <input value={val} maxLength={140} aria-label={c.nome} onChange={(e) => muda(c.k, e.target.value)} />)}
        </div> })}</div>
      {ficha.aviso && <p className="tm-falta">{ficha.aviso}</p>}
      {faltaResponsavel(ficha, v) && <p className="tm-falta">Escolha o responsável. Só ele fecha o comando.</p>}
      <span className="tm-vaiou"><button type="button" className="tm-ok" disabled={ocupado || Boolean(falta)} title={falta} onClick={() => confirmar(v)}>{treino ? `${ficha.botao} (treino)` : ocupado ? 'Um momento…' : ficha.botao}</button><button type="button" disabled={ocupado} onClick={desistir}>Não</button></span>
    </div>
  )
}

/** Copiar a mensagem (dono 27/12 1h56): um toque ao lado do balão, sem menu. O sinal de certo confirma. */
function Copiar({ texto }: { texto: string }) {
  const [foi, setFoi] = useState(false)
  const copia = async () => {
    try { await navigator.clipboard.writeText(texto) } catch { return } // sem permissão do aparelho: o sinal de certo não aparece
    setFoi(true); setTimeout(() => setFoi(false), 1800)
  }
  return <button type="button" className={'tm-copia' + (foi ? ' foi' : '')} aria-label={foi ? 'Mensagem copiada' : 'Copiar a mensagem'} onClick={() => void copia()}><Icone n={foi ? 'ok' : 'copiar'} t={19} /></button>
}

/** Dado público respondido pelo Timi: o texto já traz o número, a fonte e a última atualização. O pente-fino é reservado e não se compartilha. */
const ehDadoPublico = (f: Fala) => f.de === 'timi' && !f.reservado && /^dados(:|$)/.test(f.abrir ?? '') && /Última atualização:/.test(f.texto)
/** Compartilhar o dado (dono 28/12 11h36: "tem que ir o cartãozinho"): vai o cartão em imagem, com o número, a fonte e a data da atualização. */
function Compartilhar({ texto, quadro }: { texto: string; quadro?: QuadroTimi }) {
  const [monta, setMonta] = useState(false)
  const manda = async () => {
    if (monta) return
    setMonta(true)
    try { const q = quadro ?? quadroDoTexto(texto); await entregarArquivo(await cartaoDadoPng(q), nomeDoCartao(q), 'image/png') } catch { window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener') } // aparelho sem desenho: vai o texto
    setMonta(false)
  }
  return <button type="button" className="tm-abrir" disabled={monta} onClick={() => void manda()}>Compartilhar<Ajuda chave="tm-compartilhar" /></button>
}

/** Apagar o que a própria pessoa escreveu (dono 27/12 12h02): a lixeira ao lado do balão, com uma confirmação curta embaixo. */
function Apagar({ id, apagar, ocupado }: { id: string; apagar: (id: string) => void; ocupado: boolean }) {
  const [certeza, setCerteza] = useState(false)
  return <><button type="button" className="tm-copia tm-apaga" aria-label="Apagar esta mensagem" aria-expanded={certeza} onClick={() => setCerteza(!certeza)}><Icone n="lixeira" t={19} /></button>
    {certeza && <span className="tm-certeza" role="group" aria-label="Apagar a mensagem e a resposta?"><small>Apagar com a resposta?</small><button type="button" disabled={ocupado} onClick={() => apagar(id)}>Apagar</button><button type="button" onClick={() => setCerteza(false)}>Não</button></span>}</>
}

/** Dado público, meta e pente-fino: o número que importa grande, poucas linhas e a fonte miúda. */
const Quadro = ({ q, linhas = q.linhas ?? [] }: { q: QuadroTimi; /** o banco não guarda lista vazia: do histórico, o campo pode vir sem nada */ linhas?: QuadroTimi['linhas'] }) => <div className="tm-quadro">
  {q.grande && <strong className={'c-' + (q.tom ?? 'neutro')}>{q.grande}</strong>}<b>{q.titulo}</b>{q.apoio && <p>{q.apoio}</p>}
  {linhas.length > 0 && <ul>{linhas.map((l, k) => <li key={k}><span>{l.nome}</span><b className={'c-' + l.tom}>{l.valor}</b>{l.detalhe && <small>{l.detalhe}</small>}</li>)}</ul>}
  {q.rodape && <small>{q.rodape}</small>}
</div>
/** No celular o Timi mostra o dado e pronto (dono 28/12): página de dado público e de pente-fino só abre na tela grande. */
const SO_NA_GRANDE = /^(dados|pente)(:|$)/
export function ConversaTimi({ arquivos, mudarArquivos, escrito, explica, tipo, falas, itens, reunioes, ir, formulario, texto, setTexto, mandar, verMais, pensa, grava, segundos, mic, ficha, respostas, responder, apagar, confirmar, desistir, online, treino, extras, miniaturas, avisos, abrindo, antigas, gestao, chat }: { /** os anexos da conversa, para o campo Anexo do formulário */ arquivos?: File[]; mudarArquivos?: (f: File[]) => void; /** tela grande: o Chat fica no "+" do campo, nunca na tela inicial (dono 28/12 8h42); no celular ele fica na barra */ chat?: number; /** chefes e gabinetes */ gestao?: boolean;
  /** perguntou o que ele sabe fazer */ explica: number; escrito: MutableRefObject<Record<string, string>>; tipo?: Tipo; falas: Fala[]; itens: Item[]; reunioes: Reuniao[]; ir: (h: string) => void; formulario: () => void
  texto: string; setTexto: (t: string) => void; mandar: () => void; /** a última resposta ainda tem linhas */ verMais?: () => void; pensa: boolean; grava: boolean; segundos: number; mic: ReactNode
  /** o que ele preparou para a pessoa conferir */ ficha?: Ficha; /** botões de um aviso que chegou */ respostas: (f: Fala) => { nome: string; acao: AcaoTimi }[]; responder: (a: AcaoTimi) => void; /** apaga a fala da pessoa e a resposta dela */ apagar: (id: string) => void; confirmar: (v: Record<string, string>) => void; desistir: () => void; online: Set<string>; treino: boolean; extras: ReactNode; miniaturas: ReactNode; avisos: ReactNode; /** ainda buscando o histórico */ abrindo: boolean; /** há falas mais antigas */ antigas?: () => void;
}) {
  const celular = useDispositivo() === 'celular', abreAqui = (abrir?: string) => Boolean(telaDoTimi(abrir)) && !(celular && SO_NA_GRANDE.test(abrir!))
  const [mais, setMais] = useState(false), [sabe, setSabe] = useState(false), [sobre, setSobre] = useState<Conceito | null>(null), [todos, setTodos] = useState(-1)
  const fim = useRef<HTMLDivElement>(null), lista = useRef<HTMLDivElement>(null), barra = useRef<HTMLDivElement>(null), abriu = useRef(false), n = falas.length, ultimoId = falas[n - 1]?.id
  // os avisos que ainda esperam a pessoa: um toque leva ao mais antigo (dono 27/12: "pode responder quando puder")
  const visto = new Set<string>(), esperam = falas.filter((f) => { const a = f.aviso?.item ?? f.aviso?.reuniao; if (!a || visto.has(a) || !esperaResposta(respostas(f))) return false; visto.add(a); return true })
  // a tela inicial do Timi continua existindo com a conversa única (dono 27/12 1h12): abre nela quando nada espera resposta e a conversa esfriou.
  // Ver o que ele sabe fazer é só leitura: não entra na conversa, e Voltar cai na tela inicial
  const [casa, setCasa] = useState<boolean | null>(null), frio = useRef(Date.now() - 10 * 60e3), conhecido = useRef<string | undefined>(undefined)
  const noInicio = !abrindo && !ficha && (!n || (casa ?? (!esperam.length && (falas[n - 1].em ?? 0) < frio.current)))
  useEffect(() => { if (abrindo) return; if (conhecido.current !== undefined && ultimoId !== conhecido.current && !((sabe || sobre) && falas[n - 1]?.aviso)) { setCasa(false); setSobre(null); setSabe(false) } conhecido.current = ultimoId ?? '' }, [ultimoId, abrindo])
  useEffect(() => { if (explica) { setCasa(true); setSobre(null); setSabe(true) } }, [explica])
  // ao abrir, já no fim; depois, a cada fala nova. Buscar as antigas não tira a pessoa do lugar
  // dono 27/12 16h35 ("na tela grande a conversa do Timi tá abrindo cortada"): rola a caixa que rola de verdade (a janela no celular, a conversa do lado
  // na tela grande) até o fim de tudo, com o campo de escrever, e não só até a última fala. E, enquanto a pessoa está no fim, o que cresce depois
  // (histórico, botão, formulário, foto) não fica embaixo do campo: ela continua no fim
  const noFim = useRef(true)
  useEffect(() => { if (n && !noInicio) { paraOFim(fim.current, abriu.current); noFim.current = true; abriu.current = true } }, [ultimoId, pensa, noInicio])
  useEffect(() => {
    const el = lista.current, caixa = el && caixaQueRola(el); if (!el || !caixa) return
    const alvo = caixa === document.scrollingElement ? window : caixa, olha = () => { noFim.current = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 90 }
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (noFim.current) paraOFim(el, false) }) : null
    ro?.observe(el); if (barra.current) ro?.observe(barra.current) // o campo também cresce (texto comprido, aviso, anexo)
    alvo.addEventListener('scroll', olha, { passive: true })
    return () => { ro?.disconnect(); alvo.removeEventListener('scroll', olha) }
  }, [noInicio])
  const irAo = (id?: string) => lista.current?.querySelector(`[data-fala="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const oDia = (em?: number) => { if (!em) return ''; const d = (x: number) => new Date(x).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }), h = Date.now(); return d(em) === d(h) ? 'Hoje' : d(em) === d(h - 864e5) ? 'Ontem' : d(em) }
  const lendo = Boolean(sabe || sobre) && !grava && !treino, ultima = n - 1, [gesto, setGesto] = useGesto({ grava, pensa, texto, ultima: falas[ultima], abrindo })
  const oQueSei = <ul className="tm-lista">{[...conceitosDe(tipo), ...(gestao ? [GESTAO] : [])].map((c) => <li key={c.nome}><button type="button" onClick={() => { setSobre(c); setGesto('fala'); rolarTela({ top: 0 }) }}><Icone n={ICONE[c.nome] ?? 'demandas'} t={22} /><span><b>{c.nome}</b><small>{c.frase}</small></span></button></li>)}</ul>
  return (
    <div className="tm">
      {/* dono 28/12 16h29 (4ª vez: "o balãozinho está sobrepondo o de escrever"): na tela grande só esta caixa rola, e o campo fica fora dela.
          Assim nenhum balão tem como passar por baixo do campo. No celular ela não existe para o desenho (display:contents) */}
      <div className="tm-rola">
      {noInicio ? <section className={'tm-inicio' + (lendo ? ' tm-lendo' : '')}>
        {/* o Timi é o protagonista (dono 27/12 1h32): fica na tela também enquanto explica, com o Voltar sempre à mostra */}
        <div className="tm-palco"><TimiVivo className="tm-corpo" gesto={gesto} tocar={() => setGesto(gesto === 'oi' ? 'feito' : 'oi')} />{lendo && <button type="button" className="tm-volta" onClick={() => { setSobre(null); setSabe(false); rolarTela({ top: 0 }) }}><Icone n="voltar" t={20} />Voltar</button>}</div>
        {sobre && !grava ? <div className="tm-sobre"><h1>{sobre.nome}</h1><p>{sobre.frase} {sobre.detalhes.join(' ')}</p><p className="ex">Por exemplo: {sobre.exemplo}</p></div> : lendo ? <><h1>O que eu <em>sei fazer.</em></h1>{oQueSei}</> : <>
        <h1>{grava ? <>Estou <em>ouvindo.</em></> : treino ? <>Vamos <em>treinar.</em></> : <>Fale. <em>O Timi resolve.</em></>}</h1>
        {treino ? <p>Ninguém recebe nada. Toque em enviar.</p> : <button type="button" className="tm-sei" onClick={() => setSabe(true)}>O que eu sei fazer</button>}
        {n > 0 && !treino && <button type="button" className="tm-sei" onClick={() => setCasa(false)}>Ver a conversa</button>}</>}
      </section> : <>
        <header className="tm-cab"><RostoVivo gesto={gesto} /><h1>Timi</h1>{esperam.length > 0 && <button type="button" onClick={() => irAo(esperam[0].id)}>{esperam.length} sem resposta</button>}</header>
        <div ref={lista} className="tm-falas" role="log" aria-live="polite">
          {antigas && <button type="button" className="tm-antigas" onClick={antigas}>Ver mais antigas</button>}
          {falas.map((f, k) => {
            const achados = (f.itens ?? []).flatMap((id) => {
              const i = itens.find((x) => x.id === id), r = i ? undefined : reunioes.find((x) => x.id === id)
              if (i) { const t = tempoDoItem(i); return [{ id, titulo: i.titulo, lado: t.grande, cor: t.cor as string, abre: rotaItem(i.org === ORG ? { id } : i) }] }
              return r ? [{ id, titulo: r.assunto, lado: quando(r.quando).replace(/\/\d{4}, /, ' às ').replace(/\/\d{2}, /, ' às '), cor: 'azul', abre: `#reuniao/${id}` }] : []
            }), vejo = todos === k ? achados : achados.slice(0, 4)
            return <Fragment key={f.id ?? k}>{oDia(f.em) !== oDia(falas[k - 1]?.em) && <small className="tm-dia">{oDia(f.em)}</small>}<div data-fala={f.id} className={'tm-f ' + f.de}>
              {f.quadro ? <Quadro q={f.quadro} /> : <p>{f.feito && <Icone n="ok" t={20} />}{f.texto}</p>}
              {achados.length > 0 && <div className="tm-achados">{vejo.map((a) => <button key={a.id} type="button" onClick={() => ir(a.abre)}><span>{a.titulo}</span><b className={'c-' + a.cor}>{a.lado}</b></button>)}{vejo.length < achados.length && <button type="button" onClick={() => setTodos(k)}><span>Ver mais {achados.length - vejo.length}</span></button>}</div>}
              {ehDadoPublico(f) && <span className="tm-botoes"><Compartilhar texto={f.texto} quadro={f.quadro} />{verMais && k === ultima && <button type="button" className="tm-abrir" disabled={pensa} onClick={verMais}>Ver mais</button>}</span>}
              {abreAqui(f.abrir) && <button type="button" className="tm-abrir" onClick={() => (f.abrir === 'formulario' ? formulario() : ir(telaDoTimi(f.abrir)![1]))}>{telaDoTimi(f.abrir)![0]}</button>}
              {f.aviso && !ficha && respostas(f).length > 0 && <span className="tm-resp">{respostas(f).map((r) => <button key={r.nome} type="button" disabled={pensa} onClick={() => responder(r.acao)}>{r.nome}</button>)}</span>}
              {f.texto && !f.montou && !f.reservado && <Copiar texto={[f.texto, ...achados.map((a) => `${a.titulo}: ${a.lado}`)].join('\n')} />}
              {f.de === 'eu' && f.id && <Apagar id={f.id} apagar={apagar} ocupado={pensa} />}
              {f.montou && k === ultima && ficha && <FichaTimi escrito={escrito} ficha={ficha} confirmar={confirmar} desistir={desistir} ocupado={pensa} online={online} treino={treino} arquivos={arquivos} mudarArquivos={mudarArquivos} />}
            </div></Fragment>
          })}
          {pensa && !ficha && <div className="tm-f timi tm-pensa" role="status" aria-label="O Timi está pensando"><i /><i /><i /></div>}
        </div>
      </>}
      <div ref={fim} className="tm-fim" />
      </div>
      <div ref={barra} className="tm-barra">
        {avisos}{/* no celular o formulário já lista os anexos: a fileira de miniaturas não repete */ !ficha?.campos.some((c) => c.vazio) && miniaturas}
        {mais && <div className="tm-extras" onClick={() => setMais(false)}>{extras}<button type="button" onClick={formulario}><Icone n="lapis" />Formulário</button>{chat !== undefined && <button type="button" onClick={() => ir('#chat')}><Icone n="chat" />Chat</button>}{!noInicio && !ficha && !treino && <button type="button" onClick={() => { setCasa(true); setSobre(null); setSabe(true) }}><Icone n="livro" />O que eu sei</button>}</div>}
        <form className={'tm-campo' + (grava ? ' on' : '')} onSubmit={(e) => { e.preventDefault(); setMais(false); mandar() }}>
          <button type="button" className="tm-mais" aria-label="Foto, arquivo ou formulário" aria-expanded={mais} onClick={() => setMais(!mais)}><Icone n={mais ? 'fechar' : 'mais'} t={22} /></button>
          {grava ? <span className="tm-gravando" role="status">Ouvindo {segundos}s. Toque para enviar</span> : <textarea className="tm-escreve" rows={Math.min(4, Math.max(1, Math.ceil(texto.length / 26)))} value={texto} maxLength={3000} placeholder="Escreva ou fale" aria-label="Escreva ao Timi" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar() } }} />}
          {texto.trim() && !grava ? <button type="submit" className="tm-vai" aria-label="Mandar ao Timi" disabled={pensa}><Icone n="enviar" t={22} /></button> : mic}
        </form>
      </div>
    </div>
  )
}
