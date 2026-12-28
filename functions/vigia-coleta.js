/*
 * Vigia da coleta (dono 15/12). Motivo: a rodada do Google ficou 20 horas parada e ninguém percebeu até a reserva do
 * GitHub entrar às 7h. Roda de hora em hora no GitHub (.github/workflows/vigia-coleta.yml, repositório público: não
 * gasta minutos pagos) e confere no banco, em coleta_status:
 *  1. rotina_google: a rotina de hora em hora do Google (gcp/rotina.sh) bate o ponto toda hora. 2 horas sem bater = aviso
 *     (sem ela a coleta das 6h nem começa);
 *  2. por_onde/google-sao-paulo: a coleta principal das 6h de Maceió. Às 8h, se ainda não rodou hoje = aviso;
 *  3. ultima_rodada: nenhuma coleta (nem a reserva do GitHub) em 26 horas = aviso;
 *  4. em_andamento: coleta que começou e não terminou em 2 horas (passou do limite de 75 minutos) = aviso.
 * Cada problema avisa uma vez só (vigia_avisado/{chave}); avisa de novo só se acontecer outra vez.
 * O aviso vai pelo mesmo caminho dos outros robôs (dono-aviso.js): celular do dono e WhatsApp quando a conta dele
 * tiver celular cadastrado. Não muda nenhum dado da coleta.
 */
const H = 3600e3
const TZ = 'America/Maceio'
const { temColeta, tempoDeColeta } = require('./dia-de-coleta')
const hora = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
/** Meia-noite de hoje em Maceió (UTC-3, sem horário de verão). */
const inicioDoDia = (agora) => { const d = new Date(agora - 3 * H); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + 3 * H }
const diaDe = (agora) => new Date(agora - 3 * H).toISOString().slice(0, 10)

/**
 * Confere o estado e devolve os problemas novos (os já avisados ficam de fora).
 * @param {object} st  coleta_status do banco: { rotina_google, por_onde: { 'google-sao-paulo': {em} }, ultima_rodada: {em, onde}, em_andamento: {em, onde}, vigia_avisado }
 * @returns {{ chave: string, titulo: string, texto: string }[]}
 */
function conferir(st, agora = Date.now()) {
  st = st || {}
  const ja = st.vigia_avisado || {}
  const out = []
  const novo = (chave, titulo, texto) => { if (!ja[chave]) out.push({ chave, titulo, texto }) }

  // 1. rotina do Google parada
  const batida = Number(st.rotina_google) || 0
  if (batida && agora - batida > 2 * H) {
    novo(`rotina-${batida}`, 'Robôs do Google parados', `A rotina de hora em hora do Google não roda desde ${hora(batida)}. Sem ela a coleta das 6h não começa e as cobranças não são reenviadas. A reserva do GitHub faz a coleta às 7h, mas sem os sites que só abrem do Brasil (vacinação, nutrição e portal de Alagoas).`)
  }

  // 2. coleta principal das 6h não rodou hoje (confere a partir das 8h)
  const hoje = inicioDoDia(agora)
  const google = Number(st.por_onde && st.por_onde['google-sao-paulo'] && st.por_onde['google-sao-paulo'].em) || 0
  const util = temColeta(agora) // 28/12 (dono): fim de semana e feriado não têm coleta, então não falta nada
  if (util && agora >= hoje + 8 * H && google < hoje + 5 * H) {
    novo(`google-${diaDe(agora)}`, 'Coleta das 6h não rodou', `A coleta principal de dados públicos (Google, São Paulo) não rodou hoje até as 8h${google ? `; a última foi em ${hora(google)}` : ''}. Os quadros continuam com os últimos dados bons.`)
  }

  // 3. nenhuma coleta em 26 horas (nem a reserva)
  const ultima = Number(st.ultima_rodada && st.ultima_rodada.em) || 0
  if (util && ultima && tempoDeColeta(ultima, agora) > 26 * H) {
    novo(`nenhuma-${ultima}`, 'Nenhuma coleta de dados em 26 horas', `Nem a coleta do Google nem a reserva do GitHub rodaram desde ${hora(ultima)}. Os quadros continuam com os últimos dados bons.`)
  }

  // 4. começou e não terminou
  const andamento = st.em_andamento && Number(st.em_andamento.em)
  if (andamento && agora - andamento > 2 * H) {
    const onde = st.em_andamento.onde === 'github' ? 'reserva do GitHub' : 'Google'
    novo(`travada-${andamento}`, 'Coleta de dados travou', `A coleta (${onde}) começou às ${hora(andamento)} e não terminou em 2 horas. As fontes que já tinham terminado foram gravadas; as outras ficam com o último dado bom.`)
  }
  return out
}

/** Roda a conferência no banco e avisa o dono. Devolve os problemas avisados. */
async function vigiar({ db, avisar, agora = Date.now(), log = console.log }) {
  const st = (await db().ref('coleta_status').get()).val() || {}
  const problemas = conferir(st, agora)
  for (const p of problemas) {
    log(`aviso: ${p.titulo}`)
    await avisar(p.titulo, p.texto, 'vigia-coleta').catch((x) => log(`aviso não saiu: ${String(x.message || x).slice(0, 120)}`))
    await db().ref(`coleta_status/vigia_avisado/${p.chave}`).set(agora)
  }
  // limpa as marcas com mais de 7 dias
  for (const [k, em] of Object.entries(st.vigia_avisado || {})) if (agora - Number(em) > 7 * 24 * H) await db().ref(`coleta_status/vigia_avisado/${k}`).remove()
  if (!problemas.length) log('Vigia da coleta: tudo em dia.')
  // 15/12 (dono): resumo para a leitura diária do Claude (8h30), que avisa no chat do projeto
  const u = st.ultima_rodada || {}
  log(`Última coleta: ${u.em ? new Date(u.em).toISOString() : 'nenhuma'} (${u.onde || '-'}, ${u.minutos ?? '-'} min).`)
  const c = st.ultima_conferencia || {}
  log(`Conferência da última coleta (${c.em ? new Date(c.em).toISOString() : 'nenhuma'}): ${(c.problemas || []).length} problema(s).`)
  for (const p of c.problemas || []) log(`  - ${p}`)
  return problemas
}

module.exports = { conferir, vigiar, inicioDoDia }
