import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { get, onValue, ref } from 'firebase/database'
import { db, noInst, ORG } from '../lib/firebase'
import { indicesDe, modeloDe, respostaRuim, type ModeloFormulario, type Resposta } from '../lib/formulariosCatalogo'
import { abrirFilme, filmeDoFormulario } from '../lib/filmeVistoria'
import { useCartaoLimpo } from '../lib/cartaoLimpo'
import { BotaoRelatorio } from './Relatorio'
import './outros-dados.css'

/*
 * Cartão mãe "Time em Campo" (dono 07/12, Modelo A: faixas por formulário). Substitui a aba "Outros dados".
 * Mostra o que os formulários das equipes produzem (busca ativa, dengue, obra, CRAS...): visitas do mês, quantas deram
 * "ruim" e a barra vermelha. Secretário: só a secretaria dele. Prefeito, Governador e Gabinete: todas as secretarias.
 * Tocar abre a tela cheia (#campo): índices, lista com a foto de entrada com carimbo e o mapa dos pontos visitados.
 */
type Linha = Resposta & { org: string }
type Bloco = { f: ModeloFormulario; rs: Linha[]; ruins: number }

/** Visita com problema = alguma resposta marcada como "ruim" ou foto de entrada fora da unidade. */
const temProblema = (f: ModeloFormulario, r: Resposta) => f.perguntas.some((p) => respostaRuim(p, r.r?.[p.id])) || !!r.entrada?.fora

/** Respostas e modelos de um ou de todos os órgãos da instituição. */
function useCampo(todas: boolean) {
  const [orgs, setOrgs] = useState<string[] | null>(todas ? null : [ORG])
  const [rs, setRs] = useState<Record<string, Record<string, Record<string, Resposta>>>>({})
  const [mods, setMods] = useState<Record<string, ModeloFormulario[]>>({})
  useEffect(() => {
    if (!todas) { setOrgs([ORG]); return }
    void get(noInst('config', 'orgaos')).then((s) => setOrgs(Object.keys(s.val() ?? {}).filter((o) => o !== ORG))).catch(() => setOrgs([]))
  }, [todas])
  useEffect(() => {
    if (!orgs) return
    const fim = orgs.flatMap((o) => [
      onValue(ref(db, `orgaos/${o}/formularios_respostas`), (s) => setRs((x) => ({ ...x, [o]: (s.val() ?? {}) as Record<string, Record<string, Resposta>> })), () => undefined),
      onValue(ref(db, `orgaos/${o}/formularios_modelos`), (s) => setMods((x) => ({ ...x, [o]: Object.entries((s.val() ?? {}) as Record<string, ModeloFormulario>).map(([id, f]) => ({ ...f, id })) })), () => undefined),
    ])
    return () => fim.forEach((f) => f())
  }, [orgs])
  return { pronto: orgs !== null, rs, mods }
}

function juntar(rs: ReturnType<typeof useCampo>['rs'], mods: ReturnType<typeof useCampo>['mods'], desde: number): Bloco[] {
  const porForm = new Map<string, Bloco>()
  for (const [org, forms] of Object.entries(rs)) {
    for (const [id, porId] of Object.entries(forms ?? {})) {
      const f = modeloDe(id, mods[org] ?? [])
      if (!f) continue
      const lista = Object.values(porId ?? {}).filter((r) => r && r.em >= desde).map((r) => ({ ...r, org }))
      if (!lista.length) continue
      const b = porForm.get(id) ?? { f, rs: [], ruins: 0 }
      b.rs.push(...lista); b.ruins += lista.filter((r) => temProblema(f, r)).length
      porForm.set(id, b)
    }
  }
  return [...porForm.values()].sort((a, b) => b.ruins / b.rs.length - a.ruins / a.rs.length || b.rs.length - a.rs.length)
}
const inicioMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const MES = () => new Date().toLocaleDateString('pt-BR', { month: 'long' })

/** Cartão do painel (Modelo A). */
export function CartaoTimeEmCampo({ todas, ir }: { todas: boolean; ir: (h: string) => void }) {
  const { pronto, rs, mods } = useCampo(todas), limpo = useCartaoLimpo()
  const blocos = useMemo(() => juntar(rs, mods, inicioMes()), [rs, mods])
  return (
    <section className="bloco tc-cartao no-estilo" data-abre="" onClick={(e) => { if (!(e.target as Element).closest(limpo ? 'button' : 'button, h2')) ir('#campo') }}>
      <div className="tc-topo"><h2>Time em Campo</h2><span>{MES()}</span></div>
      {!pronto && <p className="dica">Carregando…</p>}
      {pronto && !blocos.length && <p className="fx-vazio">Nenhum formulário enviado neste mês.<small>Os formulários são liberados para cada pessoa no Time ADM.</small></p>}
      {blocos.slice(0, limpo ? 3 : 5).map(({ f, rs: l, ruins }) => (
        <button key={f.id} type="button" className="tc-faixa" style={{ '--fc': f.cor } as CSSProperties} onClick={() => ir('#campo/' + f.id)}>
          <b>{f.nome}</b>
          <em>{limpo ? `${ruins} de ${l.length} com problema` : <>{l.length} {l.length === 1 ? 'visita' : 'visitas'} · {ruins} com problema ({pct(ruins, l.length)}%)</>}</em>
          <span className="tc-barra"><i style={{ width: `${pct(ruins, l.length)}%` }} /></span>
        </button>
      ))}
      <button type="button" className={limpo ? 'bk-tudo' : 'tc-ver'} onClick={() => ir('#campo')}>{limpo ? 'Ver tudo' : 'Ver tudo em tela cheia'}</button>
    </section>
  )
}

/* ------------------------------------------------------------------ mapa simples (OpenStreetMap), sem biblioteca */
const lon2x = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z * 256
const lat2y = (lat: number, z: number) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z * 256 }
export function Mapa({ pontos, vazio = 'Nenhuma visita com GPS no período.' }: { pontos: { lat: number; lng: number; ruim: boolean; titulo: string }[]; vazio?: string }) {
  const L = 640, A = 320
  if (!pontos.length) return <p className="dica">{vazio}</p>
  const lats = pontos.map((p) => p.lat), lngs = pontos.map((p) => p.lng)
  let z = 17
  while (z > 3 && (lon2x(Math.max(...lngs), z) - lon2x(Math.min(...lngs), z) > L - 60 || lat2y(Math.min(...lats), z) - lat2y(Math.max(...lats), z) > A - 60)) z--
  const cx = (lon2x(Math.max(...lngs), z) + lon2x(Math.min(...lngs), z)) / 2, cy = (lat2y(Math.max(...lats), z) + lat2y(Math.min(...lats), z)) / 2
  const x0 = cx - L / 2, y0 = cy - A / 2
  const tiles: { x: number; y: number }[] = []
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + L) / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + A) / 256); ty++) tiles.push({ x: tx, y: ty })
  return (
    <div className="tc-mapa">
      <div className="tc-mapa-in" style={{ width: L, height: A }}>
        {tiles.map((t) => <img key={t.x + '-' + t.y} alt="" loading="lazy" src={`https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`} style={{ left: t.x * 256 - x0, top: t.y * 256 - y0 }} />)}
        {pontos.map((p, i) => <i key={i} title={p.titulo} className={p.ruim ? 'ruim' : ''} style={{ left: lon2x(p.lng, z) - x0, top: lat2y(p.lat, z) - y0 }} />)}
      </div>
      <small className="tc-osm">© OpenStreetMap</small>
    </div>
  )
}

const DIAS = [7, 30, 90] as const
const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Tela cheia (#campo ou #campo/{formulario}). */
export function TimeEmCampoTela({ todas, form, ir, nomes }: { todas: boolean; form?: string; ir: (h: string) => void; nomes: Record<string, string> }) {
  const { pronto, rs, mods } = useCampo(todas)
  const [dias, setDias] = useState<(typeof DIAS)[number]>(30)
  const todos = useMemo(() => juntar(rs, mods, Date.now() - dias * 864e5), [rs, mods, dias])
  const blocos = form ? todos.filter((b) => b.f.id === form) : todos
  const linhas = blocos.flatMap((b) => b.rs.map((r) => ({ r, f: b.f, ruim: temProblema(b.f, r) }))).sort((a, b) => b.r.em - a.r.em)
  const verFotos = (r: Linha) => abrirFilme({ titulo: 'Últimas visitas', filmes: linhas.slice(0, 60).map((x) => filmeDoFormulario(x.f, x.r, { org: x.r.org, sub: todas ? nomes[x.r.org] : '' })), chave: `${r.org}|${r.form}|${r.id}` })
  const pontos = linhas.map(({ r, f, ruim }) => ({ lat: r.entrada?.lat ?? r.lat ?? NaN, lng: r.entrada?.lng ?? r.lng ?? NaN, ruim, titulo: `${f.nome} · ${r.entrada?.endereco ?? r.endereco ?? ''}` })).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  return (
    <div className="tela tc-tela">
      <div className="tc-cab">
        <button type="button" className="quieto" onClick={() => ir('#painel/2')}>Voltar</button>
        <h1>Time em Campo{form && blocos[0] ? ` · ${blocos[0].f.nome}` : ''}</h1>
        <div className="od-dias">{DIAS.map((d) => <button key={d} type="button" className={d === dias ? 'on' : ''} onClick={() => setDias(d)}>{d} dias</button>)}</div>
      </div>
      {form && <button type="button" className="link" onClick={() => ir('#campo')}>Ver todos os formulários</button>}
      {!pronto && <p className="dica">Carregando…</p>}
      {pronto && !blocos.length && <p className="fx-vazio">Nenhum formulário enviado nos últimos {dias} dias.</p>}
      {blocos.length > 0 && <>
        <div className="tc-grade">
          {blocos.map(({ f, rs: l, ruins }) => (
            <div key={f.id} className="od-form tc-indice" style={{ '--fc': f.cor } as CSSProperties}>
              <h3>{f.nome}</h3>
              <p className="od-num"><b>{l.length}</b> visitas · <b className={ruins ? 'alerta' : ''}>{ruins}</b> com problema ({pct(ruins, l.length)}%) · <b>{new Set(l.map((r) => r.por)).size}</b> técnicos{todas ? <> · {new Set(l.map((r) => r.org)).size} secretaria(s)</> : null}</p>
              <ul>{indicesDe(f, l).map((i) => <li key={i.pergunta.id} className={i.ruim ? 'alerta' : ''}><span>{i.pergunta.texto}</span><b>{i.texto}</b></li>)}</ul>
            </div>
          ))}
        </div>
        <h2 className="tc-sub">Mapa das visitas</h2>
        <Mapa pontos={pontos} />
        <h2 className="tc-sub">Últimas visitas</h2>
        <div className="tc-lista">
          {linhas.slice(0, 60).map(({ r, f, ruim }) => (
            <div key={r.org + r.id} className={'tc-visita' + (ruim ? ' ruim' : '')} style={{ '--fc': f.cor } as CSSProperties}>
              {r.entrada?.foto?.url ? <a href={r.entrada.foto.url} title="Ver as fotos em tela cheia" onClick={(e) => { e.preventDefault(); verFotos(r) }}><img src={r.entrada.foto.url} alt={`Foto de entrada · ${f.nome}`} loading="lazy" /></a> : <span className="tc-semfoto" />}
              <span>
                <b>{f.nome}</b>
                <small>{quando(r.em)} · {r.por_nome ?? 'técnico'}{todas && nomes[r.org] ? ` · ${nomes[r.org]}` : ''}</small>
                <small>{r.entrada?.endereco ?? r.endereco ?? r.unidade_nome ?? 'sem endereço'}{r.entrada?.fora ? ' · fora da unidade' : ''}</small>
                {ruim && <em>com problema</em>}
              </span>
            </div>
          ))}
        </div>
        <BotaoRelatorio semPeriodo gerar={() => ({
          titulo: 'Time em Campo · formulários das equipes', sub: `Últimos ${dias} dias`,
          numeros: blocos.slice(0, 4).map((b) => ({ rotulo: b.f.nome, valor: b.rs.length, cor: b.f.cor })),
          secoes: blocos.map((b) => ({ titulo: b.f.nome, colunas: ['Item', 'Resultado'], linhas: [['Visitas', b.rs.length], ['Com problema', `${b.ruins} (${pct(b.ruins, b.rs.length)}%)`], ['Técnicos', new Set(b.rs.map((r) => r.por)).size], ...indicesDe(b.f, b.rs).map((i) => [i.pergunta.texto, i.texto] as [string, string])] })),
        })} />
      </>}
    </div>
  )
}
