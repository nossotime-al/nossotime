/*
 * Conferência das páginas de dados (dono 16/12: "do 4 ao 18, todos com dados, todas as atualizações em dia").
 * Só LÊ o banco. Para cada cliente de verdade e cada página de dados (quadro), mostra cada fonte: quando coletou,
 * se tem erro, quantas coletas seguidas falharam e quantos números com valor ela tem. O registro só mostra contagens.
 * Uso: node functions/conferir-paginas.js   (precisa do segredo FIREBASE_CONTA)
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { QUADROS, FONTES, instituicaoDe } = require('./coleta')
let referenciaDe = null
try { referenciaDe = require('/tmp/referente.js').referenciaDe } catch { /* sem a tela compilada */ }
const META = new Set(['coletado_em', 'tentativa_em', 'erro', 'falhas_seguidas', 'falhou_desde', 'nome', 'local_nome', 'local_codigo', 'fonte'])
function contar(v, prof = 0) {
  if (v == null) return 0
  if (typeof v === 'number') return v !== 0 ? 1 : 0
  if (typeof v !== 'object') return 0
  let n = 0
  for (const [k, x] of Object.entries(v)) if (!(prof === 0 && META.has(k))) n += contar(x, prof + 1)
  return n
}
const PAG = ['datasus', 'datasus2', 'vigitel', 'srag', 'farmacia', 'denguebairros', 'samu', 'remedios', 'saudebairro', 'educacao', 'educmerenda', 'aprendizagem', 'enem', 'vaar', 'gastoaluno', 'cargadocente', 'assistencia', 'convivencia', 'direitos', 'disque100', 'ivs', 'fome', 'beneficios', 'atendsuas', 'socioeducativo', 'conselhotutelar', 'seguranca', 'cvli', 'presidios', 'homicidios', 'guarda', 'anuario', 'armas', 'emendas', 'emendaspix', 'transferencias', 'convenios', 'propostas', 'programas', 'fundoafundo', 'royalties', 'repasses', 'siconfi', 'arrecadacao', 'impostoscomp', 'icms', 'dividaativa', 'despesaestado', 'cauc', 'contasmandato', 'servidores', 'empregospublicos', 'ifgf', 'previdencia', 'compras', 'sancoes', 'transparencia', 'ouvidoria', 'obras', 'chuva', 'risco', 'seca', 'queimadas', 'mapbiomas', 'frota', 'transito', 'rodovias', 'acidentes', 'leiseca', 'favelas', 'moradia', 'mcmv', 'saneamento', 'aguaesgoto', 'agua', 'praias', 'lixo', 'cultura', 'rouanet', 'patrimonio', 'esporte', 'agro', 'paa', 'credito', 'precosagro', 'zarc', 'pesca', 'emprego', 'desemprego', 'empresas', 'empresascnpj', 'abertura', 'exportacoes', 'aeroporto', 'internet', 'energia', 'turismo', 'ibge', 'ips', 'idsc', 'bairros', 'estruturabairro', 'pix', 'raioxbairro'] // mesma ordem das páginas por assunto (dono 16/12)
const dia = (t) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-')
;(async () => {
  const clientes = Object.values((await admin.database().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo)
  const insts = [...new Set(clientes.map(instituicaoDe))].filter((i) => !/teste/.test(i))
  const interv = Object.fromEntries(FONTES.map((f) => [f.id, f.intervaloDias || 1]))
  for (const inst of insts) {
    const ind = (await admin.database().ref(`instituicoes_extensoes/${inst}/indicadores`).get()).val() || {}
    // 23/12: a explicação do número (functions/leitura.js), só contagens: quadro com dado coletado e sem leitura aparece pelo nome
    const lei = (await admin.database().ref(`instituicoes_extensoes/${inst}/indicadores_leitura`).get()).val() || {}, { LEITURAS } = require('./leitura')
    const sem = Object.entries(LEITURAS).filter(([q, x]) => !lei[q] && x.fontes.some((f) => ind[f] && ind[f].coletado_em)).map(([q]) => q)
    const lidos = Object.entries(lei).filter(([q]) => LEITURAS[q]), ns = lidos.flatMap(([, l]) => Object.values(l.numeros || {}))
    console.log(`${inst} LEITURA: ${lidos.length} quadros, ${ns.length} números, ${ns.filter((n) => n.curta).length} com seta ou frase, ${ns.filter((n) => n.compara).length} com comparação; mais antiga ${dia(Math.min(...lidos.map(([, l]) => l.em)))}; com dado e sem leitura: ${sem.join(', ') || 'nenhum'}; lista de hoje: ${Object.values((lei.resumo || {}).itens || {}).map((i) => i.quadro).join(', ')}`)
    console.log(`\n=== ${inst} ===`)
    PAG.forEach((q, i) => {
      console.log(`-- página ${i + 4}: ${q}`)
      for (const f of QUADROS[q]) {
        const d = ind[f] || {}
        const idade = d.coletado_em ? ((Date.now() - d.coletado_em) / 864e5).toFixed(1) : '-'
        const atraso = d.coletado_em && (Date.now() - d.coletado_em) / 864e5 > interv[f] + 1.5 ? ' ATRASADA' : ''
        const extras = Object.keys(ind).filter((k) => k.startsWith(f + '_')).map((k) => `${k}:${contar(ind[k])}`).join(' ')
        const per = {}
        const olhar = (o, pre) => { for (const [k, v] of Object.entries(o || {})) if (/ano|mes|periodo|competencia|semana|ate|^de_|rotulo|dia/.test(k) && (typeof v !== 'object' || v === null || (v && !Array.isArray(v) && Object.keys(v).length <= 4))) per[pre + k] = v }
        olhar(d, ''); olhar(d.ultimo, 'ultimo.'); olhar(d.periodo, 'periodo.')
        if (referenciaDe) console.log(`   ${f} TELA: Referente a ${referenciaDe(d) ?? '(sem período)'} · ${d.local_nome ?? '(sem lugar)'}`)
        if (f === 'pni' && d.cobertura) console.log(`   pni COBERTURA ano ${d.ano} até mês ${d.ate_mes} lidos ${JSON.stringify(d.meses_lidos)} base ${d.base_alvo} ${JSON.stringify(d.populacao_alvo)} · ` + Object.values(d.cobertura).map((c) => `${c.nome}: ${c.doses} doses = ${c.cobertura}%`).join(' | '))
        if (f === 'pni' && Array.isArray(d.vacinas)) console.log('   pni NOMES ' + d.vacinas.filter((v) => /bcg|febre|amarela|hepat|\bfa\b|vfa|hep/i.test(v.nome)).map((v) => `${v.nome}: ${(v.doses || []).map((x) => `${x.dose}=${x.n}`).join(',')}`).join(' | ').slice(0, 1500))
        if (process.env.PERIODOS === '1') console.log(`   ${f} PERÍODO ${JSON.stringify(per).slice(0, 500)}`)
        const resumo = contar(d) && contar(d) <= 40 ? ' · ' + JSON.stringify(d, (k, v) => (META.has(k) && k !== 'erro' ? undefined : typeof v === 'string' && v.length > 60 ? v.slice(0, 60) + '…' : v)).slice(0, 900) : ''
        console.log(`   ${f.padEnd(24)} coletou ${dia(d.coletado_em)} (${idade} d, a cada ${interv[f]} d)${atraso} · números ${contar(d)} · chaves [${Object.keys(d).filter((k) => !META.has(k)).slice(0, 12).join(',')}]${d.erro ? ' · ERRO: ' + String(d.erro).slice(0, 160) : ''}${d.falhas_seguidas ? ' · seguidas ' + d.falhas_seguidas : ''}${extras ? ' · ' + extras : ''}${resumo}`)
      }
    })
  }
  process.exit(0)
})().catch((x) => { console.error(x); process.exit(1) })
