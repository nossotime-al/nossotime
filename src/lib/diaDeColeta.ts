/*
 * Dias em que a coleta roda: segunda a sexta sem feriado (dono 28/12). Mesma conta de functions/dia-de-coleta.js, para a tela
 * dizer a próxima tentativa certa; functions/testar-dia-de-coleta.js confere que as duas dão igual.
 */
const DIA = 864e5
const FIXOS = ['01-01', '04-21', '05-01', '06-24', '06-29', '08-27', '09-07', '09-16', '10-12', '11-02', '11-15', '11-20', '11-30', '12-08', '12-25']
const MOVEIS = [-48, -47, -2, 60]

function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1)
}
export function temColeta(agora: number) {
  const dia = Math.floor((agora - 3 * 3600e3) / DIA) * DIA, d = new Date(dia), sem = d.getUTCDay()
  return sem !== 0 && sem !== 6 && !FIXOS.includes(d.toISOString().slice(5, 10)) && !MOVEIS.includes(Math.round((dia - pascoa(d.getUTCFullYear())) / DIA))
}
/** Próxima coleta automática: 6h de Maceió (9h UTC) do próximo dia de coleta, depois da hora dada. todoDia = o tempo, que roda até no feriado. */
export function proximaColeta(depois: number, todoDia = false) {
  const d = new Date(depois)
  let alvo = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 9)
  while (alvo <= depois || (!todoDia && !temColeta(alvo))) alvo += DIA
  return alvo
}
