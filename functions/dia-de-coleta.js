/*
 * Dias em que a coleta dos dados públicos e o pente-fino rodam. Dono 28/12: "Retire finais de semana e feriados da coleta e só
 * funciona de segunda a sexta quando não há feriado" e "já programa contando os feriados... 2028, a mesma coisa, 29 e assim por diante".
 *
 * Os feriados são calculados para qualquer ano: os de data fixa pela lista e os que mudam (Carnaval, Paixão, Corpus Christi)
 * pela Páscoa. Lista conferida com o decreto 10.234/2025 da Prefeitura de Maceió (feriados nacionais, de Alagoas e de Maceió).
 * Ponto facultativo (Cinzas, Quinta-feira Santa, Dia do Servidor, 24 e 31/12) não é feriado: a coleta roda. Só a segunda e a
 * terça de Carnaval entram junto dos feriados. Feriado novo em lei: pôr em FIXOS aqui e em src/lib/diaDeColeta.ts.
 * Exceção (dono 28/12: "manter as do tempo de segunda a domingo, independente do feriado"): a chuva e os alertas da Defesa Civil
 * (chuva_defesa_civil) rodam todos os dias às 6h; nos dias sem coleta a rotina do Google liga só essa fonte.
 * Uso na rotina do Google: node dia-de-coleta.js → "SIM" ou "NAO motivo".
 */
const DIA = 864e5, FUSO = 3 * 3600e3
const FIXOS = {
  '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '06-24': 'São João',
  '06-29': 'São Pedro e Marechal Floriano', '08-27': 'Nossa Senhora dos Prazeres', '09-07': 'Independência',
  '09-16': 'Emancipação de Alagoas', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República',
  '11-20': 'Consciência Negra', '11-30': 'Dia do Evangélico', '12-08': 'Nossa Senhora da Conceição', '12-25': 'Natal',
}
/** Dias contados a partir do domingo de Páscoa. */
const MOVEIS = { '-48': 'Carnaval', '-47': 'Carnaval', '-2': 'Sexta-feira da Paixão', 60: 'Corpus Christi' }

/** Domingo de Páscoa (conta de Meeus, calendário gregoriano), em ms UTC. */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1)
}
/** Meia-noite do dia de Maceió, guardada como se fosse UTC. */
const diaDe = (agora) => Math.floor((agora - FUSO) / DIA) * DIA
function feriadoDoDia(dia) {
  const d = new Date(dia)
  return FIXOS[d.toISOString().slice(5, 10)] || MOVEIS[Math.round((dia - pascoa(d.getUTCFullYear())) / DIA)] || ''
}
/** Por que a coleta não roda neste dia ('' = roda). */
function semColeta(agora = Date.now()) {
  const dia = diaDe(agora), sem = new Date(dia).getUTCDay()
  return sem === 0 || sem === 6 ? 'fim de semana' : feriadoDoDia(dia) && `feriado: ${feriadoDoDia(dia)}`
}
const temColeta = (agora = Date.now()) => !semColeta(agora)
/** Primeiro dia de coleta desta semana, a partir do dia da semana pedido (1 = segunda). Feriado empurra para o dia seguinte. */
function primeiroDesde(diaDaSemana, agora = Date.now()) {
  const hoje = new Date(diaDe(agora)).getUTCDay()
  if (hoje < diaDaSemana || !temColeta(agora)) return false
  for (let s = diaDaSemana; s < hoje; s++) if (temColeta(agora - (hoje - s) * DIA)) return false
  return true
}
/** Tempo entre duas horas sem contar os dias inteiros em que a coleta não roda (para o vigia não dar alarme falso na segunda). */
function tempoDeColeta(de, ate) {
  let t = ate - de
  for (let d = diaDe(de) + DIA; d < diaDe(ate); d += DIA) if (!temColeta(d + FUSO)) t -= DIA
  return t
}

module.exports = { FIXOS, MOVEIS, pascoa, semColeta, temColeta, primeiroDesde, tempoDeColeta }

if (require.main === module) { const m = semColeta(); console.log(m ? `NAO ${m}` : 'SIM') }
