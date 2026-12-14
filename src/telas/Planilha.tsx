import { useEffect, useRef, useState } from 'react'
import { arquivoXlsx, nomePlanilha, TIPO_XLSX, type DadosPlanilha } from '../lib/planilha'
import type { DadosRelatorio } from './Relatorio'
import './planilha.css'

/*
 * Sugestão 12 (14/12): baixar o relatório em planilha (.xlsx) para abrir no Excel, no Google Planilhas ou no Numbers.
 * O arquivo é montado assim que o relatório abre (e de novo quando o período muda), então o toque entrega na hora.
 * No celular abre a folha de compartilhar do sistema (Salvar em Arquivos, abrir no Excel, mandar no WhatsApp);
 * no computador baixa direto.
 */

export type Entregar = (arq: File) => Promise<'ok' | 'cancelou'>

export const entregarDeVerdade: Entregar = async (arq) => {
  const toque = matchMedia('(pointer: coarse)').matches
  if (toque && navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq], title: arq.name }); return 'ok' }
    catch (e) { if ((e as DOMException)?.name === 'AbortError') return 'cancelou' }
  }
  const url = URL.createObjectURL(arq)
  const a = document.createElement('a')
  a.href = url; a.download = arq.name; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'ok'
}

/** monta o arquivo em segundo plano; devolve null enquanto prepara */
function useArquivo(d: DadosPlanilha | null): File | null {
  const [arq, setArq] = useState<File | null>(null)
  const chave = d ? JSON.stringify(d) : ''
  useEffect(() => {
    if (!d) { setArq(null); return }
    let vivo = true
    setArq(null)
    void arquivoXlsx(d).then((b) => { if (vivo) setArq(new File([b as BlobPart], nomePlanilha(d.titulo, d.geradoEm), { type: TIPO_XLSX })) })
    return () => { vivo = false }
  }, [chave])
  return arq
}

type Estado = 'preparando' | 'pronto' | 'feito'
function useBaixar(d: DadosPlanilha | null, entregar: Entregar) {
  const arq = useArquivo(d)
  const [feito, setFeito] = useState(false)
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(t.current), [])
  const estado: Estado = !arq ? 'preparando' : feito ? 'feito' : 'pronto'
  const baixar = () => {
    if (!arq) return
    void entregar(arq).then((r) => { if (r === 'ok') { setFeito(true); clearTimeout(t.current); t.current = setTimeout(() => setFeito(false), 2600) } })
  }
  return { estado, baixar, arq }
}

function IconePlanilha({ t = 18 }: { t?: number }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M3.5 9h17M3.5 14.5h17M9.5 9v11.5" /></svg>
}
function IconeOk({ t = 18 }: { t?: number }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="pl-risco" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
}
const Girando = () => <span className="pl-gira" aria-hidden="true" />

/** terceiro botão da barra do relatório, entre Salvar PDF e WhatsApp (opção A, escolhida pelo dono em 14/12) */
export function BotaoPlanilha({ dados, entregar = entregarDeVerdade }: { dados: DadosPlanilha | null; entregar?: Entregar }) {
  const { estado, baixar } = useBaixar(dados, entregar)
  if (!dados) return null
  return (
    <button className={'pl-a' + (estado === 'feito' ? ' feito' : '')} onClick={baixar} title="Baixar em planilha para o Excel, Google Planilhas ou Numbers" disabled={estado === 'preparando'} aria-busy={estado === 'preparando'}>
      {estado === 'preparando' ? <Girando /> : estado === 'feito' ? <IconeOk /> : <IconePlanilha />}
      <span aria-live="polite">{estado === 'feito' ? 'Planilha pronta' : 'Planilha'}</span>
    </button>
  )
}

/** o relatório da tela vira planilha: as tabelas viram abas; relatório só com retrato da tela não tem planilha */
export function paraPlanilha(d: DadosRelatorio, periodo: string, quem: string, agora = Date.now()): DadosPlanilha | null {
  const tabelas = d.secoes.filter((s) => s.colunas.length).map((s) => ({ titulo: s.titulo, colunas: s.colunas, linhas: s.linhas }))
  if (!tabelas.length) return null
  return { titulo: d.titulo, sub: d.sub, periodo, geradoEm: agora, quem: quem || undefined, numeros: d.numeros.map((n) => ({ rotulo: n.rotulo, valor: n.valor })), tabelas }
}
