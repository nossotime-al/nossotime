import { usePalavras } from '../lib/area'
import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from '../lib/firebase'
import { toque } from '../lib/toque'
import { abrirFilme, filmeDaVistoria, type Cena, type VisitaCompleta } from '../lib/filmeVistoria'
import { corNota, indice, notaDe } from '../lib/notaVistoria'
import { useCartaoLimpo } from '../lib/cartaoLimpo'
import { CartaoQueAbre } from './banco/Abrir'
import { Lista, listaAberta, Nums } from './banco/cartoes'
import { BotaoRelatorio, fotosDasVistorias } from './Relatorio'

/*
 * Visitas de Inspeção do Time em Campo no painel do Nosso Time (Diretriz v15):
 * ranking das escolas (última inspeção de cada uma) e os ambientes péssimos. Só leitura.
 */
type Vis = VisitaCompleta & { _id: string }

const dataBR = (d: string) => d.split('-').reverse().join('/')

export function InspecaoResumo({ premium }: { premium?: boolean }) {
  const w = usePalavras(), limpo = useCartaoLimpo()
  const [vs, setVs] = useState<Vis[] | null>(null)
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [erro, setErro] = useState(false)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/inspecoes`), (s) => setVs(Object.entries((s.val() ?? {}) as Record<string, Vis>).map(([k, v]) => ({ ...v, _id: k }))), () => setErro(true)), [])
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/unidades`), (s) => {
    const m: Record<string, string> = {}
    for (const [k, u] of Object.entries((s.val() ?? {}) as Record<string, { name?: string }>)) m[k] = u?.name ?? ''
    setNomes(m)
  }, () => { /* sem nomes: mostra o número */ }), [])
  if (erro || !vs) return null
  const feitas = vs.filter((v) => v.status === 'completed')
  // última inspeção de cada escola
  const ultima = new Map<number, Vis>()
  for (const v of feitas) { const u = ultima.get(v.unit_id); if (!u || v.inspected_on > u.inspected_on) ultima.set(v.unit_id, v) }
  const conta = (v: Vis) => {
    const r = v.rooms ?? []
    const pess = r.length ? r.filter((a) => a.situacao === 'Péssimo').length : (v.summary?.imediatas ?? 0)
    return { pess, pontos: indice(v) }
  }
  const nome = (id: number) => nomes[String(id)] || `${w.Singular} ${id}`
  const ranking = [...ultima.values()].map((v) => ({ v, ...conta(v) })).sort((a, b) => b.pontos - a.pontos || b.pess - a.pess)
  const piores = ranking.filter((x) => x.pontos > 0).slice(0, premium ? 10 : 5)
  const pessimos = [...ultima.values()].flatMap((v) => (v.rooms ?? []).filter((a) => a.situacao === 'Péssimo').map((a) => ({ v, escola: nome(v.unit_id), amb: a.name, cat: a.categoria_problema ?? '', em: v.inspected_on })))
  // dono 24/12: as fotos abrem aqui mesmo, em tela cheia, sem sair para o Time em Campo
  const ver = (titulo: string, l: Vis[], v?: Vis, cena?: (c: Cena) => boolean) => abrirFilme({ titulo, filmes: l.map((x) => filmeDaVistoria(x, { org: ORG, id: x._id, nome: nome(x.unit_id) })), chave: v && `${ORG}|${v._id}`, cena })
  const doRanking = ranking.map((x) => x.v), comPessimo = doRanking.filter((v) => v.rooms?.some((a) => a.situacao === 'Péssimo')), abertas = vs.filter((v) => v.status === 'draft')
  const verPessimos = () => ver('Ambientes péssimos', comPessimo, undefined, (c) => c.situacao === 'Péssimo')
  const totalPess = ranking.reduce((n, x) => n + x.pess, 0)
  const visitas = [...feitas].sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
  const relatorio = <BotaoRelatorio semPeriodo gerar={() => ({
        fotos: fotosDasVistorias(doRanking.map((x) => filmeDaVistoria(x, { org: ORG, id: x._id, nome: nome(x.unit_id) }))),
        titulo: `Inspeção ${w.das}`, sub: `Pela última visita de cada ${w.Singular.toLowerCase()}`,
        numeros: [{ rotulo: `${w.Plural} inspecionad${w.area === 'infraestrutura' ? 'os' : 'as'}`, valor: ultima.size, cor: 'azul' }, { rotulo: 'Visitas concluídas', valor: feitas.length, cor: 'verde' }, { rotulo: 'Ambientes péssimos', valor: totalPess, cor: 'vermelho' }, { rotulo: 'Em andamento', valor: vs.filter((v) => v.status === 'draft').length, cor: 'ouro' }],
        secoes: [
          { titulo: 'Ranking (pior primeiro)', colunas: [w.Singular, 'Última visita', 'Péssimos', 'Índice'], linhas: ranking.map(({ v, pess, pontos }) => [nome(v.unit_id), dataBR(v.inspected_on), pess, pontos]), barra: 3 },
          { titulo: 'Ambientes péssimos', colunas: [w.Singular, 'Ambiente', 'Problema', 'Visita'], linhas: pessimos.map((p) => [p.escola, p.amb, p.cat || '-', dataBR(p.em)]) },
        ],
      })} />
  // dono 24/12 15h05: "poluição zero". Três números e as três piores; o resto abre no toque
  const unidades = ranking.map(({ v, pess, pontos }) => ({ t: nome(v.unit_id), s: [dataBR(v.inspected_on), pess ? `${pess} ambiente${pess > 1 ? 's péssimos' : ' péssimo'}` : ''].filter(Boolean).join(' · '), d: notaDe(pontos), c: corNota(pontos), f: () => ver(`Ranking: ${w.plural}`, doRanking, v) }))
  const numeros = [
    { v: ultima.size, r: w.plural, c: 'azul', q: `${w.Plural} que já tiveram inspeção.`, l: [], vazio: 'Nenhuma inspeção concluída ainda.', f: ultima.size ? () => ver(`Ranking: ${w.plural}`, doRanking) : undefined },
    { v: feitas.length, r: 'visitas', c: 'verde', q: 'Visitas de inspeção concluídas.', l: [], vazio: 'Nenhuma visita concluída ainda.', f: feitas.length ? () => ver('Visitas concluídas', visitas) : undefined },
    { v: totalPess, r: 'ambientes péssimos', c: totalPess ? 'verm' : 'verde', q: `Ambientes péssimos na última visita de cada ${w.Singular.toLowerCase()}.`, l: [], vazio: 'Nenhum ambiente péssimo.', f: comPessimo.length ? verPessimos : undefined },
  ]
  const andando = { v: abertas.length, r: 'em andamento', c: 'ouro', q: 'Inspeções começadas e ainda não concluídas.', l: [], vazio: 'Nenhuma inspeção em andamento.', f: abertas.length ? () => ver('Em andamento', abertas) : undefined }
  const lista = <Lista vazio="Nenhuma inspeção concluída ainda." nome={w.plural} l={unidades} />
  const abre = { titulo: `Inspeção ${w.das}`, texto: `Da pior para a melhor, pela última visita de cada ${w.Singular.toLowerCase()}.`, lista: listaAberta, cheio: <><Nums l={[...numeros, andando]} />{lista}{relatorio}</> }
  if (limpo) return <CartaoQueAbre classe="bloco bk no-estilo" {...abre}><h2>{abre.titulo}</h2><div className="bk-corpo"><Nums l={numeros} />{lista}</div></CartaoQueAbre>
  return (
    <CartaoQueAbre classe="bloco no-estilo" {...abre}>
      <h2>Time em Campo · Inspeção {w.das}</h2>
      <div className="kpis">
        <a className="kpi azul" {...toque(() => ver(`Ranking: ${w.plural}`, doRanking))}><span>{w.Plural} inspecionad{w.area === 'infraestrutura' ? 'os' : 'as'}</span><b>{ultima.size}</b></a>
        <a className="kpi verde" {...toque(() => ver('Visitas concluídas', visitas))}><span>Visitas concluídas</span><b>{feitas.length}</b></a>
        <a className="kpi vermelho" {...toque(() => verPessimos())}><span>Ambientes péssimos</span><b>{totalPess}</b></a>
        <a className="kpi ouro" {...toque(() => ver('Em andamento', abertas))}><span>Em andamento</span><b>{vs.filter((v) => v.status === 'draft').length}</b></a>
      </div>
      {!feitas.length && <p className="fx-vazio">Nenhuma inspeção concluída ainda.</p>}
      {piores.length > 0 && (<><h3>Ranking: {w.plural} em pior situação</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Péssimos</th><th>Índice</th></tr></thead>
          <tbody>{piores.map(({ v, pess, pontos }) => <tr key={v.unit_id} className="clicavel" data-t={pess ? 'verm' : pontos > 20 ? 'ouro' : 'verde'} onClick={() => ver(`Ranking: ${w.plural}`, doRanking, v)}><td>{nome(v.unit_id)}<small className="sub"> · {dataBR(v.inspected_on)}</small></td><td className={pess ? 'alerta' : ''}>{pess}</td><td>{pontos}</td></tr>)}</tbody></table>
        <p className="dica">Índice de 0 (tudo bom) a 100 (tudo péssimo), pela última visita de cada {w.Singular.toLowerCase()}.</p></>)}
      {pessimos.length > 0 && (<><h3>🚨 Ambientes péssimos (resolver primeiro)</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Ambiente</th><th>Problema</th></tr></thead>
          <tbody>{pessimos.slice(0, premium ? 30 : 8).map((p, i) => <tr key={i} className="clicavel" data-t="verm" onClick={() => ver('Ambientes péssimos', comPessimo, p.v, (c) => c.situacao === 'Péssimo' && c.ambiente === p.amb)}><td>{p.escola}</td><td>{p.amb}</td><td>{p.cat || '—'}</td></tr>)}</tbody></table>
        {pessimos.length > (premium ? 30 : 8) && <p className="dica">E mais {pessimos.length - (premium ? 30 : 8)} no Time em Campo.</p>}</>)}
      {relatorio}
    </CartaoQueAbre>
  )
}
