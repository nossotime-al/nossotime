import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { nomeDoPdf, pdfDaFolha } from '../lib/pdfDaFolha'
import { entregarArquivo } from '../lib/entregarArquivo'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Titulo } from '../ui'
import { Ajuda } from './Ajuda'
import { faixa, ranquear, type Faixa } from '../lib/indice'
import type { Membro } from '../lib/modelo'

type Linha = { org: string; nome: string; nota: number; total: number; resolvidosNoPrazo: number; pendentesVencidos: number }

const ROTULO: Record<Faixa, string> = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }
const COR: Record<Faixa, string> = { otima: '#4ade80', boa: '#60a5fa', media: '#fbbf24', atencao: '#f87171' }

/** Ranking do mês, opção 2 (cartões com barra de progresso). Lê instituicoes_extensoes/{inst}/indices_mensais/{periodo}. */
export function RankingMes({ eu, periodo }: { eu: Membro; periodo: string }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  useEffect(() => {
    return onValue(ref(db, `instituicoes_extensoes/${INST}/indices_mensais/${periodo}`), (snap) => {
      const v = (snap.val() ?? {}) as Record<string, { nota: number | null; total: number; resolvidosNoPrazo: number; pendentesVencidos: number }>
      const lista = Object.entries(v)
        .filter(([, x]) => x.nota != null)
        .map(([org, x]) => ({ org, nome: org, nota: x.nota as number, total: x.total, resolvidosNoPrazo: x.resolvidosNoPrazo, pendentesVencidos: x.pendentesVencidos }))
      setLinhas(ranquear(lista))
    })
  }, [periodo])

  const tela = useRef<HTMLDivElement>(null)
  const [gerando, setGerando] = useState(false)
  const gerarPdf = async () => {
    if (!tela.current || gerando) return
    setGerando(true)
    try { await entregarArquivo(await pdfDaFolha(tela.current, `Ranking do mês ${periodo}`), nomeDoPdf(`Ranking do mês ${periodo}`), 'application/pdf') }
    catch (e) { console.error(e) } finally { setGerando(false) }
  }
  return (
    <div className="rm-tela" ref={tela}>
      <Titulo sobre={eu.nome} titulo="Ranking do mês" />
      <div className="rm-per">{periodo} · Secretarias</div>
      {/* dono 15/12: PDF de verdade com quem gerou nas bordas (a impressão do aparelho fica bloqueada) */}
      <button className="btn-sec no-print rm-pdf" data-html2canvas-ignore="true" disabled={gerando} onClick={() => void gerarPdf()}>{gerando ? 'Gerando…' : 'Gerar PDF'}<Ajuda chave="relatorio" /></button>
      {linhas.length === 0 && <div className="cartao"><p>Ainda não há fechamento deste mês.</p></div>}
      <div className="rm-lista">
      {linhas.map((l, i) => {
        const f = faixa(l.nota)
        return (
          <div key={l.org} className={'cartao rm-linha rm-' + f} data-pos={i + 1} style={{ '--f': COR[f] } as CSSProperties}>
            <div className="rm-topo">
              <span className="rm-nome"><i className="rm-pos">{i + 1}º</i> {l.nome}</span>
              <span className="rm-nota">{Math.round(l.nota)}</span>
            </div>
            <div className="rm-trilho">
              <i style={{ width: `${Math.min(100, l.nota)}%` }} />
            </div>
            <div className="rm-rod">
              <span className="rm-faixa">{ROTULO[f]}</span>
              <span>{l.total} demandas · {l.resolvidosNoPrazo} no prazo</span>
            </div>
          </div>
        )
      })}
      </div>
    </div>
  )
}
