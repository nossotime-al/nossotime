import { AltoDaJanela } from './fone/Completa'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Ajuda } from './Ajuda'
import { createPortal } from 'react-dom'
import { cobrancasPendentes, cobrar, responderPergunta, verPrevia } from '../lib/dados'
import { euTopo, quemFaz, type Item, type Membro } from '../lib/modelo'
import { MIN_PROVA } from '../lib/etapas'
import { escutarPlanos, lerProjeto, type Plano } from '../lib/plano'
import { fimPrevisto } from '../lib/gestao'
import { cobrancaPronta } from '../lib/arvore'
import { diaAs18, perguntasPara, previasPara, quandoFica } from '../lib/pergunta'
import { isoDoPrazo } from '../lib/maisPrazo'
import { useItensFora, rotaItem } from '../lib/foraDoPlano'
import { Icone } from '../icones'
import './pergunta-projeto.css'

/*
 * Modelo A "Uma pergunta por vez" (dono 23/12). O robô (functions/pergunta-projeto.js) cria; o WhatsApp e o celular chamam;
 * ao entrar, a janela abre sozinha: o responsável responde com um toque e o projeto se atualiza; o chefe vê o aviso antes do
 * atraso com a cobrança escrita. Uma por vez, sempre depois das cobranças. "Depois" guarda até a próxima vez que abrir o app.
 */
const curta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long' }).replace(/^1 /, '1º ')
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

export function JanelaPergunta({ eu, itens: daqui, ir }: { eu: Membro; itens: Item[]; ir: (h: string) => void }) {
  // o topo também é avisado dos projetos que deu aos secretários (moram na pasta deles)
  const [planos, setPlanos] = useState<Plano[] | null>(null)
  const topo = euTopo(eu)
  useEffect(() => (topo ? escutarPlanos(setPlanos) : undefined), [topo])
  const deFora = useItensFora(planos), itens = deFora.length ? [...daqui, ...deFora] : daqui
  const [fora, setFora] = useState<string[]>([])
  const tirar = (k: string) => setFora((l) => [...l, k])
  if (cobrancasPendentes(itens, eu.id).length) return null
  const chave = (i: Item, em: number) => `${i.id}/${em}`
  const p = perguntasPara(itens, eu.id).filter((i) => !fora.includes(chave(i, i.pergunta!.em)))
  if (p.length) return <Pergunta key={chave(p[0], p[0].pergunta!.em)} item={p[0]} eu={eu} resta={p.length} fechar={() => tirar(chave(p[0], p[0].pergunta!.em))} />
  const a = previasPara(itens, eu.id, lerProjeto).filter((i) => !fora.includes(chave(i, i.previa!.em)))
  if (a.length) return <Previa key={chave(a[0], a[0].previa!.em)} item={a[0]} eu={eu} resta={a.length} ir={ir} fechar={() => tirar(chave(a[0], a[0].previa!.em))} />
  return null
}

function Folha({ id, alto, depois, children }: { id: string; alto: ReactNode; depois: () => void; children: ReactNode }) {
  return createPortal(
    <div className="pp-veu" role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={(e) => { if (e.key === 'Escape') depois() }}>
      <div className="pp-folha"><AltoDaJanela />
        <div className="pp-alto"><span>{alto}</span><button type="button" onClick={depois}>Depois</button></div>
        {children}
      </div>
    </div>, document.body)
}

type Passo = 'inicio' | 'sim' | 'nao' | 'problema'
function Pergunta({ item, eu, resta, fechar }: { item: Item; eu: Membro; resta: number; fechar: () => void }) {
  const p = item.pergunta!, id = useId()
  const [passo, setPasso] = useState<Passo>('inicio')
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState<File[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const enviar = async (r: Parameters<typeof responderPergunta>[2]) => {
    setOcupado(true); setErro('')
    try { await responderPergunta(item, eu, r); fechar() } catch (e) { setErro((e as Error).message || 'Não deu para enviar agora. Tente de novo.'); setOcupado(false) }
  }
  const voltar = () => { setPasso('inicio'); setErro('') }
  const pronto = fotos.length > 0 || texto.trim().length >= MIN_PROVA
  const titulo = passo === 'nao' ? 'Quando fica pronta?' : passo === 'sim' ? 'Conte em uma linha o que foi feito.' : passo === 'problema' ? 'O que está segurando?'
    : p.etapa ? `A etapa ${p.etapa.texto} terminou?` : 'O projeto andou nestes dias?'
  return (
    <Folha id={id} alto={<>{item.titulo}{resta > 1 && ` · 1 de ${resta}`}</>} depois={fechar}>
      <h2 id={id}>{passo === 'nao' && !p.etapa ? 'Quando deve andar?' : titulo}</h2>
      {passo === 'inicio' && <>
        <p>Não há novidade há {dias(p.dias)}. Sua resposta atualiza o projeto na hora.</p>
        <div className="pp-fim pp-tres">
          <button type="button" className="pp-pri" onClick={() => setPasso('sim')}><Icone n="ok" t={22} />{p.etapa ? 'Sim, terminou' : 'Sim, andou'}</button>
          <button type="button" onClick={() => setPasso('nao')}><Icone n="relogio" t={22} />Ainda não</button>
          <button type="button" onClick={() => setPasso('problema')}><Icone n="perigo" t={22} />Tenho um problema</button>
        </div>
      </>}
      {passo === 'nao' && <div className="pp-fim">
        {quandoFica().map((q) => <button type="button" key={q.t} disabled={ocupado} onClick={() => void enviar({ tipo: 'nao', para: q.em })}>{q.t}<small>até {curta(q.em)}</small></button>)}
        <label className="pp-data">Outra data<input type="date" min={isoDoPrazo(Date.now() + 864e5)} disabled={ocupado} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
        {Number.isFinite(diaAs18(texto)) && <button type="button" className="pp-pri" disabled={ocupado} onClick={() => void enviar({ tipo: 'nao', para: diaAs18(texto) })}>Fica pronta em {curta(diaAs18(texto))}</button>}
      </div>}
      {(passo === 'sim' || passo === 'problema') && <>
        <textarea rows={4} maxLength={1000} value={texto} disabled={ocupado} onChange={(e) => setTexto(e.target.value)} aria-labelledby={id} placeholder={passo === 'sim' ? 'Ex.: fiação trocada e testada em todas as salas.' : 'Ex.: o material ainda não chegou.'} />
        <label className="pp-foto"><Icone n="camera" t={20} />{fotos.length ? `${fotos.length} ${fotos.length === 1 ? 'foto escolhida' : 'fotos escolhidas'}` : 'Mandar foto'}
          <input type="file" hidden multiple accept="image/*" disabled={ocupado} onChange={(e) => { setFotos([...fotos, ...Array.from(e.target.files ?? [])].slice(0, 6)); e.target.value = '' }} /></label>
        <div className="pp-fim">
          <button type="button" className="pp-pri" disabled={!pronto || ocupado} aria-busy={ocupado} onClick={() => void enviar({ tipo: passo, texto, fotos })}>{ocupado ? 'Enviando…' : 'Enviar'}</button>
          {!pronto && <small>Escreva uma linha ou mande uma foto.</small>}
        </div>
      </>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {passo !== 'inicio' && <button type="button" className="pp-voltar" disabled={ocupado} onClick={() => { voltar(); setTexto('') }}>Voltar às respostas</button>}
    </Folha>
  )
}

function Previa({ item, eu, resta, ir, fechar }: { item: Item; eu: Membro; resta: number; ir: (h: string) => void; fechar: () => void }) {
  const id = useId(), l = lerProjeto(item), x = { i: item, l, ini: item.plano?.inicio ?? item.criado_em }, fim = fimPrevisto(x)
  const outros = quemFaz(item).filter(([u]) => u !== eu.id).map(([, p]) => p.nome)
  const [texto, setTexto] = useState(() => cobrancaPronta(x))
  const [mudando, setMudando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const fazer = async (f?: () => Promise<unknown>) => {
    setOcupado(true); setErro('')
    try { await f?.() } catch (e) { setErro((e as Error).message || 'Não deu para enviar agora. Tente de novo.'); setOcupado(false); return }
    // a cobrança já saiu: se só a marca de "visto" falhar, a janela fecha do mesmo jeito (não cobra duas vezes)
    await verPrevia(item).catch(() => undefined)
    fechar()
  }
  return (
    <Folha id={id} alto={<><Icone n="perigo" t={18} />Aviso antes do atraso{resta > 1 && ` · 1 de ${resta}`}</>} depois={fechar}>
      <h2 id={id}>{l.feito > 0 ? `${item.titulo} vai atrasar ${dias(l.atraso ?? 0)}.` : `${item.titulo} ainda não começou.`}</h2>
      <p>O prazo é {curta(item.prazo)}.{fim ? ` No ritmo de hoje, termina em ${curta(fim)}.` : ' Ainda não há avanço registrado.'}</p>
      <div className="pp-caixa"><div className="pp-nums"><span>Feito <b>{l.feito}%</b></span><span>Devia estar em {l.previsto}%</span></div>
        <div className="pp-barra" aria-hidden="true"><i style={{ width: `${l.feito}%` }} /><u style={{ left: `${l.previsto}%` }} /></div></div>
      {outros.length > 0 ? <div className="pp-caixa"><small>Cobrança pronta para {outros.join(', ')}</small>
        {mudando ? <textarea autoFocus rows={5} maxLength={500} value={texto} disabled={ocupado} onChange={(e) => setTexto(e.target.value)} aria-label="Texto da cobrança" /> : <p className="pp-cob">{texto}</p>}</div>
        : <p>Ninguém está como responsável por este projeto.</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pp-fim">
        {outros.length > 0 ? <button type="button" className="pp-pri" disabled={ocupado || !texto.trim()} aria-busy={ocupado} onClick={() => void fazer(() => cobrar(item, eu, texto))}><Icone n="enviar" t={20} />{ocupado ? 'Enviando…' : 'Enviar cobrança'}<Ajuda chave="g2-pp-previa" /></button>
          : <button type="button" className="pp-pri" disabled={ocupado} onClick={() => { ir(rotaItem(item)); void fazer() }}><Icone n="pessoa" t={20} />Definir o responsável<Ajuda chave="g2-pp-previa" /></button>}
        <div className="pp-dois">
          {outros.length > 0 && !mudando && <button type="button" disabled={ocupado} onClick={() => setMudando(true)}>Mudar o texto</button>}
          <button type="button" disabled={ocupado} onClick={() => void fazer()}>Só ciente</button>
        </div>
      </div>
    </Folha>
  )
}
