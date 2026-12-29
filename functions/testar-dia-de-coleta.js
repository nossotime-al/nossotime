/*
 * Travas dos dias de coleta (dia-de-coleta.js, dono 28/12: "só funciona de segunda a sexta quando não há feriado", todo ano).
 * Sem banco e sem internet. Rodar: node functions/testar-dia-de-coleta.js (o GitHub roda em travas-dados.yml).
 */
process.env.FIREBASE_CONFIG ||= JSON.stringify({ databaseURL: 'https://exemplo.firebaseio.com', projectId: 'exemplo' })
// as travas do GitHub rodam sem instalar os pacotes do servidor: pacote que falta vira peça vazia
const Module = require('module'), carregar = Module._load
Module._load = function (pedido, ...resto) {
  try { return carregar.call(this, pedido, ...resto) } catch (x) {
    if (x.code !== 'MODULE_NOT_FOUND' || /^[./]/.test(pedido)) throw x
    return new Proxy(function () { return {} }, { get: (o, k) => (k === 'apps' ? [] : () => ({})) })
  }
}
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')
const D = require('./dia-de-coleta'), H = 3600e3
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
const as = (dia, h = 6, m = 0) => Date.parse(`${dia}T00:00:00Z`) + (h + 3) * H + m * 60e3 // hora de Maceió
const feriadosDe = (ano) => { const l = []; for (let t = as(`${ano}-01-01`, 12); new Date(t).getUTCFullYear() === ano; t += 24 * H) if (/^feriado/.test(D.semColeta(t)) || D.semColeta(t) === 'fim de semana') l.push(new Date(t).toISOString().slice(0, 10)); return l }

// 1. a virada de 2026: roda até quinta 31/12, para na sexta 1º/1 e no fim de semana, volta segunda 4/1
assert.deepStrictEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((d) => D.temColeta(as(d))), [true, true, true, true, false, false, false, true])
assert.strictEqual(D.temColeta(as('2027-01-03', 23, 59)), false, 'domingo à noite em Maceió já é segunda em Londres, mas ainda é domingo')
// 2. os que mudam de data, conferidos no calendário de cada ano
const moveis = { 2026: ['02-16', '02-17', '04-03', '06-04'], 2027: ['02-08', '02-09', '03-26', '05-27'], 2028: ['02-28', '02-29', '04-14', '06-15'], 2029: ['02-12', '02-13', '03-30', '05-31'], 2030: ['03-04', '03-05', '04-19', '06-20'] }
for (const [ano, ds] of Object.entries(moveis)) for (const d of ds) assert.match(D.semColeta(as(`${ano}-${d}`)), /^feriado: (Carnaval|Sexta-feira da Paixão|Corpus Christi)$/, `${ano}-${d}`)
// 3. feriados e pontos facultativos do decreto 10.234/2025 de Maceió (ano de 2026)
for (const d of ['01-01', '04-03', '04-21', '05-01', '06-04', '06-24', '06-29', '08-27', '09-07', '09-16', '10-12', '11-02', '11-20', '11-30', '12-08', '12-25']) assert.match(D.semColeta(as(`2026-${d}`)), /^feriado/, d)
for (const d of ['02-18', '04-02', '10-28', '12-24', '12-31']) assert.strictEqual(D.semColeta(as(`2026-${d}`)), '', `${d} é ponto facultativo: roda`)
// 4. a tela faz a mesma conta (20 anos, dia por dia)
const ts = ler('src/lib/diaDeColeta.ts').replace(/export function/g, 'function').replace(/\b(ano|agora|depois): number/g, '$1')
const T = new Function(`${ts}; return { temColeta, proximaColeta }`)()
for (let t = as('2026-01-01'); t < as('2046-01-01'); t += 24 * H) assert.strictEqual(T.temColeta(t), D.temColeta(t), new Date(t).toISOString())
assert.strictEqual(T.proximaColeta(as('2026-12-31', 6, 10)), as('2027-01-04'), 'falhou na quinta 31/12: a próxima tentativa é segunda 4/1')
assert.strictEqual(T.proximaColeta(as('2026-12-29', 6, 10)), as('2026-12-30'))
assert.strictEqual(T.proximaColeta(as('2026-12-31', 6, 10), true), as('2027-01-01'), 'o tempo tenta de novo no dia seguinte, até no feriado')
// 5. o que era do domingo (nutrição, municípios) vai para o primeiro dia de coleta da semana, uma vez só
const dias = (de, n, f) => Array.from({ length: n }, (_, i) => f(as(de) + i * 24 * H))
assert.deepStrictEqual(dias('2027-01-03', 7, (t) => D.primeiroDesde(1, t)), [false, true, false, false, false, false, false])
assert.deepStrictEqual(dias('2027-02-07', 7, (t) => D.primeiroDesde(1, t)), [false, false, false, true, false, false, false], 'Carnaval: fica para a quarta')
// 6. os vigias não dão alarme falso no fim de semana nem na segunda de manhã, e continuam avisando em dia útil
const { conferir } = require('./vigia-coleta'), { decidir } = require('./coleta-recuperar'), P = require('./pente-fino-vigia-rodada')
const st = (em, agora) => ({ rotina_google: agora, por_onde: { 'google-sao-paulo': { em } }, ultima_rodada: { em, onde: 'google-sao-paulo' } })
const quinta = as('2026-12-31', 6, 30)
for (let t = as('2027-01-01', 0); t < as('2027-01-04', 7); t += H) {
  assert.deepStrictEqual(conferir(st(quinta, t), t), [], `vigia avisou em ${new Date(t).toISOString()}`)
  assert.strictEqual(decidir(st(quinta, t), t).disparar, t >= as('2027-01-04', 7), 'recuperar não liga a coleta no feriado')
  assert.strictEqual(P.decidirRodada(as('2026-12-31', 20, 20), null, t).disparar, false, `pente-fino pedido em ${new Date(t).toISOString()}`)
}
const seg = as('2027-01-04', 8, 25)
assert.ok(conferir(st(quinta, seg), seg).some((p) => p.titulo === 'Coleta das 6h não rodou'), 'segunda sem coleta: avisa')
assert.strictEqual(decidir(st(quinta, seg), seg).disparar, true)
assert.strictEqual(P.decidirRodada(as('2026-12-31', 20, 20), null, seg).disparar, true, 'segunda sem a rodada das 6h: pede')
assert.strictEqual(P.pedirPorLeitura(as('2027-01-02', 10), as('2026-12-31', 20, 20), 0, as('2027-01-02', 11)).disparar, false, 'leitura do computador no sábado espera a segunda')
// 7. a rotina do Google: roda o pedaço de verdade, com o dia trocado, e vê o que ela dispara
const rotina = ler('gcp/rotina.sh'), ini = rotina.indexOf('DIA_COLETA=$('), fim = rotina.indexOf('\nfi\n\nGASTO=')
assert.ok(ini > 0 && fim > ini, 'a rotina tem que olhar o dia antes de ligar a coleta')
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'dia-')), nada = ['pente-fino-vigia-rodada.js', 'pente-fino-conferir-rodar.js', 'coleta-recuperar.js']
fs.mkdirSync(path.join(pasta, 'functions')); for (const n of nada) fs.writeFileSync(path.join(pasta, 'functions', n), 'console.log("DISPARAR")')
const tempo = rotina.match(/^tempo\(\) \{.*\}$/m)[0]
const rodar = (resposta, hora, semJob = false) => {
  fs.writeFileSync(path.join(pasta, 'functions/dia-de-coleta.js'), resposta)
  const sh = `HORA=${hora}; disparar() { ${semJob ? '[ $1 = pente-fino-sp ] && return 44; ' : ''}echo "LIGOU $1 $(echo "$3" | grep -o 'chuva_[a-z_]*')"; }; ${tempo}; pente_fino() { echo "LIGOU pente-fino"; }\n${rotina.slice(ini, fim).replaceAll('/tmp/', `${pasta}/`)}`
  return execFileSync('bash', ['-c', `${sh}\ntrue`], { cwd: pasta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
}
for (const h of ['07', '13', '20']) assert.doesNotMatch(rodar('console.log("NAO feriado: Natal")', h), /LIGOU/, `feriado às ${h}h não liga nada`)
// a exceção do dono: o tempo roda todo dia às 6h, sozinho, no job pequeno; se ele não existir, no da coleta, só com essa fonte
assert.deepStrictEqual(rodar('console.log("NAO feriado: Natal")', '06').match(/LIGOU.*/g), ['LIGOU pente-fino-sp chuva_defesa_civil'])
assert.deepStrictEqual(rodar('console.log("NAO feriado: Natal")', '06', true).match(/LIGOU.*/g), ['LIGOU coleta-dados-sp chuva_defesa_civil'])
// 29/12 (dono: "finais de semana tbm até concluir tudo, somente esse que vai ler de 2020 pra cá"; "Todo dia, até terminar"; "terminar tudo dia 5 de janeiro"): às 8h e às 16h, só os diários antigos, e só enquanto falta
const diarios = rotina.match(/^antigos\(\) \{.*\}$/m)[0], linha = rotina.match(/^case "\$HORA" in 08\|16\) antigos;; esac$/m)
assert.ok(linha && linha.index < ini && linha.index > rotina.indexOf('if [ "$MODO" = auto ]'), 'os diários antigos rodam todo dia, fora do pedaço que olha o dia')
const lerAntigos = (hora, resposta) => {
  fs.writeFileSync(path.join(pasta, 'functions/diarios-antigos.js'), `console.log("${resposta}")`)
  const sh = `HORA=${hora}; disparar() { echo "LIGOU $1 $(echo "$3" | grep -o 'diarios_[a-z]*')"; }; ${diarios}\n${linha[0]}`
  return (execFileSync('bash', ['-c', `${sh.replaceAll('/tmp/', `${pasta}/`)}\ntrue`], { cwd: pasta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).match(/LIGOU.*/g) || []).join()
}
for (const h of ['08', '16']) assert.strictEqual(lerAntigos(h, 'DISPARAR'), 'LIGOU pente-fino-sp diarios_antigos')
assert.strictEqual(lerAntigos('08', 'concluídos') + lerAntigos('13', 'DISPARAR'), '', 'concluiu: não liga mais; e só às 8h e às 16h')
assert.ok(/= "diarios_antigos" \]; then node diarios-antigos\.js; exit/.test(ler('functions/coleta-sp.sh')), 'o job só lê os antigos, sem a coleta e sem o pente-fino')
assert.ok(require('./coleta').FONTES.some((f) => f.id === 'chuva_defesa_civil' &&!f.intervaloDias), 'a fonte do tempo existe e não espera dias')
assert.match(ler('functions/coleta-rodar.js'), /const soRobo = !instPedida && [^\n]*FONTES\.some/, 'fonte pedida sem cliente roda sozinha, sem a coleta inteira')
assert.match(rodar('console.log("SIM")', '06'), /LIGOU coleta-dados-sp/); assert.match(rodar('console.log("SIM")', '13'), /LIGOU pente-fino/)
assert.match(rodar('throw new Error("quebrou")', '06'), /LIGOU coleta-dados-sp/, 'se a conta do dia quebrar, a coleta roda')
fs.rmSync(pasta, { recursive: true })
assert.strictEqual((rotina.match(/disparar coleta-dados-sp|pente_fino$|pente_fino;;/gm) || []).length, (rotina.slice(ini, fim).match(/disparar coleta-dados-sp|pente_fino$|pente_fino;;/gm) || []).length + 2, 'nada liga a coleta fora do pedaço que olha o dia (de fora, só as próprias funções pente_fino e tempo)')
// 8. a reserva do GitHub também para
assert.match(ler('.github/workflows/coleta-dados.yml'), /cron: '0 10 \* \* 1-5'/)
const saida = (() => { const r = ler('functions/coleta-rodar.js'); return r.indexOf('if (semColeta())') > r.indexOf("RESERVA === '1'") && r.indexOf('if (semColeta())') < r.indexOf('tempoDeColeta(u.em') })()
assert.ok(saida, 'a reserva olha o dia antes de pedir a coleta')
if (process.argv.includes('--lista')) for (const a of [2027, 2028, 2029]) console.log(a, feriadosDe(a).filter((d) => ![0, 6].includes(new Date(d).getUTCDay())).join(' '))
console.log('Dias de coleta: tudo certo.')
