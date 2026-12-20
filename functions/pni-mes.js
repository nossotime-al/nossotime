/*
 * Lê UM mês do PNI num processo separado (dono 19/12: "crie trava nas falhas", "isso tem que rodar só").
 * Motivo: em 19/12 os arquivos de jan a mar/2026 do estado encheram a memória e travaram a coleta inteira; mesmo cortando
 * a leitura, a memória não voltava e a coleta morria. Aqui o mês é lido num filho com memória própria: se ele passar do
 * limite ou travar, só ele morre; a coleta segue e o mês fica de fora por 7 dias.
 * Uso interno (pni.js → lerMesSeparado): node pni-mes.js  (recebe { arq, lugar } pela conversa entre processos)
 */
process.on('message', async ({ arq, lugar }) => {
  try {
    const r = await require('./pni').resumirMes(arq, lugar)
    process.send({ ok: r }, () => process.exit(0))
  } catch (x) {
    process.send({ erro: String((x && x.message) || x).slice(0, 300) }, () => process.exit(0))
  }
})
