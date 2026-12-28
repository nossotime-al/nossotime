/*
 * Coleta em lote (28/12): o robô dos municípios (municipios.js) pede a MESMA fonte para as 102 cidades, uma atrás da outra.
 * Com COLETA_LOTE=1 o arquivo baixado fica guardado na memória do processo da fonte e serve a todas; o processo é fechado
 * quando a fonte termina, e a memória volta. Na coleta de sempre (sem COLETA_LOTE) nada é guardado.
 */
const emLote = () => process.env.COLETA_LOTE === '1'
const LIMITE_LOTE = 700 * 1024 * 1024
const guardados = new Map()
let ocupado = 0

/** Faz uma vez por chave e devolve o mesmo resultado depois. Falhou: não guarda. Passou do limite: solta os mais antigos. */
async function umaPorLote(chave, fazer, tamanho = (x) => (x && x.length) || 0) {
  if (!emLote()) return fazer()
  if (!guardados.has(chave)) {
    const item = { bytes: 0, valor: null }
    item.valor = fazer().then((v) => {
      item.bytes = tamanho(v); ocupado += item.bytes
      for (const [k, x] of guardados) { if (ocupado <= LIMITE_LOTE) break; if (k !== chave && x.bytes) { guardados.delete(k); ocupado -= x.bytes } }
      return v
    }, (e) => { guardados.delete(chave); throw e })
    guardados.set(chave, item)
  }
  return guardados.get(chave).valor
}

/** De um CSV em fluxo guarda só o cabeçalho e as linhas que interessam (ex.: do estado): cabe na memória. */
async function linhasQueServem(pedacos, serve) {
  const dec = new (require('string_decoder').StringDecoder)('utf8'), boas = []
  let resto = ''
  for await (const p of pedacos) {
    const t = (resto + dec.write(p)).split('\n'); resto = t.pop()
    for (const l of t) if (!boas.length || serve(l)) boas.push(l)
  }
  resto += dec.end()
  if (resto && (!boas.length || serve(resto))) boas.push(resto)
  return Buffer.from(boas.join('\n') + '\n')
}

module.exports = { emLote, umaPorLote, linhasQueServem }
