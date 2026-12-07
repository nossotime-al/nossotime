import { useEffect, useState, type CSSProperties } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from '../lib/firebase'
import { CATALOGO, indicesDe, type ModeloFormulario, type Resposta } from '../lib/formulariosCatalogo'
import { BotaoRelatorio } from './Relatorio'
import './outros-dados.css'

/*
 * B3-04 (dono 07/12): "Outros dados" dentro do cartão da Inspeção, no painel do Secretário.
 * Mostra o que os formulários das equipes produzem (busca ativa, dengue, obra, CRAS...). Sem cartão mãe próprio por enquanto.
 */
const DIAS = [7, 30, 90] as const

export function OutrosDados() {
  const [rs, setRs] = useState<Record<string, Record<string, Resposta>> | null>(null)
  const [proprios, setProprios] = useState<ModeloFormulario[]>([])
  const [dias, setDias] = useState<(typeof DIAS)[number]>(30)
  const [erro, setErro] = useState(false)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/formularios_respostas`), (s) => setRs((s.val() ?? {}) as Record<string, Record<string, Resposta>>), () => setErro(true)), [])
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/formularios_modelos`), (s) => {
    setProprios(Object.entries((s.val() ?? {}) as Record<string, ModeloFormulario>).map(([id, f]) => ({ ...f, id })))
  }, () => undefined), [])
  if (erro) return <p className="dica">Sem permissão para ver os formulários deste órgão.</p>
  if (!rs) return <p className="dica">Carregando…</p>
  const desde = Date.now() - dias * 864e5
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const modelos = [...CATALOGO, ...proprios]
  const blocos = Object.entries(rs).map(([id, porId]) => {
    const f = modelos.find((m) => m.id === id)
    const todas = Object.values(porId ?? {})
    const periodo = todas.filter((r) => r.em >= desde)
    return f ? { f, periodo, hoje: todas.filter((r) => r.em >= hoje.getTime()).length, fora: periodo.filter((r) => r.entrada?.fora).length, pessoas: new Set(periodo.map((r) => r.por)).size } : null
  }).filter((x): x is NonNullable<typeof x> => !!x && x.periodo.length > 0).sort((a, b) => b.periodo.length - a.periodo.length)

  return (
    <div className="outros-dados">
      <div className="od-dias">{DIAS.map((d) => <button key={d} type="button" className={d === dias ? 'on' : ''} onClick={() => setDias(d)}>{d} dias</button>)}</div>
      {!blocos.length && <p className="fx-vazio">Nenhum formulário enviado nos últimos {dias} dias.<small>Os formulários são liberados para cada pessoa no Time ADM.</small></p>}
      {blocos.map(({ f, periodo, hoje: h, fora, pessoas }) => (
        <div key={f.id} className="od-form" style={{ '--fc': f.cor } as CSSProperties}>
          <h3>{f.nome}</h3>
          <p className="od-num"><b>{periodo.length}</b> enviados · <b>{h}</b> hoje · <b>{pessoas}</b> {pessoas === 1 ? 'pessoa' : 'pessoas'}{fora ? <> · <b className="alerta">{fora}</b> fora da unidade</> : null}</p>
          <ul>{indicesDe(f, periodo).map((i) => <li key={i.pergunta.id} className={i.ruim ? 'alerta' : ''}><span>{i.pergunta.texto}</span><b>{i.texto}</b></li>)}</ul>
        </div>
      ))}
      {blocos.length > 0 && <BotaoRelatorio semPeriodo gerar={() => ({
        titulo: 'Outros dados · formulários das equipes', sub: `Últimos ${dias} dias`,
        numeros: blocos.slice(0, 4).map((b) => ({ rotulo: b.f.nome, valor: b.periodo.length, cor: b.f.cor })),
        secoes: blocos.map((b) => ({ titulo: b.f.nome, colunas: ['Item', 'Resultado'], linhas: [['Enviados', b.periodo.length], ['Pessoas', b.pessoas], ['Fora da unidade', b.fora], ...indicesDe(b.f, b.periodo).map((i) => [i.pergunta.texto, i.texto] as [string, string])] })),
      })} />}
    </div>
  )
}
