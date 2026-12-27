import { MarcaNoAlto } from './fone/Completa'
import { useEffect, useState } from 'react'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { diaCurto, useLeitura } from '../lib/leituraDado'
import { useMinhasCobrancas, type EstadoCobranca, type MinhaCobranca } from '../lib/cobrancasDado'
import { DeuResultado, OQueAconteceuJunto, Selo } from './LinhaDoTempo'
import { FolhaNumero, type QuemUsa } from './LeituraDado'
import './dados-publicos.css'

/* Modelo C "Placar das cobranças" (dono 23/12): tudo o que a pessoa cobrou a partir de um dado público e no que deu. */
const GRUPOS: [EstadoCobranca, string, string][] = [['melhorou', 'melhorou', 'melhoraram'], ['igual', 'não mudou', 'não mudaram'], ['piorou', 'piorou', 'pioraram'], ['esperando', 'espera dado novo', 'esperam dado novo']]
// o que pede ação vem primeiro; o que ainda espera dado, por último
const ORDEM: Record<EstadoCobranca, number> = { piorou: 0, igual: 1, mudou: 1, melhorou: 2, esperando: 3 }
const grupo = (e: EstadoCobranca) => (e === 'mudou' ? 'igual' : e)

export function MinhasCobrancas({ quem, area, ir, voltar, sair }: { quem: QuemUsa; area: string | null; ir: (h: string) => void; voltar: () => void; sair: () => void }) {
  const todas = useMinhasCobrancas()
  const [filtro, setFiltro] = useState<EstadoCobranca | null>(null)
  const [velhas, setVelhas] = useState(false)
  const [sel, setSel] = useState('')
  const abertas = (todas ?? []).filter((c) => !c.encerrada_em).sort((a, b) => ORDEM[a.r.estado] - ORDEM[b.r.estado]), encerradas = (todas ?? []).filter((c) => c.encerrada_em)
  const conta = (e: EstadoCobranca) => abertas.filter((c) => grupo(c.r.estado) === e).length
  const lista = [...abertas.filter((c) => !filtro || grupo(c.r.estado) === filtro), ...(velhas ? encerradas : [])]
  const atual = lista.find((c) => c.item === sel) ?? lista[0]
  const boas = conta('melhorou'), ruins = conta('piorou'), medidas = abertas.length - conta('esperando')
  return (
    <div className="dp-tela dp-toda dp-unica mc">
      <MarcaNoAlto />
      <header className="dp-cab">
        <button className="dp-bt dp-voltar" onClick={voltar} title="Voltar"><Icone n="voltar" t={19} /><span>Voltar</span></button>
        <div className="dp-cab-t dp-cab-unica"><div className="dp-cab-tx"><b>Minhas cobranças</b><span>Feitas a partir dos dados públicos</span></div></div>
        <div className="dp-cab-analise" />
        <div className="dp-cab-acoes"><button className="dp-bt dp-sair" onClick={sair} title="Sair para o painel"><Icone n="fechar" t={18} /><span>Sair</span></button></div>
      </header>
      {!todas ? <p className="dica">Carregando…</p> : !todas.length ? (
        <><h2 className="mc-t">Você ainda não cobrou nenhum número dos dados públicos.</h2>
          <p className="dica">Abra um dado, toque no número e use "Cobrar". Aqui aparece se ela deu resultado.</p>
          <div className="ld-bts"><button className="ld-bt" onClick={() => ir('#dados')}>Abrir os dados públicos <Ajuda chave="g7-mc-dados" /></button></div></>
      ) : <>
        <h2 className="mc-t">{!abertas.length ? 'Nenhuma cobrança aberta.' : !medidas ? `${abertas.length === 1 ? 'Sua cobrança espera' : `Suas ${abertas.length} cobranças esperam`} dado novo para mostrar o resultado.` : <>{abertas.length === 1 ? (boas ? 'Sua cobrança deu resultado.' : ruins ? '' : 'Sua cobrança ainda não mudou o número.') : `Das suas ${abertas.length} cobranças, ${boas === 0 ? 'nenhuma deu resultado ainda' : boas === 1 ? '1 deu resultado' : `${boas} deram resultado`}.`} {ruins > 0 && <em>{ruins === 1 ? 'Uma piorou e pede nova cobrança.' : `${ruins} pioraram e pedem nova cobrança.`}</em>}</>}</h2>
        <div className="mc-tot">{GRUPOS.map(([e, um, varios]) => { const n = conta(e); return <button key={e} className={n ? e : ''} aria-pressed={filtro === e} disabled={!n && filtro !== e} onClick={() => setFiltro(filtro === e ? null : e)}><b>{n}</b>{n === 1 ? um : varios}</button> })}</div>
        <div className="mc-corpo">
          <div>
            {lista.length > 0 && <div className="ld-c mc-lista">{lista.map((c) => (
              <button key={c.item} className="mc-l" aria-current={c.item === atual?.item} onClick={() => { setSel(c.item); requestAnimationFrame(() => { if (innerWidth <= 960) document.querySelector('.mc-det')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }) }}>
                <span><b>{c.nome}</b><small>{c.quem}, em {diaCurto(c.dia)}{c.encerrada_em ? ' · encerrada' : ''}</small></span>
                <span className="mc-dp">{c.r.de && c.r.para ? <>{c.r.de} para <strong>{c.r.para}</strong></> : c.mostra0}</span>
                <Selo e={c.r.estado} />
              </button>))}</div>}
            {encerradas.length > 0 && <button className="lt-link" onClick={() => setVelhas(!velhas)}>{velhas ? 'Esconder as encerradas' : `Ver as encerradas (${encerradas.length})`}</button>}
          </div>
          {atual && <Detalhe key={atual.item} c={atual} quem={quem} area={area} ir={ir} />}
        </div>
      </>}
    </div>
  )
}

function Detalhe({ c, quem, area, ir }: { c: MinhaCobranca; quem: QuemUsa; area: string | null; ir: (h: string) => void }) {
  const l = useLeitura(c.quadro)
  const [nova, setNova] = useState(false)
  useEffect(() => setNova(false), [c.item])
  const n = l?.numeros.find((x) => x.id === c.numero), q = l?.porque?.[c.numero]
  return (
    <div className="mc-det">
      <DeuResultado c={c} ir={ir} placar cobrar={n ? () => setNova(true) : undefined} />
      {n && q && <OQueAconteceuJunto n={n} q={q} dia={c.dia} />}
      {nova && n && <FolhaNumero cobrando n={n} l={l ?? null} fechar={() => setNova(false)} ctx={{ ...quem, quadro: c.quadro, nomeQuadro: c.nome_quadro ?? '', areaQuadro: c.quadro.startsWith('datasus') ? 'saude' : 'educacao', areaPedido: area, fonte: n.fonte ?? l!.fonte, ir }} />}
    </div>
  )
}
