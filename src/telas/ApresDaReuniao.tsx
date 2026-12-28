/*
 * A apresentação própria de cada reunião da meta (dono 28/12): montar, mudar tudo (texto, número, itens, ordem, tirar, acrescentar) e o
 * histórico das reuniões dentro da gestão do projeto, cada uma com a apresentação dela. As contas ficam em src/lib/apresReuniao.ts.
 */
import { lazy, Suspense, useState } from 'react'
import { Icone } from '../icones'
import { guardarTelas, mexeNaApres, NOME_TELA, primeiraDaMeta, daMeta, telasDe, type TelaReuniao } from '../lib/apresReuniao'
import { guardarApres, montarApres } from '../lib/dados'
import { dataLonga } from '../lib/dataLonga'
import { MODELO_PADRAO, type DadosSlides } from '../lib/slidesReuniao'
import type { Membro, Reuniao } from '../lib/modelo'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { Janela } from './EtapaDoTime'
import './apres-da-reuniao.css'

const ApresReuniao = lazy(() => import('./ApresReuniao').then((m) => ({ default: m.ApresReuniao })))
const VAZIA: Record<'texto' | 'lista' | 'numero', TelaReuniao> = { texto: { tipo: 'texto', t: '', b: '' }, lista: { tipo: 'lista', t: '', l: [''] }, numero: { tipo: 'numero', t: '', v: '', b: '' } }

export function EditarApres({ r, eu, fechar, refazer }: { r: Reuniao; eu: Membro; fechar: () => void; /** o Nosso Time escreve de novo com o que há hoje */ refazer: () => Promise<unknown> }) {
  const { ocupado, executar, Mensagens } = useAcao(), [l, setL] = useState(() => telasDe(r.apresentacao)), [aberta, setAberta] = useState<number | null>(0), [refaz, setRefaz] = useState(false)
  const muda = (k: number, x: Partial<TelaReuniao>) => setL(l.map((y, i) => (i === k ? { ...y, ...x } : y))), troca = (k: number, n: number) => { const c = [...l]; [c[k], c[k + n]] = [c[k + n], c[k]]; setL(c); setAberta(null) }
  return (
    <Janela titulo="Mudar a apresentação" fechar={fechar}>
      <ol className="ar-telas">{l.map((x, k) => <li key={k} className={aberta === k ? 'on' : ''}>
        <div className="ar-cab"><button type="button" className="ar-abre" aria-expanded={aberta === k} onClick={() => setAberta(aberta === k ? null : k)}><small>Tela {k + 1}, {NOME_TELA[x.tipo].toLowerCase()}</small><b>{x.t || 'Sem título'}</b></button>
          <button type="button" className="ar-i" aria-label={`Subir a tela ${k + 1}`} disabled={!k} onClick={() => troca(k, -1)}><Icone n="seta-cima" t={17} /></button><button type="button" className="ar-i" aria-label={`Descer a tela ${k + 1}`} disabled={k === l.length - 1} onClick={() => troca(k, 1)}><Icone n="seta-baixo" t={17} /></button><button type="button" className="ar-i" aria-label={`Tirar a tela ${k + 1}`} onClick={() => { setL(l.filter((_, i) => i !== k)); setAberta(null) }}><Icone n="lixo" t={17} /></button></div>
        {aberta === k && <div className="ar-campos">
          <label className="ep-campo">Título<input value={x.t} maxLength={140} onChange={(e) => muda(k, { t: e.target.value })} /></label>
          {x.tipo === 'numero' && <label className="ep-campo">Número<input value={x.v ?? ''} maxLength={24} onChange={(e) => muda(k, { v: e.target.value })} /></label>}
          {x.tipo === 'lista' && <label className="ep-campo">Itens, um por linha<textarea rows={5} value={(x.l ?? []).join('\n')} onChange={(e) => muda(k, { l: e.target.value.split('\n') })} /></label>}
          <label className="ep-campo">{x.tipo === 'lista' ? 'Frase embaixo do título, se quiser' : 'Texto'}<textarea rows={3} maxLength={500} value={x.b ?? ''} onChange={(e) => muda(k, { b: e.target.value })} /></label>
        </div>}
      </li>)}</ol>
      <div className="ar-mais"><span>Pôr uma tela</span>{(['texto', 'lista', 'numero'] as const).map((t) => <button key={t} type="button" onClick={() => { setL([...l, { ...VAZIA[t] }]); setAberta(l.length) }}><Icone n="mais" t={15} />{NOME_TELA[t]}</button>)}</div>
      <Mensagens />
      <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !l.some((x) => x.t.trim())} aria-busy={ocupado} onClick={() => void executar(async () => { await guardarApres(r, eu, guardarTelas(l), { mudou: true }); fechar() })}>{ocupado ? 'Guardando…' : 'Guardar'}<Ajuda chave="g9-apres-guardar" /></button>
        <button type="button" className="ep-link" disabled={ocupado} onClick={() => (refaz ? void executar(async () => { await refazer(); fechar() }) : setRefaz(true))}>{refaz ? 'O que você mudou sai. Escrever de novo mesmo?' : 'Escrever de novo'}</button></div>
    </Janela>
  )
}

/** Tudo o que já se reuniu para a meta, dentro da gestão do projeto: cada reunião com a sua apresentação e a sua ata. */
export function ReunioesDaMeta({ reunioes, pid, eu, ir }: { reunioes: Reuniao[]; pid?: string; eu: Membro; ir: (h: string) => void }) {
  const l = daMeta(reunioes, pid), agora = Date.now(), { ocupado, executar, Mensagens } = useAcao(), [ver, setVer] = useState(''), [qual, setQual] = useState(''), [tudo, setTudo] = useState(false), r = l.find((x) => x.id === ver)
  if (!pid) return null
  const d: DadosSlides | null = r ? { quando: r.quando, assunto: r.assunto, apres: r.apresentacao, encerrada: true, preenche: r.ata_de?.nome, pauta: Object.values(r.assuntos ?? {}).filter((a) => a?.t).map((a) => ({ t: a.t!, ponto: a.ponto, quem: a.quem })) } : null
  return (
    <section className="ar-hist" aria-label="Reuniões e apresentações">
      <h3>Reuniões e apresentações</h3>
      {!l.length ? <p>Nenhuma reunião marcada para esta meta ainda.</p> : <ol>{(tudo ? l : l.slice(0, 5)).map((x) => { const tem = telasDe(x.apresentacao).length, foi = x.status === 'encerrada' || x.quando < agora; return (
        <li key={x.id} className={foi ? 'foi' : ''}>
          <div><b>{dataLonga(x.quando)}</b><small>{x.status === 'encerrada' ? 'Encerrada' : foi ? 'Já passou' : 'Marcada'}{primeiraDaMeta(x, l, agora) ? ', primeira reunião da meta' : ''}{x.ata?.texto ? ', com ata' : ''}</small>{x.ata?.texto && <p>{x.ata.texto.replace(/\s+/g, ' ').slice(0, 160)}{x.ata.texto.length > 160 ? '…' : ''}</p>}</div>
          <span>{tem ? <button type="button" className="ep-bt" onClick={() => setVer(x.id)}><Icone n="tv" t={17} />Ver a apresentação<Ajuda chave="g9-apres-ver" /></button>
            : mexeNaApres(x, eu) && <button type="button" className="ep-bt" disabled={ocupado} aria-busy={ocupado && qual === x.id} onClick={() => { setQual(x.id); void executar(async () => { await montarApres(x, eu, l); setVer(x.id) }) }}><Icone n="tv" t={17} />{ocupado && qual === x.id ? 'Montando…' : 'Montar a apresentação'}</button>}
            <button type="button" className="ep-link" onClick={() => ir('#reuniao/' + x.id)}>Abrir a reunião</button></span>
        </li>) })}</ol>}
      {l.length > 5 && <button type="button" className="ep-link" onClick={() => setTudo(!tudo)}>{tudo ? 'Ver só as últimas' : `Ver as ${l.length} reuniões`}</button>}
      <Mensagens />
      {r && d && telasDe(r.apresentacao).length > 0 && <Suspense fallback={null}><ApresReuniao d={d} so={false} modelo={r.apres || MODELO_PADRAO} mudarModelo={() => undefined} fechar={() => setVer('')} /></Suspense>}
    </section>
  )
}
