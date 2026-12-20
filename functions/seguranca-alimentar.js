/*
 * Insegurança alimentar (mapa da gestão, Assistência social, 20/12).
 *  - Estado e Brasil: PNAD Contínua, suplemento de segurança alimentar (SIDRA 9552, anos 2023 e 2024, conferido 20/12):
 *    % de domicílios com segurança alimentar e com insegurança leve, moderada e grave; moradores em cada situação;
 *    urbano e rural; os 27 estados para comparar. A PNAD não sai por cidade.
 *  - Cidade: MI Social do MDS, campo sisan_prop_fam_insan_grave_atualiz_cadun_d (% das famílias do CadÚnico com cadastro
 *    em dia em insegurança alimentar grave; medição de jan/2024, a única publicada até 20/12) e as cidades do estado.
 * Cozinhas solidárias: o MDS não publica a lista em base aberta (conferido 20/12); fica de fora.
 */
const SIDRA = 'https://apisidra.ibge.gov.br/values'
const MISOCIAL = 'https://aplicacoes.mds.gov.br/sagi/servicos/misocial'
const CAMPO_CAD = 'sisan_prop_fam_insan_grave_atualiz_cadun_d'
const CAT = { 109106: 'total', 109098: 'seguranca', 109099: 'inseguranca', 109100: 'leve', 109101: 'moderada', 109102: 'grave' }
const SIT = { 6795: 'total', 1: 'urbana', 2: 'rural' }
const VAR = { 9784: 'pct_domicilios', 162: 'domicilios_mil', 10117: 'pct_moradores', 10114: 'moradores_mil' }
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }

async function pegar(url, buscar, op = {}) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(url, { ...op, signal: AbortSignal.timeout(90000) })
      if (!r.ok) throw new Error(`respondeu ${r.status}`)
      return await r.json()
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** Linhas do SIDRA → { ['N3:27' | 'N1:1' | 'N2:2']: { [ano]: { [situacao]: { [categoria]: { pct_domicilios, ... } } } } } */
function lerSidra(linhas) {
  const out = {}
  for (const l of linhas) {
    const v = Number(l.V)
    const cat = CAT[l.D5C], sit = SIT[l.D4C], vr = VAR[l.D2C]
    if (!cat || !sit || !vr || !Number.isFinite(v)) continue
    const a = (((out[`N${String(l.NC).replace(/^N/, "")}:${l.D1C}`] ||= {})[l.D3C] ||= {})[sit] ||= {})
    ;(a[cat] ||= {})[vr] = v
  }
  return out
}

async function coletarSegurancaAlimentar(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const uf = String(lugar.codigo || '').slice(0, 2)
  const j = await pegar(`${SIDRA}/t/9552/n3/all/n1/all/n2/all/v/9784,162,10117,10114/p/all/c1/all/c12404/all/f/c`, buscar)
  if (!Array.isArray(j) || j.length < 50) throw new Error('o IBGE devolveu a tabela de segurança alimentar vazia')
  const t = lerSidra(j.slice(1))
  const anos = Object.keys(t[`N3:${uf}`] || {}).sort()
  if (!anos.length) throw new Error('a tabela de segurança alimentar não trouxe o estado')
  const ano = anos[anos.length - 1], anterior = anos.length > 1 ? anos[anos.length - 2] : null
  const regiao = String(uf)[0]
  const pega = (cod, a) => (t[cod] && t[cod][a]) || null // cod com o nível: Brasil e Norte têm o mesmo código 1
  const ranking = Object.entries(UF_SIGLA).map(([c, s]) => ({ uf: s, grave: pega(`N3:${c}`, ano)?.total?.grave?.pct_domicilios ?? null, inseguranca: pega(`N3:${c}`, ano)?.total?.inseguranca?.pct_domicilios ?? null }))
    .filter((x) => x.inseguranca != null).sort((a, b) => a.inseguranca - b.inseguranca)
  const estado = { uf: UF_SIGLA[uf], ano: Number(ano), ...pega(`N3:${uf}`, ano), anterior: anterior ? { ano: Number(anterior), ...pega(`N3:${uf}`, anterior) } : null,
    posicao: ranking.findIndex((x) => x.uf === UF_SIGLA[uf]) + 1 || null, estados: ranking.length }
  const out = {
    estado, brasil: pega('N1:1', ano), regiao: pega(`N2:${regiao}`, ano), ranking,
    periodo_rotulo: `${ano} (PNAD Contínua) no estado`,
    fonte: 'IBGE, PNAD Contínua (segurança alimentar)',
  }
  // cidade: % das famílias do CadÚnico em insegurança alimentar grave (MDS)
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    const corpo = (fq) => new URLSearchParams([['q', '*'], ['wt', 'json'], ['rows', '300'], ['sort', 'anomes_s desc'], ['fl', `codigo_ibge,anomes_s,${CAMPO_CAD}`], ...fq.map((f) => ['fq', f])]).toString()
    const post = (fq) => pegar(MISOCIAL, buscar, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: corpo(fq) })
    try {
      const c = await post([`codigo_ibge:${cod6}`, `${CAMPO_CAD}:[* TO *]`])
      const d = ((c.response || {}).docs || [])[0]
      if (d) {
        const todas = await post([`codigo_ibge:${uf}*`, `anomes_s:${d.anomes_s}`, `${CAMPO_CAD}:[* TO *]`])
        const l = ((todas.response || {}).docs || []).filter((x) => String(x.codigo_ibge).length === 6).map((x) => ({ c: String(x.codigo_ibge), v: Number(x[CAMPO_CAD]) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => a.v - b.v)
        out.cidade_cadunico = { grave_pct: Number(d[CAMPO_CAD]), mes: String(d.anomes_s), posicao: l.findIndex((x) => x.c === cod6) + 1 || null, cidades: l.length,
          media_estado: l.length ? Math.round((l.reduce((s, x) => s + x.v, 0) / l.length) * 10) / 10 : null }
        out.periodo_rotulo += `; ${String(d.anomes_s).slice(4)}/${String(d.anomes_s).slice(0, 4)} (CadÚnico) na cidade`
      }
    } catch { /* o MI Social fora do ar não derruba a parte do estado */ }
    out.aviso = 'A PNAD não sai por cidade: os números grandes são do estado. Na cidade, o MDS mediu uma vez (jan/2024) as famílias do CadÚnico em insegurança grave.'
  }
  return out
}

module.exports = { coletarSegurancaAlimentar, lerSidra }
